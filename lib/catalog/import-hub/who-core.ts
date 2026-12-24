import type { Sources } from "@/lib/suppliers/folder-core";

/**
 * **Ποιανού προμηθευτή είναι αυτό το αρχείο, και τι θα πατήσει.** Καθαρές αποφάσεις, χωρίς βάση.
 *
 * Το όνομα του αρχείου λέει τη ΜΑΡΚΑ, όχι τον προμηθευτή: τα «TCL-nea-…» έρχονται από τη GLOBALSAT και τα «IZZY-…»
 * από την ΜΠΕΝΡΟΥΜΠΗ. Άρα η απάντηση βγαίνει από τα ίδια τα προϊόντα (`S1Item.supplierTrdr`), ποτέ από το όνομα.
 */

/** Πόσες γραμμές του αρχείου δείχνουν σε κάθε προμηθευτή. */
export interface SupplierHit { trdr: number; rows: number }

/** Ο προμηθευτής κερδίζει όταν έχει καθαρή πλειοψηφία: μοιρασμένο αρχείο δεν το μαντεύουμε. */
export const SHARE_MIN = 0.6;
/** Κάτω από αυτό, η «πλειοψηφία» είναι σύμπτωση (ένα προϊόν που βρέθηκε κατά λάθος). */
export const MATCH_MIN = 2;

export function pickSupplier(hits: SupplierHit[], matched: number): { trdr: number; rows: number; share: number } | null {
  if (matched < MATCH_MIN) return null;
  const top = [...hits].sort((a, b) => b.rows - a.rows)[0];
  if (!top) return null;
  const share = top.rows / matched;
  return share >= SHARE_MIN ? { trdr: top.trdr, rows: top.rows, share } : null;
}

/** Μια στήλη που θα γραφτεί πάνω σε τιμή που έδωσε άλλο αρχείο. */
export interface Over { header: string; file: string; at: string }

/**
 * Τι κάνει αυτό το αρχείο στη δουλειά που υπάρχει ήδη, **ανά στήλη** — όπως ακριβώς τα κρατά ο φάκελος (`noteSources`):
 * `over` γράφει πάνω σε τιμή άλλου αρχείου, `fresh` γεμίζει στήλη που δεν είχε δώσει κανείς, `kept` είναι όσα έχει ο
 * φάκελος και δεν τα δίνει αυτό το αρχείο — **μένουν, δεν σβήνονται**· αυτό είναι που δεν έλεγε καμία οθόνη.
 */
export function overwriteNotes(headers: string[], sources: Sources | null | undefined, fileName: string): { over: Over[]; fresh: string[]; kept: string[] } {
  const src = sources ?? {};
  const has = new Set(headers.filter(Boolean));
  const over: Over[] = [];
  const fresh: string[] = [];
  for (const h of has) {
    const s = src[h];
    // Νεότερη έκδοση του ίδιου αρχείου δεν «πατάει» τίποτα ξένο: διορθώνει τα δικά της.
    if (s && s.file !== fileName) over.push({ header: h, file: s.file, at: s.at });
    else if (!s) fresh.push(h);
  }
  const kept = Object.keys(src).filter((h) => !has.has(h));
  return { over, fresh, kept };
}
