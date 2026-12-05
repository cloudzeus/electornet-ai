/**
 * Τιμολογιακές πολιτικές του SoftOne («Συμφωνίες»): αποκωδικοποίηση και προσομοίωση, χωρίς I/O.
 *
 * Πώς δουλεύουν (επαληθευμένο με `calculate` στις 4/12/2026, πελάτης κατηγορίας 200, σειρά 7010):
 * - Ο πελάτης έχει μια Συμφωνία (TRDR.PRCPOLICY), μια Τιμολογιακή κατηγορία (PRCCATEGORY) και μια Εμπορική (TRDBUSINESS· η TRDCATEGORY είναι η λογιστική κατηγορία και δεν μετρά).
 * - Η Συμφωνία (PRCPOLICY.SODATA) είναι σειρές κανόνων, μία ανά γραμμή κειμένου («4100,4110,4030,4020,4010,4000»).
 *   Σε κάθε σειρά δοκιμάζονται οι κανόνες με τη σειρά· ο πρώτος που βρίσκει εγγραφή κερδίζει και η σειρά σταματά.
 *   Οι σειρές εφαρμόζονται όλες και τα αποτελέσματά τους προστίθενται (π.χ. έκπτωση 1 % από μία σειρά + αξιακή από άλλη).
 *   SODATA1 = κανόνες σε επίπεδο παραστατικού (έκπτωση κεφαλίδας).
 * - Ο κανόνας (PRCRULE) έχει έως 5 συνθήκες (DIM1..5, π.χ. «26|Τιμολογιακή κατηγορία πελάτη») και έως 5 πεδία που
 *   συμπληρώνει (PRCRULEFLD..5, π.χ. «9|Εκπτωση γραμμής 1 (%)»). Οι τιμές είναι στο PRCRDATA (DIM1..5 → FLD01..05).
 * - Εγγραφή με 0 σε συνθήκη ΔΕΝ σημαίνει «όλα»: είναι επικεφαλίδα ομάδας του editor (το 4040 με είδος 0 → 50 € δεν
 *   εφαρμόστηκε σε κανένα είδος).
 * - «Διαδοχική εφαρμογή» (ISCASCADE): η έκπτωση 2 υπολογίζεται στο υπόλοιπο μετά την έκπτωση 1
 *   (558,87 × 12,45 % = 69,58 · (558,87 − 69,58) × 12 % = 58,71).
 * - Όταν καμία σειρά τιμής δεν βρει εγγραφή, η τιμή είναι της καρτέλας του είδους (χονδρικής στο SALDOC).
 */

/** «26|Τιμολογιακή κατηγορία πελάτη» → { id: 26, label } */
export interface Ref { id: number; label: string }
export interface Rule {
  key: string; // `${sodtype}:${prcrule}` — ο αριθμός κανόνα επαναλαμβάνεται ανά οντότητα (πελάτες 13 / προμηθευτές 12)
  id: number; sodtype: number; name: string; active: boolean;
  dims: Ref[]; fields: Ref[]; cascade: boolean; zeroValues: boolean;
}
export interface Policy { id: number; sodtype: number; name: string; active: boolean; lines: number[][]; docRules: number[] }
export interface DataRow { rule: string; dims: number[]; from: string | null; to: string | null; vals: number[] }

export const ref = (v: unknown): Ref | null => {
  const m = /^(\d+)\|(.*)$/.exec(String(v ?? "").trim());
  return m ? { id: Number(m[1]), label: m[2].trim() } : null;
};
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

/** SODATA: μία σειρά κανόνων ανά γραμμή (\r ή \n), κωδικοί χωρισμένοι με κόμμα. */
export const parseLines = (s: unknown): number[][] =>
  String(s ?? "").split(/\r\n|\r|\n/).map((l) => l.split(",").map((x) => Number(x.trim())).filter((n) => n > 0)).filter((l) => l.length);

