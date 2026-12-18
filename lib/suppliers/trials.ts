import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { createDraft } from "@/lib/catalog/import-hub/drafts";
import { headerSignature, UserError, type SavedConfig } from "@/lib/catalog/foreign-import/core";
import { readWorkbook, type Sheet } from "@/lib/catalog/foreign-import/read";
import { encodeTarget, inspectSheet } from "@/lib/catalog/foreign-import/ui-core";
import { txt } from "@/lib/data-import/values";
import { fetchPublicBytes } from "@/lib/net/safe-fetch";
import { audit } from "@/lib/rbac/audit";
import { applyAnswers, assignColumn, bestRows, cellName, checkTable, columnKey, columnTarget, decide, directImage, guessColumns, inputOf, isStuck, ownValue, parseCell, previewRow, productRows, rememberColumns, urlsOf, type Act, type Answer, type Columns, type Finding, type Links, type Proposal, type Ref } from "./check";
import { checkFile, EVERY, KINDS, products, type Need, type NeedKind } from "./core";
import { storeFile } from "./files";
import { addPortalFile, CLOSED, GONE, scope, submitPortal, TAKES_FILES, type Out, type Who } from "./portal";
import type { Actor } from "./requests";
import { correctedExcel, freshExcel, LOG_SHEET, XLSX_MIME } from "./sheet";
import { FeedError, feedColumns, feedSheet, isFeedName } from "./xml";

/**
 * Δοκιμή αρχείου από τον προμηθευτή (SupplierTest). Στη βάση μένει το αρχείο όπως ήρθε και μόνο οι αποφάσεις του· τα ευρήματα
 * τα βγάζει κάθε φορά το check.ts. Ό,τι κάνει ο προμηθευτής περνά από το `mine`: ξένη δοκιμή = «δεν βρέθηκε». Τίποτα από
 * εδώ δεν γράφει στον κατάλογο ή στο SoftOne: η μόνη έξοδος είναι ένα SupplierFile ή μια πρόχειρη εισαγωγή.
 */
const PER_HOUR = 30, KEEP = 40, KEEP_DATA = 3, MAX_SHEETS = 40, LINKS_STEP = 24, LINKS_MAX = 120;
const json = (v: unknown) => v as Prisma.InputJsonValue;
const mine = (u: Who, id: string, requestId?: string): Prisma.SupplierTestWhereInput => ({ id, ...(requestId ? { requestId } : {}), request: scope(u) });

type Maps = Record<string, SavedConfig>;
const withSupplier = { request: { select: { id: true, status: true, askedAt: true, supplier: { select: { id: true, s1Trdr: true, columnMaps: true } } } } } as const;
const load = (where: Prisma.SupplierTestWhereInput) => db.supplierTest.findFirst({ where, omit: { data: true }, include: withSupplier });
type Row = NonNullable<Awaited<ReturnType<typeof load>>>;
const of = (t: Row) => ({ cells: t.cells as unknown as string[][], columns: t.columns as unknown as Columns, unsure: t.unsure as unknown as number[], answers: t.answers as unknown as Answer[], proposals: t.proposals as unknown as Proposal[], links: t.links as unknown as Links });
/** Γραμμές που έφυγαν ήδη. Αν στο μεταξύ ζητήσαμε διόρθωση, ξαναφεύγουν όλες. */
const sentOf = (t: Pick<Row, "sentRows" | "sentAt" | "request">) => new Set(t.request.askedAt && t.sentAt && t.request.askedAt > t.sentAt ? [] : (t.sentRows as unknown as number[]));

/** Τα προϊόντα του προμηθευτή όπως τα ξέρουμε. Η χονδρική μας δεν διαβάζεται καν. */
export async function refsOf(trdr: number): Promise<Ref[]> {
  const items = await db.s1Item.findMany({ where: { supplierTrdr: trdr, missing: false }, select: { mtrl: true, code: true, barcode: true, factoryCode: true, name: true, webName: true, widthCm: true, heightCm: true, lengthCm: true, weightKg: true } });
  const shop = new Map((await db.product.findMany({ where: { erpCode: { in: items.map((i) => String(i.mtrl)) } }, select: { erpCode: true, title: true, price: true, brand: { select: { name: true } } } })).map((p) => [p.erpCode, p]));
  return items.map((i) => { const p = shop.get(String(i.mtrl)); return { id: String(i.mtrl), code: i.code, barcode: i.barcode, model: i.factoryCode, title: p?.title ?? i.webName ?? i.name, brand: p?.brand?.name ?? null, price: p?.price || null, widthCm: i.widthCm || null, heightCm: i.heightCm || null, lengthCm: i.lengthCm || null, weightKg: i.weightKg || null }; });
}

function look(t: Row, refs: Ref[], patch: Partial<Pick<Row, "columns" | "answers" | "proposals" | "links" | "headerRow">> = {}) {
  const x = { ...t, ...patch }, d = of(x), p = applyAnswers(d.cells, d.columns, d.answers);
  return { ...d, p, headerRow: x.headerRow, rep: checkTable({ ...p, headerRow: x.headerRow, refs, links: d.links, proposals: d.proposals, feed: isFeedName(t.name) }) };
}
type Look = ReturnType<typeof look>;

const MONEY = ["amount", "thousands", "price", "swap", "vat", "no-price"];
const isMoney = (columns: Columns, rule: string, c: number) => MONEY.includes(rule) || ["rrp", "cost"].includes(columnKey(columns[c]));
/** Ό,τι χρειάζεται η καρτέλα του προσωπικού, χωρίς να ξανανοίγει το αρχείο. */
const summary = (l: Look) => l.rep.findings.slice(0, 200).map((f) => ({ id: f.id, level: f.level, title: f.title, cell: f.cell, n: f.rows.length, before: f.before, after: f.after ?? "", by: f.by, money: isMoney(l.p.columns, f.rule, f.col) }));
type Summary = ReturnType<typeof summary>;

