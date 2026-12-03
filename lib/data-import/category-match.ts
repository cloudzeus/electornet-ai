import { labelNorm, LABEL_ALIASES } from "./label-match";
import { categorySynonym } from "./synonyms";

export interface CatNode { id: string; path: string[] /* ρίζα → φύλλο */; groupS1Id: number | null }
/** Είδος μας της ίδιας μάρκας· `title` = το όνομά του (για ομοιότητα ονόματος) */
export interface Sibling { brand: string; model: string; categoryId: string; title?: string }
/** `file` = ήδη γνωστά είδη του ίδιου αρχείου, `specs` = αποτύπωμα χαρακτηριστικών, `icecat` / `eprel` = κατηγορία της πηγής, `synonym` = όνομα διαδρομής συνώνυμο (λεξικό) */
export type CatHow = "memory" | "path" | "sibling" | "keywords" | "file" | "specs" | "icecat" | "eprel" | "synonym";
export interface CatPick { categoryId: string; how: CatHow; sure: boolean; why: string }
/** κλειδί (διαδρομή / κατηγορία Icecat / ομάδα EPREL) → δική μας κατηγορία → πόσα είδη μας */
export type Votes = Record<string, Record<string, number>>;
export interface CatContext {
  nodes: CatNode[]; memory: Record<string, string | null>; siblings: Sibling[];
  /** ομάδα χαρακτηριστικών → ετικέτες της (ονόματα χαρακτηριστικών + μνήμη ετικετών) */
  groupLabels?: Record<number, string[]>;
  /** από τα ήδη γνωστά είδη του αρχείου, κλειδί = categoryMemoryKey της διαδρομής */
  fileVotes?: Votes;
  /** πόσες γραμμές του αρχείου έχουν κάθε διαδρομή (ίδιο κλειδί): λίγα γνωστά σε μεγάλη διαδρομή δεν κάνουν βέβαιο τεκμήριο */
  fileRows?: Record<string, number>;
  /** κλειδί = labelNorm της κατηγορίας Icecat */
  icecatVotes?: Votes;
  /** κλειδί = ομάδα EPREL (urlCode) */
  eprelVotes?: Votes;
}
export interface CatInput { value?: string; name: string; brand?: string; model?: string; /** ετικέτες του κελιού χαρακτηριστικών / «Ετικέτα: τιμή» της περιγραφής */ labels?: string[]; icecat?: string; eprel?: string }
export interface CatCandidate { categoryId: string; score: number; evidence: string[]; /** είδη τεκμηρίων (και οι λέξεις του ονόματος) */ kinds: CatHow[]; /** έχει τεκμήριο που αρκεί μόνο του (βέβαιο) */ strong?: boolean }

/**
 * «A > B > C», «A/B/C», «A | B», «A » B», «A › B», «A\B» → ["A","B","C"]. Αριθμός κολλητά μετά από ≥ 5 πεζά γράμματα φεύγει
 * («Wearables1» → «Wearables»)· «PS5», «Xbox360», «MP3» μένουν.
 */
export function splitCategoryPath(v: string): string[] {
  return v.split(/[>›»/|\\]/).map((s) => s.trim().replace(/(?<=\p{Ll}{5})\d{1,2}$/u, "").trim()).filter(Boolean);
}

/** Κλειδί μνήμης: ίδιο για «A > B» και «A/B» (labelNorm ανά κομμάτι). */
export const categoryMemoryKey = (v: string): string => splitCategoryPath(v).map(labelNorm).join(" > ");

/** Ζεύγη (κλειδί, κατηγορία) → Votes· `norm` κανονικοποιεί το κλειδί όπως θα το ψάξει το scoreCategories. Κενά κλειδιά αγνοούνται. */
export function tallyVotes(pairs: { key?: string | null; categoryId: string }[], norm: (k: string) => string = (k) => k): Votes {
  const out: Votes = {};
  for (const p of pairs) {
    const k = p.key?.trim() ? norm(p.key.trim()) : "";
    if (!k) continue;
    const m = (out[k] ??= {});
    m[p.categoryId] = (m[p.categoryId] ?? 0) + 1;
  }
  return out;
}

