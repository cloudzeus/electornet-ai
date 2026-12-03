import { fold, prefixDistance } from "./fold";
import { parseSpecCell } from "./spec-cell";
import { labelKey } from "./values";
import { labelSynonym } from "./synonyms";

export interface LabelStat { label: string; count: number; samples: string[] }
/** `kind: "field"`: η ετικέτα γίνεται πεδίο του είδους (εγγύηση, βάρος, διαστάσεις) ή αγνοείται (μάρκα), όχι χαρακτηριστικό. */
export interface TargetDef { key: string; name: string; aliases?: string[]; kind?: "spec" | "field" }

/** `synonym` = στατικό λεξικό (LABEL_SYNONYMS): πρόταση που θέλει «Δέξου», όπως η `similar` */
export type MatchHow = "memory" | "exact" | "alias" | "synonym" | "similar" | "none";
export interface LabelMatch { label: string; key: string | null; how: MatchHow; score: number }

/** Παρένθεση που αλλάζει το ΤΙ μετριέται («με τη βάση», «χωρίς βάση», «net», «μικτό») — όχι μονάδα· μένει στο κλειδί. */
const QUALIFIER = /(^|[^\p{L}])(με|χωρισ|with|without|incl\p{L}*|excl\p{L}*|net|gross|καθαρ\p{L}*|μικτ\p{L}*)([^\p{L}]|$)/u;
/**
 * Κλειδί σύγκρισης ετικέτας: χωρίς τόνους/πεζά, χωρίς κλείσιμο «:» και χωρίς μονάδα/παρένθεση στο τέλος («Βάρος (kg)» = «Βάρος»).
 * Παρένθεση-προσδιορισμός μένει: «Ύψος (με τη βάση)» ≠ «Ύψος (χωρίς βάση)» ≠ «Ύψος».
 */
export const labelNorm = (s: string): string =>
  labelKey(s).replace(/\s*:\s*$/, "").replace(/\s*\(([^)]*)\)\s*$/, (m, inner: string) => (QUALIFIER.test(inner) ? m : "")).replace(/\s*:\s*$/, "").trim();

/** Δίγλωσσα συνώνυμα ετικετών: όποιο μέλος μιας ομάδας ταιριάζει ως συνώνυμο με κάθε άλλο. «Βάρος (gr)» = «Βάρος» ήδη από το labelNorm. */
export const LABEL_ALIASES: string[][] = [
  ["Χρώμα", "Color", "Colour"], ["Εγγύηση", "Warranty", "Διάρκεια Εγγύησης", "Guarantee"], ["Βάρος", "Weight"],
  ["Διαστάσεις", "Dimensions"], ["Ισχύς", "Power"], ["Χωρητικότητα", "Capacity"], ["Τύπος", "Type"],
];
const ALIAS_GROUPS = LABEL_ALIASES.map((g) => g.map((x) => labelNorm(x)));