/** Διαβάζει, αλλάζει, ξαναγράφει μόνο αν δεν πρόλαβε άλλος. Δύο συνάδελφοι που απαντούν μαζί δεν χάνουν απάντηση. */
async function change(where: Prisma.SupplierTestWhereInput, fn: (t: Row, l: Look) => Partial<Pick<Row, "columns" | "unsure" | "answers" | "proposals" | "links" | "headerRow" | "sentRows" | "sentAt">> | { error: string }): Promise<Out> {
  let refs: Ref[] | null = null;
  for (let i = 0; i < 5; i++) {
    const t = await load(where);
    if (!t) return GONE;
    if (!TAKES_FILES.includes(t.request.status)) return CLOSED;
    refs ??= await refsOf(t.request.supplier.s1Trdr);
    const patch = fn(t, look(t, refs));
    if ("error" in patch) return { ok: false, error: patch.error as string };
    const after = look(t, refs, patch);
    const took = await db.supplierTest.updateMany({ where: { id: t.id, rev: t.rev }, data: { ...(patch as Prisma.SupplierTestUncheckedUpdateManyInput), total: after.rep.total, ready: after.rep.ready, findings: json(summary(after)), rev: t.rev + 1 } });
    if (took.count) return { ok: true };
  }
  return { ok: false, error: "Κάποιος συνάδελφός σας δουλεύει στο ίδιο αρχείο. Δοκιμάστε ξανά." };
}

/** Τι είναι κάθε στήλη, ανά προμηθευτή: δύο προμηθευτές με ίδιους τίτλους δεν μπερδεύονται. */
async function remember(supplierId: string, heads: string[][], columns: Columns) {
  const s = await db.supplier.findUnique({ where: { id: supplierId }, select: { columnMaps: true } }), maps = { ...((s?.columnMaps as Maps | null) ?? {}) };
  for (const h of heads) { const k = headerSignature(h); if (k) { delete maps[k]; maps[k] = rememberColumns(columns, h); } }
  await db.supplier.update({ where: { id: supplierId }, data: { columnMaps: json(Object.fromEntries(Object.entries(maps).slice(-20))) } });
}

// ---------- Άνοιγμα ----------
function pick(sheets: Sheet[], refs: Ref[], maps: Maps | null, feed = false) {
  return sheets.filter((s) => s.name !== LOG_SHEET).slice(0, MAX_SHEETS).map((s) => {
    const headerRow = feed ? 0 : inspectSheet(s.matrix).headerRow ?? 0, g = guessColumns(s.matrix, headerRow, refs, maps?.[headerSignature(s.matrix[headerRow] ?? [])], feed ? feedColumns(s.matrix[0]) : {});
    const keyed = Object.values(g.columns).some((t) => ["field:barcode", "field:factoryCode", "field:code"].includes(columnKey(t)));
    return { name: s.name, cells: s.matrix, headerRow, ...g, rows: keyed ? productRows(s.matrix, headerRow, g.columns).length : 0 };
  });
}

