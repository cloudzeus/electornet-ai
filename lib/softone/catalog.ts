import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { s1 } from "@/lib/softone";
import { getTable, selectorRows, friendlyError } from "@/lib/softone/lookups";
import { EXTRA_OFFER_COLS, EXTRA_OFFER_FILTER, offersFromExtra, saleableStock } from "@/lib/softone/offers-core";

/**
 * Συγχρονισμός καταλόγου SoftOne → καθρέφτης (S1WebCategory, S1SpecGroup,
 * S1SpecDef, S1SpecOption, S1Item). Μόνο ανάγνωση από το ERP, μόνο με την
 * επίσημη υπηρεσία GetTable, και μόνο ό,τι έχει χαρτογραφηθεί με βεβαιότητα.
 *
 * - Κατηγορίες και ορισμοί χαρακτηριστικών: μικροί πίνακες, πάντα πλήρης ανάγνωση.
 * - Είδη: πρώτα τα ids που ανήκουν στο site (έχουν ομάδα χαρακτηριστικών ή
 *   κατηγορία web), μετά οι λεπτομέρειες σε κομμάτια κατά εύρος MTRL, ώστε
 *   καμία κλήση να μη ζητά δεκάδες χιλιάδες γραμμές με memo. Το delta παίρνει
 *   μόνο όσα άλλαξαν μετά τον δείκτη (UPDDATE)· ο πλήρης σημαδεύει και όσα
 *   χάθηκαν ως `missing`, δεν διαγράφει ποτέ.
 * - Παύση ανάμεσα στις κλήσεις: ο server του πελάτη εξυπηρετεί και το ζωντανό site.
 */
const PAUSE_MS = 250;
const CHUNK = 400;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const int = (v: string) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; };
const num = (v: string) => { const n = parseFloat(String(v).replace(",", ".")); return Number.isFinite(n) ? n : null; };
const posNum = (v: string) => { const n = num(v); return n && n > 0 ? n : null; };
const posInt = (v: string) => { const n = int(v); return n && n > 0 ? n : null; };
const yes = (v: string) => v === "1" || /^true$/i.test(v);
const txt = (v: string) => { const t = (v ?? "").trim(); return t ? t : null; };
const date = (v: string) => { if (!v) return null; const d = new Date(v.replace(" ", "T")); return Number.isNaN(d.getTime()) ? null : d; };
/** SQL Server literal για το φίλτρο του GetTable. */
const sqlDate = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");

export type Trigger = "manual" | "cron" | "script";
export interface CatalogRunResult { ok: boolean; kind: string; fetched: number; created: number; updated: number; missing: number; skipped: number; ms: number; error?: string }

export async function logged(kind: string, trigger: Trigger, fn: () => Promise<Omit<CatalogRunResult, "ok" | "kind" | "ms" | "error">>): Promise<CatalogRunResult> {
  const t0 = Date.now();
  const run = await db.s1SyncRun.create({ data: { kind, trigger } });
  try {
    const r = await fn();
    const ms = Date.now() - t0;
    await db.s1SyncRun.update({ where: { id: run.id }, data: { ok: true, ...r, ms } });
    return { ok: true, kind, ...r, ms };
  } catch (e) {
    const error = friendlyError(e);
    const ms = Date.now() - t0;
    await db.s1SyncRun.update({ where: { id: run.id }, data: { ok: false, ms, error } });
    return { ok: false, kind, fetched: 0, created: 0, updated: 0, missing: 0, skipped: 0, ms, error };
  }
}

// ---------- Κατηγορίες site ----------

const catKey = (level: 1 | 2, master: number, main?: number) => (level === 1 ? `1:${master}` : `2:${master}:${main}`);

