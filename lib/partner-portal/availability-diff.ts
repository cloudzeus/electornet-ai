/** Καθαρή λογική διαθεσιμότητας συνεργάτη (χωρίς server-only — τη χρησιμοποιούν και τα tests). */

const LOW = 2;
export const stateOf = (qty: number): "in" | "low" | "out" => (qty <= 0 ? "out" : qty <= LOW ? "low" : "in");

export type AvailRow = { variantId: string; storeId: string; qty: number; externalSku: string };
export type AvailDiff = { upserts: AvailRow[]; removals: { variantId: string; storeId: string }[] };

/** Σύγκριση επιθυμητής εικόνας ↔ υπάρχουσας: τι αλλάζει (upsert) και τι φεύγει. Dedup ίδιου (προϊόν,κατάστημα) → μεγαλύτερη ποσότητα. */
export function diffAvailability(desired: AvailRow[], existing: { variantId: string; storeId: string; qty: number | null; state: string }[]): AvailDiff {
  const key = (v: string, s: string) => `${v}\u0000${s}`;
  const want = new Map<string, AvailRow>();
  for (const r of desired) {
    const k = key(r.variantId, r.storeId);
    const cur = want.get(k);
    if (!cur || r.qty > cur.qty) want.set(k, r);
  }
  const have = new Map(existing.map((e) => [key(e.variantId, e.storeId), e]));
  const upserts: AvailRow[] = [];
  for (const [k, r] of want) {
    const e = have.get(k);
    if (!e || e.qty !== r.qty || e.state !== stateOf(r.qty)) upserts.push(r);
  }
  const removals = existing.filter((e) => !want.has(key(e.variantId, e.storeId))).map((e) => ({ variantId: e.variantId, storeId: e.storeId }));
  return { upserts, removals };
}