export type Started = { ok: true; id: string } | { ok: false; error: string; /** μπορεί να το στείλει όπως είναι */ plain?: boolean };
export async function startTrial(u: Who, f: { requestId: string; kind: string; name: string; data: Uint8Array; sheet?: string; /** από πού διαβάστηκε */ url?: string }): Promise<Started> {
  const r = await db.supplierRequest.findFirst({ where: scope(u, f.requestId), select: { status: true, needs: true, supplier: { select: { s1Trdr: true, columnMaps: true } } } });
  if (!r) return GONE;
  if (!TAKES_FILES.includes(r.status)) return CLOSED;
  if (!KINDS.includes(f.kind as NeedKind)) return { ok: false, error: "Διαλέξτε τι περιέχει το αρχείο." };
  const name = f.name.normalize("NFC").replace(/[\\/\u0000-\u001f]/g, " ").trim().slice(-160), c = checkFile(name, f.data, 0);
  if (!c.ok) return c;
  if (!["xlsx", "csv", "xml"].includes(c.ext)) return { ok: false, error: "Ελέγχουμε μόνο αρχεία .xlsx, .csv και .xml.", plain: true };
  const feed = c.ext === "xml";
  const hash = createHash("sha256").update(f.data).digest("hex");
  const same = await db.supplierTest.findFirst({ where: { requestId: f.requestId, hash, ...(f.sheet ? { sheet: f.sheet } : {}) }, orderBy: { updatedAt: "desc" }, select: { id: true } });
  if (same) {
    if (f.url) await db.supplierTest.update({ where: { id: same.id }, data: { url: f.url } });
    return { ok: true, id: same.id };
  }
  if ((await db.supplierTest.count({ where: { requestId: f.requestId, createdAt: { gte: new Date(Date.now() - 3600_000) } } })) >= PER_HOUR) return { ok: false, error: "Κάνατε πολλές δοκιμές μέσα στην τελευταία ώρα. Δοκιμάστε ξανά σε λίγο." };

  let sheets: Sheet[];
  try { sheets = feed ? [feedSheet(Buffer.from(f.data))] : (await readWorkbook(f.data.slice().buffer, name)).sheets; }
  catch (e) {
    if (e instanceof FeedError) return { ok: false, plain: true, error: e.message };
    if (!(e instanceof UserError)) console.error("[suppliers] ανάγνωση δοκιμής", e);
    return { ok: false, plain: true, error: (e as Error).message.includes("10.000") ? "Το αρχείο έχει πάνω από 10.000 γραμμές. Χωρίστε το σε δύο αρχεία, ή στείλτε το χωρίς έλεγχο." : "Δεν μπορέσαμε να το διαβάσουμε. Αποθηκεύστε το ξανά ως .xlsx, χωρίς κωδικό, ή στείλτε το χωρίς έλεγχο." };
  }
  const refs = await refsOf(r.supplier.s1Trdr), all = pick(sheets, refs, r.supplier.columnMaps as Maps | null, feed);
  const best = f.sheet ? all.find((s) => s.name === f.sheet) : all.reduce<(typeof all)[number] | undefined>((a, b) => (a && a.rows >= b.rows ? a : b), undefined);
  if (!best) return { ok: false, plain: true, error: f.sheet ? "Αυτό το φύλλο δεν υπάρχει στο αρχείο." : "Το αρχείο δεν έχει γραμμές. Αν είναι σωστό, στείλτε το χωρίς έλεγχο." };
  const rep = checkTable({ ...best, refs, feed }), l = { rep, p: { columns: best.columns } } as Look;
  let id: string;
  try {
    id = (await db.$transaction(async (tx) => {
      const t = await tx.supplierTest.create({
        data: { requestId: f.requestId, kind: f.kind, name, size: f.data.length, hash, data: Buffer.from(f.data), sheet: best.name, sheets: json(all.map((s) => ({ name: s.name, rows: s.rows }))), headerRow: best.headerRow, cells: json(best.cells), columns: json(best.columns), unsure: json(best.unsure), findings: json(summary(l)), total: rep.total, ready: rep.ready, byName: u.name, url: f.url ?? null },
        select: { id: true },
      });
      await tx.supplierRequest.update({ where: { id: f.requestId }, data: { lastFileAt: new Date() } });
      return t;
    })).id;
  } catch (e) {
    // το ίδιο αρχείο ανέβηκε δύο φορές την ίδια στιγμή
    const twin = e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" ? await db.supplierTest.findFirst({ where: { requestId: f.requestId, hash, sheet: best.name }, select: { id: true } }) : null;
    if (twin) return { ok: true, id: twin.id };
    throw e;
  }
  const old = await db.supplierTest.findMany({ where: { requestId: f.requestId }, orderBy: { createdAt: "desc" }, select: { id: true } });
  await db.supplierTest.updateMany({ where: { id: { in: old.slice(KEEP_DATA).map((x) => x.id) }, data: { not: null } }, data: { data: null } });
  await db.supplierTest.deleteMany({ where: { id: { in: old.slice(KEEP).map((x) => x.id) }, sentAt: null } });
  await audit(null, "suppliers.test", "SupplierRequest", f.requestId, undefined, { by: u.name, file: name, total: rep.total, ready: rep.ready });
  return { ok: true, id };
}

/** Άλλο φύλλο του ίδιου αρχείου: δική του δοκιμή, χωρίς να το ξανανεβάσει. */
export async function openSheet(u: Who, id: string, sheet: string): Promise<Started> {
  const t = await db.supplierTest.findFirst({ where: mine(u, id), select: { requestId: true, kind: true, name: true, hash: true, data: true } });
  if (!t) return GONE;
  const open = await db.supplierTest.findFirst({ where: { requestId: t.requestId, hash: t.hash, sheet }, select: { id: true } });
  if (open) return { ok: true, id: open.id };
  if (!t.data) return { ok: false, error: "Ανεβάστε ξανά το αρχείο για να ανοίξουμε άλλο φύλλο." };
  return startTrial(u, { ...t, data: new Uint8Array(t.data), sheet });
}

// ---------- Αποφάσεις του προμηθευτή ----------
/** ό,τι παίρνει το «Δέχομαι τις σίγουρες»: μόνο διορθώσεις, όχι συμβουλές */
const isSure = (f: Finding) => f.level === "fix" && f.sure && !!(f.edits || f.columns);
export interface Which { ids?: string[]; /** «κανόνας:στήλη», όλα τα όμοια μαζί */ group?: string; /** όλες οι σίγουρες προτάσεις */ sure?: boolean }
const groupOf = (f: Finding) => `${f.rule}:${f.col}`;

export async function answerTrial(u: Who, id: string, which: Which, act: Act, text?: string): Promise<Out> {
  return change(mine(u, id), (t, l) => {
    const hit = l.rep.findings.filter((f) => (which.sure ? isSure(f) : which.group ? groupOf(f) === which.group : !!which.ids?.includes(f.id)));
    if (!hit.length) return { error: "Αυτό έχει ήδη απαντηθεί." };
    const d = decide(l.answers, hit, act, u.name, new Date().toISOString(), text);
    if ("error" in d) return d;
    // γραμμή που άλλαξε αφού την είχε υποβάλει: ξαναφεύγει με την επόμενη υποβολή
    const touched = new Set(d.answers.filter((a) => hit.some((f) => f.id === a.id)).flatMap((a) => (a.columns ? l.rep.rows.map((x) => x.r) : (a.edits ?? []).map((e) => e.r))));
    return { answers: d.answers as unknown as Prisma.JsonValue, sentRows: [...sentOf(t)].filter((r) => !touched.has(r)) };
  });
}
export const undoAnswers = (u: Who, id: string, ids: string[]): Promise<Out> => change(mine(u, id), (t, l) => {
  const gone = l.answers.filter((a) => ids.includes(a.id)), rows = new Set(gone.flatMap((a) => a.rows));
  return { answers: l.answers.filter((a) => !ids.includes(a.id)) as unknown as Prisma.JsonValue, sentRows: [...sentOf(t)].filter((r) => !rows.has(r)) };
});