export function syncWebCategories(trigger: Trigger = "manual") {
  return logged("cat-webcat", trigger, async () => {
    const l1 = await getTable("CCCWEBCATEGORY1", ["CCCWEBCATEGORY1", "NAME", "ISACTIVE", "UPDDATE"]);
    await sleep(PAUSE_MS);
    const l2 = await getTable("CCCWEBCATEGORY2", ["CCCWEBCATEGORY1", "CCCWEBCATEGORY2", "NAME", "ISACTIVE", "UPDDATE"]);
    const rows = [
      ...l1.flatMap(([id, name, act, upd]) => { const s1Id = int(id); return s1Id == null ? [] : [{ key: catKey(1, s1Id), level: 1, s1Id, parentS1Id: null as number | null, name: name.trim(), active: yes(act), s1UpdatedAt: date(upd) }]; }),
      ...l2.flatMap(([p, id, name, act, upd]) => { const s1Id = int(id), parent = int(p); return s1Id == null || parent == null ? [] : [{ key: catKey(2, parent, s1Id), level: 2, s1Id, parentS1Id: parent, name: name.trim(), active: yes(act), s1UpdatedAt: date(upd) }]; }),
    ];
    const existing = new Map((await db.s1WebCategory.findMany()).map((c) => [c.key, c]));
    let created = 0, updated = 0;
    const now = new Date();
    for (const r of rows) {
      const e = existing.get(r.key);
      if (!e) { await db.s1WebCategory.create({ data: { ...r, syncedAt: now } }); created++; }
      else if (e.name !== r.name || e.active !== r.active || e.missing || e.s1UpdatedAt?.getTime() !== r.s1UpdatedAt?.getTime()) { await db.s1WebCategory.update({ where: { key: r.key }, data: { ...r, missing: false, syncedAt: now } }); updated++; }
    }
    const seen = new Set(rows.map((r) => r.key));
    const gone = [...existing.keys()].filter((k) => !seen.has(k) && !existing.get(k)!.missing);
    if (gone.length) await db.s1WebCategory.updateMany({ where: { key: { in: gone } }, data: { missing: true } });
    await db.s1SyncState.upsert({ where: { kind: "webcat" }, update: { lastFullAt: now }, create: { kind: "webcat", lastFullAt: now } });
    return { fetched: rows.length, created, updated, missing: gone.length, skipped: l1.length + l2.length - rows.length };
  });
}

// ---------- Ομάδες χαρακτηριστικών, χαρακτηριστικά, προκαθορισμένες τιμές ----------