const wordsOf = (s: string) => labelNorm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const commonPrefix = (a: string, b: string) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i; };
/**
 * Ίδια λέξη ή κλίση της: κοινό πρόθεμα ≥ 5 και διαφορετική μόνο η κατάληξη — η μικρότερη λέξη αφήνει ≤ 2 γράμματα, η μεγαλύτερη ≤ 5
 * («πλυντηριο» = «πλυντηρια», «τηλεοραση» = «τηλεορασεις», «περιφερι…» = «περιφερειακα»). Μόνο κοινή αρχή («smartphones» /
 * «smartwatches», «smarthome») ΔΕΝ είναι ίδια λέξη.
 */
const wordEq = (a: string, b: string) => {
  if (a === b) return true;
  const p = commonPrefix(a, b), [s, l] = a.length <= b.length ? [a, b] : [b, a];
  return p >= 5 && s.length - p <= 2 && l.length - p <= 5;
};
const strictEq = (a: string[], b: string[]) => a.length === b.length && a.every((w, i) => w === b[i]);
/** Ίδιες λέξεις· με `cut` η ΤΕΛΕΥΤΑΙΑ λέξη του αρχείου (`b`) μπορεί να είναι κομμένη («Περιφερι», «Ηχ…»): αρκεί να είναι πρόθεμα ≥ 3 γραμμάτων. */
const sameWords = (a: string[], b: string[], cut = false) => a.length === b.length && a.every((w, i) => wordEq(w, b[i]) || (cut && i === b.length - 1 && b[i].length >= 3 && w.startsWith(b[i])));
const leafOf = (n: CatNode) => n.path[n.path.length - 1] ?? "";

/** Ένα τεκμήριο: ψήφος με βάρος `w` για μία κατηγορία· `strong` = αρκεί μόνο του για «σίγουρο» (αν έχει καθαρό προβάδισμα). */
interface Ev { categoryId: string; how: CatHow; w: number; strong?: boolean; why: string }
// Βάρη: ήδη γνωστά του αρχείου > EPREL > διαδρομή / μοντέλο ≥ 6 > αποτύπωμα, Icecat > όνομα σαν άλλου είδους > λέξεις του ονόματος
const W = { file: 4, eprel: 3.5, path: 3, pathWeak: 2, synonym: 2, model: 3, modelWeak: 1.5, specs: 2.5, icecat: 2.5, name: 2, keywords: 1 };
/** βέβαιη ψήφος από πλήθος: ≥ 3 είδη και ≥ 80% συμφωνία */
const settled = (n: number, total: number) => total >= 3 && n / total >= 0.8;

const fromPath = (value: string, nodes: CatNode[]): Ev[] => {
  const segs = splitCategoryPath(value);
  const leaf = wordsOf(segs[segs.length - 1] ?? "");
  if (!leaf.length) return [];
  // ίδιο όνομα πρώτα, μετά κλίση, μετά πρόθεμα κομμένης λέξης («CPU» δεν πάει στο «CPUs»), τελευταίο το λεξικό συνωνύμων.
  // Βέβαιο ΜΟΝΟ το ίδιο όνομα σε μία κατηγορία· κλίση / κομμένο / συνώνυμο = πρόταση.
  const tiers: [CatNode[], "exact" | "near" | "synonym"][] = [
    [nodes.filter((n) => strictEq(wordsOf(leafOf(n)), leaf)), "exact"],
    [nodes.filter((n) => sameWords(wordsOf(leafOf(n)), leaf)), "near"],
    [nodes.filter((n) => sameWords(wordsOf(leafOf(n)), leaf, true)), "near"],
    [nodes.filter((n) => categorySynonym(leafOf(n), segs[segs.length - 1])), "synonym"],
  ];
  const [cands, tier] = tiers.find(([c]) => c.length) ?? [[], "exact"];
  if (!cands.length) return [];
  const parents = segs.slice(0, -1).map(wordsOf);
  const score = (n: CatNode) => parents.filter((p) => n.path.slice(0, -1).some((a) => sameWords(wordsOf(a), p, true))).length;
  const scored = cands.map((n) => ({ n, s: score(n) })).sort((a, b) => b.s - a.s);
  if (scored.length > 1 && scored[0].s === scored[1].s) return []; // ισοβαθμία: δεν μαντεύουμε
  const n = scored[0].n, strong = tier === "exact" && cands.length === 1;
  if (tier === "synonym") return [{ categoryId: n.id, how: "synonym", w: W.synonym, why: `«${segs[segs.length - 1]}» = «${leafOf(n)}» στο λεξικό συνωνύμων (έλεγξέ το)` }];
  return [{ categoryId: n.id, how: "path", w: strong ? W.path : W.pathWeak, strong, why: tier === "exact" ? `Ίδιο όνομα: η διαδρομή «${segs.join(" › ")}» → «${n.path.join(" › ")}»` : `Η διαδρομή «${segs.join(" › ")}» μοιάζει με την κατηγορία «${n.path.join(" › ")}»` }];
};

