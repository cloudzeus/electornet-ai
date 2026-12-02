import { labelNorm } from "./label-match";

export interface CatNode { id: string; path: string[] /* ρίζα → φύλλο */; groupS1Id: number | null }
export interface Sibling { brand: string; model: string; categoryId: string }
export type CatHow = "memory" | "path" | "sibling" | "keywords";
export interface CatPick { categoryId: string; how: CatHow; sure: boolean; why: string }
export interface CatContext { nodes: CatNode[]; memory: Record<string, string | null>; siblings: Sibling[] }

/**
 * «A > B > C», «A/B/C», «A | B», «A » B», «A › B», «A\B» → ["A","B","C"]. Αριθμός κολλητά μετά από ≥ 5 πεζά γράμματα φεύγει
 * («Wearables1» → «Wearables»)· «PS5», «Xbox360», «MP3» μένουν.
 */
export function splitCategoryPath(v: string): string[] {
  return v.split(/[>›»/|\\]/).map((s) => s.trim().replace(/(?<=\p{Ll}{5})\d{1,2}$/u, "").trim()).filter(Boolean);
}

/** Κλειδί μνήμης: ίδιο για «A > B» και «A/B» (labelNorm ανά κομμάτι). */
export const categoryMemoryKey = (v: string): string => splitCategoryPath(v).map(labelNorm).join(" > ");

const wordsOf = (s: string) => labelNorm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const commonPrefix = (a: string, b: string) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i; };
/** Ίδια λέξη, ή (και οι δύο ≥ 5 γράμματα) κοινό πρόθεμα ≥ 5 — «πλυντηριο» = «πλυντηρια». */
const wordEq = (a: string, b: string) => a === b || (a.length >= 5 && b.length >= 5 && commonPrefix(a, b) >= 5);
/** Ίδιες λέξεις· με `cut` η ΤΕΛΕΥΤΑΙΑ λέξη του αρχείου (`b`) μπορεί να είναι κομμένη («Περιφερι», «Ηχ…»): αρκεί να είναι πρόθεμα ≥ 3 γραμμάτων. */
const sameWords = (a: string[], b: string[], cut = false) => a.length === b.length && a.every((w, i) => wordEq(w, b[i]) || (cut && i === b.length - 1 && b[i].length >= 3 && w.startsWith(b[i])));
const leafOf = (n: CatNode) => n.path[n.path.length - 1] ?? "";

const fromPath = (value: string, nodes: CatNode[]): CatPick | null => {
  const segs = splitCategoryPath(value);
  const leaf = wordsOf(segs[segs.length - 1] ?? "");
  if (!leaf.length) return null;
  // ακριβή πρώτα· το πρόθεμα κομμένης λέξης μόνο όταν δεν υπάρχει ακριβές («CPU» δεν πάει στο «CPUs»)
  const exact = nodes.filter((n) => sameWords(wordsOf(leafOf(n)), leaf));
  const cands = exact.length ? exact : nodes.filter((n) => sameWords(wordsOf(leafOf(n)), leaf, true));
  if (!cands.length) return null;
  const parents = segs.slice(0, -1).map(wordsOf);
  const score = (n: CatNode) => parents.filter((p) => n.path.slice(0, -1).some((a) => sameWords(wordsOf(a), p, true))).length;
  const scored = cands.map((n) => ({ n, s: score(n) })).sort((a, b) => b.s - a.s);
  if (scored.length > 1 && scored[0].s === scored[1].s) return null; // ισοβαθμία: δεν μαντεύουμε
  const n = scored[0].n;
  return { categoryId: n.id, how: "path", sure: cands.length === 1, why: `Η διαδρομή «${segs.join(" › ")}» ταιριάζει με την κατηγορία «${n.path.join(" › ")}».` };
};

/** Μοντέλο χωρίς κενά/«-»/«/», κεφαλαία, κάθε ψηφίο → «#»: WW90T554DAW και WW80T554DAW έχουν το ίδιο σχήμα. */
const maskModel = (m: string) => m.toUpperCase().replace(/[\s\-/]/g, "").replace(/\d/g, "#");

