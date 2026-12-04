import "server-only";
import type { Prisma } from "@prisma/client";
import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { renderTemplate } from "@/lib/email/templates";
import { sendMail } from "@/lib/email/send";
import { checkoutUrl, completedCharges, judgeTransaction, type VivaPay, type VivaVerdict } from "./viva-core";
import { createVivaOrder, getVivaTransaction, vivaConfig, vivaOrderTransactions, vivaTransactionsBetween } from "./viva";
import { bankTransfer } from "./bank-transfer";
import { payLabel } from "@/lib/account/labels";
import { payable, payUntil } from "@/lib/orders/model";
import { logPayment } from "./events";
import { cardText } from "./events-core";

/**
 * Ο κύκλος ζωής μιας online πληρωμής (Viva):
 * 1. η παραγγελία καταχωρείται «αναμένει πληρωμή» (payment pending, ERP «awaiting-payment», χωρίς email)
 * 2. payment order στη Viva → ο πελάτης πληρώνει εκεί
 * 3. επιστροφή ή webhook → η συναλλαγή επιβεβαιώνεται ΠΑΝΤΑ από το API της Viva (κωδικός + ποσό) → πληρωμένη, ERP, email
 * 4. αποτυχία → η παραγγελία μένει εκκρεμής, με «Δοκίμασε ξανά» (ασφαλής σύνδεσμος)· μετά από 24 ώρες ακυρώνεται
 *    και οι χρήσεις προσφορών / κουπονιού επιστρέφουν.
 * 5. ο πελάτης έφυγε από τη σελίδα της Viva χωρίς να γυρίσει → μετά από 30′ παίρνει email με τον ίδιο σύνδεσμο και
 *    ενημερώνεται το προσωπικό· ο σύνδεσμος φαίνεται και στον λογαριασμό του, στον εντοπισμό και στη διαχείριση.
 */

/** Online παραγγελία που περιμένει ακόμη πληρωμή: ούτε πληρωμένη, ούτε υπό επιβεβαίωση από την τράπεζα. */
const UNPAID: Prisma.OrderWhereInput = { status: "pending", payment: { psp: { in: ["viva", "klarna"] }, status: { notIn: ["paid", "processing", "review"] } } };
export { payable, payUntil };

// ---------- ασφαλής σύνδεσμος της σελίδας πληρωμής ----------
const secret = () => process.env.SETTINGS_KEY || process.env.AUTH_SECRET || "dev-only";
const sign = (number: string) => createHmac("sha256", secret()).update(`pay:${number}`).digest("base64url").slice(0, 22);
export const paymentKey = sign;
export const paymentPagePath = (number: string, extra = "") => `/checkout/pliromi?no=${encodeURIComponent(number)}&k=${sign(number)}${extra}`;
export function validPaymentKey(number: string, k: string | null | undefined) {
  const a = Buffer.from(sign(number)), b = Buffer.from(k ?? "");
  return a.length === b.length && timingSafeEqual(a, b);
}

const cents = (d: unknown) => Math.round(Number(d) * 100);

/** Νέο payment order στη Viva για εκκρεμή παραγγελία → η διεύθυνση της σελίδας πληρωμής (με τον τρόπο προεπιλεγμένο). */
export async function startVivaPayment(orderId: string, pay: VivaPay, source: "checkout" | "retry" = "checkout"): Promise<string> {
  const c = await vivaConfig();
  if (!c) throw new Error("Η Viva δεν έχει ρυθμιστεί.");
  const o = await db.order.findUnique({ where: { id: orderId }, select: { number: true, total: true, status: true, shipping: true, guestEmail: true, customer: { select: { email: true } }, payment: { select: { instalments: true, status: true } } } });
  if (!o) throw new Error("Η παραγγελία δεν βρέθηκε.");
  if (o.status !== "pending" || o.payment?.status === "paid") throw new Error("Η παραγγελία δεν περιμένει πληρωμή.");
  // «Δοκίμασε ξανά»: αν η προηγούμενη προσπάθεια τελικά πέρασε στη Viva, δεν ανοίγει δεύτερη πληρωμή
  if (await reconcileViva(orderId)) throw new Error("Η παραγγελία έχει ήδη πληρωθεί.");
  const s = (o.shipping ?? {}) as { firstName?: string; lastName?: string; email?: string; phone?: string };
  const code = await createVivaOrder(c, {
    amount: cents(o.total), number: o.number, instalments: o.payment?.instalments,
    customer: { email: s.email ?? o.customer?.email ?? o.guestEmail ?? "", fullName: [s.firstName, s.lastName].filter(Boolean).join(" "), phone: s.phone ?? null },
  });
  await db.payment.update({ where: { orderId }, data: { psp: "viva", pspRef: code, method: pay, status: "pending" } });
  await logPayment(orderId, "started", { source, method: pay, psp: "viva", pspOrder: code });
  return checkoutUrl(c.mode, code, pay);
}

