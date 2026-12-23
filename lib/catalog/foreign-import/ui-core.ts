import type { FieldKey } from "@/lib/catalog/supplier-sheet";
import { detectHeaderRow, unknownHeader, suggestTarget, UserError, PREVIEW_CELL, COMPOSITE_UNITS, type ComposeField, type ComposePart, type CatSpecs, type SpecCellMap, type SpecValueMap, type MappingConfig, type SavedConfig, type SavedPrice, type Target } from "@/lib/catalog/foreign-import/core";
import type { WebExcludedChoice, WebExcludedOpts } from "@/lib/catalog/foreign-import/plan-core";
import type { CompositeDecode } from "@/lib/data-import";
import { hierarchyLinks, hierarchyChain, columnProfile, sameKey, sameShareKeys, contentFinding, isLongGreek, type HierLink, type ColProfile, type ContentFinding } from "@/lib/data-import";
import { normPolicy } from "@/lib/catalog/xml-import/policy-core";

/** Οι επιλογές τιμής του βήματος 3 όπως έρχονται από τον browser → έγκυρες (λάθος ή απουσία = προεπιλογές). */
export function parsePrice(raw: unknown): SavedPrice {
  const p = normPolicy(raw);
  return { priceMode: (raw as { priceMode?: unknown } | null)?.priceMode === "retail" ? "retail" : "cost", vatIncluded: p.vatIncluded, markupPercent: p.markupPercent };
}

/**
 * Εισαγωγή από ξένο Excel — καθαρά κομμάτια της οθόνης (χωρίς βάση, server-only ή React): τι στέλνει ο έλεγχος αρχείου
 * στον browser, κωδικοποίηση στόχων για τα <select>, έλεγχος της αντιστοίχισης που έρχεται από τον browser, αυτόματη
 * αντιστοίχιση ονομάτων μάρκας/κατηγορίας.
 */
export const PREVIEW_ROWS = 40;
const PREVIEW_COLS = 200; // όσες και οι στήλες: οι επικεφαλίδες της προεπισκόπησης ορίζουν τις προτάσεις και την αποθηκευμένη αντιστοίχιση
const MAX_COLS = 200;
/** Πάνω από τόσες διαφορετικές τιμές η στήλη δεν είναι μάρκα/κατηγορία — δεν στέλνονται τιμές. */
export const MAX_VALUES = 300;

/** Διαφορετικές τιμές μιας στήλης με τον τελευταίο δείκτη γραμμής όπου εμφανίζονται (για να κρυφτούν όσες είναι μόνο πάνω από την επικεφαλίδα). */
export type ColValues = { many: true } | { many?: false; values: { v: string; last: number; /** πόσες φορές εμφανίζεται */ n?: number }[] };
export type SavedMappingRef = { id: string; name: string; config: SavedConfig };
/** Μία από τις «Πρόσφατες εισαγωγές» (ImportJob) όπως τη δείχνει η οθόνη. */
export type RecentJob = { id: string; fileName: string; status: string; createdAt: string; counts: { update: number; unchanged: number; new: number; waiting: number; problem: number }; applied: { done?: number; waiting?: number; pending?: number; errors?: number } | null };
/**
 * `links`: στήλες-υποκατηγορίες (γονιός → παιδί) · `profiles`: σύνοψη περιεχομένου ανά στήλη · `same`: [a, b, μερίδιο] ζεύγη στηλών με ίδιες
 * τιμές (≥ 50% των γραμμών της a). Από ΟΛΕΣ τις γραμμές κάτω από την προτεινόμενη επικεφαλίδα· προαιρετικά (παλιές απαντήσεις).
 */
/** `vertical`: το φύλλο ήταν κάθετος κατάλογος (ένα προϊόν ανά μπλοκ «χαρακτηριστικό | τιμή») και γύρισε σε πίνακα πριν διαβαστεί. */
export type InspectSheet = { name: string; rowCount: number; headerRow: number; preview: string[][]; cols: ColValues[]; mapping: SavedMappingRef | null; links?: HierLink[]; profiles?: ColProfile[]; same?: [number, number, number][]; vertical?: { products: number; labels: number } };

