/**
 * Έλεγχος του αρχείου ενός προμηθευτή: κελιά + στήλες + όσα ξέρουμε για τα προϊόντα του → ευρήματα με πρόταση διόρθωσης.
 * Καθαρές συναρτήσεις, χωρίς βάση και δίκτυο. Τα ευρήματα δεν αποθηκεύονται ως αλήθεια: υπολογίζονται κάθε φορά πάνω στα
 * κελιά μετά τις αποφάσεις του (`applyAnswers`), ώστε μια διόρθωση που γεννά νέο πρόβλημα να φαίνεται αμέσως.
 * Γραμμές και στήλες μετρούν από 0· ο άνθρωπος βλέπει «H7».
 */
import { hasEnergyLabel } from "@/lib/catalog/energy-types";
import { configForHeaders, configToSaved, suggestTarget, unknownHeader, type SavedConfig, type Target } from "@/lib/catalog/foreign-import/core";
import { decodeTarget, encodeTarget, inspectSheet, samplesOf, smartColumns } from "@/lib/catalog/foreign-import/ui-core";
import { median } from "@/lib/dashboard/fmt";
import { ambiguousAmount, brokenBarcode, decodeComposite, detectComposite, detectNumFormat, fold, parseMeasure, parseNumber, parseSpecCell, suggestDecode } from "@/lib/data-import";
import { canonValue, isClassKey, isPlaceholder } from "@/lib/data-import/value-canon";
import { gtin14, headKey, normEan, sciCompatible, txt } from "@/lib/data-import/values";

export type Columns = Record<number, Target>;
/** Ό,τι ξέρουμε ήδη για ένα προϊόν του προμηθευτή. `price`: η σημερινή τιμή του eshop (δημόσια), ποτέ η χονδρική μας. */
export interface Ref { /** MTRL, ίδιο με Product.erpCode */ id?: string; code: string; barcode: string | null; model: string | null; title: string; brand: string | null; price: number | null; widthCm: number | null; heightCm: number | null; lengthCm: number | null; weightKg: number | null }
export interface Edit { r: number; c: number; v: string }
/** σύνδεσμος → ανοίγει; `use`: άλλη διεύθυνση της ίδιας εικόνας που ανοίγει κατευθείαν */
export type Links = Record<string, { ok: boolean; why?: string; use?: string }>;
export interface Proposal { id: string; r: number; c: number; after: string; why: string; by: string }

/** ask: το ξέρει μόνο ο προμηθευτής · fix: έχουμε πρόταση · tip: συμβουλή, δεν μπλοκάρει */
export type Level = "ask" | "fix" | "tip";
export type InputType = "barcode" | "money" | "url" | "text" | "size";
export interface Finding {
  id: string; rule: string; level: Level; title: string; why: string;
  /** «H7» ή «H, 34 κελιά» */ cell: string; col: number; rows: number[];
  before: string; after?: string;
  /** μπαίνει στο «Δέχομαι τις σίγουρες» */ sure: boolean;
  /** "tool" ή το όνομα δικού μας ανθρώπου */ by: string;
  edits?: Edit[]; columns?: Columns;
  /** μπορεί να γράψει τη δική του τιμή εδώ */ input?: { r: number; c: number; type: InputType; label: string };
  can: ("keep" | "clear" | "skip")[];
}
export type Act = "take" | "own" | "keep" | "clear" | "skip";
export interface Answer { id: string; act: Act; title: string; cell: string; rows: number[]; before: string; after: string; edits?: Edit[]; columns?: Columns; /** ποιος απάντησε */ by: string; /** ποιος το πρότεινε */ from: string; at: string }

const ID = ["field:barcode", "field:factoryCode", "field:code"];
/** Κελί χωρίς τα «-» και «N/A», που σημαίνουν «δεν έχω». */
const val = (v: unknown) => { const s = txt(v); return isPlaceholder(s) ? "" : s; };
const colLetter = (c: number): string => (c < 26 ? "" : colLetter(Math.floor(c / 26) - 1)) + String.fromCharCode(65 + (c % 26));
export const cellName = (r: number, c: number) => `${colLetter(c)}${r + 1}`;
/** Η θέση όπως τη βλέπει ο προμηθευτής: «H7» στο Excel, «price, προϊόν 6» στο XML (πρώτη γραμμή του πίνακα είναι πάντα τα πεδία). */
const placeName = (feed: boolean | undefined, heads: string[] | undefined) => (r: number, c: number) => (feed ? `${txt(heads?.[c])}, προϊόν ${r}` : cellName(r, c));
export function parseCell(s: string): { r: number; c: number } | null {
  const m = /^([A-Z]{1,2})([1-9]\d{0,4})$/.exec(s.trim().toUpperCase());
  return m ? { r: Number(m[2]) - 1, c: [...m[1]].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1 } : null;
}
export const modelKey = (s: string | null | undefined) => (s ?? "").normalize("NFD").toUpperCase().replace(/[^A-Z0-9Α-Ω]/g, "");
const gr = (n: number, digits = 2) => String(Number(n.toFixed(digits))).replace(".", ",");
const list = (a: string[]) => a.slice(0, 3).join(" · ") + (a.length > 3 ? " …" : "");
const many = (n: number, one: string, more: string) => `${n.toLocaleString("el-GR")} ${n === 1 ? one : more}`;

// ---------- Στήλες ----------
const ORDERS = ["whd", "wdh", "hwd", "hdw", "dwh", "dhw"], AXIS: Record<string, [string, "widthCm" | "heightCm" | "lengthCm"]> = { w: ["Πλάτος", "widthCm"], h: ["Ύψος", "heightCm"], d: ["Βάθος", "lengthCm"] };
/** Ό,τι μπορεί να είναι μια στήλη του προμηθευτή, στα λόγια του. Η σειρά είναι η σειρά της λίστας επιλογής. */
export const COLUMN_OPTIONS: { key: string; label: string }[] = [
  { key: "field:barcode", label: "Barcode (EAN)" }, { key: "field:factoryCode", label: "Κωδικός μοντέλου" }, { key: "field:code", label: "Κωδικός Euronics" },
  { key: "field:name", label: "Όνομα προϊόντος" }, { key: "brand", label: "Μάρκα" }, { key: "category", label: "Κατηγορία" },
  { key: "rrp", label: "Λιανική με ΦΠΑ" }, { key: "cost", label: "Χονδρική χωρίς ΦΠΑ" }, { key: "availability", label: "Διαθεσιμότητα" },
  { key: "field:descText", label: "Περιγραφή" }, { key: "specCell", label: "Πολλά χαρακτηριστικά μαζί" }, { key: "spec", label: "Ένα χαρακτηριστικό" },
  { key: "media:image", label: "Φωτογραφία (σύνδεσμος)" }, { key: "media:video", label: "Βίντεο (σύνδεσμος)" },
  { key: "field:widthCm", label: "Πλάτος" }, { key: "field:heightCm", label: "Ύψος" }, { key: "field:lengthCm", label: "Βάθος" },
  ...ORDERS.map((o) => ({ key: `dims:${o}`, label: [...o].map((a) => AXIS[a][0]).join(" × ") })),
  { key: "field:weightKg", label: "Βάρος" }, { key: "field:grossWeightKg", label: "Βάρος με τη συσκευασία" }, { key: "field:guaranteeMonths", label: "Εγγύηση (μήνες)" },
  { key: "ignore", label: "Δεν τη χρειαζόμαστε" },
];
const axisOf = (target: string) => Object.entries(AXIS).find(([, [, k]]) => target === `field:${k}`)?.[0] ?? "";
export function columnKey(t: Target | undefined): string {
  if (!t) return "ignore";
  if (t.kind !== "composite") return encodeTarget(t);
  const order = (t.decode?.parts ?? []).map((p) => axisOf(p.target)).join("");
  return ORDERS.includes(order) ? `dims:${order}` : "ignore";
}
/** Επιλογή του προμηθευτή → στόχος. Άγνωστο κλειδί → null (έρχεται από τον browser). */
export function columnTarget(key: string, header: string, samples: string[]): Target | null {
  if (!COLUMN_OPTIONS.some((o) => o.key === key)) return null;
  if (key.startsWith("dims:")) return dimsTarget(key.slice(5), header, samples);
  return decodeTarget(key, txt(header));
}
export const columnLabel = (t: Target | undefined) => { const k = columnKey(t); return t?.kind === "spec" ? t.label : COLUMN_OPTIONS.find((o) => o.key === k)?.label ?? ""; };