export function ruleFromS1(r: Record<string, unknown>, sodtype: number): Rule {
  const pick = (ks: string[]) => ks.map((k) => ref(r[k])).filter((x): x is Ref => !!x);
  return {
    key: `${sodtype}:${num(r.PRCRULE)}`, id: num(r.PRCRULE), sodtype, name: String(r.NAME ?? ""), active: String(r.ISACTIVE) === "1",
    dims: pick(["DIM1", "DIM2", "DIM3", "DIM4", "DIM5"]),
    fields: pick(["PRCRULEFLD", "PRCRULEFLD2", "PRCRULEFLD3", "PRCRULEFLD4", "PRCRULEFLD5"]),
    cascade: String(r.ISCASCADE) === "1", zeroValues: String(r.ISZEROVALUES) === "1",
  };
}

/** Τα πεδία που συμπληρώνει ένας κανόνας ↔ στήλες της γραμμής παραστατικού (για σύγκριση με το `calculate`). */
export const FIELD_COL: Record<number, { col: string; kind: "price" | "pct" | "value"; doc?: boolean }> = {
  1: { col: "PRICE", kind: "price" }, 9: { col: "DISC1PRC", kind: "pct" }, 10: { col: "DISC2PRC", kind: "pct" },
  2: { col: "DISC3PRC", kind: "pct" }, 67: { col: "DISC3VAL", kind: "value" }, 16: { col: "DISC1PRC", kind: "pct", doc: true },
};

/** Τι είναι κάθε συνθήκη για τον πελάτη/είδος/γραμμή: από πού παίρνει την τιμή της στην προσομοίωση. */
export const DIM_SOURCE: Record<number, string> = {
  21: "Ο ίδιος ο πελάτης (ή προμηθευτής)", 23: "Εμπορική κατηγορία πελάτη (TRDBUSINESS· όχι η TRDCATEGORY, που είναι η λογιστική)", 26: "Τιμολογιακή κατηγορία πελάτη (PRCCATEGORY)",
  51: "Το είδος (MTRL)", 58: "Business Unit του είδους (BUSUNITS)", 61: "Συνήθης προμηθευτής του είδους (MTRSUP)",
  62: "Αποθήκη της γραμμής (WHOUSE)", 95: "Αποθήκη του παραστατικού",
};

/** Σύντομο όνομα συνθήκης για διαγράμματα (στους προμηθευτές το 21 είναι ο προμηθευτής). */
export const dimShort = (d: Ref, sodtype = 13) =>
  ({ 21: sodtype === 12 ? "Προμηθευτής" : "Πελάτης", 23: "Εμπ. κατηγορία", 26: "Τιμολ. κατηγορία", 51: "Είδος", 58: "BU", 61: "Προμηθευτής είδους", 62: "Αποθήκη γραμμής", 95: "Αποθήκη παρ/κού" })[d.id] ?? d.label;