/**
 * Επιβεβαίωση από τη Viva (επιστροφή πελάτη ή webhook): ανάκτηση της συναλλαγής, έλεγχος κωδικού και ποσού, ενημέρωση.
 * Ιδεμπότητη — δεύτερη κλήση για ήδη πληρωμένη παραγγελία δεν κάνει τίποτα.
 * `hint`: από πού ήρθε η ειδοποίηση και ο κωδικός αιτίας που έδωσε (η Viva τον δίνει και στη συναλλαγή· αυτός προηγείται).
 */
export async function settleViva(transactionId: string, hint: { source?: string; eventId?: unknown } = {}): Promise<{ number: string | null; verdict: VivaVerdict | "unknown"; kind?: "order" | "warranty" }> {
  const c = await vivaConfig();
  if (!c) return { number: null, verdict: "unknown" };
  const t = await getVivaTransaction(c, transactionId);
  const sel = { orderId: true, pspRef: true, status: true, order: { select: { number: true, total: true } } } as const;
  // ο τρέχων κωδικός, αλλιώς παλιότερος της ίδιας παραγγελίας (πριν το «Δοκίμασε ξανά»): πληρώθηκε τελικά η παλιά σελίδα
  const pay = await db.payment.findFirst({ where: { psp: "viva", pspRef: { startsWith: String(t.orderCode) } }, select: sel })
    ?? await db.paymentEvent.findFirst({ where: { psp: "viva", kind: "started", pspOrder: String(t.orderCode) }, select: { orderId: true } })
      .then((e) => (e ? db.payment.findUnique({ where: { orderId: e.orderId }, select: sel }) : null)).catch(() => null);
  if (!pay) {
    // όχι παραγγελία: ίσως αγορά επέκτασης εγγύησης από το προφίλ
    const ext = await import("@/lib/warranty/paid").then((m) => m.settleExtension(t, transactionId));
    return ext ? { ...ext, kind: "warranty" } : { number: null, verdict: "unknown" };
  }
  // ο κωδικός της συναλλαγής ανήκει σε αυτή την παραγγελία (βρέθηκε από τα δικά μας δεδομένα): ο έλεγχος ποσού μένει
  const code = String(t.orderCode);
  const verdict = judgeTransaction(t, { orderCode: code, totalCents: cents(pay.order.total) });
  if (pay.status === "paid") return { number: pay.order.number, verdict: "paid", kind: "order" };
  await logPayment(pay.orderId, verdict === "mismatch" ? "review" : verdict, { source: hint.source ?? "check", psp: "viva", pspOrder: code, txId: transactionId, eventId: verdict === "failed" ? t.eventId || hint.eventId : null, card: cardText(t.cardNumber, t.cardIssuingBank) });
  if (verdict === "paid") await markPaid(pay.orderId, `${code}:${transactionId}`);
  else await db.payment.update({ where: { orderId: pay.orderId }, data: { status: verdict === "pending" ? "processing" : verdict === "mismatch" ? "review" : "failed" } });
  return { number: pay.order.number, verdict, kind: "order" };
}

/**
 * Ρωτά τη Viva αν το τελευταίο payment order της παραγγελίας έχει ολοκληρωμένη συναλλαγή που δεν μάθαμε (ο πελάτης έκλεισε
 * τη σελίδα πριν γυρίσει, το webhook χάθηκε) και την περνά ως πληρωμένη. true = η παραγγελία είναι πληρωμένη.
 */
