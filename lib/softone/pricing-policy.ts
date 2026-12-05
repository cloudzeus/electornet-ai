import "server-only";
import { s1 } from "@/lib/softone";
import { db } from "@/lib/db";
import { swr } from "@/lib/cache/swr";
import {
  examples, grid, indexRows, parseLines, ring, ruleFromS1, ruleStats, trace, type Ctx, type DataRow, type Index, type LineTrace, type Policy, type Rule,
} from "./pricing-policy-core";

/**
 * Τιμολογιακές πολιτικές από το SoftOne, μόνο αναγνώσεις: GetTable (λίστες, εγγραφές κανόνων, ονόματα), getData (συμφωνία
 * → σειρές κανόνων, κανόνας → συνθήκες/πεδία) και `calculate` (υπολογισμός παραστατικού χωρίς αποθήκευση) για την
 * προσομοίωση. Τα δεδομένα κρατιούνται 6 ώρες στη μνήμη (η πρώτη φόρτωση κάνει ~20 κλήσεις).
 */

/** Σειρά «ΠΡΟΣΦΟΡΑ ΣΕ ΠΕΛΑΤΗ» (SALDOC): μόνο για `calculate`, δεν αποθηκεύεται τίποτα. */
const CALC_SERIES = 7010;

/** GetTable → αντικείμενα με βάση το model (το GetTable αγνοεί σιωπηλά πεδία και προσθέτει κλειδιά στο τέλος). */
async function rows(TABLE: string, FIELDS: string, FILTER = ""): Promise<Record<string, string>[]> {
  const r = await s1("GetTable", { TABLE, FIELDS, FILTER });
  if (!r.success) throw new Error(`GetTable ${TABLE}: ${r.error ?? r.errorcode}`);
  const names: string[] = (r.model?.[0] ?? []).map((m: { name: string }) => m.name);
  return ((r.data ?? []) as string[][]).map((row) => Object.fromEntries(names.map((n, i) => [n, row[i] == null ? "" : String(row[i])])));
}
const inChunks = async (ids: number[], fn: (list: string) => Promise<Record<string, string>[]>) => {
  const out: Record<string, string>[] = [];
  for (let i = 0; i < ids.length; i += 400) out.push(...(await fn(ids.slice(i, i + 400).join(","))));
  return out;
};
const pool = async <T, R>(items: T[], n: number, fn: (t: T) => Promise<R>) => {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } }));
  return out;
};
const iso = (d: string) => (d ? d.slice(0, 10) : null);
export const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Athens" });

/** Ονόματα ανά είδος συνθήκης (21 πελάτης/προμηθευτής, 23, 26, 51, 58, 61, 62, 95). */
export type Names = Record<number, Record<number, string>>;

export interface PricingData {
  at: string; day: string;
  policies: Policy[];
  rules: Rule[];
  names: Names;
  /** πελάτες/υποκαταστήματα ανά συμφωνία × τιμολογιακή κατηγορία */
  usage: { policy: number; prccat: number | null; customers: number; branches: number }[];
  idx: Index;
}