const txt = (v: unknown) => (v == null ? "" : String(v)).trim();
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Ό,τι χρειάζεται η οθόνη από ένα φύλλο: πλήθος γραμμών, προτεινόμενη επικεφαλίδα, οι πρώτες 40 γραμμές (κομμένες) και οι τιμές ανά στήλη. */
export function inspectSheet(matrix: string[][]): Omit<InspectSheet, "name" | "mapping"> {
  const width = Math.min(MAX_COLS, Math.max(0, ...matrix.map((r) => r?.length ?? 0)));
  const cols: ColValues[] = [];
  for (let c = 0; c < width; c++) {
    const last = new Map<string, number>(), count = new Map<string, number>();
    let many = false;
    for (let r = 0; r < matrix.length && !many; r++) {
      const v = txt(matrix[r]?.[c]);
      if (!v) continue;
      if (!last.has(v) && last.size >= MAX_VALUES) many = true; else { last.set(v, r); count.set(v, (count.get(v) ?? 0) + 1); }
    }
    cols.push(many ? { many: true } : { values: [...last].map(([v, l]) => ({ v, last: l, n: count.get(v)! })).sort((a, b) => a.v.localeCompare(b.v, "el")) });
  }
  const preview = matrix.slice(0, PREVIEW_ROWS).map((r) => (r ?? []).slice(0, PREVIEW_COLS).map((c) => cut(txt(c), PREVIEW_CELL)));
  const headerRow = detectHeaderRow(matrix), data = matrix.slice(headerRow + 1).map((r) => (r ?? []).slice(0, width).map(txt));
  const colOf = (i: number) => data.map((r) => r[i] ?? "");
  const profiles = Array.from({ length: width }, (_, i) => columnProfile(colOf(i)));
  // ίδιες τιμές με το «Όνομα» (μόνο αυτό διαβάζει το smartColumns): στήλες κειμένου (μέσο μήκος ≥ 8), έως 30, κλειδιά μία φορά ανά στήλη
  const text = profiles.map((p, i) => [p, i] as const).filter(([p]) => p.meanLen >= 8).slice(0, 30).map(([, i]) => i);
  const head = matrix[headerRow] ?? [];
  // ίδια κλήση με τον οδηγό (επικεφαλίδα + δείγματα), ώστε η στήλη «Όνομα» να είναι η ίδια και στα δύο
  const names = text.filter((i) => { const t = suggestTarget(txt(head[i]), samplesOf({ cols, preview }, i, headerRow).slice(0, 300)); return t.kind === "field" && t.key === "name"; });
  const keys = new Map<number, string[]>(), keysOf = (i: number) => keys.get(i) ?? keys.set(i, colOf(i).map(sameKey)).get(i)!;
  const same: [number, number, number][] = [];
  // πρώτα δείγμα 200 γραμμών (φθηνό): στήλη με < 30% ίδιες εκεί δεν φτάνει το 50% — δεν κανονικοποιείται όλη
  const probes = new Map<number, string[]>(), probe = (i: number) => probes.get(i) ?? probes.set(i, data.slice(0, 200).map((r) => sameKey(r[i] ?? ""))).get(i)!;
  for (const b of names) for (const a of text) {
    if (a === b || sameShareKeys(probe(a), probe(b)) < 0.3) continue;
    const sh = sameShareKeys(keysOf(a), keysOf(b));
    if (sh >= 0.5) same.push([a, b, Math.round(sh * 1000) / 1000]);
  }
  return {
    rowCount: matrix.filter((r) => r?.some((c) => txt(c))).length,
    headerRow,
    links: hierarchyLinks(data), profiles, same,
    // Κομμένα κελιά μόνο για εμφάνιση/μέγεθος· τα κλειδιά επικεφαλίδων (υπογραφή, αποθηκευμένη αντιστοίχιση) αγνοούν το «…» (core: headKey)
    preview,
    cols,
  };
}

/** Οι τιμές της στήλης που εμφανίζονται κάτω από την επικεφαλίδα (null = πάρα πολλές για αντιστοίχιση). */
/** Οι τιμές κάτω από την επικεφαλίδα με το πλήθος τους (για ερωτήσεις τύπου «τι σημαίνει κάθε τιμή»)· null = πάρα πολλές. */
export function countsAfter(col: ColValues | undefined, headerRow: number): { value: string; count: number }[] | null {
  if (!col) return [];
  if (col.many) return null;
  return col.values.filter((x) => x.last > headerRow).map((x) => ({ value: x.v, count: x.n ?? 1 }));
}

/** Δείγματα κελιών μιας στήλης κάτω από την επικεφαλίδα: οι διαφορετικές τιμές, αλλιώς (πάρα πολλές) οι γραμμές της προεπισκόπησης. */
export const samplesOf = (sh: Pick<InspectSheet, "cols" | "preview">, i: number, hr: number) => valuesAfter(sh.cols[i], hr) ?? sh.preview.slice(hr + 1).map((r) => (r[i] ?? "").trim()).filter(Boolean);

export function valuesAfter(col: ColValues | undefined, headerRow: number): string[] | null {
  if (!col) return [];
  if (col.many) return null;
  return col.values.filter((x) => x.last > headerRow).map((x) => x.v);
}

