import { fold } from "./fold";
// Σύνθετο κελί: πολλές τιμές σε ένα κελί με σταθερό διαχωριστικό («10.6 x 9.4 x 15.8», «1200W/230V», «3.10 kg / 4 kg»).
// Τίποτα δεν υποτίθεται σιωπηλά: η αναγνώριση μόνο προτείνει, η αποκωδικοποίηση (ποιο κομμάτι πού, σε ποια μονάδα) τη δίνει ο χρήστης. Καθαρή TS.
import { parseMeasure, parseDims, type Axis } from "./numbers";

export interface CompositeGuess {
  /** κλειδί διαχωριστικού: "x" (x × X *), "/", "|", ";", "," (κόμμα + κενό), "-" (μόνο ανάμεσα σε αριθμούς) */
  separator: string;
  /** πόσα κομμάτια έχει το κελί */
  parts: number;
  /** μονάδες που φάνηκαν στα κελιά (πεζά, με σειρά εμφάνισης) */
  unitsSeen: string[];
  /** έως 3 δείγματα που ταιριάζουν */
  samples: string[];
  /** πόσα μη κενά δείγματα έχουν `parts` κομμάτια, από `total` */
  matching: number;
  total: number;
}
/** Ανά κομμάτι: κλειδί στόχου (ή "ignore" / "" = δεν αποφασίστηκε) και η μονάδα της τιμής όταν το κελί δεν τη γράφει. */
export interface CompositeDecode { separator: string; parts: { target: string; unit?: string }[]; defaultUnit?: string }
export interface CompositePiece { text: string; num: number; unit?: string }