export function syncSpecGroups(trigger: Trigger = "manual") {
  return logged("cat-specs", trigger, async () => {
    const groups = await getTable("CCCWEBGRSPECS", ["CCCWEBGRSPECS", "WEBGRSPECS", "CCCWEBCATEGORY1", "CCCWEBCATEGORY2", "NAME", "ISACTIVE", "UPDDATE"]);
    await sleep(PAUSE_MS);
    const specs = await getTable("CCCWEBSPECS", ["CCCWEBGRSPECS", "WEBSPECS", "NAME", "ISVIEW", "ISACTIVE", "ISFILTER", "UPDDATE"]);
    await sleep(PAUSE_MS);
    const opts = await getTable("CCCWEBSPECSLNS", ["CCCWEBGRSPECS", "WEBSPECS", "WEBSPECSLNS", "NAME", "SOCOLOR", "ISACTIVE"]);
    const now = new Date();
    let created = 0, updated = 0, skipped = 0;

    // Ομάδες
    const exG = new Map((await db.s1SpecGroup.findMany()).map((g) => [g.s1Id, g]));
    const seenG = new Set<number>();
    for (const [id, code, c1, c2, name, act, upd] of groups) {
      const s1Id = int(id); if (s1Id == null) { skipped++; continue; }
      seenG.add(s1Id);
      const data = { code: txt(code), name: name.trim(), cat1: posInt(c1), cat2: posInt(c2), active: yes(act), s1UpdatedAt: date(upd), missing: false, syncedAt: now };
      const e = exG.get(s1Id);
      if (!e) { await db.s1SpecGroup.create({ data: { s1Id, ...data } }); created++; }
      else if (e.name !== data.name || e.code !== data.code || e.cat1 !== data.cat1 || e.cat2 !== data.cat2 || e.active !== data.active || e.missing) { await db.s1SpecGroup.update({ where: { s1Id }, data }); updated++; }
    }
    const goneG = [...exG.keys()].filter((k) => !seenG.has(k) && !exG.get(k)!.missing);
    if (goneG.length) await db.s1SpecGroup.updateMany({ where: { s1Id: { in: goneG } }, data: { missing: true } });

    // Χαρακτηριστικά
    const exS = new Map((await db.s1SpecDef.findMany()).map((x) => [`${x.groupS1Id}:${x.code}`, x]));
    const seenS = new Set<string>();
    for (const [g, c, name, view, act, filter, upd] of specs) {
      const groupS1Id = int(g), code = int(c);
      if (groupS1Id == null || code == null || !seenG.has(groupS1Id)) { skipped++; continue; }
      const k = `${groupS1Id}:${code}`; seenS.add(k);
      const data = { name: name.trim(), isView: yes(view), isFilter: yes(filter), active: yes(act), s1UpdatedAt: date(upd), missing: false };
      const e = exS.get(k);
      if (!e) { const n = await db.s1SpecDef.create({ data: { groupS1Id, code, ...data } }); exS.set(k, n); created++; }
      else if (e.name !== data.name || e.isView !== data.isView || e.isFilter !== data.isFilter || e.active !== data.active || e.missing) { await db.s1SpecDef.update({ where: { id: e.id }, data }); updated++; }
    }
    const goneS = [...exS.entries()].filter(([k, v]) => !seenS.has(k) && !v.missing).map(([, v]) => v.id);
    if (goneS.length) await db.s1SpecDef.updateMany({ where: { id: { in: goneS } }, data: { missing: true } });

    // Προκαθορισμένες τιμές
    const exO = new Map((await db.s1SpecOption.findMany()).map((x) => [`${x.specId}:${x.code}`, x]));
    const seenO = new Set<string>();
    for (const [g, c, o, name, color, act] of opts) {
      const spec = exS.get(`${int(g)}:${int(c)}`); const code = int(o);
      if (!spec || code == null) { skipped++; continue; }
      const k = `${spec.id}:${code}`; seenO.add(k);
      const data = { name: name.trim(), color: txt(color), active: yes(act), missing: false };
      const e = exO.get(k);
      if (!e) { await db.s1SpecOption.create({ data: { specId: spec.id, code, ...data } }); created++; }
      else if (e.name !== data.name || e.color !== data.color || e.active !== data.active || e.missing) { await db.s1SpecOption.update({ where: { id: e.id }, data }); updated++; }
    }
    const goneO = [...exO.entries()].filter(([k, v]) => !seenO.has(k) && !v.missing).map(([, v]) => v.id);
    if (goneO.length) await db.s1SpecOption.updateMany({ where: { id: { in: goneO } }, data: { missing: true } });

    await db.s1SyncState.upsert({ where: { kind: "specgroup" }, update: { lastFullAt: now }, create: { kind: "specgroup", lastFullAt: now } });
    return { fetched: groups.length + specs.length + opts.length, created, updated, missing: goneG.length + goneS.length + goneO.length, skipped };
  });
}

// ---------- Είδη ----------

export const ITEM_FIELDS = ["MTRL", "CODE", "NAME", "WEBNAME", "NAME1", "CODE1", "CODE2", "ISACTIVE", "MTRMANFCTR", "MTRMARK", "MTRCATEGORY", "MTRGROUP", "VAT", "MTRUNIT1", "PRICER", "PRICEW", "CCCWEBCATEGORY1", "CCCWEBCATEGORY2", "CCCWEBGRSPECS", "CCCWREMARKS1", "CCCWREMARKS", "CCCAVAIL", "CCCWARRANTY", "GUARTIME", "MTRONORDER", "MTRRPLCODE", "CCCWEIGHT", "GWEIGHT", "CCCLENGTH", "CCCWIDTH", "CCCHEIGHT", "UPDDATE"] as const;
/** Είδη αποθήκης που ανήκουν στο site. Το WEBVIEW είναι 0 παντού στην εγκατάσταση, οπότε δεν το χρησιμοποιούμε. */
const WEB_FILTER = "SODTYPE=51 AND (CCCWEBGRSPECS>0 OR CCCWEBCATEGORY1>0)";