// ---------- Στόχοι ----------

export const FIELD_KEYS: FieldKey[] = ["mtrl", "code", "name", "webName", "availText", "extWarranty", "barcode", "factoryCode", "shortDesc", "descText", "guaranteeMonths", "widthCm", "heightCm", "lengthCm", "weightKg", "grossWeightKg"];

/** Τιμή <option> για έναν στόχο: "field:name", "spec", "media:image", "brand", … */
export function encodeTarget(t: Target): string {
  switch (t.kind) {
    case "field": return `field:${t.key}`;
    case "media": return `media:${t.type}`;
    case "spec": return t.site ? "siteSpec" : "spec";
    default: return t.kind;
  }
}

/** Αντίστροφο του encodeTarget· το χαρακτηριστικό παίρνει την ετικέτα που δίνεται. Άγνωστο → αγνόηση. */
export function decodeTarget(s: string, label = ""): Target {
  const [k, sub] = s.split(":");
  if (k === "field" && FIELD_KEYS.includes(sub as FieldKey)) return { kind: "field", key: sub as FieldKey };
  if (k === "media" && (sub === "image" || sub === "banner" || sub === "video")) return { kind: "media", type: sub };
  if (k === "spec") return { kind: "spec", label };
  if (k === "siteSpec") return { kind: "spec", label, site: true };
  if (k === "brand" || k === "category" || k === "unit" || k === "mark" || k === "cost" || k === "rrp" || k === "webPrice" || k === "initialPrice" || k === "availability" || k === "specCell" || k === "supplierStatus" || k === "composite") return { kind: k };
  return { kind: "ignore" };
}

/** Στήλες με στόχο «Κωδικός είδους» όταν είναι ≥ 2: ο οδηγός ρωτά ποια είναι ο δικός μας κωδικός (αλλιώς κερδίζει σιωπηλά η πρώτη). */
/**
 * categoryMap που στέλνεται: οι τιμές της στήλης κατηγορίας + οι γραφές των διαδρομών του φύλλου. `pathRaws` null = οι διαδρομές δεν
 * φορτώθηκαν ακόμη (π.χ. η καρτέλα δεν άνοιξε): οι αποθηκευμένες αποφάσεις πάνε όλες, αλλιώς θα χάνονταν σιωπηλά.
 */
export function categoryMapFor(map: Record<string, string | null>, vals: string[], pathRaws: Set<string> | null): Record<string, string | null> {
  const pick = (vs: Iterable<string>) => Object.fromEntries([...vs].map((v) => [v, map[v] ?? null]));
  return pathRaws ? pick(new Set([...vals, ...pathRaws])) : { ...map, ...pick(vals) };
}
export const codeQuestion = (cols: Record<number, string>): number[] => { const c = Object.entries(cols).filter(([, t]) => t === "field:code").map(([i]) => Number(i)); return c.length >= 2 ? c : []; };
/** Απάντηση: η `keep` μένει κωδικός, οι άλλες στήλες-κωδικοί αγνοούνται (κωδικός του προμηθευτή)· null = καμία (εύρεση με μάρκα + κωδικό κατασκευαστή). */
export const answerCodes = (cols: Record<number, string>, keep: number | null): Record<number, string> => Object.fromEntries(Object.entries(cols).map(([i, t]) => [i, t === "field:code" && Number(i) !== keep ? "ignore" : t]));

// ---------- Έλεγχος αντιστοίχισης από τον browser ----------

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const idOrNull = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

function parseTarget(v: unknown): Target | null {
  if (!isObj(v) || typeof v.kind !== "string") return null;
  if (v.kind === "spec") {
    const label = txt(v.label);
    if (!label) throw new UserError("Κάθε στήλη-χαρακτηριστικό χρειάζεται ετικέτα.");
    if (label.length > 80) throw new UserError("Η ετικέτα χαρακτηριστικού έχει έως 80 χαρακτήρες.");
    return v.site === true ? { kind: "spec", label, site: true } : { kind: "spec", label };
  }
  if (v.kind === "composite") return v.decode == null ? { kind: "composite" } : { kind: "composite", decode: parseDecode(v.decode) };
  const t = decodeTarget(v.kind === "field" ? `field:${v.key}` : v.kind === "media" ? `media:${v.type}` : v.kind);
  return t.kind === "ignore" && v.kind !== "ignore" ? null : t;
}