export async function reconcileViva(orderId: string): Promise<boolean> {
  const pay = await db.payment.findUnique({ where: { orderId }, select: { psp: true, pspRef: true, status: true } });
  if (pay?.status === "paid") return true;
  const c = pay?.psp === "viva" && pay.pspRef ? await vivaConfig() : null;
  if (!c) return false;
  const done = (await vivaOrderTransactions(c, pay!.pspRef!.split(":")[0]).catch(() => [])).find((t) => t.StatusId === "F");
  return done ? (await settleViva(done.TransactionId)).verdict === "paid" : false;
}

/**
 * Αντιστοίχιση χωρίς webhook: όλες οι ολοκληρωμένες χρεώσεις της Viva των τελευταίων `hours` ωρών, με μία κλήση, ταιριάζουν
 * με τις απλήρωτες παραγγελίες μας από τον κωδικό payment order (τον τρέχοντα ή παλιότερο, από το ιστορικό πληρωμής).
 * Καλύπτει: χαμένο webhook, πληρωμή που ολοκληρώθηκε αργά (μετά την υπενθύμιση των 30′, IRIS «σε εξέλιξη»),
 * πληρωμή στην παλιά σελίδα μετά το «Δοκίμασε ξανά». Η επιβεβαίωση γίνεται πάντα από το settleViva (κωδικός + ποσό).
 * Πληρωμή σε ήδη ακυρωμένη παραγγελία δεν την ξανανοίγει αυτόματα: επιστρέφεται για να τη δει το προσωπικό.
 */
export async function sweepViva(hours = 48) {
  const c = await vivaConfig();
  const out = { settled: [] as string[], onCancelled: [] as string[] };
  if (!c) return out;
  const done = completedCharges(await vivaTransactionsBetween(c, new Date(Date.now() - hours * 3600_000), new Date(Date.now() + 3600_000)));
  if (!done.length) return out;
  const codes = [...new Set(done.map((d) => d.code))];
  const [cur, prev] = await Promise.all([
    db.payment.findMany({ where: { psp: "viva", pspRef: { in: codes } }, select: { orderId: true, pspRef: true } }), // απλήρωτες: pspRef = σκέτος κωδικός
    db.paymentEvent.findMany({ where: { psp: "viva", kind: "started", pspOrder: { in: codes } }, select: { orderId: true, pspOrder: true } }).catch(() => []),
  ]);
  const orderOf = new Map<string, string>([...prev.map((e) => [e.pspOrder!, e.orderId] as const), ...cur.map((p) => [p.pspRef!, p.orderId] as const)]);
  const orders = await db.order.findMany({ where: { id: { in: [...new Set(orderOf.values())] }, payment: { status: { not: "paid" } } }, select: { id: true, number: true, status: true } });
  for (const d of done) {
    const o = orders.find((x) => x.id === orderOf.get(d.code));
    if (!o) continue; // ήδη πληρωμένη ή όχι παραγγελία του eshop (π.χ. επέκταση εγγύησης)
    if (o.status === "cancelled") { if (!out.onCancelled.includes(o.number)) out.onCancelled.push(o.number); continue; }
    if ((await settleViva(d.txId, { source: "sweep" }).catch(() => null))?.verdict === "paid") { out.settled.push(o.number); o.status = "paid"; }
  }
  return out;
}

/** Πληρωμένη: κατάσταση, παραστατικό προς ERP, email επιβεβαίωσης. Μόνο μία φορά (ατομικός έλεγχος). */
export async function markPaid(orderId: string, pspRef: string) {
  const n = await db.payment.updateMany({ where: { orderId, status: { not: "paid" } }, data: { status: "paid", pspRef, scaDone: true } });
  if (n.count !== 1) return;
  await db.order.update({ where: { id: orderId }, data: { status: "paid" } });
  await db.erpSync.updateMany({ where: { orderId, status: "awaiting-payment" }, data: { status: "preview" } });
  // ο τελικός τρόπος πληρωμής (μπορεί να άλλαξε στο «Δοκίμασε ξανά») στο παραστατικό
  await import("@/lib/softone/order-doc").then((m) => m.refreshSaldocPreview(orderId)).catch(() => null);
  // αποστολή στο ERP μόνο όταν ο διακόπτης είναι σε «Αποστολή» (αλλιώς δεν γίνεται καμία κλήση)
  await import("@/lib/softone/order-doc").then((m) => m.maybeSendSaldoc(orderId)).catch(() => null);
  await sendConfirmation(orderId).catch(() => null);
  // στο παρασκήνιο, όπως στο ταμείο: το email του προσωπικού ρωτά την ASAP για τιμή (~5″) και ο πελάτης δεν πρέπει να περιμένει γι' αυτό
  void import("@/lib/orders/staff-mail").then((m) => m.sendStaffOrderMail(orderId, "new")).catch(() => null);
  await import("@/lib/warranty/server").then((m) => m.devicesFromOrder(orderId)).catch(() => null);
}