export function mapItem(r: string[]) {
  const f = Object.fromEntries(ITEM_FIELDS.map((k, i) => [k, r[i] ?? ""])) as Record<(typeof ITEM_FIELDS)[number], string>;
  const mtrl = int(f.MTRL);
  if (mtrl == null || !f.CODE.trim()) return null;
  const data = {
    mtrl, code: f.CODE.trim(), name: f.NAME.trim(), webName: txt(f.WEBNAME), name2: txt(f.NAME1), barcode: txt(f.CODE1), factoryCode: txt(f.CODE2), active: yes(f.ISACTIVE),
    manufacturerS1Id: posInt(f.MTRMANFCTR), markS1Id: posInt(f.MTRMARK), commCategory: posInt(f.MTRCATEGORY), itemGroup: posInt(f.MTRGROUP), vatS1Id: posInt(f.VAT), unitS1Id: posInt(f.MTRUNIT1),
    priceRetail: posNum(f.PRICER), priceWholesale: posNum(f.PRICEW),
    webCat1: posInt(f.CCCWEBCATEGORY1), webCat2: posInt(f.CCCWEBCATEGORY2), specGroupS1Id: posInt(f.CCCWEBGRSPECS),
    shortDesc: txt(f.CCCWREMARKS1), longDesc: txt(f.CCCWREMARKS), availText: txt(f.CCCAVAIL), extWarranty: yes(f.CCCWARRANTY), guaranteeMonths: posInt(f.GUARTIME),
    onOrder: yes(f.MTRONORDER), replacedByMtrl: posInt(f.MTRRPLCODE),
    weightKg: posNum(f.CCCWEIGHT), grossWeightKg: posNum(f.GWEIGHT), lengthCm: posNum(f.CCCLENGTH), widthCm: posNum(f.CCCWIDTH), heightCm: posNum(f.CCCHEIGHT),
    s1UpdatedAt: date(f.UPDDATE),
  };
  // Ό,τι μπαίνει στο κείμενο αναζήτησης: όταν αλλάξει αυτό, το vector του προϊόντος θέλει ξανά υπολογισμό
  const contentHash = createHash("sha1").update(JSON.stringify([data.code, data.name, data.webName, data.name2, data.factoryCode, data.manufacturerS1Id, data.webCat1, data.webCat2, data.specGroupS1Id, data.shortDesc, data.longDesc, data.availText, data.extWarranty, data.guaranteeMonths, data.priceRetail, data.widthCm, data.heightCm, data.lengthCm, data.active])).digest("hex");
  return { ...data, contentHash };
}

export function syncItems(mode: "delta" | "full" = "delta", trigger: Trigger = "manual") {
  return logged(mode === "full" ? "cat-items-full" : "cat-items", trigger, async () => {
    const state = await db.s1SyncState.findUnique({ where: { kind: "item" } });
    const useDelta = mode === "delta" && !!state?.cursor;
    const filter = useDelta ? `${WEB_FILTER} AND UPDDATE>'${sqlDate(state!.cursor!)}'` : WEB_FILTER;
    const ids = (await getTable("MTRL", ["MTRL"], filter)).map((r) => int(r[0])).filter((x): x is number => x != null).sort((a, b) => a - b);
    const groups = new Set((await db.s1SpecGroup.findMany({ select: { s1Id: true } })).map((g) => g.s1Id));
    const now = new Date();
    let created = 0, updated = 0, skipped = 0, fetched = 0;
    let cursor = state?.cursor ?? null;
    for (let i = 0; i < ids.length; i += CHUNK) {
      const part = ids.slice(i, i + CHUNK);
      await sleep(PAUSE_MS);
      const rows = await getTable("MTRL", [...ITEM_FIELDS], `${filter} AND MTRL>=${part[0]} AND MTRL<=${part[part.length - 1]}`);
      fetched += rows.length;
      const mapped = rows.map(mapItem).filter((x): x is NonNullable<ReturnType<typeof mapItem>> => { if (!x) skipped++; return !!x; })
        // ομάδα που δεν έχουμε (ακόμη): κρατάμε το είδος, χωρίς τη σχέση, για να μη σπάσει το FK
        .map((x) => (x.specGroupS1Id && !groups.has(x.specGroupS1Id) ? { ...x, specGroupS1Id: null } : x));
      const existing = new Map((await db.s1Item.findMany({ where: { mtrl: { in: mapped.map((m) => m.mtrl) } }, select: { mtrl: true, contentHash: true, s1UpdatedAt: true, missing: true, active: true, priceWholesale: true } })).map((e) => [e.mtrl, e]));
      const fresh = mapped.filter((m) => !existing.has(m.mtrl));
      if (fresh.length) { await db.s1Item.createMany({ data: fresh.map((m) => ({ ...m, syncedAt: now })), skipDuplicates: true }); created += fresh.length; }
      for (const m of mapped) {
        const e = existing.get(m.mtrl); if (!e) continue;
        if (e.contentHash !== m.contentHash || e.missing || e.s1UpdatedAt?.getTime() !== m.s1UpdatedAt?.getTime() || e.priceWholesale !== m.priceWholesale) { await db.s1Item.update({ where: { mtrl: m.mtrl }, data: { ...m, missing: false, syncedAt: now } }); updated++; }
      }
      for (const m of mapped) if (m.s1UpdatedAt && (!cursor || m.s1UpdatedAt > cursor)) cursor = m.s1UpdatedAt;
    }
    let missing = 0;
    if (!useDelta) {
      // Πλήρης: ό,τι είχαμε και δεν ήρθε, σημαδεύεται — δεν διαγράφεται
      const r = await db.s1Item.updateMany({ where: { missing: false, mtrl: { notIn: ids } }, data: { missing: true } });
      missing = r.count;
    }
    await db.s1SyncState.upsert({ where: { kind: "item" }, update: { cursor, ...(useDelta ? { lastDeltaAt: now } : { lastFullAt: now }) }, create: { kind: "item", cursor, ...(useDelta ? { lastDeltaAt: now } : { lastFullAt: now }) } });
    return { fetched, created, updated, missing, skipped };
  });
}

