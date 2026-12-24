/**
 * Μαζική αντιστοίχιση κατηγοριών ενός feed: καθαρή λογική, χωρίς βάση και χωρίς AI, για να ελέγχεται.
 *
 * Η μονάδα απόφασης είναι η **κατηγορία του προμηθευτή**, όχι το προϊόν: μία επιλογή καλύπτει όλα τα προϊόντα της
 * και ισχύει και στα επόμενα τρεξίματα (σώζεται στον `categoryMap` του feed). Έτσι 1.012 μπλοκαρισμένα προϊόντα
 * γίνονται ~80 αποφάσεις, και το AI ρωτιέται μία φορά ανά κατηγορία αντί για μία ανά προϊόν.
 */

/** Μια γραμμή που κόλλησε, με την τιμή κατηγορίας του προμηθευτή και το όνομα του προϊόντος. */
export type StuckRow = { id: string; sku: string; value: string; name: string };
/** Όλες οι μπλοκαρισμένες γραμμές μιας κατηγορίας προμηθευτή. */
export type CatGroup = { value: string; /** η διαδρομή σε σκέλη, για την εμφάνιση */ trail: string[]; rows: number; /** έως 3 ονόματα προϊόντων, ως τεκμήριο */ names: string[]; ids: string[] };

const SPLIT = /\s*(?:>|›)\s*/;
const SAMPLES = 3;

/**
 * Ομαδοποίηση ανά τιμή κατηγορίας, πολυπληθέστερη πρώτη. Γραμμές χωρίς τιμή κατηγορίας δεν μπαίνουν σε ομάδα —
 * δεν διορθώνονται ανά κατηγορία, θέλουν άνοιγμα του προϊόντος — και επιστρέφονται ως πλήθος για να φανούν.
 */
export function groupStuck(rows: StuckRow[], samples = SAMPLES): { groups: CatGroup[]; noValue: number } {
  const by = new Map<string, CatGroup>();
  let noValue = 0;
  for (const r of rows) {
    const value = (r.value ?? "").trim();
    if (!value) { noValue++; continue; }
    const g = by.get(value) ?? { value, trail: value.split(SPLIT).filter(Boolean), rows: 0, names: [], ids: [] };
    g.rows++;
    g.ids.push(r.id);
    const name = (r.name ?? "").trim();
    if (name && g.names.length < samples && !g.names.includes(name)) g.names.push(name);
    by.set(value, g);
  }
  return { groups: [...by.values()].sort((a, b) => b.rows - a.rows || a.value.localeCompare(b.value, "el")), noValue };
}

/**
 * Ποιες ομάδες πάνε στο AI και με τι ερώτηση — μία ανά κατηγορία. Εκτός μένουν όσες έχουν ήδη απόφαση (και το ρητό
 * «χωρίς κατηγορία») και όσες δεν έχουν κανένα όνομα προϊόντος: χωρίς όνομα το AI δεν έχει πάνω σε τι να απαντήσει.
 */
export function aiAsks(groups: CatGroup[], picked: Record<string, string | null | undefined>): { key: string; name: string; extra: string }[] {
  return groups
    .filter((g) => !(g.value in picked) && g.names.length > 0)
    .map((g) => ({
      key: g.value,
      name: g.names[0],
      extra: [`Κατηγορία προμηθευτή: ${g.value}`, g.names.length > 1 ? `Άλλα είδη της: ${g.names.slice(1).join(" · ")}` : ""].filter(Boolean).join(" · "),
    }));
}

/**
 * Οι επιλογές που θα σωθούν: μόνο τιμές που όντως μπλοκάρουν τώρα και μόνο δικές μας κατηγορίες με ομάδα
 * χαρακτηριστικών (`allowed`). Ό,τι απορρίπτεται επιστρέφεται για να το πει η οθόνη αντί να χαθεί σιωπηλά.
 */
export function cleanPicks(picks: Record<string, string>, groups: CatGroup[], allowed: Set<string>): { picks: Record<string, string>; dropped: string[] } {
  const known = new Set(groups.map((g) => g.value));
  const out: Record<string, string> = {}, dropped: string[] = [];
  for (const [value, id] of Object.entries(picks)) {
    if (known.has(value) && allowed.has(id)) out[value] = id;
    else dropped.push(value);
  }
  return { picks: out, dropped };
}
