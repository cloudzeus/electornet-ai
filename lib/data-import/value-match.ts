// Τιμή αρχείου → επιλογή που έχουμε ήδη (π.χ. «Α+++» ελληνικό Α → «A+++», «9kg» → «9 kg»). Καθαρή TS.
import { fold } from "./fold";

const HOMO: Record<string, string> = { α: "a", β: "b", ε: "e", κ: "k", μ: "m", ν: "n", ο: "o", ρ: "p", τ: "t", χ: "x" };

/** fold + ελληνικά/λατινικά ομόγλυφα + «9kg»→«9 kg» + «9,50»→«9.5» + κενά. */
export const valueNorm = (s: string): string =>
  fold(s)
    .replace(/[αβεκμνορτχ]/g, (c) => HOMO[c])
    .replace(/(?<!\d)(?!0\.)(\d+)\.(\d{3})(?![\d.])/g, "$1$2") // τελεία + ακριβώς 3 ψηφία = χιλιάδες («1.200 rpm»), όχι με ακέραιο «0» («0.500 kg»)· το κόμμα μένει πάντα υποδιαστολή
    .replace(/(\d+)[.,](\d+)/g, (_, i: string, f: string) => { const t = f.replace(/0+$/, ""); return t ? `${i}.${t}` : i; })
    .replace(/(\d)(\p{L})/gu, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();

const HOMO_UP: Record<string, string> = { Α: "A", Β: "B", Ε: "E", Κ: "K", Μ: "M", Ν: "N", Ο: "O", Ρ: "P", Τ: "T", Χ: "X" };
/** Γράμματα κολλημένα σε αριθμό («9kg», «5 mW»), με διατήρηση πεζών/κεφαλαίων — mW ≠ MW, Mb ≠ MB. */
const unitCase = (s: string) =>
  [...s.replace(/[ΑΒΕΚΜΝΟΡΤΧ]/g, (c) => HOMO_UP[c]).replace(/[αβεκμνορτχ]/g, (c) => HOMO[c]).matchAll(/\d\s?(\p{L}+)/gu)].map((m) => m[1]).join("|");

export type ValueHow = "exact" | "memory" | "normalized" | "none";

/** `memory`: valueNorm → επιλογή. Η μνήμη μετρά μόνο αν η επιλογή υπάρχει ακόμη· η κανονικοποιημένη ισότητα μόνο με ΜΙΑ επιλογή. */
export function matchValue(value: string, options: string[], memory: Record<string, string>): { option: string | null; how: ValueHow } {
  const v = value.trim();
  const ex = options.find((o) => o.trim() === v);
  if (ex !== undefined) return { option: ex, how: "exact" };
  const n = valueNorm(v);
  const mem = Object.hasOwn(memory, n) ? memory[n] : undefined;
  if (mem !== undefined && options.includes(mem)) return { option: mem, how: "memory" };
  const hits = options.filter((o) => valueNorm(o) === n && unitCase(o) === unitCase(v));
  return hits.length === 1 ? { option: hits[0], how: "normalized" } : { option: null, how: "none" };
}