/**
 * Ένα είδος, τώρα: στοιχεία, τιμή eshop και απόθεμα κεντρικής αποθήκης στον καθρέφτη — για το κουμπί «Ενημέρωση από
 * SoftOne» της καρτέλας προϊόντος και μετά από κάθε εγγραφή μας στο ERP. Μόνο αναγνώσεις (GetTable).
 * Είδος που δεν είναι πια είδος του site (ή διαγράφηκε) σημαδεύεται `missing` — όπως στον πλήρη συγχρονισμό.
 */
/**
 * Είδη του ERP **εκτός** καθρέφτη (χωρίς web κατηγορία / ομάδα) με κωδικό, κωδικό κατασκευαστή ή barcode από τη λίστα —
 * για να μη δημιουργηθούν ξανά ως «νέα» από XML / Excel. Μόνο ανάγνωση (GetTable), σε μικρά κομμάτια.
 */
export async function findOffWebItems(keys: { codes: string[]; barcodes: string[]; mtrls?: number[] }) {
  const lit = (v: string) => `'${v.replace(/'/g, "''")}'`;
  const safe = (l: string[]) => [...new Set(l.map((v) => v.trim()).filter((v) => v && v.length <= 50))];
  const codes = safe(keys.codes), barcodes = safe(keys.barcodes);
  const out = new Map<number, NonNullable<ReturnType<typeof mapItem>>>();
  const take = async (filter: string) => { for (const r of await getTable("MTRL", [...ITEM_FIELDS], `SODTYPE=51 AND ${filter}`)) { const m = mapItem(r); if (m) out.set(m.mtrl, m); } };
  const mtrls = [...new Set((keys.mtrls ?? []).filter((n) => Number.isInteger(n) && n > 0))];
  for (let i = 0; i < mtrls.length; i += 80) await take(`MTRL IN (${mtrls.slice(i, i + 80).join(",")})`);
  for (let i = 0; i < codes.length; i += 80) { const l = codes.slice(i, i + 80).map(lit).join(","); await take(`(CODE IN (${l}) OR CODE2 IN (${l}))`); }
  for (let i = 0; i < barcodes.length; i += 80) await take(`CODE1 IN (${barcodes.slice(i, i + 80).map(lit).join(",")})`);
  return [...out.values()];
}