async function load(): Promise<PricingData> {
  const day = today();
  const polList = await rows("PRCPOLICY", "SODTYPE,SOTYPE,PRCPOLICY,NAME,ISACTIVE", "SOTYPE=1");
  const policies = (await pool(polList, 6, async (p) => {
    const r = await s1("getData", { OBJECT: "PRCPOLICY", KEY: p.PRCPOLICY });
    const d = r.data?.PRCPOLICY?.[0];
    if (!d) return null;
    return { id: Number(d.PRCPOLICY), sodtype: Number(d.SODTYPE), name: String(d.NAME ?? ""), active: String(d.ISACTIVE) === "1", lines: parseLines(d.SODATA), docRules: parseLines(d.SODATA1).flat() } satisfies Policy;
  })).filter((p): p is Policy => !!p).sort((a, b) => b.sodtype - a.sodtype || a.id - b.id);

  // κανόνες που χρησιμοποιεί κάποια συμφωνία (getData με κλειδί μόνο τον αριθμό· ελέγχουμε ότι ήρθε της σωστής οντότητας)
  const wanted = [...new Set(policies.flatMap((p) => [...p.lines.flat(), ...p.docRules].map((id) => `${p.sodtype}:${id}`)))];
  const rules = (await pool(wanted, 6, async (key) => {
    const [sodtype, id] = key.split(":").map(Number);
    const r = await s1("getData", { OBJECT: "PRCRULE", KEY: String(id) });
    const d = r.data?.VPRCRULE?.[0];
    return d && Number(d.SODTYPE) === sodtype ? ruleFromS1(d, sodtype) : null;
  })).filter((r): r is Rule => !!r);
  const ruleMap = new Map(rules.map((r) => [r.key, r]));

  const data = await rows("PRCRDATA", "SODTYPE,PRCRULE,DIM1,DIM2,DIM3,DIM4,DIM5,FROMDATE,FINALDATE,FLD01,FLD02,FLD03,FLD04,FLD05", `SOTYPE=1 AND (FINALDATE IS NULL OR FINALDATE>='${day}')`);
  const dataRows: DataRow[] = data.map((r) => ({
    rule: `${r.SODTYPE}:${r.PRCRULE}`, dims: [r.DIM1, r.DIM2, r.DIM3, r.DIM4, r.DIM5].map((x) => Number(x) || 0),
    from: iso(r.FROMDATE), to: iso(r.FINALDATE), vals: [r.FLD01, r.FLD02, r.FLD03, r.FLD04, r.FLD05].map((x) => Number(x) || 0),
  }));
  const idx = indexRows(ruleMap, dataRows, day);

  // ονόματα: μόνο όσα εμφανίζονται στις ενεργές εγγραφές
  const used = (dimId: number) => {
    const s = new Set<number>();
    for (const rule of rules) rule.dims.forEach((d, i) => { if (d.id === dimId) for (const row of idx.get(rule.key)?.values() ?? []) if (row.dims[i] > 0) s.add(row.dims[i]); });
    return [...s];
  };
  const trdrIds = [...new Set([...used(21), ...used(61)])];
  const [prccat, trdbus, whouse, trdrs, bus, items] = await Promise.all([
    rows("PRCCATEGORY", "PRCCATEGORY,NAME"),
    rows("TRDBUSINESS", "TRDBUSINESS,NAME,SODTYPE", "SODTYPE=13"),
    rows("WHOUSE", "WHOUSE,NAME"),
    inChunks(trdrIds, (l) => rows("TRDR", "TRDR,CODE,NAME", `TRDR IN (${l})`)),
    db.businessUnit.findMany({ where: { s1Id: { not: null } }, select: { s1Id: true, name: true } }),
    db.s1Item.findMany({ where: { mtrl: { in: used(51) } }, select: { mtrl: true, code: true, name: true } }),
  ]);
  const m = (list: Record<string, string>[], id: string, label: (r: Record<string, string>) => string) => Object.fromEntries(list.map((r) => [Number(r[id]), label(r)]));
  const trdrNames = m(trdrs, "TRDR", (r) => `${r.NAME} (${r.CODE})`);
  const names: Names = {
    21: trdrNames, 61: trdrNames,
    23: m(trdbus, "TRDBUSINESS", (r) => r.NAME), 26: m(prccat, "PRCCATEGORY", (r) => r.NAME),
    62: m(whouse, "WHOUSE", (r) => r.NAME), 95: m(whouse, "WHOUSE", (r) => r.NAME),
    58: Object.fromEntries(bus.map((b) => [Number(b.s1Id), b.name])),
    51: Object.fromEntries(items.map((i) => [i.mtrl, `${i.code} · ${i.name}`])),
  };

  const [cust, branches] = await Promise.all([
    rows("TRDR", "TRDR,PRCPOLICY,PRCCATEGORY", "SODTYPE=13 AND ISACTIVE=1"),
    rows("TRDBRANCH", "TRDBRANCH,PRCPOLICY,PRCCATEGORY", "ISNULL(PRCPOLICY,0)<>0 OR ISNULL(PRCCATEGORY,0)<>0"),
  ]);
  const usageMap = new Map<string, { policy: number; prccat: number | null; customers: number; branches: number }>();
  const bump = (r: Record<string, string>, k: "customers" | "branches") => {
    const policy = Number(r.PRCPOLICY) || 0, cat = Number(r.PRCCATEGORY) || null, key = `${policy}:${cat}`;
    const u = usageMap.get(key) ?? { policy, prccat: cat, customers: 0, branches: 0 };
    u[k]++; usageMap.set(key, u);
  };
  cust.forEach((r) => bump(r, "customers")); branches.forEach((r) => bump(r, "branches"));

  return { at: new Date().toISOString(), day, policies, rules, names, usage: [...usageMap.values()], idx };
}

const cached = swr(load, 6 * 3600_000);
export const loadPricing = (fresh = false) => { if (fresh) cached.reset(); return cached(); };

/** Ό,τι χρειάζεται η σελίδα για κάθε κανόνα (χωρίς το πλήρες ευρετήριο, που μένει στον server). */
export function ruleViews(d: PricingData) {
  return d.rules.map((rule) => ({ rule, stats: ruleStats(rule, d.idx), examples: examples(rule, d.idx), grid: grid(rule, d.idx), ring: ring(rule, d.idx) }));
}
export type RuleView = ReturnType<typeof ruleViews>[number];

export interface SimLine { mtrl: number; code: string; name: string; ctx: Ctx; trace: LineTrace[]; erp: Record<string, string> | null }
export interface Simulation {
  customer: { trdr: number; code: string; name: string; policy: number | null; prccat: number | null; business: number | null } | null;
  lines: SimLine[]; erpError: string | null; notFound: string[];
}

