/**
 * Αναίρεση μιας εκτέλεσης εισαγωγής — καθαρές αποφάσεις. Οι τιμές έρχονται ήδη κανονικοποιημένες (με τη `norm` της
 * εγγραφής στο SoftOne, ίδια στην καταγραφή και στη ζωντανή ανάγνωση), άρα εδώ αρκεί σύγκριση κειμένου με κενό ≡ null.
 */
export interface Written { mtrl: number; field: string; before: string | null; after: string | null }

/** Νέο είδος: αναιρείται με απενεργοποίηση, ποτέ με διαγραφή (το delData αφήνει ορφανά χαρακτηριστικά). */
export const CREATED = "created";
/** Καταγράφονται για να φαίνονται («δεν αναιρείται»), με τον αριθμό στο `after`: φωτογραφίες/βίντεο, χαρακτηριστικά μόνο στο
 *  site, γραμμές που πρόσθεσε η εισαγωγή στον πίνακα χαρακτηριστικών του SoftOne (η επαναφορά της περιγραφής δεν τις σβήνει). */
export const NOT_UNDOABLE = ["media", "siteSpecs", "specTable"] as const;
export type NotUndoable = (typeof NOT_UNDOABLE)[number];
export const isUndoable = (field: string) => !(NOT_UNDOABLE as readonly string[]).includes(field);

export const CHANGED_BY_OTHER = "Άλλαξε από άλλον μετά την εισαγωγή";
export const UNREADABLE = "Δεν διαβάστηκε από το SoftOne· ξαναδοκιμάστε με «Επαναφορά υπολοίπων»";
export const NO_PRICE_BEFORE = "Πριν την εισαγωγή δεν είχε τιμή web· η τιμή δεν σβήνεται από εδώ, αλλάξτε τη στο SoftOne";
export const NOT_UNDONE_WHY = "Δεν αναιρείται από εδώ";

const same = (a: string | null | undefined, b: string | null | undefined) => (a ?? "") === (b ?? "");

/**
 * Τι επανέρχεται: μόνο όπου η τωρινή τιμή είναι ακόμη αυτή που έγραψε η εισαγωγή. `current[mtrl]` λείπει = το είδος δεν
 * διαβάστηκε· λείπει το πεδίο = δεν διαβάστηκε αυτό. Ίδιο πεδίο πολλές φορές στην εκτέλεση: «πριν» της πρώτης, «μετά» της
 * τελευταίας (οι εγγραφές έρχονται με χρονική σειρά). `already`: έχει ήδη την παλιά τιμή — σημειώνεται χωρίς εγγραφή.
 * Το `created` βγαίνει με before "0" (ανενεργό) και after την τωρινή κατάσταση «ενεργό».
 */
export function undoPlan<T extends Written>(writes: T[], current: Record<number, Record<string, string | null>>): { restore: T[]; already: T[]; skipped: (T & { why: string })[] } {
  const chains = new Map<string, T>();
  for (const x of writes) {
    const k = `${x.mtrl}\u0000${x.field}`, first = chains.get(k);
    chains.set(k, first ? { ...x, before: first.before } : x);
  }
  const restore: T[] = [], already: T[] = [], skipped: (T & { why: string })[] = [];
  for (const x of chains.values()) {
    if (!isUndoable(x.field)) { skipped.push({ ...x, why: NOT_UNDONE_WHY }); continue; }
    const cur = current[x.mtrl];
    const now = x.field === CREATED ? cur?.active : cur?.[x.field];
    if (now === undefined) { skipped.push({ ...x, why: UNREADABLE }); continue; }
    if (x.field === CREATED) { if (same(now, "0")) already.push(x); else restore.push({ ...x, before: "0", after: now }); continue; }
    if (same(now, x.before)) { already.push(x); continue; }
    if (!same(now, x.after)) { skipped.push({ ...x, why: CHANGED_BY_OTHER }); continue; }
    if ((x.field === "webPrice" || x.field === "initialWebPrice") && !(Number(x.before) > 0)) { skipped.push({ ...x, why: NO_PRICE_BEFORE }); continue; }
    restore.push(x);
  }
  return { restore, already, skipped };
}

/**
 * Πόσες γραμμές του πίνακα χαρακτηριστικών του SoftOne μένουν μετά την αναίρεση (το setItemSpecs μόνο ενημερώνει/προσθέτει).
 * Μόνο νέα περιγραφή: η επαναφορά της παλιάς ξαναγράφει τα δικά της, άρα μένουν όσα χαρακτηριστικά δεν είχε (όχι περισσότερα
 * από όσα γράφτηκαν). Νέα ομάδα ή
 * απευθείας γέμισμα του πίνακα: μένουν όλες όσες γράφτηκαν (`specRows`).
 */
export function specRowsLeft(written: readonly string[], specRows: number, fromKeys: string[], toKeys: string[]): number {
  if (!written.includes("longDesc") || written.includes("webGroup")) return specRows;
  const had = new Set(fromKeys.map((k) => k.toLowerCase()));
  return Math.min(specRows, toKeys.filter((k) => !had.has(k.toLowerCase())).length);
}