export async function setColumn(u: Who, id: string, c: number, key: string): Promise<Out> {
  let saved: { supplierId: string; heads: string[]; columns: Columns } | null = null;
  const out = await change(mine(u, id), (t, l) => {
    const heads = l.cells[t.headerRow] ?? [], target = Number.isInteger(c) && c >= 0 && c in l.columns ? columnTarget(key, heads[c] ?? "", l.cells.slice(t.headerRow + 1, t.headerRow + 300).map((r) => txt(r?.[c])).filter(Boolean)) : null;
    if (!target) return { error: "Διαλέξτε τι είναι η στήλη." };
    if (target.kind === "spec" && !target.label) return { error: "Η στήλη δεν έχει τίτλο, οπότε δεν μπορεί να γίνει χαρακτηριστικό." };
    const columns = assignColumn(l.p.columns, c, target);
    saved = { supplierId: t.request.supplier.id, heads, columns };
    // η επιλογή του υπερισχύει μιας παλιότερης «ανάποδες στήλες»
    return { columns: columns as unknown as Prisma.JsonValue, unsure: l.unsure.filter((x) => x !== c), answers: l.answers.map((a) => ({ ...a, columns: undefined })) as unknown as Prisma.JsonValue };
  });
  if (out.ok && saved) { const s = saved as { supplierId: string; heads: string[]; columns: Columns }; await remember(s.supplierId, [s.heads], s.columns); }
  return out;
}

export async function setHeader(u: Who, id: string, row: number): Promise<Out> {
  const t = await load(mine(u, id));
  if (!t) return GONE;
  const cells = t.cells as unknown as string[][];
  if (!Number.isInteger(row) || row < 1 || row > Math.min(cells.length, 100) || !cells[row - 1]?.some(Boolean)) return { ok: false, error: "Σε αυτή τη γραμμή δεν υπάρχουν τίτλοι." };
  const g = guessColumns(cells, row - 1, await refsOf(t.request.supplier.s1Trdr), (t.request.supplier.columnMaps as Maps | null)?.[headerSignature(cells[row - 1])]);
  return change(mine(u, id), () => ({ headerRow: row - 1, columns: g.columns as unknown as Prisma.JsonValue, unsure: g.unsure, answers: [] }));
}

// ---------- Φωτογραφίες ----------
const IMAGE = [[0xff, 0xd8, 0xff], [0x89, 0x50, 0x4e, 0x47], [0x47, 0x49, 0x46, 0x38], [0x52, 0x49, 0x46, 0x46]];
export async function opens(url: string): Promise<{ ok: boolean; why?: string }> {
  try {
    const r = await fetchPublicBytes(url, { max: 25 * 1024 * 1024, accept: "image/*", timeoutMs: 7000, peek: 1024 });
    const ok = IMAGE.some((m) => m.every((b, i) => r.bytes[i] === b)) || (/^image\/(avif|svg\+xml|heic)/.test(r.mime) && r.bytes.length > 0);
    return ok ? { ok } : { ok, why: r.mime.includes("html") ? "Ανοίγει σελίδα και όχι την ίδια την εικόνα. Συνήθως συμβαίνει με συνδέσμους κοινού φακέλου." : "Ο σύνδεσμος δεν δίνει εικόνα." };
  } catch (e) {
    const m = (e as Error).message;
    return { ok: false, why: /\b40[134]\b|\b410\b/.test(m) ? `${m.includes("404") || m.includes("410") ? "Δεν υπάρχει πια σε αυτή τη διεύθυνση" : "Ζητά κωδικό ή δεν επιτρέπει να την πάρουμε"}.` : /[α-ω]/i.test(m) && !/\d{3}/.test(m) ? m : "Δεν άνοιξε από το σύστημά μας. Δοκιμάστε τον σύνδεσμο σε ανώνυμο παράθυρο." };
  }
}
const photoUrls = (l: Look) => { const cs = Object.keys(l.p.columns).map(Number).filter((c) => columnKey(l.p.columns[c]) === "media:image"); return [...new Set(l.rep.rows.flatMap(({ r }) => cs.flatMap((c) => urlsOf(txt(l.p.cells[r]?.[c])))))]; };
const unchecked = (l: Look) => { const room = LINKS_MAX - Object.keys(l.links).length; return room > 0 ? photoUrls(l).filter((u) => !l.links[u]).slice(0, room) : []; };

/** Ένα πακέτο συνδέσμων τη φορά· η σελίδα το ξανακαλεί όσο μένουν. */
export const checkPhotos = (u: Who, id: string) => checkLinks(mine(u, id));
/** Προσωπικό, «Έλεγξε ξανά»: ξαναβγάζει τα ευρήματα με όσα ξέρουμε σήμερα για τα προϊόντα και ξαναδοκιμάζει τους συνδέσμους φωτογραφιών. `again`: μηδενίζει και μετρά· μετά, ένα πακέτο συνδέσμων τη φορά. */
export async function recheckTrial(id: string, again: boolean): Promise<{ left: number }> {
  if (!again) return checkLinks({ id });
  let left = 0;
  const out = await change({ id }, (_t, l) => { left = unchecked({ ...l, links: {} }).length; return { links: {} }; });
  return { left: out.ok ? left : 0 };
}
async function checkLinks(where: Prisma.SupplierTestWhereInput): Promise<{ left: number }> {
  const t = await load(where);
  if (!t || !TAKES_FILES.includes(t.request.status)) return { left: 0 };
  const todo = unchecked(look(t, [])).slice(0, LINKS_STEP), got: Links = {};
  for (let i = 0; i < todo.length; i += 8) await Promise.all(todo.slice(i, i + 8).map(async (url) => {
    const r = await opens(url), use = r.ok ? null : directImage(url);
    got[url] = use && (await opens(use)).ok ? { ...r, use } : r;
  }));
  if (!todo.length) return { left: 0 };
  let left = 0;
  const out = await change(where, (x, l) => { const links = { ...l.links, ...got }; left = unchecked({ ...l, links }).length; return { links: links as unknown as Prisma.JsonValue }; });
  return { left: out.ok ? left : 0 };
}