/** Προσομοίωση: πελάτης + είδη (κωδικοί SoftOne) → ποιος κανόνας κερδίζει ανά σειρά, δίπλα στο αποτέλεσμα του `calculate`. */
export async function simulate(d: PricingData, customerCode: string, itemCodes: string[], whouse = 1): Promise<Simulation> {
  const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
  const [c] = await rows("TRDR", "TRDR,CODE,NAME,PRCPOLICY,PRCCATEGORY,TRDBUSINESS", `SODTYPE=13 AND CODE=${q(customerCode)}`);
  const customer = c ? { trdr: Number(c.TRDR), code: c.CODE, name: c.NAME, policy: Number(c.PRCPOLICY) || null, prccat: Number(c.PRCCATEGORY) || null, business: Number(c.TRDBUSINESS) || null } : null;
  const items = itemCodes.length ? await rows("MTRL", "MTRL,CODE,NAME,MTRSUP,BUSUNITS", `SODTYPE=51 AND CODE IN (${itemCodes.map(q).join(",")})`) : [];
  const notFound = [...(customer ? [] : [`πελάτης ${customerCode}`]), ...itemCodes.filter((code) => !items.some((i) => i.CODE === code)).map((x) => `είδος ${x}`)];
  if (!customer) return { customer, lines: [], erpError: null, notFound };
  const policy = d.policies.find((p) => p.id === customer.policy && p.sodtype === 13);
  const ruleMap = new Map(d.rules.map((r) => [r.key, r]));
  const lines: SimLine[] = items.map((i) => {
    const ctx: Ctx = { 21: customer.trdr, 23: customer.business, 26: customer.prccat, 51: Number(i.MTRL), 58: Number(i.BUSUNITS) || null, 61: Number(i.MTRSUP) || null, 62: whouse, 95: whouse };
    return { mtrl: Number(i.MTRL), code: i.CODE, name: i.NAME, ctx, trace: policy ? trace(policy, ruleMap, d.idx, ctx) : [], erp: null };
  });

  let erpError: string | null = null;
  if (lines.length) {
    const r = await s1("calculate", {
      OBJECT: "SALDOC", KEY: "", LOCATEINFO: "SALDOC:DISC1PRC,DISC1VAL;ITELINES:MTRL,PRICE,DISC1PRC,DISC2PRC,DISC3PRC,DISC1VAL,DISC2VAL,DISC3VAL,LINEVAL",
      data: { SALDOC: [{ SERIES: CALC_SERIES, TRDR: customer.trdr }], ITELINES: lines.map((l, n) => ({ LINENUM: 9000001 + n, MTRL: l.mtrl, QTY1: 1, WHOUSE: whouse })) },
    }).catch((e: Error) => ({ success: false, error: e.message }));
    if (r.success) {
      const out = (r.data?.ITELINES ?? []) as Record<string, string>[];
      lines.forEach((l) => { l.erp = out.find((x) => Number(x.MTRL) === l.mtrl) ?? null; });
    } else erpError = String(r.error ?? "Αποτυχία calculate");
  }
  return { customer, lines, erpError, notFound };
}

/** Έτοιμα παραδείγματα από τα πραγματικά δεδομένα: πελάτης λιανικής eshop και ένας πελάτης ανά τιμολογιακή κατηγορία. */
export async function presets(d: PricingData) {
  const pick = (key: string, cat: number) => [...(d.idx.get(key)?.values() ?? [])].find((r) => r.dims[0] === cat && r.dims.slice(0, 2).every((x) => x > 0) && r.vals[0]);
  const custs = await rows("TRDR", "TRDR,CODE,NAME,PRCCATEGORY", "SODTYPE=13 AND ISACTIVE=1 AND PRCPOLICY=4000 AND ISNULL(PRCCATEGORY,0)<>0");
  const out: { label: string; customer: string; items: string[] }[] = [];
  const itemCode = async (mtrl: number | undefined) => (mtrl ? (await db.s1Item.findUnique({ where: { mtrl }, select: { code: true } }))?.code ?? null : null);
  for (const cat of [...new Set(custs.map((c) => Number(c.PRCCATEGORY)))].sort()) {
    const c = custs.find((x) => Number(x.PRCCATEGORY) === cat)!;
    const special = pick("13:4020", cat), valued = pick("13:4040", cat);
    const codes = (await Promise.all([itemCode(special?.dims[2]), itemCode(valued?.dims[1])])).filter((x): x is string => !!x);
    if (codes.length) out.push({ label: `${d.names[26]?.[cat] ?? `Κατηγορία ${cat}`}: ${c.NAME}`, customer: c.CODE, items: codes });
  }
  const first = out[0]?.items ?? [];
  return [{ label: "Πελάτης λιανικής eshop (ES01)", customer: "ES01", items: first }, ...out];
}