const SEPARATORS = new Set(["x", "/", "|", ";", ",", "-"]);
const UNIT = /^[\p{L}°%"″][\p{L}\d²³.]{0,7}$/u;
/** Αποκωδικοποίηση σύνθετου κελιού: έως 6 κομμάτια, στόχος = πεδίο με μονάδα (διαστάσεις, βάρος), «spec:Ετικέτα», «ignore» ή κενό. */
function parseDecode(v: unknown): CompositeDecode {
  const bad = () => new UserError("Μη έγκυρη αποκωδικοποίηση σύνθετης στήλης.");
  if (!isObj(v) || !SEPARATORS.has(v.separator as string) || !Array.isArray(v.parts) || !v.parts.length || v.parts.length > 6) throw bad();
  const unit = (u: unknown) => { if (u == null || u === "") return undefined; if (typeof u !== "string" || !UNIT.test(u)) throw bad(); return u; };
  const parts = v.parts.map((p) => {
    if (!isObj(p) || typeof p.target !== "string") throw bad();
    const t = p.target.trim(), spec = t.startsWith("spec:") ? txt(t.slice(5)) : null;
    if (!(t === "" || t === "ignore" || Object.hasOwn(COMPOSITE_UNITS, t) || (spec && spec.length <= 80))) throw bad();
    const u = unit(p.unit);
    return { target: spec ? `spec:${spec}` : t, ...(u ? { unit: u } : {}) };
  });
  const d = unit(v.defaultUnit);
  return { separator: v.separator as string, parts, ...(d ? { defaultUnit: d } : {}) };
}

/** Ετικέτα κελιού (labelNorm) → αποκωδικοποίηση σύνθετης τιμής· έως 200 ετικέτες. */
function parseCellDecode(v: unknown): Record<string, CompositeDecode> {
  if (v == null) return {};
  if (!isObj(v) || Object.keys(v).length > 200) throw new UserError("Μη έγκυρη αποκωδικοποίηση ετικετών.");
  return Object.fromEntries(Object.entries(v).filter(([k]) => k.trim() && k.length <= 120).map(([k, d]) => [k, parseDecode(d)]));
}

function parseMap(v: unknown): Record<string, string | null> {
  if (v == null) return {};
  if (!isObj(v)) throw new UserError("Μη έγκυρη αντιστοίχιση τιμών.");
  const out: Record<string, string | null> = {};
  for (const [k, x] of Object.entries(v).slice(0, 5000)) if (k.trim()) out[k] = idOrNull(x);
  return out;
}

const COMPOSE_KEYS = new Set(["name", "shortDesc", "descText"]);
/** Σύνθετα πεδία από τον browser: έως 10, έως 12 κομμάτια το καθένα, κείμενο έως 80 χαρακτήρες. Χωρίς κομμάτια → παραλείπεται. */
function parseCompose(v: unknown): ComposeField[] {
  if (v == null) return [];
  if (!Array.isArray(v) || v.length > 10) throw new UserError("Μη έγκυρα σύνθετα πεδία.");
  return v.flatMap((f): ComposeField[] => {
    if (!isObj(f) || !isObj(f.target) || !Array.isArray(f.parts) || f.parts.length > 12) throw new UserError("Μη έγκυρο σύνθετο πεδίο.");
    const t = f.target;
    let target: ComposeField["target"];
    if (t.kind === "field" && typeof t.key === "string" && COMPOSE_KEYS.has(t.key)) target = { kind: "field", key: t.key as "name" };
    else if (t.kind === "spec" && txt(t.label) && txt(t.label).length <= 80) target = { kind: "spec", label: txt(t.label) };
    else throw new UserError("Κάθε σύνθετο πεδίο χρειάζεται προορισμό (και ετικέτα, αν είναι χαρακτηριστικό).");
    const parts = f.parts.map((p): ComposePart => {
      if (isObj(p) && p.kind === "brand") return { kind: "brand" };
      if (isObj(p) && p.kind === "text" && typeof p.text === "string" && p.text.length <= 80) return { kind: "text", text: p.text };
      if (isObj(p) && p.kind === "col" && Number.isInteger(p.col) && (p.col as number) >= 0 && (p.col as number) < MAX_COLS) return { kind: "col", col: p.col as number };
      throw new UserError("Μη έγκυρο κομμάτι σε σύνθετο πεδίο.");
    });
    return parts.length ? [{ target, parts }] : [];
  });
}

/** Στήλες διαδρομής κατηγορίας: έως 6 διαφορετικές στήλες. */
function parsePath(v: unknown): number[] {
  if (v == null) return [];
  if (!Array.isArray(v) || v.length > 6 || new Set(v).size !== v.length || v.some((i) => !Number.isInteger(i) || i < 0 || i >= MAX_COLS)) throw new UserError("Μη έγκυρες στήλες διαδρομής κατηγορίας.");
  return v as number[];
}
/** Κατάσταση προμηθευτή ανά τιμή: active | obsolete | null. */
function parseStatusMap(v: unknown): Record<string, "active" | "obsolete" | null> {
  if (v == null) return {};
  if (!isObj(v)) throw new UserError("Μη έγκυρη αντιστοίχιση κατάστασης προμηθευτή.");
  const out: Record<string, "active" | "obsolete" | null> = {};
  for (const [k, x] of Object.entries(v).slice(0, 500)) if (k.trim()) out[k] = x === "active" || x === "obsolete" ? x : null;
  return out;
}

/** Η αντιστοίχιση όπως ήρθε από τον browser → MappingConfig, ή Error με ελληνικό μήνυμα. Άγνωστοι στόχοι απορρίπτονται. */
export function parseConfig(raw: unknown): MappingConfig {
  if (!isObj(raw) || !isObj(raw.columns)) throw new UserError("Μη έγκυρη αντιστοίχιση στηλών.");
  const columns: Record<number, Target> = {};
  for (const [k, v] of Object.entries(raw.columns)) {
    const i = Number(k);
    if (!Number.isInteger(i) || i < 0 || i >= MAX_COLS) throw new UserError("Μη έγκυρη στήλη στην αντιστοίχιση.");
    const t = parseTarget(v);
    if (!t) throw new UserError(`Μη έγκυρος στόχος για τη στήλη ${i + 1}.`);
    if (t.kind !== "ignore") columns[i] = t;
  }
  const compose = parseCompose(raw.compose);
  const catSpecs = parseCatSpecs(raw.catSpecs), rowCats = parseRowCats(raw.rowCats), specCellMap = parseSpecCellMap(raw.specCellMap);
  return {
    columns, ...(Object.keys(specCellMap).length ? { specCellMap } : {}), ...(raw.specsFromDesc === true ? { specsFromDesc: true } : {}), ...(compose.length ? { compose } : {}), ...(Object.keys(catSpecs).length ? { catSpecs } : {}), ...(Object.keys(rowCats).length ? { rowCats } : {}),
    ...(parsePath(raw.pathColumns).length ? { pathColumns: parsePath(raw.pathColumns) } : {}),
    ...(Object.keys(parseStatusMap(raw.statusMap)).length ? { statusMap: parseStatusMap(raw.statusMap) } : {}),
    ...(Object.keys(parseCellDecode(raw.specCellDecode)).length ? { specCellDecode: parseCellDecode(raw.specCellDecode) } : {}),
    ...(Object.keys(parseSpecValueMap(raw.specValueMap)).length ? { specValueMap: parseSpecValueMap(raw.specValueMap) } : {}),
    ...(Object.keys(parseSpecCellMap(raw.icecatMap)).length ? { icecatMap: parseSpecCellMap(raw.icecatMap) } : {}),
    ...(parseExcludeCats(raw.excludeCats).length ? { excludeCats: parseExcludeCats(raw.excludeCats) } : {}),
    brandMap: parseMap(raw.brandMap), categoryMap: parseMap(raw.categoryMap), unitMap: parseMap(raw.unitMap), markMap: parseMap(raw.markMap),
    sheetBrandId: idOrNull(raw.sheetBrandId), sheetCategoryId: idOrNull(raw.sheetCategoryId), sheetUnitId: idOrNull(raw.sheetUnitId), sheetMarkId: idOrNull(raw.sheetMarkId),
  };
}

/** Εξαιρεμένες διαδρομές κατηγορίας: έως 2.000 κείμενα έως 500 χαρακτήρες, κενά πετιούνται. */
export function parseExcludeCats(raw: unknown): string[] {
  if (raw == null) return [];
  if (!Array.isArray(raw) || raw.length > 2000 || raw.some((v) => typeof v !== "string" || v.length > 500)) throw new UserError("Μη έγκυρη λίστα εξαιρεμένων κατηγοριών.");
  return [...new Set((raw as string[]).filter((v) => v.trim()))];
}

/** Μνήμη ετικετών κελιού χαρακτηριστικών: έως 200 ομάδες × 2000 ετικέτες, όνομα έως 80 χαρακτήρες. */
export function parseSpecCellMap(raw: unknown): SpecCellMap {
  if (raw == null) return {};
  if (!isObj(raw) || Object.keys(raw).length > 200) throw new UserError("Μη έγκυρη αντιστοίχιση ετικετών χαρακτηριστικών.");
  const out: SpecCellMap = {};
  for (const [g, m] of Object.entries(raw)) {
    if (!/^\d+$/.test(g) || !isObj(m)) throw new UserError("Μη έγκυρη αντιστοίχιση ετικετών χαρακτηριστικών.");
    const e = Object.entries(m).slice(0, 2000);
    if (e.some(([, v]) => typeof v !== "string" || v.length > 80)) throw new UserError("Μη έγκυρη αντιστοίχιση ετικετών χαρακτηριστικών.");
    const clean = e.filter(([k, v]) => k.trim() && (v as string).trim()).map(([k, v]) => [k, (v as string).trim()]);
    if (clean.length) out[g] = Object.fromEntries(clean);
  }
  return out;
}

/** Αποφάσεις τιμών («Σε υπάρχουσα…»): ομάδα (αριθμός) → χαρακτηριστικό → valueNorm → τιμή· έως 200/100/500, κείμενα έως 200 χαρακτήρες. */
export function parseSpecValueMap(raw: unknown): SpecValueMap {
  if (raw == null) return {};
  const bad = () => new UserError("Μη έγκυρες αποφάσεις τιμών χαρακτηριστικών.");
  if (!isObj(raw) || Object.keys(raw).length > 200) throw bad();
  const out: SpecValueMap = {};
  for (const [g, specs] of Object.entries(raw)) {
    if (!/^\d+$/.test(g) || !isObj(specs) || Object.keys(specs).length > 100) throw bad();
    for (const [name, vals] of Object.entries(specs)) {
      if (!isObj(vals) || !name.trim() || name.length > 200 || name === "__proto__" || Object.keys(vals).length > 500) throw bad();
      const e = Object.entries(vals).filter(([k, v]) => typeof v === "string" && k.trim() && v.trim() && k.length <= 200 && v.length <= 200) as [string, string][];
      if (e.length) (out[g] ??= {})[name] = Object.fromEntries(e.map(([k, v]) => [k, v.trim()]));
    }
  }
  return out;
}

/** Χαρακτηριστικά ανά κατηγορία: έως 200 κατηγορίες, στήλη 0..MAX_COLS → όνομα έως 80 χαρακτήρες· κενά πετιούνται. */
function parseCatSpecs(raw: unknown): CatSpecs {
  if (raw == null) return {};
  if (!isObj(raw) || Object.keys(raw).length > 200) throw new UserError("Μη έγκυρα χαρακτηριστικά ανά κατηγορία.");
  const out: CatSpecs = {};
  for (const [cat, m] of Object.entries(raw)) {
    const id = idOrNull(cat);
    if (!id || !isObj(m)) throw new UserError("Μη έγκυρα χαρακτηριστικά ανά κατηγορία.");
    const cols: Record<number, string> = {};
    for (const [k, v] of Object.entries(m)) {
      const i = Number(k);
      if (!Number.isInteger(i) || i < 0 || i >= MAX_COLS || typeof v !== "string" || v.length > 80) throw new UserError("Μη έγκυρα χαρακτηριστικά ανά κατηγορία.");
      if (v.trim()) cols[i] = v.trim();
    }
    if (Object.keys(cols).length) out[id] = cols;
  }
  return out;
}

/** Κατηγορία ανά γραμμή (από τις προτάσεις AI): αριθμός γραμμής → id, έως 20.000 γραμμές. */
function parseRowCats(raw: unknown): Record<number, string> {
  if (raw == null) return {};
  if (!isObj(raw) || Object.keys(raw).length > 20_000) throw new UserError("Μη έγκυρες κατηγορίες ανά γραμμή.");
  const out: Record<number, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    const r = Number(k), id = idOrNull(v);
    if (!Number.isInteger(r) || r < 1 || !id) throw new UserError("Μη έγκυρες κατηγορίες ανά γραμμή.");
    out[r] = id;
  }
  return out;
}