export function syncItem(mtrl: number, trigger: Trigger = "manual") {
  return logged("cat-item", trigger, async () => {
    const rows = await getTable("MTRL", [...ITEM_FIELDS], `${WEB_FILTER} AND MTRL=${mtrl}`);
    let m = rows.map(mapItem).find((x) => x?.mtrl === mtrl) ?? null;
    if (!m) {
      // Το GetTable δεν επιστρέφει ανενεργά είδη. Ένα είδος που μόλις δημιουργήσαμε (ανενεργό) ή απενεργοποιήσαμε υπάρχει
      // στο ERP: το διαβάζουμε με selectorFields και, αν είναι είδος του web, μπαίνει στον καθρέφτη ως ανενεργό.
      const alt = (await selectorRows("MTRL", "MTRL", mtrl, [...ITEM_FIELDS]).catch(() => [])).find((r) => int(r.MTRL) === mtrl);
      if (alt && (int(alt.CCCWEBGRSPECS) || int(alt.CCCWEBCATEGORY1))) m = mapItem(ITEM_FIELDS.map((f) => alt[f] ?? ""));
    }
    const before = await db.s1Item.findUnique({ where: { mtrl }, select: { mtrl: true } });
    if (!m) {
      if (before) await db.s1Item.update({ where: { mtrl }, data: { missing: true, syncedAt: new Date() } });
      return { fetched: 0, created: 0, updated: 0, missing: before ? 1 : 0, skipped: 0 };
    }
    const groupOk = !m.specGroupS1Id || !!(await db.s1SpecGroup.findUnique({ where: { s1Id: m.specGroupS1Id }, select: { s1Id: true } }));
    const data = { ...m, specGroupS1Id: groupOk ? m.specGroupS1Id : null, missing: false, syncedAt: new Date() };
    const year = new Date().getFullYear();
    const [extra, bal] = await Promise.all([
      getTable("MTREXTRA", [...EXTRA_OFFER_COLS], `MTRL=${mtrl}`),
      getTable("MTRBALSHEET", ["MTRL", "WHOUSE", "IMPQTY1", "EXPQTY1"], `FISCPRD=${year} AND MTRL=${mtrl}`),
    ]);
    const e = extra.find((r) => int(r[0]) === mtrl);
    const w: Record<string, number> = {};
    for (const r of bal) if (int(r[0]) === mtrl) w[r[1]] = (w[r[1]] ?? 0) + (num(r[2]) ?? 0) - (num(r[3]) ?? 0);
    const offers = {
      ...offersFromExtra(e),
      stockCentral: saleableStock(w),
      stockByWh: Object.fromEntries(Object.entries(w).filter(([, v]) => v > 0).map(([k, v]) => [k, Math.round(v * 100) / 100])),
      offersAt: new Date(),
    };
    await db.s1Item.upsert({ where: { mtrl }, create: { ...data, ...offers }, update: { ...data, ...offers } });
    return { fetched: 1, created: before ? 0 : 1, updated: before ? 1 : 0, missing: 0, skipped: 0 };
  });
}

// ---------- Τιμή eshop και απόθεμα ----------


/**
 * Πού ζουν η τιμή και η διαθεσιμότητα του site (βρέθηκαν και επιβεβαιώθηκαν στο ζωντανό euronics.gr, 21/09/2026):
 * - **Τιμή eshop με ΦΠΑ** = `MTREXTRA.NUM04` (πρόσθετα πεδία είδους). Το `MTRL.PRICER` είναι 0 παντού, και οι «συμφωνίες»
 *   (`PRCRDATA`, κανόνας 1001 «ΕΙΔΙΚΕΣ ΤΙΜΕΣ ΑΠΟΘΗΚΗΣ») είναι τιμές **χονδρικής προς τα καταστήματα-μέλη** — δεν τις διαβάζουμε.
 * - **Διαθεσιμότητα** = πωλήσιμο υπόλοιπο (όλες οι αποθήκες εκτός `NON_SALEABLE_WAREHOUSES`, 21/11/2026) από το `MTRBALSHEET` της τρέχουσας χρήσης, Σ(IMPQTY1 − EXPQTY1) με την
 *   περίοδο 0 (απογραφή έναρξης): > 0 → «Άμεσα Διαθέσιμο», αλλιώς «Διαθέσιμο κατόπιν παραγγελίας».
 * Και τα δύο είναι μικρές αναγνώσεις (1–2 s η καθεμία ανά κομμάτι), οπότε διαβάζονται πάντα ολόκληρα: μια αλλαγή τιμής
 * δεν αλλάζει το `MTRL.UPDDATE`, άρα το delta των ειδών δεν θα την έπιανε.
 */
