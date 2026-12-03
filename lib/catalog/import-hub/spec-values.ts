import "server-only";
import { db } from "@/lib/db";
import { labelNorm, type Existing } from "@/lib/data-import";

/** Οι δικές μας τιμές ενός χαρακτηριστικού: έως 40 συχνότερες + πόσες διαφορετικές έχει συνολικά. */
export type SpecValues = { values: Existing; distinct: number };
const TOP = 40;

function tally(rows: { key: string; value: string; _count: { _all: number } }[]): Record<string, SpecValues> {
  const by = new Map<string, Existing>();
  for (const r of rows) { const v = r.value.trim(); if (v) by.set(r.key, [...(by.get(r.key) ?? []), { value: v, count: r._count._all }]); }
  return Object.fromEntries([...by].map(([k, vs]) => [k, { values: vs.sort((a, b) => b.count - a.count).slice(0, TOP), distinct: vs.length }]));
}

/**
 * Όνομα χαρακτηριστικού (κλειδί `labelNorm`) → οι τιμές που γράφουν ήδη ΟΛΑ τα προϊόντα μας με αυτό το κλειδί, σε όλες τις ομάδες
 * («Λευκό» της Κουζίνας μετρά και για τα Smartwatches). Ένα groupBy για όλα τα ονόματα. Μόνο ανάγνωση. Για τεκμήριο αντιστοίχισης
 * και για ενιαίες τιμές στις νέες εγγραφές.
 */
// shortcut: έως 5.000 ονόματα σε ένα ερώτημα (μια ομάδα έχει ~10–100· ένα φύλλο δεκάδες ομάδες)· πάνω από αυτό τα επιπλέον μένουν χωρίς
// δικές μας τιμές (καμία ενιαία μορφή, καμία ερώτηση νέας τιμής) και γράφεται προειδοποίηση — αν συμβεί, σπάσε το ερώτημα σε κομμάτια
// shortcut: ταιριάζει ακριβή ορθογραφία του ονόματος στο Spec.key (το SoftOne γράφει το ίδιο όνομα)· αν βρεθούν παραλλαγές κλειδιού, ψάξε με labelNorm στη βάση
export async function specValuesByKey(names: string[]): Promise<Record<string, SpecValues>> {
  const all = [...new Set(names)], ks = all.slice(0, 5000);
  if (all.length > ks.length) console.warn(`[spec-values] ${all.length} ονόματα χαρακτηριστικών· χωρίς δικές μας τιμές τα τελευταία ${all.length - ks.length}`);
  if (!ks.length) return {};
  const rows = await db.spec.groupBy({ by: ["key", "value"], where: { key: { in: ks } }, _count: { _all: true } });
  // παραλλαγές του ίδιου κλειδιού («Χρώμα» / «ΧΡΩΜΑ») ενώνονται, ίδια τιμή αθροίζεται
  const merged = new Map<string, { key: string; value: string; _count: { _all: number } }>();
  for (const r of rows) {
    const k = labelNorm(r.key), id = `${k}\u0001${r.value.trim()}`, x = merged.get(id);
    if (x) x._count._all += r._count._all; else merged.set(id, { key: k, value: r.value, _count: { _all: r._count._all } });
  }
  return tally([...merged.values()]);
}

/** «Μόνο στο site»: οι τιμές που έχουν ήδη τα κλειδιά αυτά σε όλα τα προϊόντα (έως 500 κλειδιά· ετικέτες προμηθευτή, λίγες γραμμές). Μόνο ανάγνωση. */
export async function siteSpecValues(keys: string[]): Promise<Record<string, SpecValues>> {
  const ks = [...new Set(keys)].slice(0, 500);
  if (!ks.length) return {};
  const rows = await db.spec.groupBy({ by: ["key", "value"], where: { key: { in: ks } }, _count: { _all: true } });
  return tally(rows);
}