/** Email επιβεβαίωσης από τα στοιχεία της παραγγελίας στη βάση (για πληρωμές που ολοκληρώνονται αργότερα). */
export async function sendConfirmation(orderId: string) {
  const o = await db.order.findUnique({
    where: { id: orderId },
    select: { id: true, number: true, fulfilment: true, shipping: true, subtotal: true, shippingFee: true, total: true, paymentMethod: true, guestEmail: true, customer: { select: { email: true } },
      lines: { select: { title: true, qty: true, unitPrice: true, variant: { select: { product: { select: { brand: { select: { name: true } }, media: { where: { kind: "image", hidden: false }, orderBy: { sortNo: "asc" }, take: 1, select: { url: true, emailUrl: true } } } } } } } } },
  });
  if (!o) return;
  const s = (o.shipping ?? {}) as { firstName?: string; email?: string; street?: string; number?: string; zip?: string; city?: string; carrierName?: string; locker?: { name?: string; address?: string; zip?: string } };
  const to = s.email ?? o.customer?.email ?? o.guestEmail;
  if (!to) return;
  const tpl = await renderTemplate("order-confirmation", {
    firstName: s.firstName ?? "", number: o.number,
    lines: o.lines.map((l) => ({ title: l.title, brand: l.variant.product.brand.name, image: l.variant.product.media[0]?.emailUrl ?? l.variant.product.media[0]?.url ?? null, qty: l.qty, unitPrice: Number(l.unitPrice), addons: [] })),
    subtotal: Number(o.subtotal), shippingFee: Number(o.shippingFee), total: Number(o.total), payment: payLabel(o.paymentMethod), fulfilment: o.fulfilment,
    ...(o.paymentMethod === "bank" ? { bankAccounts: (await bankTransfer()).accounts } : {}),
    address: s.locker ? `Θυρίδα BOX NOW: ${[s.locker.name, s.locker.address, s.locker.zip].filter(Boolean).join(", ")}` : [s.street, s.number, s.zip, s.city].filter(Boolean).join(" "),
    eta: s.carrierName ? `${s.carrierName}` : "1–3 εργάσιμες",
  });
  await sendMail({ to, subject: tpl.subject, html: tpl.html, text: tpl.text, template: "order-confirmation", meta: { orderId: o.id } });
}

/** Ακύρωση παραγγελίας: οι χρήσεις προσφορών (μετρητής + budget) και του κουπονιού επιστρέφουν. Μέσα σε transaction. */
export async function rollbackPromos(tx: Prisma.TransactionClient, orderId: string, couponCode: string | null) {
  const uses = await tx.promotionUsage.groupBy({ by: ["promotionId"], where: { orderId }, _sum: { amount: true } });
  for (const u of uses) await tx.$executeRaw`UPDATE "Promotion" SET "usedCount" = GREATEST("usedCount" - 1, 0), "spentEur" = GREATEST("spentEur" - ${Number(u._sum.amount ?? 0)}, 0) WHERE id = ${u.promotionId}`;
  await tx.promotionUsage.deleteMany({ where: { orderId } });
  if (couponCode) await tx.$executeRaw`UPDATE "Coupon" SET "usedCount" = GREATEST("usedCount" - 1, 0) WHERE code = ${couponCode}`;
}

/**
 * Απλήρωτες online παραγγελίες μετά από `hours`: ακύρωση, επιστροφή χρήσεων προσφορών (μετρητής + budget) και κουπονιού,
 * καμία αποστολή στο ERP. Τρέχει από το cron.
 */
export async function cancelUnpaidOnline(hours = 24) {
  const since = new Date(Date.now() - hours * 3600_000);
  const due = await db.order.findMany({ where: { ...UNPAID, createdAt: { lt: since } }, select: { id: true, couponCode: true }, take: 100 });
  for (const o of due) {
    if (await reconcileViva(o.id).catch(() => false)) continue; // πληρώθηκε χωρίς να το μάθουμε: δεν ακυρώνεται
    await cancelUnpaid(o.id, o.couponCode);
  }
  return { cancelled: due.length };
}