/** Όλα τα id μάρκας / κατηγορίας / μονάδας / σήμανσης που αναφέρει η αντιστοίχιση (για έλεγχο ότι υπάρχουν). */
export function configIds(c: MappingConfig): { brands: string[]; categories: string[]; units: string[]; marks: string[] } {
  const ids = (m: Record<string, string | null> | undefined, one: string | null | undefined) =>
    [...new Set([...Object.values(m ?? {}), one ?? null].filter((x): x is string => !!x))];
  return { brands: ids(c.brandMap, c.sheetBrandId), categories: [...new Set([...ids(c.categoryMap, c.sheetCategoryId), ...Object.values(c.rowCats ?? {})])], units: ids(c.unitMap, c.sheetUnitId), marks: ids(c.markMap, c.sheetMarkId) };
}

// ---------- Αυτόματη αντιστοίχιση ονομάτων ----------

/** Σύγκριση ονομάτων: πεζά, χωρίς τόνους, μόνο γράμματα/ψηφία (π.χ. «Hewlett-Packard» = «hewlett packard»). */
export const nameKey = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ς/g, "σ").replace(/[^\p{L}\p{N}]+/gu, "");

/** Για κάθε τιμή του αρχείου: το id της επιλογής με ίδιο κανονικοποιημένο όνομα, μόνο αν είναι μοναδική — αλλιώς null. */
export function autoMatch(values: string[], options: { id: string; name: string }[]): Record<string, string | null> {
  const by = new Map<string, string[]>();
  for (const o of options) { const k = nameKey(o.name); if (k) by.set(k, [...(by.get(k) ?? []), o.id]); }
  return Object.fromEntries(values.map((v) => { const l = by.get(nameKey(v)); return [v, l?.length === 1 ? l[0] : null]; }));
}

