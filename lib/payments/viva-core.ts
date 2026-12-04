/**
 * Viva Smart Checkout — ό,τι δεν χρειάζεται δίκτυο: τρόποι πληρωμής (ids της Viva για το `paymentMethod` του
 * redirect), διευθύνσεις demo/live, αξιολόγηση συναλλαγής. Κοινό για server και browser.
 * Τεκμηρίωση: developer.viva.com → Smart Checkout (pre-selected payment method), Webhooks for payments.
 */
export type VivaMode = "test" | "live";
/** Οι τρόποι του δικού μας checkout που πληρώνονται μέσω Viva. Ο πελάτης μπορεί να αλλάξει τρόπο στη σελίδα της Viva. */
/** null = χωρίς προεπιλογή: η Viva δεν δημοσιεύει id για την TBI Bank — η σελίδα ανοίγει με όλους τους τρόπους. */
export const VIVA_METHODS: Record<"card" | "apple" | "google" | "paypal" | "klarna" | "iris" | "tbi", number | null> = { card: 0, apple: 20, google: 21, paypal: 23, klarna: 26, iris: 29, tbi: null };
export type VivaPay = keyof typeof VIVA_METHODS;
export const isVivaPay = (p: string | null | undefined): p is VivaPay => !!p && p in VIVA_METHODS;

export const vivaHosts = (mode: VivaMode) => mode === "live"
  ? { accounts: "https://accounts.vivapayments.com", api: "https://api.vivapayments.com", web: "https://www.vivapayments.com" }
  : { accounts: "https://demo-accounts.vivapayments.com", api: "https://demo-api.vivapayments.com", web: "https://demo.vivapayments.com" };

export const checkoutUrl = (mode: VivaMode, orderCode: string, pay: VivaPay) =>
  `${vivaHosts(mode).web}/web/checkout?ref=${encodeURIComponent(orderCode)}${VIVA_METHODS[pay] == null ? "" : `&paymentMethod=${VIVA_METHODS[pay]}`}`;

/** Η συναλλαγή όπως την επιστρέφει το Retrieve Transaction (checkout/v2/transactions/{id}). */
export interface VivaTransaction { statusId: string; amount: number; orderCode: number | string; merchantTrns?: string | null; email?: string | null; totalInstallments?: number | null; /** αιτία αποτυχίας (Event ID code) */ eventId?: number | null; /** 6 πρώτα + XXXXXX + 4 τελευταία */ cardNumber?: string | null; cardIssuingBank?: string | null }
export type VivaVerdict = "paid" | "pending" | "failed" | "mismatch";

/**
 * F = ολοκληρώθηκε · A = σε εξέλιξη (ασύγχρονοι τρόποι, π.χ. IRIS) · τα υπόλοιπα = απέτυχε/ακυρώθηκε.
 * Πληρωμένη ΜΟΝΟ αν συμφωνούν κωδικός παραγγελίας Viva και ποσό (σε λεπτά) με τη δική μας παραγγελία.
 */
export function judgeTransaction(t: VivaTransaction, expect: { orderCode: string; totalCents: number }): VivaVerdict {
  if (String(t.orderCode) !== String(expect.orderCode)) return "mismatch";
  if (t.statusId === "F") return Math.round(Number(t.amount) * 100) === expect.totalCents ? "paid" : "mismatch";
  if (t.statusId === "A") return "pending";
  return "failed";
}

/** Συναλλαγή όπως τη δίνει η λίστα του παλιού API (/api/transactions, Merchant ID + API key). */
export interface VivaListTx { TransactionId: string; StatusId: string; Amount: number; Order?: { OrderCode?: number | string } | null }

/** Από τη λίστα, μόνο οι ολοκληρωμένες χρεώσεις (F, θετικό ποσό: όχι επιστροφές χρημάτων), με τον κωδικό payment order. */
export const completedCharges = (tx: VivaListTx[]) =>
  tx.filter((t) => t.StatusId === "F" && Number(t.Amount) > 0 && t.Order?.OrderCode != null).map((t) => ({ txId: t.TransactionId, code: String(t.Order!.OrderCode) }));

/**
 * Δόσεις προς τη Viva: ακριβώς όσες διάλεξε ο πελάτης στο ταμείο μας (forceMaxInstallments — η Viva δεν ξαναρωτά),
 * ποτέ πάνω από το όριο των ρυθμίσεων. Χωρίς επιλογή δεν στέλνουμε τίποτα: η Viva δεν προσφέρει δόσεις.
 */
export function vivaInstalments(max: number, chosen?: number | null): { maxInstallments?: number; forceMaxInstallments?: true } {
  const n = Math.min(Math.floor(max) || 0, Math.floor(chosen ?? 1) || 1);
  return n > 1 ? { maxInstallments: n, forceMaxInstallments: true } : {};
}

/** Οι τρόποι Viva που δείχνει το checkout, από τις δημόσιες ρυθμίσεις πληρωμών (η κάρτα πάντα). */
export function enabledVivaPays(p: Record<string, unknown>): VivaPay[] {
  if (p.provider !== "viva") return [];
  // Klarna «απευθείας»: δεν πάει μέσω Viva (βλ. lib/payments/klarna.ts)
  const on = (k: string) => p[k] === true && !(k === "klarna" && p.klarnaVia === "direct");
  return (["card", "apple", "google", "paypal", "iris", "klarna", "tbi"] as VivaPay[]).filter((m) => m === "card" || on({ apple: "applePay", google: "googlePay", paypal: "paypal", iris: "iris", klarna: "klarna", tbi: "tbi" }[m]!));
}