/** Μοντέλο χωρίς κενά/«-»/«/», κεφαλαία, κάθε ψηφίο → «#»: WW90T554DAW και WW80T554DAW έχουν το ίδιο σχήμα. */
const maskModel = (m: string) => m.toUpperCase().replace(/[\s\-/]/g, "").replace(/\d/g, "#");

const COLORS = new Set(["black", "white", "silver", "grey", "gray", "blue", "red", "green", "gold", "pink", "purple", "yellow", "orange", "brown", "beige", "μαυρο", "λευκο", "ασπρο", "ασημι", "γκρι", "μπλε", "κοκκινο", "πρασινο", "χρυσο", "ροζ", "μωβ", "κιτρινο", "πορτοκαλι", "καφε", "μπεζ"]);
const ROMAN = /^(i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii)$/;
/** Οι λέξεις που χαρακτηρίζουν ένα όνομα: χωρίς μάρκα, χρώμα, αριθμούς/κωδικούς και λατινικούς αριθμούς («Major V Black» → major). */
const nameWords = (s: string, brand: string) => { const b = new Set(wordsOf(brand)); return [...new Set(wordsOf(s))].filter((w) => w.length >= 2 && !/\d/.test(w) && !ROMAN.test(w) && !b.has(w) && !COLORS.has(w)); };
/** Τα αδελφά ανά μάρκα (labelNorm), με μάσκα μοντέλου και λέξεις ονόματος έτοιμες — μία φορά ανά context, όχι ανά γραμμή. */
interface PrepSib { s: Sibling; mask: string; words: string[] }
const preppedSibs = new WeakMap<Sibling[], Map<string, PrepSib[]>>();
const sibsOf = (siblings: Sibling[], brand: string): PrepSib[] => {
  let by = preppedSibs.get(siblings);
  if (!by) {
    by = new Map();
    for (const s of siblings) {
      const b = labelNorm(s.brand);
      if (!b) continue;
      const l = by.get(b) ?? [];
      l.push({ s, mask: maskModel(s.model), words: s.title ? nameWords(s.title, s.brand) : [] });
      by.set(b, l);
    }
    preppedSibs.set(siblings, by);
  }
  return by.get(labelNorm(brand)) ?? [];
};

const fromSibling = (brand: string, model: string, siblings: Sibling[], nodes: CatNode[]): Ev[] => {
  const m = maskModel(model);
  if (!labelNorm(brand) || !m) return [];
  let best = 0, hits: Sibling[] = [];
  for (const { s, mask: sm } of sibsOf(siblings, brand)) {
    const n = commonPrefix(m, sm);
    if (n < 4 || n < best || !/\p{L}/u.test(m.slice(0, n))) continue; // κωδικός μόνο από ψηφία δεν δείχνει συγγένεια
    if (n > best) { best = n; hits = []; }
    hits.push(s);
  }
  if (!hits.length || new Set(hits.map((h) => h.categoryId)).size > 1) return [];
  const node = nodes.find((x) => x.id === hits[0].categoryId);
  return [{ categoryId: hits[0].categoryId, how: "sibling", w: best >= 6 ? W.model : W.modelWeak, strong: best >= 6, why: `Ίδια μάρκα και μοντέλο σαν το ${hits[0].model}${node ? ` → «${node.path.join(" › ")}»` : ""}` }];
};