/** Ακύρωση απλήρωτης online παραγγελίας: χρήσεις προσφορών και κουπονιού πίσω, χωρίς παραστατικό. Μόνο αν είναι ακόμη «pending». */
export async function cancelUnpaid(orderId: string, couponCode: string | null) {
  await db.$transaction(async (tx) => {
    const n = await tx.order.updateMany({ where: { id: orderId, status: "pending" }, data: { status: "cancelled" } });
    if (n.count !== 1) return;
    await rollbackPromos(tx, orderId, couponCode);
    await tx.payment.update({ where: { orderId }, data: { status: "cancelled" } });
    await tx.erpSync.deleteMany({ where: { orderId, status: "awaiting-payment" } });
  });
}

/**
 * Απλήρωτες online παραγγελίες μετά από `minutes` (η σελίδα πληρωμής της Viva λήγει στα 30′): ένα email στον πελάτη με τον
 * σύνδεσμο πληρωμής της ίδιας παραγγελίας και ένα στο προσωπικό. Μία φορά ανά παραγγελία — το σημάδι είναι το EmailLog,
 * άρα και αποτυχημένη αποστολή δεν ξαναστέλνεται. Την τελευταία ώρα πριν από την ακύρωση δεν στέλνεται. Τρέχει από τον scheduler.
 */
export async function remindUnpaidOnline(minutes = 30) {
  const now = Date.now();
  const due = await db.order.findMany({
    where: { ...UNPAID, createdAt: { lt: new Date(now - minutes * 60_000), gt: new Date(now - 23 * 3600_000) } }, take: 50, orderBy: { createdAt: "asc" },
    select: { id: true, number: true, createdAt: true, total: true, shipping: true, guestEmail: true, customer: { select: { email: true } },
      lines: { select: { title: true, qty: true, unitPrice: true, variant: { select: { product: { select: { brand: { select: { name: true } }, media: { where: { kind: "image", hidden: false }, orderBy: { sortNo: "asc" }, take: 1, select: { url: true, emailUrl: true } } } } } } } } },
  });
  let sent = 0;
  for (const o of due) {
    const byOrder = { meta: { path: ["orderId"], equals: o.id } };
    if (await db.emailLog.count({ where: { at: { gte: o.createdAt }, OR: [{ template: "payment-pending", ...byOrder }, { template: "staff-order", AND: [byOrder, { meta: { path: ["event"], equals: "unpaid" } }] }] } })) continue;
    if (await reconcileViva(o.id).catch(() => false)) continue; // πλήρωσε τελικά: παίρνει την επιβεβαίωση, όχι υπενθύμιση
    const s = (o.shipping ?? {}) as { firstName?: string; email?: string };
    const to = s.email ?? o.customer?.email ?? o.guestEmail;
    // έκανε νεότερη παραγγελία (π.χ. την ξαναπέρασε από την αρχή): η υπενθύμιση αφορά μόνο την τελευταία του
    if (to && (await db.order.count({ where: { createdAt: { gt: o.createdAt }, status: { not: "cancelled" }, OR: [{ guestEmail: to }, { customer: { email: to } }, { shipping: { path: ["email"], equals: to } }] } }))) continue;
    if (to) {
      const base = (await import("@/lib/email/layout").then((m) => m.emailCtx())).baseUrl;
      const tpl = await renderTemplate("payment-pending", { firstName: s.firstName ?? "", number: o.number, total: Number(o.total), payUrl: `${base}${paymentPagePath(o.number)}`, until: payUntil(o.createdAt),
        lines: o.lines.map((l) => ({ title: l.title, brand: l.variant.product.brand.name, image: l.variant.product.media[0]?.emailUrl ?? l.variant.product.media[0]?.url ?? null, qty: l.qty, unitPrice: Number(l.unitPrice), addons: [] })) });
      await sendMail({ to, subject: tpl.subject, html: tpl.html, text: tpl.text, template: "payment-pending", meta: { orderId: o.id } }).catch(() => null);
    }
    await import("@/lib/orders/staff-mail").then((m) => m.sendStaffOrderMail(o.id, "unpaid")).catch(() => null);
    sent++;
  }
  return { due: due.length, sent };
}