export function syncOffers(trigger: Trigger = "manual") {
  return logged("cat-offers", trigger, async () => {
    const ids = (await db.s1Item.findMany({ where: { missing: false }, orderBy: { mtrl: "asc" }, select: { mtrl: true } })).map((i) => i.mtrl);
    if (!ids.length) return { fetched: 0, created: 0, updated: 0, missing: 0, skipped: 0 };
    const site = new Set(ids);
    const extra = await getTable("MTREXTRA", [...EXTRA_OFFER_COLS], EXTRA_OFFER_FILTER);
    const marks = new Map<number, ReturnType<typeof offersFromExtra>>();
    for (const r of extra) { const m = int(r[0]); if (m != null && site.has(m)) marks.set(m, offersFromExtra(r)); }

    const year = new Date().getFullYear();
    const bal = new Map<number, Record<string, number>>();
    let fetched = extra.length;
    for (let i = 0; i < ids.length; i += CHUNK * 4) {
      const part = ids.slice(i, i + CHUNK * 4);
      await sleep(PAUSE_MS);
      const rows = await getTable("MTRBALSHEET", ["MTRL", "WHOUSE", "IMPQTY1", "EXPQTY1"], `FISCPRD=${year} AND MTRL>=${part[0]} AND MTRL<=${part[part.length - 1]}`);
      fetched += rows.length;
      for (const r of rows) { const m = int(r[0]); if (m == null || !site.has(m)) continue; const w = bal.get(m) ?? {}; w[r[1]] = (w[r[1]] ?? 0) + (num(r[2]) ?? 0) - (num(r[3]) ?? 0); bal.set(m, w); }
    }

    const now = new Date();
    let updated = 0;
    for (let i = 0; i < ids.length; i += 1000) {
      const part = ids.slice(i, i + 1000);
      const values = part.map((_, k) => `($${k * 8 + 1}::int, $${k * 8 + 2}::float8, $${k * 8 + 3}::timestamp, $${k * 8 + 4}::boolean, $${k * 8 + 5}::boolean, $${k * 8 + 6}::boolean, $${k * 8 + 7}::float8, $${k * 8 + 8}::jsonb)`).join(", ");
      const params = part.flatMap((m) => {
        const o = marks.get(m) ?? offersFromExtra(null), w = bal.get(m) ?? {};
        const positive = Object.fromEntries(Object.entries(w).filter(([, v]) => v > 0).map(([k, v]) => [k, Math.round(v * 100) / 100]));
        const central = saleableStock(w);
        return [m, o.eshopPrice, o.eshopDate01, o.eshopFlag1, o.eshopFlag2, o.webExcluded, central, JSON.stringify(positive)];
      });
      updated += await db.$executeRawUnsafe(
        `UPDATE "S1Item" s SET "eshopPrice" = v.p, "eshopDate01" = v.d, "eshopFlag1" = v.f1, "eshopFlag2" = v.f2, "webExcluded" = v.x, "stockCentral" = v.c, "stockByWh" = v.w, "offersAt" = $${part.length * 8 + 1}::timestamp
         FROM (VALUES ${values}) AS v(m, p, d, f1, f2, x, c, w) WHERE s.mtrl = v.m`, ...params, now);
    }
    return { fetched, created: 0, updated, missing: ids.length - marks.size, skipped: 0 };
  });
}

/**
 * Η «Τιμή Web» (`MTREXTRA.NUM04`) και η «Αρχική Τιμή Web» (`NUM03`), για το συχνό πέρασμα των 10 λεπτών: μία ανάγνωση, γράφει μόνο ό,τι άλλαξε.
 * shortcut: τιμή που μηδενίστηκε ή σβήστηκε, το απόθεμα και η «Εξαίρεση Web» δεν πιάνονται εδώ· τα φέρνει το `syncOffers` κάθε 30′.
 */