/** Άλλα είδη μας της ίδιας μάρκας με όνομα που μοιάζει: ψήφος ανάλογη του μέρους των λέξεων του νέου που βρίσκονται στο δικό τους. */
const fromSiblingName = (name: string, brand: string, siblings: Sibling[]): Ev[] => {
  const a = nameWords(name, brand);
  if (!labelNorm(brand) || !a.length) return [];
  const best = new Map<string, { sim: number; title: string }>();
  for (const { s, words: t } of sibsOf(siblings, brand)) {
    if (!s.title) continue;
    const sim = a.filter((w) => t.some((x) => wordEq(w, x))).length / a.length;
    if (sim >= 0.5 && sim > (best.get(s.categoryId)?.sim ?? 0)) best.set(s.categoryId, { sim, title: s.title });
  }
  return [...best].map(([categoryId, x]) => ({ categoryId, how: "sibling" as const, w: W.name * x.sim, why: `Μοιάζει με το ${x.title}` }));
};

const fromKeywords = (name: string, nodes: CatNode[]): Ev[] => {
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
  return best ? [{ categoryId: best.n.id, how: "keywords", w: W.keywords, why: `Το όνομα περιέχει «${leafOf(best.n)}»` }] : [];
};

/**
 * Γενική διαδρομή («Κινητή Τηλεφωνία», 2.694 γραμμές) με 3 γνωστά δεν δείχνει τι είναι οι άλλες: χρειάζονται ≥ 10% γνωστά —
 * αλλιώς ούτε πρόταση (η πρόταση παρακάμπτει το AI και θα έστελνε χιλιάδες διαφορετικά είδη στην ίδια κατηγορία).
 */
const coveredBy = (total: number, rows?: number) => rows === undefined || total >= 0.1 * rows;
/** Η κατηγορία με βέβαιη ψήφο αρχείου για μια διαδρομή (≥ 3, ≥ 80%, ≥ 10% γνωστά), αλλιώς null. */
const settledFile = (votes: Record<string, number> | undefined, rows?: number): string | null => {
  if (!votes) return null;
  const total = Object.values(votes).reduce((a, b) => a + b, 0);
  if (!coveredBy(total, rows)) return null;
  const top = Object.entries(votes).find(([, n]) => settled(n, total));
  return top ? top[0] : null;
};

/**
 * Ποιες διαδρομές γίνονται μνήμη μετά την εκτέλεση: μόνο όσες έχουν βέβαιη ψήφο αρχείου ΚΑΙ όλες οι γραμμές της διαδρομής που
 * εκτελέστηκαν (με οποιοδήποτε τεκμήριο, ή χωρίς κατηγορία = null) είναι στην ίδια κατηγορία. Τιμή → κατηγορία.
 */
export function learnablePaths(ctx: Pick<CatContext, "fileVotes" | "fileRows">, applied: { value?: string; categoryId: string | null }[]): Record<string, string> {
  const by = new Map<string, { value: string; cats: Set<string | null> }>();
  for (const a of applied) {
    const v = a.value?.trim();
    if (!v) continue;
    const k = categoryMemoryKey(v), x = by.get(k) ?? { value: v, cats: new Set() };
    x.cats.add(a.categoryId);
    by.set(k, x);
  }
  const out: Record<string, string> = {};
  for (const [k, { value, cats }] of by) {
    const c = settledFile(ctx.fileVotes?.[k], ctx.fileRows?.[k]);
    if (c && cats.size === 1 && cats.has(c)) out[value] = c;
  }
  return out;
}

/** Ψήφοι από πλήθος (αρχείο / Icecat / EPREL): κάθε κατηγορία με βάρος ανάλογο του μεριδίου της· βέβαιη η πρώτη με ≥ 3 και ≥ 80%. */
const fromVotes = (votes: Record<string, number> | undefined, how: "file" | "icecat" | "eprel", why: (n: number, total: number, cat: string) => string, leaf: (id: string) => string, /** πόσες γραμμές έχουν το κλειδί (μόνο αρχείο) */ rows?: number): Ev[] => {
  if (!votes) return [];
  const total = Object.values(votes).reduce((a, b) => a + b, 0);
  if (!coveredBy(total, rows)) return [];
  return Object.entries(votes).map(([categoryId, n]) => {
    const strong = how !== "icecat" && settled(n, total); // Icecat: ψήφος, ποτέ μόνη της βέβαιη
    return { categoryId, how, w: strong ? W[how] : (how === "icecat" ? W.icecat : 2) * (n / total), strong, why: why(n, total, leaf(categoryId)) };
  });
};