/** Κάθε πότε αλλάζει το XML του: το χρειάζεται όποιος από εμάς ρυθμίσει τη μόνιμη ανάγνωση. */
export async function setEvery(u: Who, id: string, every: string): Promise<Out> {
  if (!(every in EVERY)) return { ok: false, error: "Διαλέξτε κάθε πότε αλλάζει." };
  return (await db.supplierTest.updateMany({ where: { AND: [mine(u, id), { url: { not: null } }] }, data: { every } })).count ? { ok: true } : GONE;
}

// ---------- Υποβολή και Excel ----------
const base = (name: string) => name.replace(/\.[^.]+$/, "");
export async function submitTrial(u: Who, id: string, note: string): Promise<Out & { count?: number }> {
  let job = null as { t: Row; l: Look; rows: number[] } | null;
  const took = await change(mine(u, id), (t, l) => {
    const sent = sentOf(t), rows = l.rep.rows.filter((x) => x.s === "ready" && !sent.has(x.r)).map((x) => x.r);
    if (!rows.length) return { error: sent.size ? "Δεν υπάρχουν νέα έτοιμα προϊόντα από την τελευταία υποβολή." : "Δεν υπάρχουν ακόμη έτοιμα προϊόντα." };
    job = { t, l, rows };
    return { sentRows: [...sent, ...rows], sentAt: new Date() };
  });
  if (!took.ok || !job) return took;
  const { t, l, rows } = job, undo = () => change({ id }, (x) => ({ sentRows: [...sentOf(x)].filter((r) => !rows.includes(r)) }));
  try {
    const data = await freshExcel({ sheet: t.sheet, cells: l.p.cells, headerRow: t.headerRow, columns: l.p.columns, changes: l.p.changes, rows });
    const file = await storeFile({ requestId: t.requestId, kind: t.kind, byName: u.name, testId: t.id, rows: rows.length, file: { name: `${base(t.name)} (${products(rows.length)}).xlsx`, data } });
    if (!file.ok) { await undo(); return file; }
  } catch (e) { await undo(); throw e; }
  await remember(t.request.supplier.id, [l.cells[t.headerRow] ?? [], l.p.cells[t.headerRow] ?? []], l.p.columns);
  const out = await submitPortal(u, t.requestId, note, `Υπέβαλε ${products(rows.length)}`);
  return out.ok ? { ok: true, count: rows.length } : out;
}

/** Το αρχείο όπως είναι, όταν ο έλεγχος δεν το καταλαβαίνει. Υποβάλλεται από το αίτημα, μαζί με τα υπόλοιπα. */
export async function sendPlain(u: Who, id: string): Promise<Out> {
  const t = await db.supplierTest.findFirst({ where: mine(u, id), select: { requestId: true, kind: true, name: true, data: true } });
  if (!t) return GONE;
  return t.data ? addPortalFile(u, { requestId: t.requestId, kind: t.kind, file: { name: t.name, data: new Uint8Array(t.data) } }) : { ok: false, error: "Ανεβάστε ξανά το αρχείο από το αίτημα." };
}

export async function trialExcel(u: Who, id: string): Promise<{ name: string; data: Uint8Array } | null> {
  const [t, f] = await Promise.all([load(mine(u, id)), db.supplierTest.findFirst({ where: mine(u, id), select: { data: true } })]);
  if (!t) return null;
  const d = of(t), p = applyAnswers(d.cells, d.columns, d.answers);
  const data = await correctedExcel({ original: f?.data && /\.xlsx$/i.test(t.name) ? new Uint8Array(f.data) : null, sheet: t.sheet, cells: p.cells, headerRow: t.headerRow, columns: p.columns, changes: p.changes });
  return { name: `${base(t.name)} (διορθωμένο).xlsx`, data };
}