const fromSibling = (brand: string, model: string, siblings: Sibling[], nodes: CatNode[]): CatPick | null => {
  const b = labelNorm(brand), m = maskModel(model);
  if (!b || !m) return null;
  let best = 0, hits: Sibling[] = [];
  for (const s of siblings) {
    if (labelNorm(s.brand) !== b) continue;
    const sm = maskModel(s.model), n = commonPrefix(m, sm);
    if (n < 4 || n < best || !/\p{L}/u.test(m.slice(0, n))) continue; // κωδικός μόνο από ψηφία δεν δείχνει συγγένεια
    if (n > best) { best = n; hits = []; }
    hits.push(s);
  }
  if (!hits.length || new Set(hits.map((h) => h.categoryId)).size > 1) return null;
  const node = nodes.find((x) => x.id === hits[0].categoryId);
  return { categoryId: hits[0].categoryId, how: "sibling", sure: best >= 6, why: `Ίδια μάρκα και μοντέλο σαν το ${hits[0].model}${node ? ` → «${node.path.join(" › ")}»` : ""}.` };
};

const fromKeywords = (name: string, nodes: CatNode[]): CatPick | null => {
  const pw = wordsOf(name);
  let best: { n: CatNode; w: number; c: number } | null = null;
  const key = (p: string[]) => p.join("\u0001");
  const parents = new Set(nodes.map((n) => key(n.path.slice(0, -1))));
  for (const n of nodes) {
    if (parents.has(key(n.path))) continue; // μόνο φύλλα
    const nw = wordsOf(leafOf(n));
    if (!nw.length || nw.length > pw.length) continue;
    const found = pw.some((_, i) => i + nw.length <= pw.length && sameWords(pw.slice(i, i + nw.length), nw));
    const c = nw.join(" ").length;
    if (found && (!best || nw.length > best.w || (nw.length === best.w && c > best.c))) best = { n, w: nw.length, c };
  }
  return best ? { categoryId: best.n.id, how: "keywords", sure: false, why: `Το όνομα περιέχει «${leafOf(best.n)}».` } : null;
};

/** Καταρράκτης: μνήμη → διαδρομή → αδελφό μοντέλο → λέξεις του ονόματος. null = ό,τι μένει πάει στο AI. */
export function matchCategory(input: { value?: string; name: string; brand?: string; model?: string }, ctx: CatContext): CatPick | null {
  const value = input.value?.trim();
  if (value) {
    const key = categoryMemoryKey(value);
    if (Object.hasOwn(ctx.memory, key)) {
      const id = ctx.memory[key];
      if (id === null) return null; // ο χρήστης την άφησε ρητά χωρίς κατηγορία
      if (ctx.nodes.some((n) => n.id === id)) return { categoryId: id, how: "memory", sure: true, why: `Την έχεις ξαναδιαλέξει για «${value}».` };
    }
    const p = fromPath(value, ctx.nodes);
    if (p) return p;
  }
  if (input.brand && input.model) {
    const s = fromSibling(input.brand, input.model, ctx.siblings, ctx.nodes);
    if (s) return s;
  }
  return input.name ? fromKeywords(input.name, ctx.nodes) : null;
}

/**
 * Τιμή στήλης → κατηγορία που θα θυμηθούμε: μόνο όταν ΟΛΕΣ οι γραμμές της ίδιας τιμής που διάλεξε ο χρήστης συμφωνούν.
 * Αν διάλεξε άλλη κατηγορία για την ίδια τιμή σε άλλη γραμμή (π.χ. «Οικιακές»), δεν γίνεται καθολικός κανόνας.
 */
export function agreedCategories(picks: { value?: string; categoryId: string }[]): Record<string, string> {
  const seen = new Map<string, string | null>();
  for (const p of picks) {
    const v = p.value?.trim();
    if (!v) continue;
    seen.set(v, seen.has(v) && seen.get(v) !== p.categoryId ? null : p.categoryId);
  }
  return Object.fromEntries([...seen].filter((e): e is [string, string] => e[1] !== null));
}
