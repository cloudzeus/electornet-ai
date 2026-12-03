/**
 * Συγχώνευση χαρακτηριστικών από πολλές πηγές (αρχείο, EPREL, Icecat) πάνω στις τρέχουσες τιμές του είδους. Τα κλειδιά
 * είναι ήδη τα δικά μας ονόματα χαρακτηριστικών. Προτεραιότητα: τρέχουσα μη κενή τιμή > αρχείο > EPREL > Icecat, όποια κι αν
 * είναι η σειρά των επιπέδων. Στην ενεργειακή κλάση, αρχείο ≠ EPREL γίνεται `conflicts` (κρατιέται του αρχείου).
 */
export type Source = "file" | "icecat" | "eprel";
export interface SourcedSpecs { source: Source; specs: Record<string, string> }

const RANK: Record<Source, number> = { file: 0, eprel: 1, icecat: 2 };
const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/k/g, "κ");

/** Το χαρακτηριστικό της ενεργειακής κλάσης — ίδιος κανόνας με το `energyFromSpecs` (lib/softone/describe.ts). */
export const isEnergyKey = (label: string) => { const k = plain(label); return /ενεργειακ/.test(k) && /(κλαση|ταξη|κατηγορια|σημανση)/.test(k); };
/**
 * Το ΚΥΡΙΟ χαρακτηριστικό ενεργειακής κλάσης μιας ομάδας — εκεί μπαίνει η κλάση του EPREL. Όσα έχουν προσδιορισμό
 * («… SDR», «… HDR», «… στεγνώματος», «… ψύξης») παραλείπονται: η κλάση του EPREL είναι μία και δεν ξέρουμε σε ποιο αντιστοιχεί.
 */
export function primaryEnergyKey(labels: string[]): string | null {
  const bare = (l: string) => !plain(l).replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter(Boolean)
    .some((w) => !/^(ενεργειακ\p{L}*|κλαση|ταξη|κατηγορια|σημανση|αποδοσ\p{L}*|τησ|της)$/u.test(w));
  return labels.find((l) => isEnergyKey(l) && bare(l)) ?? null;
}
// «Α» ελληνικό = «A» λατινικό, πεζά/κενά δεν μετρούν
const classNorm = (v: string) => v.toUpperCase().replace(/[ΑΒΕ]/g, (c) => ({ Α: "A", Β: "B", Ε: "E" })[c]!).replace(/\s+/g, "");

export function mergeSources(current: Record<string, string>, layers: SourcedSpecs[]): { specs: Record<string, string>; from: Record<string, Source>; conflicts: { spec: string; file: string; eprel: string }[] } {
  const specs: Record<string, string> = {}, from: Record<string, Source> = {};
  for (const [k, v] of Object.entries(current)) if (v?.trim()) specs[k] = v;
  const sorted = [...layers].sort((a, b) => RANK[a.source] - RANK[b.source]);
  for (const l of sorted) for (const [k, v] of Object.entries(l.specs)) if (v?.trim() && !(k in specs)) { specs[k] = v.trim(); from[k] = l.source; }
  const conflicts: { spec: string; file: string; eprel: string }[] = [];
  const val = (s: Source, k: string) => layers.find((l) => l.source === s && l.specs[k]?.trim())?.specs[k].trim();
  for (const [k, s] of Object.entries(from)) {
    if (s !== "file" || !isEnergyKey(k)) continue;
    const e = val("eprel", k);
    if (e && classNorm(e) !== classNorm(specs[k])) conflicts.push({ spec: k, file: specs[k], eprel: e });
  }
  return { specs, from, conflicts };
}