// ---------- Οθόνες του προμηθευτή ----------
const GROUP_TITLE: Record<string, string> = { "same-barcode": "Barcode που υπάρχουν σε δύο γραμμές", barcode: "Barcode που δεν είναι σωστά", identity: "Γραμμές χωρίς barcode και μοντέλο", size: "Διαστάσεις που δεν ταιριάζουν με τις υπόλοιπες", name: "Ονόματα προϊόντων", photo: "Φωτογραφίες που δεν ανοίγουν", thousands: "Ποσά που διαβάζονται με δύο τρόπους", price: "Λιανική μικρότερη από τη χονδρική", amount: "Τιμές που δεν είναι αριθμοί", ours: "Προτάσεις της Euronics" };
const SHOW = 40;
const line = (f: Finding, nameOf: (r: number) => string) => ({ /** ποιο προϊόν είναι, όταν δεν το λέει ήδη το κελί */ product: f.rows.length === 1 && nameOf(f.rows[0]) !== f.before ? nameOf(f.rows[0]) : "", id: f.id, cell: f.cell, title: f.title, why: f.why, before: f.before, after: f.after ?? null, by: f.by, can: f.can, take: !!(f.edits || f.columns), input: f.input ? { type: f.input.type, label: f.input.label } : null, row: f.rows.length === 1 ? f.rows[0] + 1 : null });
export type Line = ReturnType<typeof line>;
function groups(findings: Finding[], nameOf: (r: number) => string) {
  const by = new Map<string, Finding[]>();
  for (const f of findings) { const k = groupOf(f); by.set(k, [...(by.get(k) ?? []), f]); }
  return [...by].map(([key, fs]) => ({ key, rule: fs[0].rule, level: fs.some((f) => f.level === "ask") ? ("ask" as const) : fs[0].level, title: fs.length === 1 || fs.every((f) => f.title === fs[0].title) ? fs[0].title : GROUP_TITLE[fs[0].rule] ?? fs[0].title, n: fs.length, lines: fs.slice(0, SHOW).map((f) => line(f, nameOf)), takeAll: fs.every((f) => f.edits || f.columns), can: fs[0].can.filter((c) => fs.every((f) => f.can.includes(c))) }));
}
export type Group = ReturnType<typeof groups>[number];

async function photosOf(ids: string[]) {
  const rows = await db.product.findMany({ where: { erpCode: { in: ids } }, select: { erpCode: true, media: { where: { kind: "image", hidden: false }, orderBy: { sortNo: "asc" }, take: 1, select: { url: true } } } });
  return new Map(rows.flatMap((p) => (p.media[0] ? [[p.erpCode, p.media[0].url]] : [])));
}

async function open(u: Who, requestId: string, id: string) {
  const t = await load(mine(u, id, requestId));
  if (!t) return null;
  const feed = isFeedName(t.name), l = look(t, await refsOf(t.request.supplier.s1Trdr)), ids = l.rep.rows.map((x) => x.r), rows = bestRows({ ...l.p, links: l.links }, ids, 12);
  /** πρώτο το προϊόν που φαίνεται πιο ολοκληρωμένο στο κατάστημα, με δική του φωτογραφία αν έχει */
  const show = async (r: number) => { const ref = l.rep.rows.find((x) => x.r === r)?.ref ?? null; return { ...previewRow({ ...l.p, headerRow: t.headerRow, links: l.links, feed }, r, ref), known: !!ref, shopPhoto: ref?.id ? (await photosOf([ref.id])).get(ref.id) ?? null : null }; };
  return { t, l, rows, show, feed };
}

export async function loadTrial(u: Who, requestId: string, id: string) {
  const o = await open(u, requestId, id);
  if (!o) return null;
  const { t, l, rows } = o, sent = sentOf(t), heads = l.p.cells[t.headerRow] ?? [], need = (await db.supplierRequest.findUnique({ where: { id: requestId }, select: { needs: true, number: true } }))!;
  const named = ["field:name", "field:factoryCode", "field:code"].flatMap((k) => Object.keys(l.p.columns).map(Number).filter((c) => columnKey(l.p.columns[c]) === k)), nameOf = (r: number) => named.map((c) => txt(l.p.cells[r]?.[c])).find(Boolean)?.slice(0, 120) ?? "";
  /** χωρίς προϊόντα δείχνουμε ό,τι έχει το φύλλο κάτω από τους τίτλους, για να διαλέξει σωστά στήλη */
  const shownRows = l.rep.rows.length ? l.rep.rows.slice(0, 200).map((x) => x.r) : l.p.cells.slice(t.headerRow + 1, t.headerRow + 200).map((_, i) => t.headerRow + 1 + i);
  const samples = (c: number) => [...new Set(shownRows.map((r) => txt(l.p.cells[r]?.[c])).filter(Boolean))].slice(0, 3);
  return {
    id: t.id, requestId, number: need.number, needs: need.needs as unknown as Need[], name: t.name, kind: t.kind, sheet: t.sheet, sheets: t.sheets as unknown as { name: string; rows: number }[], headerRow: t.headerRow, open: TAKES_FILES.includes(t.request.status), feed: o.feed, /** ήρθε από σύνδεσμο, όχι από αρχείο */ live: !!t.url, every: t.every,
    problem: l.rep.problem, total: l.rep.total, ready: l.rep.ready, fix: l.rep.fix, ask: l.rep.ask, known: l.rep.known, squares: l.rep.rows.map(({ r, s }) => ({ r, s: sent.has(r) && s === "ready" ? ("sent" as const) : s })),
    sent: l.rep.rows.filter((x) => sent.has(x.r)).length, toSend: l.rep.rows.filter((x) => x.s === "ready" && !sent.has(x.r)).length, sure: l.rep.findings.filter(isSure).length,
    groups: groups(l.rep.findings, nameOf), answers: l.answers.slice(-60).reverse().map((a) => ({ id: a.id, act: a.act, title: a.title, cell: a.cell, before: a.before, after: a.after, by: a.by, from: a.from })), answered: l.answers.length, changed: l.p.changes.length,
    columns: Object.keys(l.p.columns).map(Number).map((c) => ({ c, cell: o.feed ? "" : cellName(t.headerRow, c).replace(/\d+$/, ""), head: txt(heads[c]), key: columnKey(l.p.columns[c]), samples: samples(c), unsure: l.unsure.includes(c) })).filter((c) => c.head || c.samples.length),
    preview: rows.length ? await o.show(rows[0]) : null, photosLeft: unchecked(l).length, photosBad: Object.values(l.links).filter((x) => !x.ok).length,
  };
}
export type Trial = NonNullable<Awaited<ReturnType<typeof loadTrial>>>;