const SEPS: [string, RegExp][] = [
  ["x", /\s*[x×X*]\s*/],
  ["/", /\s*\/\s*/],
  ["|", /\s*\|\s*/],
  [";", /\s*;\s*/],
  [",", /\s*,\s+/], // όχι «10,5»: εκεί το κόμμα είναι υποδιαστολή
  ["-", /(?<=\d)\s*-\s*(?=\d)/],
];
const PIECE = /^(\d+(?:[.,]\d+)*)\s*([\p{L}°%"″][\p{L}\d²³.]*)?$/u;
const unitOf = (u?: string) => (u ? u.toLowerCase().replace(/\.+$/, "") : undefined);

/** Το κελί σε κομμάτια με το διαχωριστικό· κάθε κομμάτι αριθμός (+ μονάδα). Μονάδα μόνο στο τελευταίο («26x20x40 cm») = για όλα. */
export function splitComposite(cell: string, separator: string): CompositePiece[] | null {
  const re = SEPS.find(([k]) => k === separator)?.[1];
  const v = String(cell ?? "").trim();
  if (!re || !v) return null;
  const out: CompositePiece[] = [];
  for (const text of v.split(re)) {
    const m = PIECE.exec(text.trim()), num = m ? parseMeasure(m[1]) : null;
    if (!m || num == null) return null;
    out.push({ text: text.trim(), num, ...(unitOf(m[2]) ? { unit: unitOf(m[2]) } : {}) });
  }
  const last = out[out.length - 1]?.unit;
  if (last && out.slice(0, -1).every((p) => !p.unit)) for (const p of out) p.unit = last;
  return out;
}

/**
 * Κελιά με ≥ 2 κομμάτια (αριθμός + μονάδα) με σταθερό διαχωριστικό. Μόνο όταν ≥ 80% των μη κενών δειγμάτων έχουν το ίδιο
 * πλήθος κομματιών· αλλιώς null.
 */
export function detectComposite(samples: string[]): CompositeGuess | null {
  const v = samples.map((s) => String(s ?? "").trim()).filter(Boolean);
  if (!v.length) return null;
  let best: { sep: string; split: (CompositePiece[] | null)[]; n: number } | null = null;
  for (const [sep] of SEPS) {
    const split = v.map((s) => { const p = splitComposite(s, sep); return p && p.length >= 2 ? p : null; });
    const n = split.filter(Boolean).length;
    if (n && (!best || n > best.n)) best = { sep, split, n };
  }
  if (!best) return null;
  const counts = new Map<number, number>();
  for (const p of best.split) if (p) counts.set(p.length, (counts.get(p.length) ?? 0) + 1);
  const [parts, matching] = [...counts].sort((a, b) => b[1] - a[1])[0];
  if (matching / v.length < 0.8) return null;
  const units = new Set<string>();
  for (const p of best.split) if (p?.length === parts) for (const x of p) if (x.unit) units.add(x.unit);
  return { separator: best.sep, parts, unitsSeen: [...units], samples: v.filter((_, i) => best.split[i]?.length === parts).slice(0, 3), matching, total: v.length };
}

// Μονάδα → [μέγεθος, συντελεστής προς τη βασική του μεγέθους]
const UNITS: Record<string, [string, number]> = {
  mm: ["len", 0.1], "χιλ": ["len", 0.1], cm: ["len", 1], "εκ": ["len", 1], m: ["len", 100],
  g: ["mass", 0.001], gr: ["mass", 0.001], "γρ": ["mass", 0.001], kg: ["mass", 1], "κιλα": ["mass", 1], "κιλά": ["mass", 1],
};
const factor = (from: string, to: string) => { const a = UNITS[from], b = UNITS[to]; return a && b && a[0] === b[0] ? a[1] / b[1] : null; };
const round = (n: number) => String(Math.round(n * 10000) / 10000);

/**
 * Ένα κελί με την αποκωδικοποίηση του χρήστη → τιμές ανά στόχο. `targetUnits`: η μονάδα κάθε στόχου (π.χ. "cm", "kg")· στόχος
 * χωρίς μονάδα (χαρακτηριστικό) παίρνει το κομμάτι όπως είναι. Μονάδα του κελιού > του χρήστη > `defaultUnit`· καμία → τίποτα. Διαφορετικό
 * πλήθος κομματιών ή άγνωστο κελί → προειδοποίηση και κανένα πεδίο.
 */
export function decodeComposite(cell: string, decode: CompositeDecode, targetUnits: Record<string, string> = {}): { values: Record<string, string>; warnings: string[] } {
  const pieces = splitComposite(cell, decode.separator), want = decode.parts.length;
  if (!pieces) return { values: {}, warnings: [`Το «${cell}» δεν διαβάζεται με τον ίδιο τρόπο — δεν γράφτηκε`] };
  if (pieces.length !== want) return { values: {}, warnings: [`Το «${cell}» έχει ${pieces.length} τιμές αντί για ${want} — δεν γράφτηκε`] };
  const values: Record<string, string> = {}, warnings: string[] = [];
  decode.parts.forEach((part, i) => {
    const p = pieces[i], base = targetUnits[part.target];
    if (!part.target || part.target === "ignore") return;
    if (!base) { values[part.target] = p.text; return; }
    const unit = p.unit ?? unitOf(part.unit) ?? unitOf(decode.defaultUnit);
    if (!unit) { warnings.push(`Το «${p.text}» δεν λέει μονάδα (θέλει ${base}) — δεν γράφτηκε`); return; }
    const f = factor(unit, base);
    if (f == null) warnings.push(`Το «${p.text}» είναι σε ${unit}, δεν γίνεται ${base} — δεν γράφτηκε`);
    else values[part.target] = round(p.num * f);
  });
  return { values, warnings };
}

/**
 * Πρόταση αποκωδικοποίησης για να την ΕΠΙΒΕΒΑΙΩΣΕΙ ο χρήστης: σειρά αξόνων και μονάδα μόνο όταν τις λέει ρητά η επικεφαλίδα ή
 * το κελί («cm (ΠxΥxΒ)», «35(W)x20(D)x40(H)»)· αλλιώς οι στόχοι μένουν κενοί. `axisTargets`: άξονας → κλειδί στόχου.
 */
export function suggestDecode(g: CompositeGuess, header: string, axisTargets: Partial<Record<Axis, string>>): CompositeDecode {
  const first = splitComposite(g.samples[0] ?? "", g.separator) ?? [];
  const dims = g.parts === 3 ? parseDims(g.samples[0] ?? "", header) : null;
  // κελιά χωρίς μονάδα δίπλα σε κελιά με μονάδα («17.1 x 15 x 26» και «160 x 68 x 76.9 mm»): η μονάδα του πρώτου κελιού ΔΕΝ γίνεται
  // μονάδα του κομματιού (θα έγραφε 1,71 εκ.)· μόνο ρητή μονάδα στην επικεφαλίδα. Κάθε κελί με μονάδα διαβάζεται ούτως ή άλλως με τη δική του.
  const bare = g.samples.some((c) => (splitComposite(c, g.separator) ?? []).some((p) => !p.unit));
  const headUnit = /(^|[^\p{L}])(mm|cm|εκ|m)([^\p{L}]|$)/u.test(fold(header)) ? dims?.unit : undefined;
  return {
    separator: g.separator,
    parts: Array.from({ length: g.parts }, (_, i) => {
      const unit = bare ? headUnit : first[i]?.unit ?? dims?.unit ?? undefined;
      const axis = dims?.order?.[i];
      return { target: (axis && axisTargets[axis]) || "", ...(unit ? { unit } : {}) };
    }),
  };
}