/**
 * Κατηγορία Icecat: πίνακας «κατηγορία Icecat → δική μας» που μάθαμε (γνωστά είδη της ίδιας εκτέλεσης)· αλλιώς μνήμη για αυτή την
 * τιμή· αλλιώς ασθενές ταίριασμα με τα ονόματα των κατηγοριών μας.
 */
const fromIcecat = (cat: string, ctx: CatContext, leaf: (id: string) => string): Ev[] => {
  const learned = ctx.icecatVotes?.[labelNorm(cat)];
  if (learned) return fromVotes(learned, "icecat", (n, _t, c) => `Το Icecat το έχει στα «${cat}» → «${c}» (${n} δικά μας με την ίδια κατηγορία Icecat)`, leaf);
  const mem = ctx.memory[categoryMemoryKey(cat)];
  if (mem) return [{ categoryId: mem, how: "icecat", w: W.icecat, why: `Το Icecat το έχει στα «${cat}», που έχεις αντιστοιχίσει στα «${leaf(mem)}»` }];
  return fromPath(cat, ctx.nodes).map((e) => ({ categoryId: e.categoryId, how: "icecat" as const, w: W.keywords, why: `Το Icecat το έχει στα «${cat}», που μοιάζει με «${leaf(e.categoryId)}»` }));
};

// Ετικέτες που υπάρχουν σχεδόν σε κάθε ομάδα: δεν λένε τίποτα για την κατηγορία
const GENERIC = new Set(["Brand", "Μάρκα", "Κατασκευαστής", "Manufacturer", "Χρώμα", "Color", "Colour", "Βάρος", "Weight", "Διαστάσεις", "Dimensions", "Εγγύηση", "Warranty", "Περιγραφή", "Description", "EAN", "Barcode", "Μοντέλο", "Model"].map(labelNorm));
const ALIAS = new Map(LABEL_ALIASES.flatMap((g) => g.map((x) => [labelNorm(x), labelNorm(g[0])] as const)));
const canon = (l: string) => { const n = labelNorm(l); return ALIAS.get(n) ?? n; };
const prepped = new WeakMap<object, { sets: Map<number, Set<string>>; df: Map<string, number> }>();
const prepLabels = (gl: Record<number, string[]>) => {
  let p = prepped.get(gl);
  if (!p) {
    const sets = new Map(Object.entries(gl).map(([g, ls]) => [Number(g), new Set(ls.map(canon))]));
    const df = new Map<string, number>();
    for (const s of sets.values()) for (const l of s) df.set(l, (df.get(l) ?? 0) + 1);
    prepped.set(gl, (p = { sets, df }));
  }
  return p;
};

/**
 * Αποτύπωμα χαρακτηριστικών: οι ετικέτες της γραμμής συγκρίνονται με τις ετικέτες κάθε ομάδας, με βάρος IDF (ετικέτα που έχουν
 * πολλές ομάδες μετρά λίγο, οι γενικές τίποτα). Ψηφίζουν οι ομάδες με ≥ 2 κοινές ειδικές ετικέτες και κάλυψη ≥ 50%.
 */
const fromSpecs = (labels: string[], gl: Record<number, string[]>, nodes: CatNode[]): Ev[] => {
  const { sets, df } = prepLabels(gl);
  if (sets.size < 2) return [];
  const idf = (l: string) => Math.log(sets.size / (df.get(l) ?? sets.size));
  const shown = new Map<string, string>();
  for (const l of labels) { const c = canon(l); if (!shown.has(c)) shown.set(c, l.trim().replace(/\s*:\s*$/, "")); }
  const mine = [...shown.keys()].filter((l) => !GENERIC.has(l) && df.has(l) && idf(l) > 0);
  if (mine.length < 2) return [];
  const total = mine.reduce((a, l) => a + idf(l), 0);
  const out: Ev[] = [];
  for (const [g, set] of sets) {
    const hit = mine.filter((l) => set.has(l));
    if (hit.length < 2) continue;
    const cov = hit.reduce((a, l) => a + idf(l), 0) / total;
    if (cov < 0.5) continue;
    for (const n of nodes) if (n.groupS1Id === g) out.push({ categoryId: n.id, how: "specs", w: W.specs * cov, why: `Ίδια χαρακτηριστικά με την ομάδα «${leafOf(n)}» (${hit.slice(0, 3).map((l) => shown.get(l)).join(", ")})` });
  }
  return out;
};