export async function loadPreview(u: Who, requestId: string, id: string, row: number | null) {
  const o = await open(u, requestId, id);
  if (!o || !o.rows.length) return null;
  const { t, l } = o, r = row != null && l.rep.rows.some((x) => x.r === row - 1) ? row - 1 : o.rows[0];
  const label = (x: number) => { const p = previewRow({ ...l.p, headerRow: t.headerRow, links: l.links }, x, l.rep.rows.find((y) => y.r === x)?.ref); return { row: x + 1, title: p.name?.value ?? p.model?.value ?? p.barcode?.value ?? (o.feed ? `Προϊόν ${x}` : `Γραμμή ${x + 1}`) }; };
  return { requestId, id, name: t.name, feed: o.feed, total: l.rep.total, list: [...new Set([...o.rows, r])].map(label), row: r + 1, p: await o.show(r), open: l.rep.findings.filter((f) => f.level !== "tip" && f.rows.includes(r)).length };
}
export type PreviewView = NonNullable<Awaited<ReturnType<typeof loadPreview>>>;

// ---------- Προσωπικό ----------
/** Πλήθη και ευρήματα, ποτέ το αρχείο. Ό,τι αφορά τιμές, μόνο με το δικαίωμα των τιμών. */
export async function staffTrials(requestId: string, prices: boolean) {
  const rows = await db.supplierTest.findMany({ where: { requestId }, orderBy: { createdAt: "asc" }, select: { id: true, kind: true, name: true, url: true, every: true, sheet: true, total: true, ready: true, byName: true, createdAt: true, updatedAt: true, sentRows: true, columns: true, findings: true, answers: true, proposals: true } });
  return rows.map(({ columns, ...t }) => {
    const hide = <T extends { before: string; after: string; money: boolean }>(x: T): T & { hidden: boolean } => (x.money && !prices ? { ...x, before: "", after: "", hidden: true } : { ...x, hidden: false });
    const proposals = t.proposals as unknown as Proposal[], answers = t.answers as unknown as Answer[], done = new Set(answers.map((a) => a.id)), open = t.findings as unknown as Summary, inColumn = new Map(proposals.map((p) => [p.id, p.c]));
    const money = (id: string) => isMoney(columns as unknown as Columns, id.split(":")[0], inColumn.get(id) ?? -1);
    return {
      ...t, /** μόνο ότι υπάρχει: η διεύθυνση μπορεί να έχει κλειδί μέσα της */ url: !!t.url, feed: isFeedName(t.name), sentRows: undefined, sent: (t.sentRows as unknown as number[]).length, proposals: undefined, mine: proposals.filter((p) => !done.has(p.id)).map((p) => p.id),
      open: open.filter((f) => f.level !== "tip").map(hide), tips: open.filter((f) => f.level === "tip").length,
      answers: answers.slice(-100).reverse().map((a) => hide({ id: a.id, act: a.act, title: a.title, cell: a.cell, before: a.before, after: a.after, by: a.by, from: a.from, money: money(a.id) })), findings: undefined,
    };
  });
}
export type StaffTrial = Awaited<ReturnType<typeof staffTrials>>[number];

/** Ποια γνωστά προϊόντα μας έχει στείλει από τα αρχεία του, και πόσα μένουν στο πιο πρόσφατο. */
export async function sentProducts(requestId: string): Promise<{ ids: string[]; left: number; kinds: string[] }> {
  const rows = await db.supplierTest.findMany({ where: { requestId, sentAt: { not: null } }, omit: { data: true }, include: withSupplier, orderBy: { createdAt: "desc" }, take: 6 });
  if (!rows.length) return { ids: [], left: 0, kinds: [] };
  const refs = await refsOf(rows[0].request.supplier.s1Trdr), gone = (t: Row) => new Set(t.sentRows as unknown as number[]);
  return { ids: [...new Set(rows.flatMap((t) => look(t, refs).rep.rows.flatMap((r) => (gone(t).has(r.r) && r.ref?.id ? [r.ref.id] : []))))], left: Math.max(0, rows[0].total - gone(rows[0]).size), kinds: [...new Set(rows.map((t) => t.kind))] };
}

type Done = { ok: true } | { ok: false; error: string };
const informal = (o: Out): Done => (o.ok ? o : { ok: false, error: o === GONE ? "Η δοκιμή δεν υπάρχει πια." : o === CLOSED ? "Το αίτημα έχει κλείσει." : o.error });
/** Διόρθωση που προτείνουμε εμείς. Δεν φεύγει email: τη βλέπει μόλις ανοίξει τη δοκιμή του. */
export async function propose(id: string, x: { cell: string; after: string; why: string }, actor: Actor, prices: boolean): Promise<Done> {
  const at = parseCell(x.cell), why = x.why.trim().slice(0, 300);
  if (!at) return { ok: false, error: "Γράψε το κελί όπως στο Excel, π.χ. H7." };
  if (why.length < 3) return { ok: false, error: "Γράψε γιατί, για να καταλάβει ο προμηθευτής την αλλαγή." };
  let requestId = "";
  const out = await change({ id }, (t, l) => {
    if (isFeedName(t.name)) return { error: "Το XML διαβάζεται από τον server του. Γράψ’ του στη συνομιλία τι να διορθώσει." };
    const key = columnKey(l.p.columns[at.c]);
    if (!l.rep.rows.some((r) => r.r === at.r)) return { error: `Η γραμμή ${at.r + 1} δεν είναι προϊόν του αρχείου.` };
    if (key === "ignore") return { error: "Αυτή τη στήλη δεν τη διαβάζουμε, οπότε η αλλαγή δεν θα είχε αποτέλεσμα." };
    if (["rrp", "cost"].includes(key) && !prices) return { error: "Για αλλαγή σε τιμή χρειάζεται δικαίωμα στις τιμές προμηθευτών." };
    if (l.proposals.length >= 100) return { error: "Έως 100 προτάσεις ανά δοκιμή." };
    const v = ownValue(inputOf(key), x.after);
    if ("error" in v) return { error: v.error.replace("Γράψτε", "Γράψε") };
    if (txt(l.p.cells[at.r]?.[at.c]) === v.v) return { error: "Το κελί έχει ήδη αυτή την τιμή." };
    requestId = t.requestId;
    return { proposals: [...l.proposals.filter((p) => p.r !== at.r || p.c !== at.c || l.answers.some((a) => a.id === p.id)), { id: `p${randomUUID().slice(0, 8)}`, ...at, after: v.v, why, by: actor.name }] as unknown as Prisma.JsonValue };
  });
  if (out.ok) await audit(actor.id, "suppliers.proposal", "SupplierRequest", requestId, undefined, { by: actor.name, cell: x.cell.toUpperCase().trim() });
  return informal(out);
}
export const withdraw = async (id: string, proposalId: string): Promise<Done> => informal(await change({ id }, (_t, l) => ({ proposals: l.proposals.filter((p) => p.id !== proposalId) as unknown as Prisma.JsonValue })));