export function syncPrices(trigger: Trigger = "manual") {
  return logged("cat-prices", trigger, async () => {
    const rows = await getTable("MTREXTRA", ["MTRL", "NUM04", "NUM03"], "NUM04>0");
    const ids: number[] = [], prices: number[] = [];
    const initial: Record<string, number> = {};
    for (const r of rows) { const m = int(r[0]), p = num(r[1]), was = num(r[2]); if (m != null && p != null && p > 0) { ids.push(m); prices.push(p); if (was != null && was > 0) initial[String(m)] = was; } }
    // «Αρχική Τιμή Web» (NUM03): η διαγραμμένη τιμή των προσφορών «Διαγραμμένες τιμές SoftOne»· αλλαγή της → νέες έτοιμες τιμές
    const { saveInitialPrices } = await import("@/lib/promo/initial-prices");
    if (await saveInitialPrices(initial)) await import("@/lib/promo/offers").then((m) => m.recomputeOffers()).catch(() => null);
    const updated = ids.length ? await db.$executeRawUnsafe(
      `UPDATE "S1Item" s SET "eshopPrice" = v.p, "offersAt" = now() FROM unnest($1::int[], $2::float8[]) AS v(m, p)
       WHERE s.mtrl = v.m AND s.missing = false AND s."eshopPrice" IS DISTINCT FROM v.p`, ids, prices) : 0;
    return { fetched: rows.length, created: 0, updated, missing: 0, skipped: 0 };
  });
}

/** Όλος ο κατάλογος με τη σωστή σειρά: κατηγορίες → ορισμοί χαρακτηριστικών → είδη. Σταματά στο πρώτο σφάλμα ανάγνωσης. */
export async function syncCatalog(mode: "delta" | "full" = "delta", trigger: Trigger = "manual") {
  const out: CatalogRunResult[] = [];
  for (const step of [() => syncWebCategories(trigger), () => syncSpecGroups(trigger), () => syncItems(mode, trigger), () => syncOffers(trigger)]) {
    const r = await step(); out.push(r);
    if (!r.ok) break;
  }
  return out;
}

/** Ζει ο server των web services; Ένα ελαφρύ αίτημα, χωρίς δεδομένα. */
export async function s1Alive(): Promise<{ ok: boolean; error?: string }> {
  try { const r = await s1("GetTable", { TABLE: "VAT", FIELDS: "VAT", FILTER: "VAT=-1" }); return r.success === false ? { ok: false, error: String(r.error) } : { ok: true }; }
  catch (e) { return { ok: false, error: friendlyError(e) }; }
}

export async function catalogStats() {
  const [cat1, cat2, groups, specs, filters, options, items, active, missing, excluded, withDesc, withDims, withAvail, withGroup, withBrand, states, runs] = await Promise.all([
    db.s1WebCategory.count({ where: { level: 1, missing: false } }), db.s1WebCategory.count({ where: { level: 2, missing: false } }),
    db.s1SpecGroup.count({ where: { missing: false } }), db.s1SpecDef.count({ where: { missing: false } }), db.s1SpecDef.count({ where: { missing: false, isFilter: true } }), db.s1SpecOption.count({ where: { missing: false } }),
    db.s1Item.count(), db.s1Item.count({ where: { active: true, missing: false, webExcluded: false } }), db.s1Item.count({ where: { missing: true } }),
    // «Εξαίρεση Web» (MTREXTRA.BOOL04): είδη του ομίλου που δεν πουλιούνται online — μένουν στον καθρέφτη, έξω από τη βιτρίνα
    db.s1Item.count({ where: { missing: false, webExcluded: true } }),
    db.s1Item.count({ where: { OR: [{ shortDesc: { not: null } }, { longDesc: { not: null } }] } }), db.s1Item.count({ where: { widthCm: { not: null }, heightCm: { not: null }, lengthCm: { not: null } } }),
    db.s1Item.count({ where: { availText: { not: null } } }), db.s1Item.count({ where: { specGroupS1Id: { not: null } } }), db.s1Item.count({ where: { manufacturerS1Id: { not: null } } }),
    db.s1SyncState.findMany(), db.s1SyncRun.findMany({ where: { kind: { startsWith: "cat-" } }, orderBy: { at: "desc" }, take: 8 }),
  ]);
  return { cat1, cat2, groups, specs, filters, options, items, active, missing, excluded, withDesc, withDims, withAvail, withGroup, withBrand, states, runs };
}