/** Οι ετικέτες που βρέθηκαν στα κελιά χαρακτηριστικών, με πλήθος και έως `samples` (3) διαφορετικά δείγματα τιμών· συχνότερες πρώτα. */
export function collectLabels(cells: string[], samples = 3): LabelStat[] {
  const m = new Map<string, LabelStat>();
  for (const cell of cells) for (const { label, value } of parseSpecCell(cell).pairs) {
    const l = label.trim();
    if (!l) continue;
    const st = m.get(l) ?? { label: l, count: 0, samples: [] };
    st.count++;
    const v = value.trim();
    if (v && st.samples.length < samples && !st.samples.includes(v)) st.samples.push(v);
    m.set(l, st);
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

const words = (s: string) => new Set(fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean));
function jaccard(a: string, b: string): number {
  const A = words(a), B = words(b);
  let i = 0;
  for (const w of A) if (B.has(w)) i++;
  const u = A.size + B.size - i;
  return u ? i / u : 0;
}

/** Το όνομα «μοιάζει» (μισές κοινές λέξεις: «Ρυθμός ανανέωσης οθόνης» ~ «Ρυθμός Ανανέωσης Εικόνας») — αρκετό μόνο μαζί με τεκμήριο τιμών. */
export const nameNear = (a: string, b: string) => jaccard(labelNorm(a), labelNorm(b)) >= 0.5;

interface Hit { key: string | null; how: MatchHow; score: number }
const RANK: Record<MatchHow, number> = { memory: 5, exact: 4, alias: 3, synonym: 2, similar: 1, none: 0 };

function matchOne(c: string, defs: { def: TargetDef; name: string; aliases: string[] }[], mem: Map<string, string>): Hit {
  const m = mem.get(c);
  if (m !== undefined) return { key: m === "ignore" ? null : m, how: "memory", score: 1 };
  const ex = defs.filter((d) => d.name === c);
  if (ex.length === 1) return { key: ex[0].def.key, how: "exact", score: 1 };
  if (ex.length > 1) return { key: null, how: "none", score: 0 };
  const al = defs.filter((d) => d.aliases.includes(c));
  if (al.length === 1) return { key: al[0].def.key, how: "alias", score: 1 };
  if (al.length > 1) return { key: null, how: "none", score: 0 };
  const sy = defs.filter((d) => labelSynonym(c, d.name));
  if (sy.length === 1) return { key: sy[0].def.key, how: "synonym", score: 1 };
  if (c.length <= 2) return { key: null, how: "none", score: 0 }; // πολύ μικρό για ασφαλή ομοιότητα
  const len = fold(c).length, maxDist = len >= 8 ? 2 : len >= 6 ? 1 : 0; // κοντές ετικέτες: μόνο καθαρό πρόθεμα
  const scored = defs.map((d) => {
    const j = jaccard(c, d.name), dist = prefixDistance(fold(c), fold(d.name));
    return { d, s: Math.max(j >= 0.6 ? j : 0, dist <= maxDist ? 0.9 - 0.1 * dist : 0) };
  }).filter((x) => x.s > 0);
  if (!scored.length) return { key: null, how: "none", score: 0 };
  const top = Math.max(...scored.map((x) => x.s));
  const best = scored.filter((x) => Math.abs(x.s - top) < 1e-9);
  return best.length === 1 ? { key: best[0].d.def.key, how: "similar", score: top } : { key: null, how: "none", score: 0 };
}

/** Αντιστοιχίζει ετικέτες προμηθευτή σε στόχους: μνήμη → ίδιο όνομα → συνώνυμο → ομοιότητα. Αμφίσημο = none. */
export function matchLabels(labels: LabelStat[], defs: TargetDef[], memory: Record<string, string | "ignore">): LabelMatch[] {
  const ds = defs.map((def) => {
    const own = [labelNorm(def.name), ...(def.aliases ?? []).map(labelNorm)];
    const dict = ALIAS_GROUPS.filter((g) => g.some((x) => own.includes(x))).flat();
    return { def, name: own[0], aliases: [...new Set([...own.slice(1), ...dict])].filter((x) => x !== own[0]) };
  });
  const mem = new Map(Object.entries(memory).map(([k, v]) => [labelNorm(k), v]));
  return labels.map(({ label }) => {
    // «Weight / Βάρος»: δοκιμάζεται όλη η ετικέτα και κάθε μισό της
    const cands = [...new Set([labelNorm(label), ...label.split(" / ").map(labelNorm)])].filter(Boolean);
    const hits = cands.map((c) => matchOne(c, ds, mem)).filter((h) => h.how !== "none")
      .sort((a, b) => RANK[b.how] - RANK[a.how] || b.score - a.score);
    const top = hits[0];
    if (!top || hits.some((h) => h !== top && h.how === top.how && Math.abs(h.score - top.score) < 1e-9 && h.key !== top.key))
      return { label, key: null, how: "none" as const, score: 0 };
    return { label, ...top };
  });
}