/**
 * «Κάλυψη χαρακτηριστικών»: από τις διαφορετικές ετικέτες μιας διαδρομής (χωρίς τις γενικές — μάρκα, χρώμα, βάρος…), πόσες έχει η
 * ομάδα (ονόματα χαρακτηριστικών + μνήμη ετικετών, με τα βέβαια συνώνυμα). Τίποτα να μετρηθεί → null.
 */
export function pathCoverage(labels: string[], groupLabels: string[]): { hit: number; of: number } | null {
  const mine = [...new Set(labels.map(canon))].filter((l) => l && !GENERIC.has(l));
  if (!mine.length) return null;
  const set = new Set(groupLabels.map(canon));
  return { hit: mine.filter((l) => set.has(l)).length, of: mine.length };
}

/**
 * Κατηγορία από τεκμήρια με βάρος (όχι πρώτο-εύρημα). Η μνήμη (ρητή επιλογή του χρήστη) υπερισχύει πάντα. «Σίγουρη» μόνο όταν η
 * πρώτη έχει ≥ 2 ανεξάρτητα τεκμήρια (οι λέξεις του ονόματος δεν μετρούν) ή ένα βέβαιο, ΚΑΙ βάρος ≥ 1,5× της δεύτερης.
 */
export function scoreCategories(input: CatInput, ctx: CatContext): { pick: CatPick | null; candidates: CatCandidate[] } {
  const value = input.value?.trim();
  if (value) {
    const key = categoryMemoryKey(value);
    if (Object.hasOwn(ctx.memory, key)) {
      const id = ctx.memory[key];
      if (id === null) return { pick: null, candidates: [] }; // ο χρήστης την άφησε ρητά χωρίς κατηγορία
      if (ctx.nodes.some((n) => n.id === id)) {
        const why = `Την έχεις ξαναδιαλέξει για «${value}».`;
        return { pick: { categoryId: id, how: "memory", sure: true, why }, candidates: [{ categoryId: id, score: Infinity, evidence: [why], kinds: ["memory"] }] };
      }
    }
  }
  const byId = new Map(ctx.nodes.map((n) => [n.id, n]));
  const leaf = (id: string) => { const n = byId.get(id); return n ? leafOf(n) : id; };
  const evs: Ev[] = [];
  if (value) {
    const key = categoryMemoryKey(value);
    evs.push(...fromVotes(ctx.fileVotes?.[key], "file", (n, t, c) => `${n} από τα ${t} είδη της διαδρομής «${splitCategoryPath(value).join(" › ")}» που έχουμε ήδη είναι στα «${c}»`, leaf, ctx.fileRows?.[key]));
    evs.push(...fromPath(value, ctx.nodes));
  }
  if (input.eprel) evs.push(...fromVotes(ctx.eprelVotes?.[input.eprel], "eprel", (n, _t, c) => `Στο EPREL είναι στην ομάδα «${input.eprel}» → «${c}» (${n} δικά μας στην ίδια ομάδα)`, leaf));
  if (input.icecat) evs.push(...fromIcecat(input.icecat, ctx, leaf));
  if (input.labels?.length && ctx.groupLabels) evs.push(...fromSpecs(input.labels, ctx.groupLabels, ctx.nodes));
  if (input.brand && input.model) evs.push(...fromSibling(input.brand, input.model, ctx.siblings, ctx.nodes));
  if (input.brand && input.name) evs.push(...fromSiblingName(input.name, input.brand, ctx.siblings));
  if (input.name) evs.push(...fromKeywords(input.name, ctx.nodes));

  const by = new Map<string, { score: number; evidence: string[]; kinds: Set<CatHow>; all: Set<CatHow>; strong: boolean; top: Ev }>();
  for (const e of evs) {
    if (!byId.has(e.categoryId) || e.w <= 0) continue; // κατηγορία που δεν υπάρχει πια
    const c = by.get(e.categoryId) ?? { score: 0, evidence: [], kinds: new Set<CatHow>(), all: new Set<CatHow>(), strong: false, top: e };
    c.score += e.w; c.evidence.push(e.why); c.strong ||= !!e.strong; c.all.add(e.how);
    if (e.how !== "keywords") c.kinds.add(e.how);
    if (e.w > c.top.w) c.top = e;
    by.set(e.categoryId, c);
  }
  const ranked = [...by].sort((a, b) => b[1].score - a[1].score);
  const candidates = ranked.map(([categoryId, c]) => ({ categoryId, score: Math.round(c.score * 100) / 100, evidence: c.evidence, kinds: [...c.all], ...(c.strong ? { strong: true } : {}) }));
  if (!ranked.length) return { pick: null, candidates };
  const [id, top] = ranked[0], second = ranked[1]?.[1].score ?? 0;
  const sure = (top.strong || top.kinds.size >= 2) && top.score >= 1.5 * second;
  return { pick: { categoryId: id, how: top.top.how, sure, why: `${top.evidence.join(" · ")}.` }, candidates };
}