/**
 * ΠΡΟΤΑΣΗ μάρκας για τιμές που δεν βρήκαν ίδιο όνομα: οι πρώτες λέξεις της τιμής (όσο περισσότερες γίνεται) ίδιες με μία
 * μόνο μάρκα («CORSAIR MEMORY» → «Corsair», «WESTERN DIGITAL HDD» → «Western Digital»). Πάντα με `suggested: true` και
 * εξήγηση — ο χρήστης τη δέχεται, δεν εφαρμόζεται σιωπηλά. Το «BEQUIET» ↔ «be quiet!» το πιάνει ήδη το autoMatch (nameKey).
 */
export function suggestBrands(values: string[], options: { id: string; name: string }[]): Record<string, { id: string; why: string; suggested: true }> {
  const exact = autoMatch(values, options), by = new Map<string, { id: string; name: string }[]>();
  for (const o of options) { const k = nameKey(o.name); if (k) by.set(k, [...(by.get(k) ?? []), o]); }
  const out: Record<string, { id: string; why: string; suggested: true }> = {};
  for (const v of values) {
    if (exact[v]) continue;
    const words = v.trim().split(/\s+/);
    for (let n = words.length - 1; n >= 1; n--) {
      const l = by.get(nameKey(words.slice(0, n).join(" ")));
      if (!l) continue;
      if (l.length === 1) out[v] = { id: l[0].id, why: `Η τιμή «${v}» αρχίζει με «${l[0].name}».`, suggested: true };
      break;
    }
  }
  return out;
}