/** Ποια ανοιχτά αιτήματα έκαναν τρεις δοκιμές χωρίς βελτίωση και δεν υπέβαλαν. */
export async function stuckRequests(ids: string[]): Promise<Set<string>> {
  const rows = await db.supplierTest.findMany({ where: { requestId: { in: ids } }, orderBy: { createdAt: "asc" }, select: { requestId: true, total: true, ready: true, sentAt: true } });
  return new Set(ids.filter((id) => { const t = rows.filter((x) => x.requestId === id); return !t.some((x) => x.sentAt) && isStuck(t); }));
}

/** Το αρχείο που υπέβαλε, έτοιμο στο Κέντρο εισαγωγής: στήλες αντιστοιχισμένες, ο οδηγός ξεκινά από τις στήλες. */
export async function openInHub(fileId: string, staffId: string): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const f = await db.supplierFile.findUnique({ where: { id: fileId }, select: { name: true, mime: true, data: true, testId: true, draftId: true, request: { select: { supplier: { select: { s1Trdr: true, columnMaps: true } } } } } });
  if (!f?.data || !/\.(xlsx|csv)$/i.test(f.name)) return { ok: false, error: "Στο Κέντρο εισαγωγής ανοίγουν από εδώ μόνο αρχεία .xlsx και .csv." };
  if (f.draftId && (await db.importDraft.findUnique({ where: { id: f.draftId }, select: { id: true } }))) return { ok: true, id: f.draftId };
  const { s1Trdr, columnMaps } = f.request.supplier, refs = await refsOf(s1Trdr), data = Buffer.from(f.data);
  let all: ReturnType<typeof pick>;
  try { all = pick((await readWorkbook(new Uint8Array(f.data).buffer, f.name)).sheets, refs, columnMaps as Maps | null); } catch (e) { if (e instanceof UserError) return { ok: false, error: e.message }; throw e; }
  const idx = all.reduce((b, s, i) => (s.rows > (all[b]?.rows ?? -1) ? i : b), 0), t = f.testId ? await load({ id: f.testId }) : null, s = all[idx];
  if (!s) return { ok: false, error: "Το αρχείο δεν έχει γραμμές." };
  const columns = t ? applyAnswers([], of(t).columns, of(t).answers.map((a) => ({ ...a, edits: undefined }))).columns : s.columns, headerRow = t?.headerRow ?? s.headerRow;
  const cs = Object.keys(columns).map(Number), many = cs.filter((c) => columns[c].kind === "composite");
  const ids = refs.flatMap((r) => r.id ?? []), brand = cs.some((c) => columns[c].kind === "brand") ? [] : await db.product.findMany({ where: { erpCode: { in: ids } }, distinct: ["brandId"], select: { brandId: true }, take: 2 });
  const d = await createDraft({ name: f.name, type: f.mime ?? XLSX_MIME, data }, {
    step: 2, progress: null,
    state: {
      v: 1, sheetIdx: idx, headerRow, hub: null, cols: Object.fromEntries(cs.map((c) => [c, encodeTarget(columns[c])])), labels: Object.fromEntries(cs.flatMap((c) => { const x = columns[c]; return x.kind === "spec" ? [[c, x.label]] : []; })),
      unsure: t ? of(t).unsure : s.unsure, decodes: Object.fromEntries(many.flatMap((c) => { const x = columns[c]; return x.kind === "composite" && x.decode ? [[c, x.decode]] : []; })), decoded: many, sheetBrandId: brand.length === 1 ? brand[0].brandId : null,
    },
  }, staffId);
  await db.supplierFile.update({ where: { id: fileId }, data: { draftId: d.id } });
  return { ok: true, id: d.id };
}

/** Δοκιμές 90 ημέρες, αρχεία που υποβλήθηκαν 24 μήνες. Τρέχει με την ημερήσια εργασία των υπενθυμίσεων. */
export async function pruneTrials(now = new Date()) {
  const before = (days: number) => new Date(now.getTime() - days * 864e5);
  await db.supplierTest.deleteMany({ where: { updatedAt: { lt: before(90) } } });
  await db.supplierFile.deleteMany({ where: { createdAt: { lt: before(730) } } });
}