type Unit = "mm" | "cm" | "m" | "in" | "g" | "kg";
const UNIT = /(?<!\p{L})(mm|cm|m|χιλ(?:ιοστ\p{L}+)?|εκ(?:ατοστ\p{L}+)?|μ(?:ετρα)?|in(?:ch(?:es)?)?|ιντσ\p{L}+|kg|kgs|κιλ\p{L}+|gr?|grams?|γρ(?:αμμαρι\p{L}+)?)(?!\p{L})\.?/u;
function unitOf(s: string): Unit | null {
  const m = UNIT.exec(fold(s))?.[1] ?? (/\d\s*["″]/.test(s) ? "in" : null);
  if (!m) return null;
  return m === "mm" || m.startsWith("χιλ") ? "mm" : m === "cm" || m.startsWith("εκ") ? "cm" : m === "m" || m.startsWith("μ") ? "m" : m.startsWith("in") || m.startsWith("ιντσ") ? "in" : m.startsWith("k") || m.startsWith("κιλ") ? "kg" : "g";
}
const dimsTarget = (order: string, header: string, samples: string[]): Target => {
  const unit = unitOf(header) ?? ((median(samples.flatMap((s) => (s.match(/\d+(?:[.,]\d+)?/g) ?? []).slice(0, 3).map((x) => Number(x.replace(",", "."))))) ?? 0) > 250 ? "mm" : "cm");
  return { kind: "composite", decode: { separator: "x", parts: [...order].map((a) => ({ target: `field:${AXIS[a][1]}` })), defaultUnit: unit } };
};

const PACKAGE = /packag|συσκευασ|carton|κουτι|\bbox\b/;
const NOISE = /^(α\/?α|a\/?a|no\.?|#|id|remarks?|notes?|σχολια?|παρατηρησ\p{L}+|moq|pcs.*|τεμ.*|pallet.*|hs ?code|taric.*|intrastat.*)$/u;
const SINGLE = ["field:barcode", "field:factoryCode", "field:code", "field:name", "field:descText", "brand", "rrp", "cost", "availability", "field:widthCm", "field:heightCm", "field:lengthCm", "field:weightKg", "field:grossWeightKg", "field:guaranteeMonths"];

/** Τίτλοι που είναι πάντα χαρακτηριστικό, όσο κι αν το αρχείο τα γράφει αλλιώς */
const PLAIN_SPEC = /^(χρωμα|colou?r)$/;
/**
 * Τι είναι κάθε στήλη. Βάση είναι οι προτάσεις του Κέντρου εισαγωγής, με όσα αλλάζουν όταν το αρχείο το ανεβάζει ο ίδιος ο
 * προμηθευτής: «SKU» είναι ο δικός ΤΟΥ κωδικός εκτός αν οι τιμές είναι δικοί μας κωδικοί, «Description» είναι το όνομα όταν
 * δεν υπάρχει άλλη στήλη ονόματος, και μια άγνωστη στήλη με σύντομες τιμές είναι χαρακτηριστικό.
 * `unsure`: στήλες με δεδομένα που δεν αναγνωρίσαμε από τον τίτλο· τις δείχνουμε πρώτες, και στο Κέντρο εισαγωγής ρωτιούνται.
 */
export function guessColumns(cells: string[][], headerRow: number, refs: Ref[], saved?: SavedConfig | null, /** στήλες που τις ξέρουμε ήδη, π.χ. από τα γνωστά πεδία ενός XML */ fixed: Columns = {}): { columns: Columns; unsure: number[] } {
  const raw = (cells[headerRow] ?? []).map(txt), width = Math.max(raw.length, ...cells.map((r) => r?.length ?? 0));
  const heads = Array.from({ length: width }, (_, i) => raw[i] ?? "");
  const known = saved ? configForHeaders(saved, heads).columns : null;
  const sheet = inspectSheet(cells), data = cells.slice(headerRow + 1);
  const of = (i: number) => data.map((r) => val(r?.[i])).filter(Boolean);
  const unsure: number[] = [], columns: Columns = {};
  const base = heads.map((h, i): Target => {
    // «NetProductWeight»: με τις λέξεις χωρισμένες αναγνωρίζεται
    const head = unknownHeader(h) ? h.replace(/(?<=\p{Ll})(?=\p{Lu})/gu, " ") : h, f = fold(head), samples = samplesOf(sheet, i, headerRow).slice(0, 300);
    const axis = /πλατος|width/.test(f) ? "widthCm" : /υψος|height/.test(f) ? "heightCm" : /βαθος|μηκος|depth|length/.test(f) ? "lengthCm" : null;
    const dims = PACKAGE.test(f);
    const t: Target = axis && (f.match(/πλατος|width|υψος|height|βαθος|μηκος|depth|length/g) ?? []).length === 1 ? (dims ? { kind: "ignore" } : { kind: "field", key: axis }) : suggestTarget(head, samples);
    if (t.kind === "ignore" && /description|περιγραφη/.test(f) && !/group|family|category|english|αγγλ|ομαδ|κατηγορ/.test(f)) return { kind: "field", key: "descText" };
    return t.kind === "composite" && dims ? { kind: "ignore" } : t;
  });
  const smart = smartColumns(sheet, heads, base);
  heads.forEach((h, i) => {
    if (fixed[i]) { columns[i] = fixed[i]; return; }
    const filled = of(i);
    let t: Target = smart.targets[i] === "pathPart" ? { kind: "category" } : (smart.targets[i] as Target | undefined) ?? base[i];
    if (t.kind === "unit" || t.kind === "mark" || t.kind === "supplierStatus") t = { kind: "ignore" }; // δεν τα ρωτάμε τον προμηθευτή
    if (t.kind === "composite") {
      const g = detectComposite(filled.slice(0, 300));
      const d = g && suggestDecode(g, h, { w: "field:widthCm", h: "field:heightCm", d: "field:lengthCm" }), order = d?.parts.map((p) => axisOf(p.target)).join("") ?? "";
      t = ORDERS.includes(order) ? dimsTarget(order, h, filled.slice(0, 300)) : { kind: "ignore" };
      if (t.kind === "ignore") unsure.push(i);
    } else if (PLAIN_SPEC.test(fold(h)) || isClassKey(h)) t = { kind: "spec", label: txt(h) };
    else if (t.kind === "ignore" && unknownHeader(h) && filled.length && !PACKAGE.test(fold(h))) {
      const short = median(filled.map((x) => x.length))! <= 60;
      if (short && txt(h) && !NOISE.test(fold(h)) && !/^https?:/i.test(filled[0])) t = { kind: "spec", label: txt(h) };
      if (!NOISE.test(fold(h))) unsure.push(i);
    }
    columns[i] = COLUMN_OPTIONS.some((o) => o.key === columnKey(t)) ? t : { kind: "ignore" }; // ό,τι δεν μπορεί να διαλέξει ο ίδιος, δεν του το δείχνουμε ως απόφαση
  });
  // Κωδικοί: δικός μας μόνο όταν το λένε οι τιμές
  const ours = new Set(refs.map((r) => r.code)), models = new Set(refs.map((r) => modelKey(r.model)).filter(Boolean));
  const share = (i: number, hit: (v: string) => boolean) => { const v = of(i); return v.length ? v.filter(hit).length / v.length : 0; };
  const codes = heads.map((_, i) => i).filter((i) => columnKey(columns[i]) === "field:code");
  for (const i of codes) if (share(i, (v) => ours.has(v)) < 0.3) columns[i] = { kind: "ignore" };
  if (!heads.some((_, i) => columnKey(columns[i]) === "field:factoryCode")) {
    const best = codes.filter((i) => columns[i].kind === "ignore").map((i) => ({ i, s: share(i, (v) => models.has(modelKey(v))) * 10 + Number(/sku|part|mpn|model/.test(fold(heads[i]))) })).sort((a, b) => b.s - a.s)[0];
    if (best) columns[best.i] = { kind: "field", key: "factoryCode" };
  }
  if (!heads.some((_, i) => columnKey(columns[i]) === "field:name")) {
    const i = heads.findIndex((_, k) => columnKey(columns[k]) === "field:descText" && (median(of(k).map((x) => x.length)) ?? 999) <= 120);
    if (i >= 0) columns[i] = { kind: "field", key: "name" };
  }
  // Μία στήλη ανά στοιχείο· από δύο λιανικές μένει αυτή που δεν είναι προσφορά
  for (const key of SINGLE) {
    const same = heads.map((_, i) => i).filter((i) => columnKey(columns[i]) === key);
    const keep = same.find((i) => !/promo|offer|προσφορ/.test(fold(heads[i]))) ?? same[0];
    for (const i of same) if (i !== keep) columns[i] = { kind: "ignore" };
  }
  if (known) for (const [i, t] of Object.entries(known)) { columns[Number(i)] = t; const k = unsure.indexOf(Number(i)); if (k >= 0) unsure.splice(k, 1); }
  return { columns, unsure };
}
/** Αλλαγή μίας στήλης με το χέρι. Barcode, όνομα, τιμή κ.λπ. τα έχει μία μόνο στήλη: η προηγούμενη μένει χωρίς ρόλο. */
export function assignColumn(columns: Columns, c: number, t: Target): Columns {
  const key = columnKey(t), out = { ...columns, [c]: t };
  if (SINGLE.includes(key)) for (const k of Object.keys(columns).map(Number)) if (k !== c && columnKey(columns[k]) === key) out[k] = { kind: "ignore" };
  return out;
}
export const rememberColumns = (columns: Columns, heads: string[]): SavedConfig => configToSaved({ columns, brandMap: {}, categoryMap: {} }, heads);

// ---------- Αποφάσεις ----------
export function applyAnswers(cells: string[][], columns: Columns, answers: Answer[]) {
  const out = cells.slice(), cols = { ...columns }, touched = new Set<number>(), kept = new Set<string>(), skipped = new Set<number>(), changes = new Map<string, Edit & { before: string; from: string }>();
  for (const a of answers) {
    if (a.act === "keep") kept.add(a.id);
    if (a.act === "skip") a.rows.forEach((r) => skipped.add(r));
    Object.assign(cols, a.columns);
    for (const e of a.edits ?? []) {
      if (!touched.has(e.r)) { touched.add(e.r); out[e.r] = [...(out[e.r] ?? [])]; }
      while (out[e.r].length <= e.c) out[e.r].push("");
      out[e.r][e.c] = e.v;
      const before = txt(cells[e.r]?.[e.c]), k = `${e.r}:${e.c}`;
      if (before === e.v) changes.delete(k); else changes.set(k, { ...e, before, from: a.act === "take" ? a.from : a.by });
    }
  }
  return { cells: out, columns: cols, kept, skipped, changes: [...changes.values()].sort((a, b) => a.r - b.r || a.c - b.c) };
}

/** Η τιμή που έγραψε ο ίδιος, στη μορφή που την αποθηκεύουμε· ή τι δεν πάει καλά. */
export function ownValue(type: InputType, text: string): { v: string } | { error: string } {
  const s = text.trim().slice(0, 2000);
  if (!s) return { error: "Γράψτε μια τιμή." };
  if (type === "barcode") { const e = normEan(s); return e ? { v: e } : { error: "Αυτό δεν είναι σωστό barcode. Έχει 8, 12 ή 13 ψηφία, χωρίς κενά." }; }
  if (type === "money" || type === "size") { const n = type === "money" ? parseNumber(s, "el") : parseMeasure(s); return n && n > 0 ? { v: gr(n) } : { error: "Γράψτε έναν αριθμό, π.χ. 649,00." }; }
  if (type === "url") { try { const u = new URL(s); if (/^https?:$/.test(u.protocol)) return { v: u.href }; } catch {} return { error: "Γράψτε ολόκληρο τον σύνδεσμο, με το https:// στην αρχή." }; }
  return { v: s };
}

/** Οι αποφάσεις του για ένα ή περισσότερα ευρήματα. Ίδιο εύρημα ξανά → η νέα απόφαση παίρνει τη θέση της παλιάς. */
export function decide(answers: Answer[], findings: Finding[], act: Act, by: string, at: string, text?: string): { answers: Answer[] } | { error: string } {
  const fresh: Answer[] = [];
  for (const f of findings) {
    const a: Answer = { id: f.id, act, title: f.title, cell: f.cell, rows: f.rows, before: f.before, after: f.before, by, from: f.by, at };
    if (act === "take") { if (!f.edits && !f.columns) return { error: "Αυτό χρειάζεται δική σας απάντηση." }; fresh.push({ ...a, after: f.after ?? "", edits: f.edits, columns: f.columns }); continue; }
    if (act === "own") {
      if (!f.input || findings.length > 1) return { error: "Αυτό δεν αλλάζει εδώ." };
      const v = ownValue(f.input.type, text ?? "");
      if ("error" in v) return v;
      fresh.push({ ...a, after: v.v, edits: [{ r: f.input.r, c: f.input.c, v: v.v }] }); continue;
    }
    if (!f.can.includes(act)) return { error: "Αυτή η επιλογή δεν γίνεται εδώ." };
    fresh.push(act === "clear" ? { ...a, after: "", edits: f.rows.map((r) => ({ r, c: f.input?.c ?? f.col, v: "" })) } : a);
  }
  const old = new Map(answers.map((a) => [a.id, a])), ids = new Set(fresh.map((a) => a.id));
  return { answers: [...answers.filter((a) => !ids.has(a.id)), ...fresh.map((a) => (old.get(a.id)?.edits && a.edits ? { ...a, before: old.get(a.id)!.before } : a))] };
}

// ---------- Έλεγχος ----------
export interface Table { cells: string[][]; headerRow: number; columns: Columns; refs: Ref[]; links?: Links; proposals?: Proposal[]; kept?: Set<string>; skipped?: Set<number>; /** ήρθε από XML: δεν έχει κελιά και γραμμές, μόνο πεδία και προϊόντα */ feed?: boolean }
export type RowState = "ready" | "fix" | "ask";
export interface Report { /** no-key: καμία στήλη με barcode ή μοντέλο · no-rows: δεν βρέθηκαν προϊόντα */ problem: "no-key" | "no-rows" | null; total: number; ready: number; fix: number; ask: number; /** υπάρχουν ήδη στο eshop */ known: number; rows: { r: number; s: RowState; ref: Ref | null }[]; findings: Finding[] }

/** Οι γραμμές που είναι προϊόντα: όχι κενές, όχι τίτλοι ενοτήτων, όχι επικεφαλίδα που επαναλαμβάνεται. */
export function productRows(cells: string[][], headerRow: number, columns: Columns): number[] {
  const used = Object.keys(columns).map(Number).filter((c) => columns[c].kind !== "ignore"), ids = used.filter((c) => ID.includes(columnKey(columns[c]))), head = cells[headerRow] ?? [];
  const out: number[] = [];
  for (let r = headerRow + 1; r < cells.length; r++) {
    const line = cells[r] ?? [], filled = used.filter((c) => val(line[c]));
    if (new Set(line.map(val).filter(Boolean)).size <= 1 || filled.every((c) => headKey(line[c]) === headKey(head[c] ?? ""))) continue;
    if (ids.some((c) => val(line[c])) || filled.length >= 3) out.push(r);
  }
  return out;
}

/** Τα προϊόντα του, με barcode, μοντέλο ή δικό μας κωδικό. Μοντέλο που το έχουν δύο προϊόντα δεν δείχνει κανένα. */
function finder(refs: Ref[]) {
  const ean = new Map<string, Ref>(), model = new Map<string, Ref | null>(), code = new Map<string, Ref>();
  for (const x of refs) {
    const g = gtin14(x.barcode), m = modelKey(x.model);
    if (g) ean.set(g, x);
    if (m.length >= 3) model.set(m, model.has(m) ? null : x);
    code.set(x.code, x);
  }
  return { find: (b: string, m: string, c: string) => (c && code.get(c)) || (gtin14(b) && ean.get(gtin14(b)!)) || model.get(modelKey(m)) || null };
}

const SIZES = {
  widthCm: { the: "Το πλάτος", small: "mm" as Unit, base: "cm" as Unit, word: "εκ.", big: 250 }, heightCm: { the: "Το ύψος", small: "mm" as Unit, base: "cm" as Unit, word: "εκ.", big: 250 }, lengthCm: { the: "Το βάθος", small: "mm" as Unit, base: "cm" as Unit, word: "εκ.", big: 250 },
  weightKg: { the: "Το βάρος", small: "g" as Unit, base: "kg" as Unit, word: "κιλά", big: 1000 }, grossWeightKg: { the: "Το βάρος", small: "g" as Unit, base: "kg" as Unit, word: "κιλά", big: 1000 },
};
const FACTOR: Record<Unit, number> = { mm: 0.1, cm: 1, m: 100, in: 2.54, g: 0.001, kg: 1 };
const UNIT_WORD: Record<Unit, string> = { mm: "χιλιοστά", cm: "εκατοστά", m: "μέτρα", in: "ίντσες", g: "γραμμάρια", kg: "κιλά" };
const apart = (a: number, b: number) => Math.max(a / b, b / a);
const COLORS: Record<string, string> = { blk: "Μαύρο", bk: "Μαύρο", wht: "Λευκό", wh: "Λευκό", slv: "Ασημί", svr: "Ασημί", sil: "Ασημί", gry: "Γκρι", gr: "Γκρι", blu: "Μπλε", grn: "Πράσινο", gld: "Χρυσό", ss: "Inox", inx: "Inox" };
const VAT = 1.24;

/** Τι γράφεται σε μια στήλη, για να ελέγχεται ό,τι πληκτρολογεί άνθρωπος */
export const inputOf = (key: string): InputType => (key === "field:barcode" ? "barcode" : ["rrp", "cost"].includes(key) ? "money" : key.startsWith("media:") ? "url" : "text");

export function checkTable(t: Table): Report {
  const { cells, headerRow, columns, refs } = t, links = t.links ?? {}, kept = t.kept ?? new Set<string>(), skipped = t.skipped ?? new Set<number>();
  const none: Report = { problem: null, total: 0, ready: 0, fix: 0, ask: 0, known: 0, rows: [], findings: [] };
  const colsOf = (key: string) => Object.keys(columns).map(Number).filter((c) => columnKey(columns[c]) === key), col = (key: string) => colsOf(key)[0] ?? -1;
  const B = col("field:barcode"), M = col("field:factoryCode"), K = col("field:code"), N = col("field:name"), P = col("rrp"), C = col("cost");
  if (B < 0 && M < 0 && K < 0) return { ...none, problem: "no-key" };
  const rows = productRows(cells, headerRow, columns).filter((r) => !skipped.has(r));
  if (!rows.length) return { ...none, problem: skipped.size ? null : "no-rows" };
  const at = (r: number, c: number) => (c < 0 ? "" : val(cells[r]?.[c])), head = (c: number) => txt(cells[headerRow]?.[c]);
  const where = placeName(t.feed, cells[headerRow]);
  const found: Finding[] = [], add = (rule: string, level: Level, r: number, c: number, f: Pick<Finding, "title" | "why"> & Partial<Finding>) =>
    found.push({ id: `${rule}:${f.rows ? colLetter(c) : cellName(r, c)}`, rule, level, cell: f.rows ? (t.feed ? `${head(c)}, ${many(f.rows.length, "προϊόν", "προϊόντα")}` : `${colLetter(c)}, ${many(f.rows.length, "κελί", "κελιά")}`) : where(r, c), col: c, rows: [r], before: at(r, c), sure: false, by: "tool", can: level === "ask" ? ["skip"] : ["keep"], ...f });
  const set = (r: number, c: number, v: string) => ({ after: v, edits: [{ r, c, v }] });

  const look = finder(refs), refOf = new Map(rows.map((r) => [r, look.find(at(r, B), at(r, M), at(r, K))]));

  // 1. Ποιο προϊόν είναι
  const idCol = B >= 0 ? B : M;
  if (idCol >= 0) for (const r of rows) if (!at(r, B) && !at(r, M) && !at(r, K)) add("identity", "ask", r, idCol, { title: B >= 0 ? "Λείπει το barcode" : "Λείπει το μοντέλο", why: "Χωρίς barcode ή κωδικό μοντέλου δεν ξέρουμε ποιο προϊόν είναι.", input: { r, c: idCol, type: B >= 0 ? "barcode" : "text", label: B >= 0 ? "Barcode" : "Κωδικός μοντέλου" } });

  // 2. Barcode
  const seen = new Map<string, number>();
  if (B >= 0) for (const r of rows) {
    const v = at(r, B), digits = v.replace(/\D/g, ""), m = at(r, M) || at(r, K), mine = look.find("", at(r, M), at(r, K));
    if (!v) continue;
    // «5201990000000»: ο αριθμός που μένει όταν ξανασωθεί ένα «5,20199E+12». Τυχαίνει να έχει και σωστό ψηφίο ελέγχου
    const cut = /^\d{4,7}0{6,}$/.test(digits) && digits.length >= 12 && digits.length <= 13 && !look.find(digits, "", ""), sci = cut ? `${digits[0]},${digits.slice(1).replace(/0+$/, "")}E+${digits.length - 1}` : v, ok = cut ? null : normEan(v);
    if (ok) {
      const g = gtin14(ok)!, first = seen.get(g);
      if (first == null) seen.set(g, r);
      else add("same-barcode", "ask", r, B, { title: t.feed ? `Ίδιο barcode με το προϊόν ${first}` : `Ίδιο barcode με τη γραμμή ${first + 1}`, why: "Κάθε προϊόν έχει δικό του barcode. Διορθώστε το, ή αφήστε το έξω αν είναι το ίδιο προϊόν δύο φορές.", input: { r, c: B, type: "barcode", label: "Σωστό barcode" }, can: m ? ["clear", "skip"] : ["skip"] });
      continue;
    }
    const broken = cut || brokenBarcode(v), can: Finding["can"] = m ? ["clear"] : [], input = { r, c: B, type: "barcode" as const, label: "Σωστό barcode" }, right = normEan(mine?.barcode ?? "");
    if (!broken && (digits.length < 8 || /\p{L}/u.test(v))) { if (!m) add("barcode", "ask", r, B, { title: "Αυτό δεν είναι barcode", why: "Το barcode έχει 8, 12 ή 13 ψηφία, και το προϊόν δεν έχει ούτε κωδικό μοντέλου.", input }); continue; }
    if (right && (!broken || sciCompatible(sci, right))) add("barcode", "fix", r, B, { title: broken ? "Το Excel αλλοίωσε το barcode" : "Το barcode έχει λάθος ψηφίο", why: broken ? `Το Excel το έκανε αριθμό και έκοψε τα τελευταία ψηφία. Το βρήκαμε από το μοντέλο ${m}.` : `Το τελευταίο ψηφίο δεν βγαίνει σωστό. Αυτό έχουμε για το μοντέλο ${m}.`, sure: broken || apartDigits(digits, right) <= 2, input, can, ...set(r, B, right) });
    else add("barcode", "ask", r, B, { title: broken ? "Το Excel αλλοίωσε το barcode" : "Το barcode έχει λάθος ψηφίο", why: broken ? "Το Excel το έκανε αριθμό και χάθηκαν τα τελευταία ψηφία. Κάντε τη στήλη «Κείμενο» και δεν θα ξαναγίνει." : "Το τελευταίο ψηφίο είναι έλεγχος και δεν βγαίνει σωστό. Κάποιο ψηφίο γράφτηκε λάθος.", input, can: [...can, "skip"] });
  }

  // 3. Διαστάσεις και βάρος
  const catCols = colsOf("category"), category = (r: number) => catCols.map((c) => at(r, c)).filter(Boolean).at(-1) ?? "";
  for (const [key, s] of Object.entries(SIZES) as [keyof typeof SIZES, (typeof SIZES)["widthCm"]][]) {
    const c = col(`field:${key}`); if (c < 0) continue;
    const read = rows.flatMap((r) => { const v = at(r, c), n = v ? parseMeasure(v) : null; return n && n > 0 ? [{ r, v, n, u: unitOf(v) }] : []; });
    const plain = read.filter((x) => !x.u || x.u === s.base), mid = median(plain.map((x) => x.n)), h = unitOf(head(c)), digits = s.base === "kg" ? 3 : 1;
    // όλη η στήλη σε άλλη μονάδα: το λέει ο τίτλος, ή οι τιμές (σε σχέση με όσα ξέρουμε, ή επειδή είναι αδύνατες)
    const ratios = plain.flatMap((x) => { const o = key === "grossWeightKg" ? null : refOf.get(x.r)?.[key]; return o ? [x.n / o] : []; }), ratio = ratios.length >= 2 ? median(ratios)! * FACTOR[s.small] : 0;
    const unit = h && h !== s.base && FACTOR[h] ? h : (ratio > 0.8 && ratio < 1.25) || (plain.length >= 3 && (mid ?? 0) >= s.big) ? s.small : null;
    if (unit) {
      const edits = read.filter((x) => !x.u || x.u !== s.base).map((x) => ({ r: x.r, c, v: gr(x.n * FACTOR[x.u ?? unit], digits) }));
      const title = head(c), renamed = h ? title.replace(new RegExp(UNIT.source, "iu"), s.base) : `${title} (${s.base})`;
      if (edits.length) add("unit", "fix", headerRow, c, { title: `${s.the} είναι σε ${UNIT_WORD[unit]}`, why: h ? `Το λέει ο τίτλος της στήλης. Εμείς τα γράφουμε σε ${UNIT_WORD[s.base]}.` : `Έτσι βγαίνουν λογικοί αριθμοί. Εμείς τα γράφουμε σε ${UNIT_WORD[s.base]}.`, rows: edits.map((e) => e.r), before: list(edits.map((e) => at(e.r, c))), after: list(edits.map((e) => `${e.v} ${s.word}`)), edits: [...edits, { r: headerRow, c, v: renamed }], sure: true });
      continue;
    }
    const groups = new Map<string, number[]>();
    for (const x of plain) groups.set(category(x.r), [...(groups.get(category(x.r)) ?? []), x.n]);
    for (const x of read) {
      const same = groups.get(category(x.r)) ?? [], m = same.length >= 4 ? median(same)! : mid, others = plain.length - Number(plain.includes(x));
      const tell = (cm: number, title: string, why: string, sure: boolean) => add("size", "fix", x.r, c, { title, why, sure, input: { r: x.r, c, type: "size", label: `Σωστό, σε ${UNIT_WORD[s.base]}` }, edits: [{ r: x.r, c, v: gr(cm, digits) }], after: `${gr(cm, digits)} ${s.word}` });
      if (x.u && x.u !== s.base && FACTOR[x.u]) {
        const cm = x.n * FACTOR[x.u];
        if (!m || apart(cm, m) <= 5) tell(cm, `${s.the} είναι σε ${UNIT_WORD[x.u]}`, others ? `Στα υπόλοιπα προϊόντα του αρχείου είναι σε ${UNIT_WORD[s.base]}.` : `Εμείς τα γράφουμε σε ${UNIT_WORD[s.base]}.`, true);
        else if (apart(x.n, m) <= 5) tell(x.n, `${s.the} γράφει ${gr(x.n)} ${UNIT_WORD[x.u]}, δεν γίνεται`, `Τα άλλα προϊόντα ${same.length >= 4 ? "της ίδιας κατηγορίας" : "του αρχείου"} είναι κοντά στα ${gr(m, 0)} ${s.word}`, true);
        else add("size", "ask", x.r, c, { title: `${s.the} δεν μοιάζει σωστό`, why: `Τα άλλα προϊόντα του αρχείου είναι κοντά στα ${gr(m, 0)} ${s.word}`, input: { r: x.r, c, type: "size", label: `Σωστό, σε ${UNIT_WORD[s.base]}` }, can: ["keep", "clear", "skip"] });
      } else if (!x.u && m && others >= 4) {
        const small = x.n * FACTOR[s.small], meters = s.base === "cm" ? x.n * 100 : 0;
        if (x.n / m >= 6 && apart(small, m) <= 2.5) tell(small, `${s.the} μοιάζει γραμμένο σε ${UNIT_WORD[s.small]}`, `Τα άλλα προϊόντα του αρχείου είναι κοντά στα ${gr(m, 0)} ${s.word}`, apart(small, m) <= 1.8);
        else if (meters && m / x.n >= 25 && apart(meters, m) <= 2.5) tell(meters, `${s.the} μοιάζει γραμμένο σε μέτρα`, `Τα άλλα προϊόντα του αρχείου είναι κοντά στα ${gr(m, 0)} ${s.word}`, apart(meters, m) <= 1.8);
      }
    }
  }

  // 4. Τιμές
  const amounts = new Map<number, Map<number, number>>();
  for (const c of [P, C]) {
    if (c < 0) continue;
    const f = detectNumFormat(rows.map((r) => at(r, c))), got = new Map<number, number>(), input = (r: number) => ({ r, c, type: "money" as const, label: c === P ? "Σωστή λιανική με ΦΠΑ" : "Σωστή χονδρική χωρίς ΦΠΑ" });
    const mid = median(rows.flatMap((r) => { const v = at(r, c); return v && !ambiguousAmount(v) ? parseNumber(v, f) ?? [] : []; }));
    for (const r of rows) {
      const v = at(r, c); if (!v) continue;
      let n = parseNumber(v, f);
      if (n == null) { add("amount", "ask", r, c, { title: c === P ? "Η λιανική δεν είναι αριθμός" : "Η χονδρική δεν είναι αριθμός", why: "Γράψτε το ποσό, ή αφήστε το κενό αν δεν έχει βγει ακόμη τιμή.", input: input(r), can: ["clear", "skip"] }); continue; }
      if (ambiguousAmount(v) && mid) { // «1,299»: χιλιάδες ή υποδιαστολή; το λένε οι άλλες τιμές
        const whole = Number(v.replace(/[^\d]/g, "")), part = Number(v.replace(/[^\d.,]/g, "").replace(",", ".")), pick = apart(whole, mid) <= apart(part, mid) ? whole : part, plain = v.includes(",") ? part : whole;
        if (pick !== plain) add("thousands", "fix", r, c, { title: "Το ποσό διαβάζεται με δύο τρόπους", why: `Από τις υπόλοιπες τιμές του αρχείου καταλαβαίνουμε ${gr(pick)} €.`, sure: apart(pick, mid) <= 10, input: input(r), ...set(r, c, gr(pick)) });
        n = pick;
      }
      if (n > 0) got.set(r, n);
    }
    amounts.set(c, got);
  }
  if (P >= 0) {
    const rrp = amounts.get(P)!, cost = amounts.get(C), pairs = cost ? rows.filter((r) => rrp.has(r) && cost.has(r)) : [], low = pairs.filter((r) => rrp.get(r)! < cost!.get(r)!);
    if (low.length >= 3 && low.length * 2 >= pairs.length) add("swap", "fix", headerRow, P, { title: "Λιανική και χονδρική μοιάζουν ανάποδα", why: `Στα ${low.length} από τα ${pairs.length} προϊόντα η λιανική βγαίνει μικρότερη από τη χονδρική.`, rows: low, before: `${head(P)}: λιανική · ${head(C)}: χονδρική`, after: `${head(P)}: χονδρική · ${head(C)}: λιανική`, columns: { [P]: { kind: "cost" }, [C]: { kind: "rrp" } } });
    else for (const r of low) add("price", "ask", r, P, { title: "Η λιανική είναι μικρότερη από τη χονδρική", why: `Στο ${t.feed ? `πεδίο ${head(C)}` : cellName(r, C)} η χονδρική είναι ${gr(cost!.get(r)!)} €. Μάλλον κάποια από τις δύο γράφτηκε λάθος και δεν μπορούμε να μαντέψουμε ποια.`, input: { r, c: P, type: "money", label: "Σωστή λιανική με ΦΠΑ" }, can: ["keep", "skip"] });
    // χωρίς ΦΠΑ: το λέει ο τίτλος, ή όλες οι τιμές είναι στο 81% όσων έχει σήμερα το eshop
    const said = /χωρις (το )?φπα|προ φπα|πλεον φπα|excl|ex\.? ?vat|without[ _]?vat|\bnet\b/.test(fold(head(P))), now = rows.flatMap((r) => { const o = refOf.get(r)?.price; return o && rrp.has(r) ? [rrp.get(r)! / o] : []; }), near = now.filter((x) => x > 0.79 && x < 0.825).length;
    if (rrp.size && (said || (near >= 5 && near >= now.length * 0.7))) {
      const edits = [...rrp].map(([r, n]) => ({ r, c: P, v: gr(n * VAT) })), title = head(P).replace(/(χωρ[ιί]ς (το )?ΦΠΑ|προ ΦΠΑ|πλέον ΦΠΑ|excl\.? ?vat|ex\.? ?vat|without[ _]?vat)/iu, "με ΦΠΑ");
      add("vat", "fix", headerRow, P, { title: "Οι λιανικές μοιάζουν χωρίς ΦΠΑ", why: said ? "Το λέει ο τίτλος της στήλης. Στο κατάστημα η τιμή φαίνεται με ΦΠΑ 24%." : "Είναι όλες περίπου 19% κάτω από τις σημερινές στο euronics.gr, όσο ακριβώς ο ΦΠΑ.", rows: edits.map((e) => e.r), before: list(edits.map((e) => at(e.r, P))), after: list(edits.map((e) => `${e.v} €`)), edits: [...edits, { r: headerRow, c: P, v: title === head(P) ? `${title} με ΦΠΑ` : title }], sure: said });
    }
    const empty = rows.filter((r) => !at(r, P) || parseNumber(at(r, P), "el") === 0);
    if (empty.length) add("no-price", "tip", headerRow, P, { title: `${many(empty.length, "προϊόν", "προϊόντα")} χωρίς λιανική`, why: "Περνούν και έτσι. Χωρίς τιμή όμως ένα νέο προϊόν δεν μπορεί να πουληθεί.", rows: empty, before: empty.slice(0, 6).map((r) => (t.feed ? at(r, M) || at(r, B) || `προϊόν ${r}` : cellName(r, P))).join(", ") + (empty.length > 6 ? " …" : ""), can: [] });
  }

  // 5. Όνομα, μόνο σε νέα προϊόντα: στα υπόλοιπα κρατάμε αυτό που έχει ήδη το κατάστημα
  const brands = [...new Set(refs.map((x) => x.brand).filter(Boolean))], brandCol = col("brand"), fresh = rows.filter((r) => !refOf.get(r));
  if (N < 0 && fresh.length) found.push({ id: "name-col", rule: "name-col", level: "ask", title: t.feed ? "Δεν βρήκαμε πεδίο με το όνομα" : "Δεν βρήκαμε στήλη με το όνομα", why: `${many(fresh.length, "προϊόν είναι νέο", "προϊόντα είναι νέα")} για το euronics.gr και χρειάζεται όνομα. ${t.feed ? "Δείξτε μας ποιο πεδίο το έχει, ή προσθέστε το στο XML." : "Δείξτε μας ποια στήλη το έχει, ή προσθέστε την στο αρχείο."}`, cell: t.feed ? "πεδία" : "στήλες", col: -1, rows: fresh, before: "", sure: false, by: "tool", can: [col("field:descText") >= 0 ? "keep" : "skip"] });
  const odd: number[] = [];
  if (N >= 0) for (const r of fresh) {
    const v = at(r, N), input = { r, c: N, type: "text" as const, label: "Όνομα όπως θα το έλεγε ο πελάτης" };
    if (!v) { add("name", "ask", r, N, { title: "Λείπει το όνομα", why: "Το προϊόν είναι νέο για το euronics.gr.", input }); continue; }
    // «WASHER-DRY HSN 8/5KG». Ένα κινητό όμως το ψάχνουν ακριβώς έτσι: «SAMSUNG GALAXY S25»
    const letters = v.replace(/[^\p{L}]/gu, "");
    if (letters !== letters.toUpperCase() || BY_NAME.test(fold(category(r)))) continue;
    const brand = at(r, brandCol) || (brands.length === 1 ? brands[0]! : ""), cat = category(r).split(/\s*[>›/]\s*/).at(-1)!, noun = singular(cat), m = at(r, M);
    if (!brand || !m || !noun || !/\p{Script=Greek}/u.test(noun)) { odd.push(r); continue; }
    const sizes = [...new Set((v.match(SIZE_WORDS) ?? []).map((x) => x.trim()))].join(", ");
    add("name", "fix", r, N, { title: "Όνομα που δεν το καταλαβαίνει ο πελάτης", why: "Το φτιάξαμε από τη μάρκα, την κατηγορία και το μοντέλο, για να το βρίσκει όποιος ψάχνει.", sure: true, input, ...set(r, N, `${brand} ${noun} ${m}${sizes ? `, ${sizes}` : ""}`) });
  }
  if (odd.length) add("name-tip", "tip", headerRow, N, { title: "Ονόματα που δεν τα ψάχνει ο πελάτης", why: "Γράψτε με μικρά γράμματα τη μάρκα, τι είναι και το μοντέλο, π.χ. «Hisense Ψυγειοκαταψύκτης RB645N4BIC». Αν τα αφήσετε έτσι, θα τα γράψουμε εμείς.", rows: odd, before: list(odd.map((r) => at(r, N))), can: [] });

  // 6. Φωτογραφίες
  for (const c of colsOf("media:image")) {
    const files: number[] = [];
    for (const r of rows) {
      const v = at(r, c); if (!v) continue;
      const urls = urlsOf(v);
      if (!urls.length) { files.push(r); continue; }
      const bad = urls.find((u) => links[u] && !links[u].ok); if (!bad) continue;
      const x = links[bad], input = { r, c, type: "url" as const, label: "Σύνδεσμος που ανοίγει την εικόνα" };
      if (x.use) add("photo", "fix", r, c, { title: "Ο σύνδεσμος ανοίγει σελίδα, όχι την εικόνα", why: "Βρήκαμε τον σύνδεσμο που δίνει κατευθείαν την εικόνα.", sure: true, input, ...set(r, c, v.replace(bad, x.use)) });
      else add("photo", "ask", r, c, { title: "Η φωτογραφία δεν ανοίγει", why: x.why ?? "Δοκιμάστε τον σύνδεσμο σε ανώνυμο παράθυρο.", input, can: ["clear", "skip"] });
    }
    if (files.length) add("photo-name", "tip", headerRow, c, { title: "Ονόματα αρχείων αντί για συνδέσμους", why: "Ανεβάστε τις ίδιες τις φωτογραφίες στο αίτημα, με αυτά τα ονόματα. Θα τις ταιριάξουμε.", rows: files, before: list(files.map((r) => at(r, c))), can: [] });
  }

  // 7. Χρώμα με συντομογραφία
  for (const c of Object.keys(columns).map(Number)) {
    const x = columns[c]; if (x.kind !== "spec" || !/^(χρωμα|colou?r)/.test(fold(x.label))) continue;
    const edits = rows.flatMap((r) => { const v = at(r, c), to = COLORS[fold(v)] ?? canonValue("Χρώμα", v).value; return v && to !== v ? [{ r, c, v: to }] : []; });
    if (edits.length) add("color", "tip", headerRow, c, { title: "Χρώματα όπως τα ψάχνει ο πελάτης", why: "Στα φίλτρα του καταστήματος ο πελάτης διαλέγει τη λέξη του χρώματος.", rows: edits.map((e) => e.r), before: list([...new Set(edits.map((e) => at(e.r, c)))]), after: list([...new Set(edits.map((e) => e.v))]), edits, sure: true, can: ["keep"] });
  }

  // Δικές μας προτάσεις
  for (const p of t.proposals ?? []) if (txt(cells[p.r]?.[p.c]) !== p.after && !skipped.has(p.r) && !kept.has(p.id)) {
    // η πρόταση του ανθρώπου παίρνει τη θέση του ευρήματος στο ίδιο κελί· αν δεν τη δεχτεί, το εύρημα ξαναφαίνεται
    const same = found.findIndex((f) => f.level !== "tip" && f.col === p.c && f.rows.length === 1 && f.rows[0] === p.r && f.rule !== "ours"); if (same >= 0) found.splice(same, 1);
    found.push({ id: p.id, rule: "ours", level: "fix", title: `Πρόταση της Euronics: ${head(p.c) || cellName(p.r, p.c)}`, why: p.why, cell: where(p.r, p.c), col: p.c, rows: [p.r], before: at(p.r, p.c), sure: false, by: p.by, input: { r: p.r, c: p.c, type: inputOf(columnKey(columns[p.c])), label: "Δική σας τιμή" }, can: ["keep"], ...set(p.r, p.c, p.after) });
  }

  const findings = found.filter((f) => !kept.has(f.id)), state = new Map<number, RowState>();
  for (const f of findings) if (f.level !== "tip") for (const r of f.rows) if (state.get(r) !== "ask") state.set(r, f.level);
  const out = rows.map((r) => ({ r, s: state.get(r) ?? ("ready" as RowState), ref: refOf.get(r) ?? null })), n = (s: RowState) => out.filter((x) => x.s === s).length;
  return { problem: null, total: rows.length, ready: n("ready"), fix: n("fix"), ask: n("ask"), known: rows.length - fresh.length, rows: out, findings };
}

/** Σε πόσα ψηφία διαφέρουν δύο barcode ίδιου μήκους (αλλιώς 99). */
const apartDigits = (a: string, b: string) => (a.length !== b.length ? 99 : [...a].filter((x, i) => x !== b[i]).length);
export const urlsOf = (cell: string) => cell.split(/[\s,;|]+/).filter((u) => /^https?:\/\/\S+$/i.test(u));
const BY_NAME = /κινητ|smartphone|tablet|υπολογιστ|laptop|notebook|κονσολ|παιχνιδ|smartwatch|αξεσουαρ|accessor/;
const SIZE_WORDS = /\d+(?:[.,]\d+)?(?:\s?[/x×]\s?\d+(?:[.,]\d+)?)?\s?(?:kg|lt|btu|gb|tb|″|")(?!\p{L})/giu;

/** Σύνδεσμος κοινού φακέλου → διεύθυνση που δίνει κατευθείαν την εικόνα. Την προτείνουμε μόνο αφού ανοίξει. */
export function directImage(url: string): string | null {
  let u: URL; try { u = new URL(url); } catch { return null; }
  const id = /(^|\.)google\.com$/.test(u.hostname) ? /\/d\/([\w-]{15,})/.exec(u.pathname)?.[1] ?? u.searchParams.get("id") : null;
  if (id) return `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}`;
  if (!/(^|\.)dropbox\.com$/.test(u.hostname) || u.searchParams.get("raw") === "1") return null;
  u.searchParams.delete("dl"); u.searchParams.set("raw", "1");
  return u.href;
}

/** «Ψυγειοκαταψύκτες» → «Ψυγειοκαταψύκτης», «Πλυντήρια-στεγνωτήρια» → «Πλυντήριο-στεγνωτήριο». Ό,τι δεν είναι σίγουρο → null. */
export function singular(plural: string): string | null {
  const RULES: [RegExp, string][] = [[/^Τηλεοράσεις$/, "Τηλεόραση"], [/εία$/, "είο"], [/ήρια$/, "ήριο"], [/ικά$/, "ικό"], [/κτες$/, "κτης"], [/τήρες$/, "τήρας"], [/ίες$/, "ία"], [/([έύίόάή][^\s]*[ζνπλρδσ])ες$/, "$1α"], [/νοι$/, "νος"]];
  const one = (w: string) => { for (const [re, to] of RULES) if (re.test(w)) return w.replace(re, to); return null; };
  const [first, ...rest] = plural.trim().split(/\s+/);
  if (!first || rest.some((w) => !/(ων|ών|ού|ής|άτων|ίου)$/.test(w))) return null; // «Εστίες αυτόνομες»: και το επίθετο θέλει αλλαγή
  const parts = first.split("-").map(one);
  return parts.every(Boolean) ? [parts.join("-"), ...rest].join(" ") : null;
}

// ---------- Προεπισκόπηση ----------
export interface Shown { value: string; cell: string }
export interface Preview { r: number; name: Shown | null; model: Shown | null; barcode: Shown | null; price: Shown | null; brand: Shown | null; category: Shown | null; desc: Shown | null; photos: { url: string; cell: string }[]; specs: { label: string; value: string; cell: string }[]; /** όλα τα κελιά της γραμμής που διαβάζουμε */ line: { cell: string; head: string; label: string; value: string }[]; /** τι θα βοηθούσε να πουλήσει */ miss: string[]; /** από 7 βασικά */ have: number; of: number }

/** Ό,τι καταλάβαμε από μία γραμμή, με το κελί από όπου ήρθε κάθε στοιχείο. Στα προϊόντα που έχουμε ήδη, όνομα και φωτογραφία συμπληρώνονται από το κατάστημα με κελί «». */
export function previewRow(t: Pick<Table, "cells" | "headerRow" | "columns" | "links" | "feed">, r: number, ref?: Pick<Ref, "title" | "brand"> | null): Preview {
  const { cells, headerRow, columns } = t, head = (c: number) => txt(cells[headerRow]?.[c]), cellOf = (c: number) => (t.feed ? head(c) : cellName(r, c));
  const cs = Object.keys(columns).map(Number).filter((c) => columns[c].kind !== "ignore").sort((a, b) => a - b), by = (key: string) => cs.filter((c) => columnKey(columns[c]) === key);
  const show = (c: number | undefined): Shown | null => { const v = c == null ? "" : val(cells[r]?.[c]); return v ? { value: v, cell: cellOf(c!) } : null; }, one = (key: string) => by(key).map(show).find(Boolean) ?? null;
  const specs: Preview["specs"] = [], push = (label: string, value: string, cell: string) => { if (value && !specs.some((s) => fold(s.label) === fold(label))) specs.push({ label, value, cell }); };
  for (const [key, label, unit] of [["widthCm", "Πλάτος", "εκ."], ["heightCm", "Ύψος", "εκ."], ["lengthCm", "Βάθος", "εκ."], ["weightKg", "Βάρος", "κιλά"]]) { const x = one(`field:${key}`), n = x && parseMeasure(x.value); if (x) push(label, n && !unitOf(x.value) ? `${gr(n)} ${unit}` : x.value, x.cell); }
  for (const c of cs) {
    const x = columns[c], v = val(cells[r]?.[c]), cell = cellOf(c); if (!v) continue;
    if (x.kind === "composite" && x.decode) for (const [k, n] of Object.entries(decodeComposite(v, x.decode, { "field:widthCm": "cm", "field:heightCm": "cm", "field:lengthCm": "cm" }).values)) push(AXIS[axisOf(k)]?.[0] ?? "Διάσταση", `${gr(Number(n))} εκ.`, cell);
    if (x.kind === "spec") push(x.label, canonValue(x.label, v).value, cell);
    if (x.kind === "specCell") for (const p of parseSpecCell(v).pairs) push(p.label, canonValue(p.label, p.value).value, cell);
  }
  const months = one("field:guaranteeMonths"); if (months) push("Εγγύηση", /\p{L}/u.test(months.value) ? months.value : `${months.value} μήνες`, months.cell);
  const photos = by("media:image").flatMap((c) => urlsOf(val(cells[r]?.[c])).filter((u) => t.links?.[u]?.ok !== false).map((url) => ({ url, cell: cellOf(c) })));
  const name = one("field:name") ?? (ref ? { value: ref.title, cell: "" } : null), desc = one("field:descText"), category = by("category").map(show).filter(Boolean).at(-1) ?? null, price = one("rrp");
  const has = (l: string) => specs.some((s) => s.label === l), energy = !!category && hasEnergyLabel(category.value);
  const want: [boolean, string][] = [
    [!!price, "Λιανική τιμή με ΦΠΑ"], [photos.length >= 3, photos.length ? "Τρεις ή περισσότερες φωτογραφίες" : "Φωτογραφία σε λευκό φόντο, χωρίς λόγια πάνω"],
    [(desc?.value.length ?? 0) >= 120, "Περιγραφή δύο ή τριών προτάσεων"], [has("Πλάτος") && has("Ύψος") && has("Βάθος"), "Πλάτος, ύψος και βάθος, για να δει ο πελάτης αν χωρά"],
    [specs.filter((s) => !["Πλάτος", "Ύψος", "Βάθος", "Βάρος"].includes(s.label)).length >= 5, "Πέντε ή περισσότερα χαρακτηριστικά, πέρα από τις διαστάσεις"], ...(energy ? [[specs.some((s) => isClassKey(s.label)), "Ενεργειακή κλάση: είναι υποχρεωτική από τον νόμο"] as [boolean, string]] : []),
  ];
  return {
    r, name, model: one("field:factoryCode"), barcode: one("field:barcode"), price, brand: one("brand") ?? (ref?.brand ? { value: ref.brand, cell: "" } : null), category, desc, photos, specs,
    line: cs.map((c) => ({ cell: cellOf(c), head: head(c), label: columnLabel(columns[c]), value: val(cells[r]?.[c]) })), miss: want.filter(([ok]) => !ok).map(([, s]) => s), have: want.filter(([ok]) => ok).length, of: want.length,
  };
}

/** Οι γραμμές που δείχνουν καλύτερα τι μπορεί να γίνει: πρώτα όσες έχουν φωτογραφία, μετά οι πιο γεμάτες. */
export function bestRows(t: Pick<Table, "cells" | "columns" | "links">, rows: number[], n = 6): number[] {
  const cs = Object.keys(t.columns).map(Number).filter((c) => t.columns[c].kind !== "ignore"), img = cs.filter((c) => columnKey(t.columns[c]) === "media:image");
  const score = (r: number) => cs.filter((c) => val(t.cells[r]?.[c])).length + (img.some((c) => urlsOf(val(t.cells[r]?.[c])).some((u) => t.links?.[u]?.ok !== false)) ? 100 : 0);
  return rows.map((r) => [r, score(r)] as const).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, n).map(([r]) => r);
}

/** Τρεις δοκιμές στη σειρά χωρίς να μεγαλώσει το ποσοστό των έτοιμων: θέλει βοήθεια από εμάς. */
export function isStuck(tests: { total: number; ready: number }[]): boolean {
  const last = tests.slice(-3).map((x) => (x.total ? x.ready / x.total : 0));
  return last.length === 3 && last[2] < 1 && last[1] <= last[0] && last[2] <= last[1];
}
