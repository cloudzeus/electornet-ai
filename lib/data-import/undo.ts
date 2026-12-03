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
    if (x.field === "webPrice" && !(Number(x.before) > 0)) { skipped.push({ ...x, why: NO_PRICE_BEFORE }); continue; }
    restore.push(x);
  }
  return { restore, already, skipped };
}

/**
 * Σύνοψη μιας εκτέλεσης για το ιστορικό. Ανά είδος: νέο (έχει `created`), απενεργοποιήθηκε (μόνο «ανενεργό» ή «κρυφό στο
 * site»), αλλιώς ενημερώθηκε. Είδη μόνο με ό,τι δεν αναιρείται (π.χ. φωτογραφίες) δεν μετρούν στα είδη. `left`: ό,τι δεν
 * έχει αναιρεθεί ακόμη, για τον διάλογο — πεδία (χωρίς τα νέα είδη) σε πόσα είδη, και πόσα νέα είδη θα απενεργοποιηθούν.
 */
export function runCounts(rows: { mtrl: number; field: string; after: string | null; undone: boolean }[]) {
  const notUndone: Record<NotUndoable, number> = { media: 0, siteSpecs: 0, specTable: 0 };
  const byItem = new Map<number, typeof rows>();
  let fields = 0, undone = 0;
  // ίδιο πεδίο πολλές φορές στην εκτέλεση = ένα πεδίο (τελευταίο «μετά», αναιρεμένο όταν αναιρέθηκαν όλες οι γραμμές του)
  const one = new Map<string, (typeof rows)[number]>();
  for (const r of rows) {
    const k = `${r.mtrl}\u0000${r.field}`, p = isUndoable(r.field) ? one.get(k) : undefined;
    one.set(isUndoable(r.field) ? k : `${k}\u0000${one.size}`, p ? { ...r, undone: p.undone && r.undone } : r);
  }
  for (const r of one.values()) {
    if (!isUndoable(r.field)) { notUndone[r.field as NotUndoable] += Number(r.after) || 0; continue; }
    fields++; if (r.undone) undone++;
    byItem.set(r.mtrl, [...(byItem.get(r.mtrl) ?? []), r]);
  }
  let updated = 0, created = 0, deactivated = 0;
  for (const list of byItem.values()) {
    if (list.some((r) => r.field === CREATED)) created++;
    else if (list.every((r) => (r.field === "active" && r.after === "0") || (r.field === "webExcluded" && r.after === "1"))) deactivated++;
    else updated++;
  }
  const left = { fields: 0, items: 0, created: 0 };
  for (const list of byItem.values()) {
    const open = list.filter((r) => !r.undone);
    if (open.some((r) => r.field === CREATED)) left.created++;
    const rest = open.filter((r) => r.field !== CREATED);
    if (rest.length) { left.items++; left.fields += rest.length; }
  }
  return { items: byItem.size, fields, undone, updated, created, deactivated, notUndone, left };
}
