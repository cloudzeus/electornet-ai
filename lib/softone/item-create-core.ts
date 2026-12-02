/** Καθαρή λογική της ασφαλούς δημιουργίας είδους (χωρίς SoftOne/βάση). */

/** Timeout/abort του fetch (AbortSignal.timeout → TimeoutError, «The operation was aborted due to timeout»). Μόνο για τη διατύπωση. */
export function isTimeoutError(e: unknown): boolean {
  const x = e as { name?: string; message?: string } | null;
  return x?.name === "AbortError" || x?.name === "TimeoutError" || /aborted|timeout/i.test(x?.message ?? "");
}

export type AfterTimeout = { state: "created"; mtrl: number } | { state: "absent" } | { state: "ambiguous"; count: number };

/** Μετά από αποτυχημένο `setData ITEM`: μία γραμμή με έγκυρο MTRL → created· καμία → absent· ό,τι άλλο → ambiguous. */
export function afterTimeout(found: { MTRL: string }[]): AfterTimeout {
  if (!found.length) return { state: "absent" };
  const mtrl = Number(found[0].MTRL);
  return found.length === 1 && Number.isInteger(mtrl) && mtrl > 0 ? { state: "created", mtrl } : { state: "ambiguous", count: found.length };
}

export const ambiguousMessage = (n: number) => `Βρέθηκαν ${n} είδη με αυτόν τον κωδικό — έλεγξε στο ERP πριν ξαναδοκιμάσεις`;
export const ABSENT_MESSAGE = "Το SoftOne δεν απάντησε εγκαίρως και το είδος δεν εμφανίζεται ακόμη. Ξαναδοκίμασε σε λίγα λεπτά — πριν από κάθε δημιουργία γίνεται έλεγχος, άρα αν δημιουργήθηκε στο μεταξύ θα βρεθεί και δεν θα γίνει δεύτερο";

/** Καθυστερήσεις (ms) πριν από κάθε επανέλεγχο: 0, 10, 25 s από τη αποτυχία. */
export const RECHECK_DELAYS_MS = [0, 10_000, 15_000];

/** Κλείδωμα ανά κωδικό: Map<κλειδί, λήξη>. Επιστρέφει false αν το κρατά άλλος και δεν έχει λήξει. */
export const normCode = (c: string) => c.trim().toLowerCase();
export function tryLock(m: Map<string, number>, code: string, now: number, ttlMs: number): boolean {
  const k = normCode(code), until = m.get(k);
  if (until != null && until > now) return false;
  m.set(k, now + ttlMs);
  return true;
}
export const unlock = (m: Map<string, number>, code: string) => { m.delete(normCode(code)); };

/** Παρτίδα: δεν ξεκινά δημιουργία αφού περάσει maxDuration − 120 s. */
export const BATCH_MAX_DURATION_S = 300;
export const BATCH_CREATE_DEADLINE_MS = (BATCH_MAX_DURATION_S - 120) * 1000;
export const BATCH_DEADLINE_MESSAGE = "Δεν εκτελέστηκε ακόμη (όριο χρόνου παρτίδας) — πάτα ξανά «Εφαρμογή»";