/** Οι υποψήφιες για επιλογή από τον χρήστη: καλύτερη πρώτη, μόνο κατηγορίες που υπάρχουν, έως `max`, με τη διαδρομή τους. */
export function topCandidates(candidates: CatCandidate[], nodes: CatNode[], max = 4): { categoryId: string; path: string; kinds: CatHow[] }[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return [...candidates].sort((a, b) => b.score - a.score).filter((c) => byId.has(c.categoryId)).slice(0, max)
    .map((c) => ({ categoryId: c.categoryId, path: byId.get(c.categoryId)!.path.join(" › "), kinds: c.kinds }));
}

/** Η καλύτερη κατηγορία (ή null = ό,τι μένει πάει στο AI) — το scoreCategories χωρίς τη λίστα υποψηφίων. */
export function matchCategory(input: CatInput, ctx: CatContext): CatPick | null {
  return scoreCategories(input, ctx).pick;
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

/** Μία γραμμή του αρχείου για την κατηγορία ανά διαδρομή: η διαδρομή του προμηθευτή και οι υποψήφιες του `scoreCategories`. */
export interface PathRowInput { path: string; name?: string; candidates: Pick<CatCandidate, "categoryId" | "score" | "kinds" | "evidence" | "strong">[]; /** ετικέτες του κελιού χαρακτηριστικών της γραμμής (για την κάλυψη) */ labels?: string[] }
export interface PathCandidate { categoryId: string; score: number; /** «Χαρακτηριστικά N/M»: πόσες από τις ετικέτες της διαδρομής έχει η ομάδα της κατηγορίας (άγνωστη ομάδα → καμία) */ coverage?: { hit: number; of: number }; /** μερίδιο στο σύνολο των τεκμηρίων της διαδρομής (0–1) */ share: number; /** σε πόσες γραμμές εμφανίζεται */ rows: number; kinds: CatHow[]; /** έως 3 διαφορετικά τεκμήρια, τα συχνότερα πρώτα */ evidence: string[] }
export interface PathScore { path: string; key: string; /** όλες οι γραφές της διαδρομής με αυτό το κλειδί (η αντιστοίχιση τιμών γίνεται ανά γραφή) */ raws: string[]; rows: number; /** έως 3 ονόματα ειδών */ names: string[]; candidates: PathCandidate[]; pick: string | null; sure: boolean; /** η επιλογή ήρθε από τη μνήμη (ρητή επιλογή του χρήστη σε προηγούμενο αρχείο) */ memory?: true }

/**
 * Κατηγορία ανά διαδρομή του προμηθευτή, όχι ανά είδος: τα τεκμήρια όλων των γραμμών της διαδρομής αθροίζονται ανά κατηγορία.
 * «Σίγουρη» με τον ίδιο κανόνα όπως η γραμμή: ≥ 2 είδη τεκμηρίων (όχι οι λέξεις του ονόματος) ή ένα βέβαιο, ΚΑΙ βάρος ≥ 1,5× της
 * δεύτερης. Μνήμη (σκορ ∞) = σίγουρη. Έως `max` υποψήφιες· οι διαδρομές με τις περισσότερες γραμμές πρώτες.
 */
export function scorePaths(rows: PathRowInput[], max = 5, /** για την κάλυψη χαρακτηριστικών ανά υποψήφια */ cover?: Pick<CatContext, "nodes" | "groupLabels">): PathScore[] {
  type Acc = { score: number; rows: number; kinds: Set<CatHow>; strong: boolean; ev: Map<string, number>; coverage?: { hit: number; of: number } };
  const paths = new Map<string, { path: string; raws: Set<string>; rows: number; names: string[]; cats: Map<string, Acc>; labels: Set<string> }>();
  const groupOf = new Map((cover?.nodes ?? []).map((n) => [n.id, n.groupS1Id]));
  for (const r of rows) {
    const key = categoryMemoryKey(r.path);
    if (!key) continue;
    const p = paths.get(key) ?? { path: r.path.trim(), raws: new Set<string>(), rows: 0, names: [], cats: new Map<string, Acc>(), labels: new Set<string>() };
    p.rows++; p.raws.add(r.path);
    for (const l of r.labels ?? []) p.labels.add(l);
    const name = r.name?.trim();
    if (name && p.names.length < 3 && !p.names.includes(name)) p.names.push(name);
    for (const c of r.candidates) {
      const a = p.cats.get(c.categoryId) ?? { score: 0, rows: 0, kinds: new Set<CatHow>(), strong: false, ev: new Map<string, number>() };
      a.score += c.score; a.rows++; a.strong ||= !!c.strong;
      for (const k of c.kinds) a.kinds.add(k);
      for (const e of c.evidence) a.ev.set(e, (a.ev.get(e) ?? 0) + 1);
      p.cats.set(c.categoryId, a);
    }
    paths.set(key, p);
  }
  return [...paths].map(([key, p]): PathScore => {
    // Κάλυψη χαρακτηριστικών: τεκμήριο της διαδρομής μόνο για την καλύτερη (≥ 3 ετικέτες, ≥ 50%, καθαρά πρώτη)
    if (cover?.groupLabels && p.labels.size) {
      const covs = [...p.cats].flatMap(([id, a]) => {
        const g = groupOf.get(id), gl = g != null ? cover.groupLabels![g] : undefined;
        const c = gl?.length ? pathCoverage([...p.labels], gl) : null;
        if (c) a.coverage = c;
        return c ? [[a, c.hit / c.of, c] as const] : [];
      }).sort((x, y) => y[1] - x[1]);
      const [best, next] = covs;
      if (best && best[2].of >= 3 && best[1] >= 0.5 && best[1] > (next?.[1] ?? 0) && best[0].score !== Infinity) {
        // οι γραμμές μέτρησαν ήδη «specs» (fromSpecs) από τις ίδιες ετικέτες: η κάλυψη φαίνεται, αλλά δεν ξαναμετρά στο προβάδισμα
        if (!best[0].kinds.has("specs")) { best[0].kinds.add("specs"); best[0].score += W.specs * best[1] * p.rows; }
        best[0].ev.set(`Χαρακτηριστικά ${best[2].hit}/${best[2].of}: τόσες από τις ετικέτες αυτών των ειδών έχει η ομάδα της`, p.rows);
      }
    }
    const ranked = [...p.cats].sort((a, b) => b[1].score - a[1].score);
    const total = ranked.reduce((s, [, a]) => s + a.score, 0);
    const candidates = ranked.slice(0, max).map(([categoryId, a]) => ({
      categoryId, score: Math.round(a.score * 100) / 100, share: a.score === Infinity ? 1 : total ? a.score / total : 0, rows: a.rows, kinds: [...a.kinds], ...(a.coverage ? { coverage: a.coverage } : {}),
      evidence: [...a.ev].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([e]) => e),
    }));
    const top = ranked[0]?.[1], second = ranked[1]?.[1].score ?? 0;
    const memory = !!top?.kinds.has("memory");
    const sure = !!top && (memory || ((top.strong || [...top.kinds].filter((k) => k !== "keywords").length >= 2) && top.score >= 1.5 * second));
    return { path: p.path, key, raws: [...p.raws], rows: p.rows, names: p.names, candidates, pick: ranked[0]?.[0] ?? null, sure, ...(memory ? { memory: true as const } : {}) };
  }).sort((a, b) => b.rows - a.rows);
}