const CHOICES = ["keep", "hide", "show"] as const;
const choice = (v: unknown): WebExcludedChoice => ((CHOICES as readonly unknown[]).includes(v) ? (v as WebExcludedChoice) : "keep");
/** «Εξαίρεση Web» ειδών που υπάρχουν ήδη, όπως έρχεται από τον browser: άγνωστη τιμή → keep, rowNo μόνο θετικοί ακέραιοι. */
export function parseWebExcluded(raw: unknown): WebExcludedOpts {
  const r = (raw && typeof raw === "object" ? raw : {}) as { file?: unknown; rows?: unknown };
  const rows: Record<number, WebExcludedChoice> = {};
  if (r.rows && typeof r.rows === "object") for (const [k, v] of Object.entries(r.rows)) { const n = Number(k); if (Number.isInteger(n) && n > 0 && /^\d+$/.test(k) && (CHOICES as readonly unknown[]).includes(v) && v !== "keep") rows[n] = v as WebExcludedChoice; }
  return { file: choice(r.file), ...(Object.keys(rows).length ? { rows } : {}) };
}

/** Γιατί προτάθηκε ο στόχος μιας στήλης: επόμενο επίπεδο της κατηγορίας (`level` = 2ο, 3ο…) ή εύρημα από το περιεχόμενο. */
export type ColWhy = { kind: "hier"; link: HierLink; level: number } | { kind: "content"; finding: ContentFinding };
/**
 * Πρώτες προτάσεις πέρα από την επικεφαλίδα (μόνο χωρίς αποθηκευμένη αντιστοίχιση — αυτή υπερισχύει πάντα):
 * 1. Ιεραρχία: από τη στήλη κατηγορίας, κάθε στήλη-παιδί (χαρακτηριστικό / αγνόηση / κατηγορία από την επικεφαλίδα) γίνεται μέρος
 *    διαδρομής. Ρητοί στόχοι (κωδικός, μάρκα, κόστος…) δεν αγγίζονται.
 * 2. Περιεχόμενο: πάνω από αδύναμη πρόταση επικεφαλίδας (αγνόηση, όνομα, περιγραφή) — ίδια με το Όνομα, μακρύ ελληνικό κείμενο,
 *    αγγλικό αντίγραφο, λίγοι σύντομοι κωδικοί.
 */
