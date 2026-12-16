/** «Είναι η ίδια λήψη;» πάνω σε έτοιμα αποτυπώματα (dHash του image-hash.ts). Καθαρές συναρτήσεις, χωρίς sharp. */
const POP = Array.from({ length: 16 }, (_, i) => i.toString(2).split("1").length - 1);
/** Πόσα bit διαφέρουν (0–256). */
export function hamming(a: string, b: string): number {
  if (a.length !== b.length) return 256;
  let d = 0;
  for (let i = 0; i < a.length; i++) d += POP[parseInt(a[i], 16) ^ parseInt(b[i], 16)];
  return d;
}

/**
 * Η ίδια φωτογραφία σε περισσότερα μεγέθη (το παλιό site είχε συχνά το ίδιο πλάνο ως -001 στα 600px και
 * ως -002 στα 800px): κρατάμε τη **μεγαλύτερη**, στη θέση της πρώτης εμφάνισης. Κατώφλια από μέτρηση σε
 * 4.402 αρχεία — απόσταση αποτυπώματος ≤ 6 (στα 256 bit) είναι πάντα η ίδια λήψη· 7–12 είναι η ίδια λήψη
 * μόνο όταν διαφέρουν οι διαστάσεις (άλλο μέγεθος / κόψιμο), αλλιώς είναι δύο παρόμοια αλλά διαφορετικά πλάνα.
 */
export const SAME_SHOT = 6, SAME_SHOT_RESIZED = 12;
interface Hashed { sourceFile: string; seq: number; phash: string | null; width: number | null; height: number | null; srcBytes: number }
export function dedupeShots<T extends Hashed>(list: T[]): { keep: T[]; dropped: Map<string, string> } {
  const sorted = list.slice().sort((a, b) => a.seq - b.seq || a.sourceFile.localeCompare(b.sourceFile));
  const clusters: T[][] = [];
  for (const f of sorted) {
    const c = f.phash ? clusters.find((cl) => cl.some((o) => { if (!o.phash) return false; const d = hamming(f.phash!, o.phash); return d <= SAME_SHOT || (d <= SAME_SHOT_RESIZED && (f.width !== o.width || f.height !== o.height)); })) : undefined;
    if (c) c.push(f); else clusters.push([f]);
  }
  const area = (x: T) => (x.width ?? 0) * (x.height ?? 0);
  const keep: T[] = [], dropped = new Map<string, string>();
  for (const cl of clusters) {
    const best = cl.slice().sort((a, b) => area(b) - area(a) || b.srcBytes - a.srcBytes || a.seq - b.seq)[0];
    keep.push(best); // τα clusters είναι ήδη στη σειρά της πρώτης εμφάνισης
    for (const o of cl) if (o !== best) dropped.set(o.sourceFile, best.sourceFile);
  }
  return { keep, dropped };
}