/** Τιμή πεδίου κανόνα σε ανθρώπινη μορφή: 12,45 % · 35,00 € */
export const fmtField = (fieldId: number, v: number) => {
  const kind = FIELD_COL[fieldId]?.kind ?? "pct";
  return kind === "pct" ? `${v.toLocaleString("el-GR", { maximumFractionDigits: 2 })} %` : `${v.toLocaleString("el-GR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
};

/** Τι δίνει μια σειρά της συμφωνίας, από τα πεδία των κανόνων της. */
export const lineLabel = (fields: Ref[], doc = false) => {
  if (doc) return "Έκπτωση παραστατικού";
  const k = new Set(fields.map((f) => FIELD_COL[f.id]?.kind ?? "pct"));
  return k.has("price") ? (k.has("pct") ? "Τιμή και έκπτωση" : "Τιμή μονάδας") : k.has("value") ? "Έκπτωση σε €" : "Έκπτωση %";
};

/** Ενεργή σήμερα: έναρξη ≤ σήμερα και (χωρίς λήξη ή λήξη ≥ σήμερα). Ημερομηνίες ISO yyyy-mm-dd. */
export const activeOn = (r: Pick<DataRow, "from" | "to">, day: string) => (!r.from || r.from.slice(0, 10) <= day) && (!r.to || r.to.slice(0, 10) >= day);

const k = (vals: number[]) => vals.join(",");
export type Index = Map<string, Map<string, DataRow>>;
/** Ευρετήριο rule → «dim1,dim2,…» → εγγραφή (μόνο οι ενεργές· σε διπλές ημερομηνίες κρατά τη νεότερη έναρξη). */
export function indexRows(rules: Map<string, Rule>, rows: DataRow[], day: string): Index {
  const idx: Index = new Map();
  for (const r of rows) {
    const rule = rules.get(r.rule);
    if (!rule || !activeOn(r, day)) continue;
    const key = k(r.dims.slice(0, rule.dims.length));
    const m = idx.get(r.rule) ?? new Map<string, DataRow>();
    const prev = m.get(key);
    if (!prev || (r.from ?? "") > (prev.from ?? "")) m.set(key, r);
    idx.set(r.rule, m);
  }
  return idx;
}

export type Ctx = Partial<Record<number, number | null>>;
export interface Step { rule: string; status: "match" | "miss" | "zero" | "no-ctx" | "skipped" | "unknown"; row?: DataRow; missing?: Ref[] }
export interface LineTrace { line: number; steps: Step[]; winner: string | null; result: { field: Ref; value: number }[] }

/**
 * Προσομοίωση μιας γραμμής παραστατικού: για κάθε σειρά της συμφωνίας ποιος κανόνας κερδίζει και τι δίνει.
 * shortcut: αγνοεί τις γραμμές κλιμάκωσης ποσότητας (PRCRDATALNS) — η τελική λέξη είναι πάντα το `calculate` δίπλα.
 */
export function trace(policy: Policy, rules: Map<string, Rule>, idx: Index, ctx: Ctx): LineTrace[] {
  const lines = [...policy.lines, ...(policy.docRules.length ? [policy.docRules] : [])];
  return lines.map((ids, line) => {
    let winner: string | null = null;
    const steps: Step[] = ids.map((id) => {
      const key = `${policy.sodtype}:${id}`, rule = rules.get(key);
      if (winner) return { rule: key, status: "skipped" };
      if (!rule) return { rule: key, status: "unknown" };
      const missing = rule.dims.filter((d) => !ctx[d.id]);
      if (missing.length) return { rule: key, status: "no-ctx", missing };
      const row = idx.get(key)?.get(k(rule.dims.map((d) => ctx[d.id]!)));
      if (!row) return { rule: key, status: "miss" };
      // βρέθηκε με όλα 0 και ο κανόνας δεν δέχεται μηδενικά: συνεχίζει στον επόμενο (η ερμηνεία μας του ISZEROVALUES)
      if (!rule.zeroValues && row.vals.slice(0, rule.fields.length).every((v) => !v)) return { rule: key, status: "zero", row };
      winner = key;
      return { rule: key, status: "match", row };
    });
    const w = winner ? rules.get(winner)! : null;
    const row = steps.find((s) => s.status === "match")?.row;
    return { line, steps, winner, result: w && row ? w.fields.map((field, i) => ({ field, value: row.vals[i] ?? 0 })) : [] };
  });
}

/** Γραμμή με εκπτώσεις: τιμή, ποσοστά 1–3 (διαδοχικά όταν cascade) και αξιακή → καθαρή αξία για ποσότητα 1. */
export function lineNet(price: number, p: { d1?: number; d2?: number; d3?: number; v3?: number }) {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const a1 = r2(price * (p.d1 ?? 0) / 100), a2 = r2((price - a1) * (p.d2 ?? 0) / 100), a3 = r2((price - a1 - a2) * (p.d3 ?? 0) / 100);
  return { a1, a2, a3, v3: p.v3 ?? 0, net: r2(price - a1 - a2 - a3 - (p.v3 ?? 0)) };
}

/** Οι σειρές μιας συμφωνίας (και η σειρά παραστατικού, αν έχει). */
export const policyLines = (p: Policy) => [...p.lines.map((ids) => ({ ids, doc: false })), ...(p.docRules.length ? [{ ids: p.docRules, doc: true }] : [])];

/** Τι δίνει μια σειρά, από τα πεδία των κανόνων της που έχουν εγγραφές σήμερα (αλλιώς από όλους). */
export const lineTitle = (keys: string[], rules: Record<string, Rule>, rows: Record<string, number>, doc: boolean) => {
  const live = keys.filter((k) => (rows[k] ?? 0) > 0);
  return lineLabel((live.length ? live : keys).flatMap((k) => rules[k]?.fields ?? []), doc);
};

export type LineCalc = NonNullable<ReturnType<typeof lineCalc>>;

/** Ο λογαριασμός της γραμμής από τα αποτελέσματα όλων των σειρών: τιμή (κανόνα ή καρτέλας) → εκπτώσεις → καθαρό, ποσότητα 1. */
export function lineCalc(traces: LineTrace[], cardPrice: number | null) {
  const pick = (fieldId: number) => {
    for (const t of traces) {
      const r = t.result.find((x) => x.field.id === fieldId && x.value);
      if (r && t.winner) return { value: r.value, rule: t.winner };
    }
    return null;
  };
  const p = pick(1), price = p?.value ?? cardPrice;
  const d1 = pick(9), d2 = pick(10), d3 = pick(2), v3 = pick(67);
  if (price == null) return null;
  const n = lineNet(price, { d1: d1?.value, d2: d2?.value, d3: d3?.value, v3: v3?.value });
  const parts = [
    d1 && { label: "Έκπτωση 1", pct: d1.value, amount: n.a1, rule: d1.rule },
    d2 && { label: "Έκπτωση 2", pct: d2.value, amount: n.a2, rule: d2.rule },
    d3 && { label: "Έκπτωση 3", pct: d3.value, amount: n.a3, rule: d3.rule },
    v3 && { label: "Έκπτωση σε €", pct: null, amount: n.v3, rule: v3.rule },
  ].filter((x): x is { label: string; pct: number | null; amount: number; rule: string } => !!x);
  return { price, priceRule: p?.rule ?? null, parts, net: n.net };
}

/** Σύνοψη κανόνα για τη σελίδα: ενεργές εγγραφές, διαφορετικές τιμές ανά συνθήκη, εύρος του πρώτου πεδίου. */
export function ruleStats(rule: Rule, idx: Index) {
  const rows = [...(idx.get(rule.key)?.values() ?? [])];
  const real = rows.filter((r) => r.dims.slice(0, rule.dims.length).every((d) => d > 0));
  const v = real.map((r) => r.vals[0]).filter((x) => x);
  return {
    rows: real.length, headers: rows.length - real.length,
    distinct: rule.dims.map((_, i) => new Set(real.map((r) => r.dims[i])).size),
    min: v.length ? Math.min(...v) : null, max: v.length ? Math.max(...v) : null,
  };
}

/** Παραδείγματα: εγγραφές με όλες τις συνθήκες συμπληρωμένες και τιμή ≠ 0, ποικιλία στην 1η συνθήκη. */
export function examples(rule: Rule, idx: Index, n = 4): DataRow[] {
  const rows = [...(idx.get(rule.key)?.values() ?? [])].filter((r) => r.dims.slice(0, rule.dims.length).every((d) => d > 0) && r.vals.some((x) => x));
  const out: DataRow[] = [], seen = new Set<string>();
  for (const r of rows) { const g = `${r.dims[1] ?? ""}`; if (!seen.has(g)) { seen.add(g); out.push(r); } if (out.length >= n) return out; }
  for (const r of rows) { if (out.length >= n) break; if (!out.includes(r)) out.push(r); }
  return out;
}

/** Πλέγμα για τον 3Δ χάρτη: 1η συνθήκη × 2η (οι `top` συχνότερες), ύψος = μέσος όρος του 1ου πεδίου. */
export function grid(rule: Rule, idx: Index, top = 10) {
  if (rule.dims.length < 2) return null;
  const rows = [...(idx.get(rule.key)?.values() ?? [])].filter((r) => r.dims[0] > 0 && r.dims[1] > 0 && r.vals[0]);
  if (!rows.length) return null;
  const freq = new Map<number, number>();
  for (const r of rows) freq.set(r.dims[1], (freq.get(r.dims[1]) ?? 0) + 1);
  const ys = [...freq].sort((a, b) => b[1] - a[1]).slice(0, top).map(([y]) => y);
  const xs = [...new Set(rows.map((r) => r.dims[0]))].sort((a, b) => a - b).slice(0, 12);
  const cells = new Map<string, { sum: number; n: number; max: number }>();
  for (const r of rows) {
    if (!xs.includes(r.dims[0]) || !ys.includes(r.dims[1])) continue;
    const c = cells.get(`${r.dims[0]}:${r.dims[1]}`) ?? { sum: 0, n: 0, max: 0 };
    c.sum += r.vals[0]; c.n++; c.max = Math.max(c.max, r.vals[0]);
    cells.set(`${r.dims[0]}:${r.dims[1]}`, c);
  }
  return { xs, ys, cells: [...cells].map(([key, c]) => { const [x, y] = key.split(":").map(Number); return { x, y, avg: Math.round((c.sum / c.n) * 100) / 100, max: c.max, n: c.n }; }) };
}

export type Ring = NonNullable<ReturnType<typeof ring>>;

/**
 * Δεδομένα για το «δαχτυλίδι εκπτώσεων» ενός κανόνα με εκπτώσεις %: φέτα = 1η συνθήκη (όταν έχει 3+), ομάδα = η επόμενη,
 * φύλλο = οι υπόλοιπες. `same` = πόσα φύλλα έχουν ίδιες εκπτώσεις σε όλες τις φέτες (ο ίδιος πίνακας γραμμένος πολλές φορές).
 */
export function ring(rule: Rule, idx: Index) {
  const pct = rule.fields.map((f, i) => (FIELD_COL[f.id]?.kind === "pct" ? i : -1)).filter((i) => i >= 0).slice(0, 3);
  if (!pct.length || rule.dims.length < 2) return null;
  const n = rule.dims.length, sliced = n >= 3;
  const rows = [...(idx.get(rule.key)?.values() ?? [])].filter((r) => r.dims.slice(0, n).every((d) => d > 0) && pct.some((i) => r.vals[i]));
  if (rows.length < 3) return null;
  const slices = new Map<number, Map<number, { id: number; v: number[] }[]>>();
  const byLeaf = new Map<string, Map<number, string>>();
  for (const r of rows) {
    const s = sliced ? r.dims[0] : 0, g = r.dims[sliced ? 1 : 0], leaf = r.dims[n - 1], v = pct.map((i) => r.vals[i]);
    const groups = slices.get(s) ?? new Map(); slices.set(s, groups);
    (groups.get(g) ?? groups.set(g, []).get(g)!).push({ id: leaf, v });
    const lk = r.dims.slice(sliced ? 1 : 0, n).join(",");
    (byLeaf.get(lk) ?? byLeaf.set(lk, new Map()).get(lk)!).set(s, v.join(","));
  }
  const same = [...byLeaf.values()].filter((m) => m.size === slices.size && new Set(m.values()).size === 1).length;
  return {
    sliceDim: sliced ? rule.dims[0].id : null, groupDim: rule.dims[sliced ? 1 : 0].id, leafDim: rule.dims[n - 1].id,
    fields: pct.map((i) => rule.fields[i].label),
    slices: [...slices].map(([id, groups]) => ({ id, groups: [...groups].map(([gid, leaves]) => ({ id: gid, leaves: leaves.sort((a, b) => b.v[0] - a.v[0]) })).sort((a, b) => b.leaves.length - a.leaves.length) }))
      .sort((a, b) => b.groups.reduce((t, g) => t + g.leaves.length, 0) - a.groups.reduce((t, g) => t + g.leaves.length, 0)),
    same, leaves: byLeaf.size,
  };
}