/** Μερίδιο κελιών (με τις επαναλήψεις) που είναι ακριβώς μία από τις δικές μας μάρκες (χωρίς πεζά/τόνους/σημεία στίξης). */
export function brandShare(col: ColValues | undefined, names: Set<string>): number {
  if (!col || col.many || !names.size) return 0;
  let all = 0, hit = 0;
  for (const { v, n = 1 } of col.values) { all += n; if (names.has(sameKey(v))) hit += n; }
  return all ? hit / all : 0;
}
/** Τιμές σαν όνομα είδους: μέσο μήκος 15–200 χαρακτήρες, ≥ 60% διαφορετικές (η αναλυτική περιγραφή είναι πολύ μακρύτερη). */
const nameLike = (p: ColProfile | undefined) => !!p && p.filled > 0 && p.meanLen >= 15 && p.meanLen <= 200 && p.distinct / p.filled >= 0.6;
export function smartColumns(sh: Pick<InspectSheet, "links" | "profiles" | "same"> & { cols?: ColValues[] }, headers: string[], base: Target[], brandNames: string[] = []): { targets: Record<number, Target | "pathPart">; pathOrder: number[]; why: Record<number, ColWhy> } {
  const targets: Record<number, Target | "pathPart"> = {}, why: Record<number, ColWhy> = {};
  const links = sh.links ?? [];
  const soft = (t: Target) => t.kind === "spec" || t.kind === "ignore" || t.kind === "category";
  const locked = new Set(base.flatMap((t, i) => (soft(t) ? [] : [i])));
  const cats = base.flatMap((t, i) => (t.kind === "category" ? [i] : []));
  const root = cats.find((c) => !links.some((l) => l.child === c && cats.includes(l.parent)) && links.some((l) => l.parent === c && !locked.has(l.child)));
  let pathOrder: number[] = [];
  if (root != null) {
    const ch = hierarchyChain(links, [root], locked);
    if (ch.added.length) {
      pathOrder = ch.order;
      for (const i of ch.order) targets[i] = "pathPart";
      ch.added.forEach((l, k) => { why[l.child] = { kind: "hier", link: l, level: k + 2 }; });
    }
  }
  const prof = sh.profiles ?? [], nameCol = base.findIndex((t) => t.kind === "field" && t.key === "name");
  base.forEach((t, i) => {
    if (targets[i] || !prof[i] || i === nameCol) return;
    const weak = t.kind === "ignore" || (t.kind === "field" && (t.key === "name" || t.key === "shortDesc" || t.key === "descText"));
    const sameAsName = nameCol >= 0 ? sh.same?.find(([a, b]) => a === i && b === nameCol)?.[2] : undefined;
    const f = contentFinding(prof[i], { sameAsName, weak, unknown: unknownHeader(headers[i] ?? ""), longGreekElsewhere: prof.some((p, j) => j !== i && !!p && isLongGreek(p)) });
    if (!f) return;
    targets[i] = decodeTarget(f.target);
    why[i] = { kind: "content", finding: f };
  });
  // 2β. Χωρίς στήλη ονόματος: «Description» με σύντομες, μίας γραμμής, διαφορετικές τιμές είναι το όνομα του είδους
  // («CORSAIR RAM DIMM XMS4 16GB …»), όχι αναλυτική περιγραφή
  if (nameCol < 0 && !Object.values(targets).some((t) => t !== "pathPart" && t.kind === "field" && t.key === "name")) {
    const desc = base.findIndex((t, i) => t.kind === "field" && t.key === "descText" && !targets[i] && nameLike(prof[i]));
    if (desc >= 0) {
      targets[desc] = { kind: "field", key: "name" };
      why[desc] = { kind: "content", finding: { target: "name", rule: "short-desc", sure: false, meter: 1, why: `Σύντομα κείμενα (μέσο μήκος ${Math.round(prof[desc]!.meanLen)} χαρακτήρες), διαφορετικά ανά είδος, και καμία στήλη ονόματος: μοιάζει με το όνομα του είδους` } };
    }
  }
  // 3. Μάρκα από τις τιμές: στήλη χωρίς ρητό στόχο που γράφει δικές μας μάρκες («fItemFamilyCode»: TP-Link · HUAWEI · MARSHALL)
  const names = new Set(brandNames.map(sameKey).filter(Boolean));
  if (names.size && !base.some((t) => t.kind === "brand")) {
    const best = base.map((t, i) => ({ i, share: !locked.has(i) && !targets[i] && i !== nameCol && t.kind !== "category" ? brandShare(sh.cols?.[i], names) : 0 })).sort((a, b) => b.share - a.share)[0];
    if (best && best.share >= 0.5) {
      targets[best.i] = { kind: "brand" };
      why[best.i] = { kind: "content", finding: { target: "brand", rule: "brands", sure: best.share >= 0.8, meter: best.share, why: `Δικές μας μάρκες σε ${Math.round(best.share * 100)}% των ειδών` } };
    }
  }
  return { targets, pathOrder, why };
}
