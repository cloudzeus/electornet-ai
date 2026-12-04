import "server-only";
import { db } from "@/lib/db";
import { sendMail } from "@/lib/email/send";
import { logPayment } from "./events";
import { isIncomingDeposit, orderNumbersIn, type VivaAccountTx } from "./bank-deposit-core";

/**
 * Κατάθεση στο IBAN της Viva (webhook 2054) → παραγγελία με «Κατάθεση σε τράπεζα».
 * Πληρωμένη αυτόματα ΜΟΝΟ όταν η αιτιολογία έχει αριθμό(ούς) απλήρωτης παραγγελίας με κατάθεση και το ποσό είναι ακριβώς
 * το σύνολό τους (μία παραγγελία, ή δύο-τρεις μαζί). Οτιδήποτε άλλο (χωρίς αριθμό, άλλο ποσό) → email στο προσωπικό με
 * τις πιθανές παραγγελίες· δεν μαντεύουμε από το ποσό μόνο. Ιδεμπότητη ανά κίνηση της Viva (WalletTransactionId).
 */
const cents = (d: unknown) => Math.round(Number(d) * 100);
const eur = (c: number) => (c / 100).toLocaleString("el-GR", { minimumFractionDigits: 2 }) + " €";
const unpaidBank = { paymentMethod: "bank", status: { notIn: ["cancelled", "returned"] }, payment: { status: { not: "paid" } } };

export async function settleBankDeposit(t: VivaAccountTx): Promise<{ result: "ignored" | "seen" | "paid" | "staff"; numbers?: string[] }> {
  if (!isIncomingDeposit(t)) return { result: "ignored" };
  const txId = t.WalletTransactionId!;
  if (await db.paymentEvent.count({ where: { txId, kind: "paid" } }).catch(() => 0)) return { result: "seen" };
  const amount = cents(t.Amount);
  const numbers = orderNumbersIn(t.Description, t.InternalDescription);
  const named = numbers.length ? await db.order.findMany({ where: { number: { in: numbers }, ...unpaidBank }, select: { id: true, number: true, total: true } }) : [];
  if (named.length && named.reduce((s, o) => s + cents(o.total), 0) === amount) {
    for (const o of named) await markBankPaid(o.id, txId);
    return { result: "paid", numbers: named.map((o) => o.number) };
  }
  // για το προσωπικό: οι παραγγελίες της αιτιολογίας, αλλιώς όσες με κατάθεση έχουν ακριβώς αυτό το ποσό (τελευταίες 30 ημέρες)
  const guess = named.length ? named : await db.order.findMany({ where: { ...unpaidBank, total: (amount / 100).toFixed(2), createdAt: { gte: new Date(Date.now() - 30 * 86_400_000) } }, select: { id: true, number: true, total: true }, take: 10 });
  await mailStaff(t, amount, numbers, guess.map((o) => `${o.number} (${eur(cents(o.total))})`)).catch(() => null);
  return { result: "staff", numbers };
}

async function markBankPaid(orderId: string, txId: string) {
  const n = await db.payment.updateMany({ where: { orderId, status: { not: "paid" } }, data: { status: "paid", pspRef: `iban:${txId}` } });
  if (n.count !== 1) return;
  // αν το προσωπικό την έχει ήδη προχωρήσει (π.χ. «σε επεξεργασία») η κατάσταση μένει· αλλάζει μόνο η πληρωμή
  await db.order.updateMany({ where: { id: orderId, status: "pending" }, data: { status: "paid" } });
  await logPayment(orderId, "paid", { source: "deposit", method: "bank", psp: "viva", txId });
  await import("@/lib/orders/staff-mail").then((m) => m.sendStaffOrderMail(orderId, "deposit")).catch(() => null);
}

async function mailStaff(t: VivaAccountTx, amount: number, numbers: string[], guess: string[]) {
  const { staffTo } = await import("@/lib/orders/staff-mail");
  const why = numbers.length ? `Η αιτιολογία γράφει ${numbers.join(", ")}, αλλά το ποσό δεν ταιριάζει με απλήρωτη παραγγελία με κατάθεση.` : "Η αιτιολογία δεν έχει αριθμό παραγγελίας.";
  const lines = [
    `Κατάθεση ${eur(amount)} στον λογαριασμό Viva (${(t.Created ?? "").slice(0, 16).replace("T", " ")}).`,
    `Αιτιολογία: ${[t.Description, t.InternalDescription].filter(Boolean).join(" · ") || "—"}`,
    why,
    guess.length ? `Πιθανές παραγγελίες: ${guess.join(", ")}` : "Δεν βρέθηκε απλήρωτη παραγγελία με κατάθεση και αυτό το ποσό.",
    "Αν είναι πληρωμή παραγγελίας, άλλαξε την παραγγελία σε «Η πληρωμή ελήφθη» από τη διαχείριση.",
  ];
  const text = lines.join("\n\n");
  const html = lines.map((l) => `<p>${l.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`).join("");
  for (const to of staffTo()) await sendMail({ to, subject: `Κατάθεση ${eur(amount)} χωρίς αυτόματη αντιστοίχιση`, html, text, template: "staff-deposit", meta: { walletTx: t.WalletTransactionId } });
}
