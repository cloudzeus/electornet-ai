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

export const ambiguousMessage = (n: number) => n === 1 ? "Βρέθηκε είδος με μη έγκυρο MTRL — έλεγξε στο ERP" : `Βρέθηκαν ${n} είδη με αυτόν τον κωδικό — έλεγξε στο ERP πριν ξαναδοκιμάσεις`;
export const ABSENT_MESSAGE = "Το SoftOne δεν απάντησε εγκαίρως και το είδος δεν εμφανίζεται ακόμη. Ξαναδοκίμασε σε λίγα λεπτά — πριν από κάθε δημιουργία γίνεται έλεγχος, άρα αν δημιουργήθηκε στο μεταξύ θα βρεθεί και δεν θα γίνει δεύτερο";

/** Διαστήματα αναμονής (ms) πριν από κάθε επανέλεγχο (κενά, όχι απόλυτοι χρόνοι): αμέσως, +10 s, +15 s — συνολικά ~25 s. */
export const RECHECK_DELAYS_MS = [0, 10_000, 15_000];

/** Κλείδωμα ανά κωδικό: Map<κλειδί, {λήξη, token}>. Επιστρέφει token, ή null αν το κρατά άλλος και δεν έχει λήξει. */
export const normCode = (c: string) => c.trim().toLowerCase();
export type LockMap = Map<string, { until: number; token: string }>;
export function tryLock(m: LockMap, code: string, now: number, ttlMs: number): string | null {
  const k = normCode(code), cur = m.get(k);
  if (cur && cur.until > now) return null;
  const token = `${now}-${Math.random().toString(36).slice(2)}`;
  m.set(k, { until: now + ttlMs, token });
  return token;
}
/** Αφαιρεί το κλείδωμα μόνο αν ανήκει ακόμη σε αυτόν που το πήρε (αλλιώς το είχε ήδη πάρει άλλος μετά τη λήξη). */
export function unlock(m: LockMap, code: string, token: string) { const k = normCode(code); if (m.get(k)?.token === token) m.delete(k); }

/** Παρτίδα: δεν ξεκινά δημιουργία αφού περάσουν 120 s από την έναρξη του αιτήματος. */
export const BATCH_MAX_DURATION_S = 300;
export const BATCH_CREATE_DEADLINE_MS = 120_000; // χειρότερη δημιουργία ~150 s (90 + 25 + μετά)· 120 + 150 < 300
export const BATCH_DEADLINE_MESSAGE = "Δεν εκτελέστηκε ακόμη (όριο χρόνου παρτίδας) — πάτα ξανά «Εφαρμογή»";
