import type { Delta } from "./catalog";

/** Κοινή μορφοποίηση αριθμών του dashboard (ίδια σε server και browser). */
export const eur = (n: number, digits = 0) => n.toLocaleString("el-GR", { style: "currency", currency: "EUR", maximumFractionDigits: digits, minimumFractionDigits: digits });
export const num = (n: number) => n.toLocaleString("el-GR");
export const pct = (n: number, digits = 0) => `${n.toLocaleString("el-GR", { maximumFractionDigits: digits, minimumFractionDigits: digits })}%`;
export const dec = (n: number, digits = 1) => n.toLocaleString("el-GR", { maximumFractionDigits: digits, minimumFractionDigits: digits });
export const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
/** ώρες → «5 ώρ.» / «1,5 ημ.» */
export const dur = (h: number) => (h < 1 ? `${Math.max(1, Math.round(h * 60))}′` : h < 48 ? `${dec(h, h < 10 ? 1 : 0)} ώρ.` : `${dec(h / 24)} ημ.`);

/**
 * Μεταβολή έναντι προηγούμενης περιόδου. `upIsGood`: true = η άνοδος είναι καλή, false = κακή, null = ουδέτερη
 * (π.χ. μέση παραγγελία). `points`: διαφορά σε ποσοστιαίες μονάδες (για ποσοστά) αντί για % μεταβολή.
 */
export function delta(cur: number, prev: number, upIsGood: boolean | null = true, points = false): Delta | undefined {
  if (!prev && !cur) return undefined;
  if (points) {
    const d = Math.round(cur - prev);
    const dir = d > 0 ? "up" : d < 0 ? "down" : "flat";
    return { text: `${d > 0 ? "+" : ""}${d} μον.`, dir, good: upIsGood === null || dir === "flat" ? null : (dir === "up") === upIsGood };
  }
  if (!prev) return { text: "νέο", dir: "up", good: upIsGood };
  const p = Math.round(((cur - prev) / prev) * 100);
  const dir = p > 0 ? "up" : p < 0 ? "down" : "flat";
  // πολύ μικρή βάση σύγκρισης: «×12» διαβάζεται, το «+1.100%» όχι
  return { text: p >= 300 ? `×${Math.round(cur / prev)}` : `${p > 0 ? "+" : ""}${p}%`, dir, good: upIsGood === null || dir === "flat" ? null : (dir === "up") === upIsGood };
}
