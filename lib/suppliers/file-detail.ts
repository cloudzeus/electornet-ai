import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { toRows, type ForeignRow, type MappingConfig } from "@/lib/catalog/foreign-import/core";
import { SECTION_TITLE, type ForeignPlanRow } from "@/lib/catalog/foreign-import/plan-core";
import { dataSheets, readWorkbook } from "@/lib/catalog/foreign-import/read";
import { decodeTarget, parseConfig } from "@/lib/catalog/foreign-import/ui-core";
import { staffNames } from "@/lib/catalog/import-hub/drafts";
import { autoOf, draftStops, needsOf, prodOf, stopsOf, type FileDetail, type Past } from "./file-detail-core";
import { FILE_STEPS, type Kind } from "./overview-core";

/**
 * Το παράθυρο ενός αρχείου εισαγωγής στη σελίδα «Προμηθευτές»: όλες οι προσπάθειες με το ίδιο όνομα, τι δίνει το αρχείο
 * για κάθε είδος, τι το σταματά, και λίγα προϊόντα όπως βγαίνουν από τις γραμμές του. Δεν καλεί το SoftOne και δεν
 * δείχνει κόστος αγοράς. Η αγνόηση αλλάζει μόνο την αποθηκευμένη προσπάθεια· δεν εκτελεί τίποτα.
 */
export interface FileRef { name: string; jobId: string | null; draftId: string | null }
const DAYS = 90, SHOW = 12;
const when = (d: Date) => d.toLocaleString("el-GR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Athens" });
const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
const n = (x: number) => x.toLocaleString("el-GR");
type Counts = Partial<Record<"update" | "new" | "waiting" | "problem", number>> & { applied?: Partial<Record<"done" | "waiting" | "pending" | "errors", number>> };
type Stored = { foreign?: ForeignRow[]; plan?: ForeignPlanRow[]; ignored?: ForeignRow[]; ignoredLog?: { at: string; by: string | null; n: number }[] };
const EMPTY = { scope: "", total: 0, needs: [], stops: [], auto: [], ignored: null, prods: [], open: false, ready: null } satisfies Partial<FileDetail>;

function jobLine(status: string, c: Counts): [Kind, string] {
  const a = c.applied ?? {}, bad = num(c.problem), ready = num(c.update) + num(c.new);
  if (status === "draft") return [bad ? "stuck" : "now", `Προεπισκόπηση: ${n(ready)} έτοιμες να περάσουν${bad ? `, ${n(bad)} με πρόβλημα` : ""}. Δεν εκτελέστηκε`];
  const parts = [`πέρασαν ${n(num(a.done))}`, num(a.waiting) ? `${n(num(a.waiting))} περιμένουν το SoftOne` : "", num(a.pending) ? `${n(num(a.pending))} νέα είδη πήγαν για έγκριση` : "", num(a.errors) ? `${n(num(a.errors))} δεν πέρασαν` : ""].filter(Boolean);
  return [status === "applied" ? "done" : "stuck", `Εκτέλεση: ${parts.join(", ")}`];
}

async function history(ref: FileRef, log: Stored["ignoredLog"]): Promise<Past[]> {
  const since = new Date(Date.now() - DAYS * 86_400_000);
  const [jobs, drafts, own] = await Promise.all([
    db.importJob.findMany({ where: { fileName: ref.name, createdAt: { gt: since } }, select: { status: true, counts: true, createdAt: true, updatedAt: true, createdById: true } }),
    db.importDraft.findMany({ where: { fileName: ref.name }, select: { step: true, updatedAt: true, updatedById: true } }),
    db.$queryRaw<{ staff: string | null; at: Date; n: number }[]>`SELECT max(w."staffId") AS staff, max(w."createdAt") AS at, count(DISTINCT w."mtrl")::int AS n FROM "ImportWrite" w
      WHERE w."createdAt" > ${since} AND w."undoneAt" IS NULL AND (w."jobId" LIKE 'tpl-%' OR w."jobId" LIKE 'deact-%')
        AND coalesce(w."fileName", CASE WHEN w."jobId" LIKE 'deact-%' THEN 'Απενεργοποίηση από Excel' ELSE 'Excel template' END) = ${ref.name} GROUP BY w."jobId"`,
  ]);
  const who = await staffNames([...jobs.map((j) => j.createdById), ...drafts.map((d) => d.updatedById), ...own.map((o) => o.staff), ...(log ?? []).map((l) => l.by)]);
  const list: { d: Date; by: string | null; kind: Kind; text: string }[] = [
    ...jobs.map((j) => { const [kind, text] = jobLine(j.status, (j.counts ?? {}) as Counts); return { d: j.status === "draft" ? j.createdAt : j.updatedAt, by: j.createdById, kind, text }; }),
    ...drafts.map((d) => ({ d: d.updatedAt, by: d.updatedById, kind: "now" as Kind, text: `Στον οδηγό εισαγωγής: έφτασε στο βήμα ${Math.min(Math.max(d.step, 1), 5)} από 5 (${FILE_STEPS[Math.min(Math.max(d.step, 1), 5) - 1]})` })),
    ...own.map((o) => ({ d: o.at, by: o.staff, kind: "done" as Kind, text: `Δικό μας αρχείο: άλλαξε ${n(o.n)} ${o.n === 1 ? "είδος" : "είδη"}` })),
    ...(log ?? []).map((l) => ({ d: new Date(l.at), by: l.by, kind: "todo" as Kind, text: `Αγνοήθηκαν από εδώ ${n(l.n)} ${l.n === 1 ? "γραμμή" : "γραμμές"}` })),
  ];
  return list.sort((a, b) => b.d.getTime() - a.d.getTime()).map((x) => ({ at: when(x.d), by: (x.by && who.get(x.by)) || null, kind: x.kind, text: x.text }));
}

async function names(rows: Pick<ForeignRow, "brandId" | "categoryId">[]) {
  const ids = (k: "brandId" | "categoryId") => [...new Set(rows.flatMap((r) => (r[k] ? [r[k]!] : [])))];
  const [b, c] = await Promise.all([db.brand.findMany({ where: { id: { in: ids("brandId") } }, select: { id: true, name: true } }), db.category.findMany({ where: { id: { in: ids("categoryId") } }, select: { id: true, name: true } })]);
  const bm = new Map(b.map((x) => [x.id, x.name])), cm = new Map(c.map((x) => [x.id, x.name]));
  return { brand: (id: string) => bm.get(id), category: (id: string) => cm.get(id) };
}

/** Η αντιστοίχιση όπως θα την έστελνε ο οδηγός, από το αποθηκευμένο στιγμιότυπο· ό,τι δεν διαβάζεται απλώς λείπει. */
function configOf(s: Record<string, unknown>): MappingConfig {
  const cols = (s.cols && typeof s.cols === "object" ? s.cols : {}) as Record<string, string>, labels = (s.labels ?? {}) as Record<string, string>, decodes = (s.decodes ?? {}) as Record<string, unknown>;
  const done = new Set(Array.isArray(s.decoded) ? s.decoded.map(Number) : []);
  const columns = Object.fromEntries(Object.entries(cols).filter(([, v]) => v !== "ignore" && v !== "pathPart").map(([i, v]) => [i, v === "composite" ? { kind: "composite", ...(done.has(Number(i)) && decodes[i] ? { decode: decodes[i] } : {}) } : decodeTarget(v, String(labels[i] ?? "").trim())]));
  const raw = { columns, compose: s.compose, pathColumns: Array.isArray(s.pathOrder) ? s.pathOrder.filter((i) => cols[String(i)] === "pathPart") : [], brandMap: s.brandMap, categoryMap: s.categoryMap, sheetBrandId: s.sheetBrandId, sheetCategoryId: s.sheetCategoryId, excludeCats: s.excludedRaws };
  try { return parseConfig(raw); } catch { return parseConfig({ columns: Object.fromEntries(Object.entries(columns).filter(([, t]) => t.kind !== "composite")) }); }
}

export async function loadFileDetail(ref: FileRef): Promise<FileDetail> {
  if (ref.draftId) {
    const d = await db.importDraft.findUnique({ where: { id: ref.draftId }, select: { fileName: true, fileData: true, state: true, step: true } });
    if (d && d.fileName === ref.name) {
      const past = await history(ref, undefined), s = (d.state ?? {}) as Record<string, unknown>;
      try {
        const sheets = dataSheets((await readWorkbook(new Uint8Array(d.fileData).buffer as ArrayBuffer, d.fileName)).sheets);
        const sh = sheets[num(s.sheetIdx)] ?? sheets[0], hr = num(s.headerRow), head = (i: number) => String(sh?.matrix[hr]?.[i] ?? "").trim() || `Στήλη ${i + 1}`;
        const rows = sh ? toRows(sh.matrix, hr, configOf(s)) : [], name = await names(rows.slice(0, SHOW));
        return { mode: "draft", ...needsOf(rows), stops: draftStops(s, head), auto: [], ignored: null, ready: null, history: past, prods: rows.slice(0, SHOW).map((r) => prodOf(r, undefined, name)), open: true };
      } catch (e) {
        console.error("[suppliers] file detail", e);
        return { ...EMPTY, mode: "draft", history: past, note: "Το αρχείο δεν διαβάζεται από εδώ. Άνοιξέ το στον οδηγό εισαγωγής" };
      }
    }
  }
  if (ref.jobId) {
    const job = await db.importJob.findUnique({ where: { id: ref.jobId }, select: { fileName: true, status: true, rows: true } });
    if (job && job.fileName === ref.name) {
      const st = (job.rows ?? {}) as Stored, past = await history(ref, st.ignoredLog);
      if (!Array.isArray(st.foreign) || !Array.isArray(st.plan) || (!st.foreign.length && st.plan.length > 0)) return { ...EMPTY, mode: "job", history: past, note: "Αυτή η προσπάθεια δεν κράτησε τις γραμμές της. Ανέβασε ξανά το αρχείο για να δεις τι του λείπει" };
      const of = new Map(st.plan.map((p) => [p.rowNo, p])), real = st.foreign.filter((r) => of.get(r.rowNo)?.problem !== SECTION_TITLE).slice(0, SHOW);
      const name = await names(real), gone = Array.isArray(st.ignored) ? st.ignored : [];
      return {
        mode: "job", ...needsOf(st.foreign, st.plan), stops: stopsOf(st.plan), auto: autoOf(st.plan), history: past, open: job.status === "draft",
        ready: st.plan.filter((p) => !p.problem && ["new", "update", "waiting"].includes(p.status)).length,
        ignored: gone.length ? { n: gone.length, samples: gone.slice(0, 3).map((r) => (r.fields?.name ?? r.fields?.code ?? `Γραμμή ${r.rowNo}`).trim()) } : null,
        prods: real.map((r) => prodOf(r, of.get(r.rowNo), name)),
      };
    }
  }
  return { ...EMPTY, mode: "own", history: await history(ref, undefined) };
}

const draftJob = async (jobId: string) => {
  const job = await db.importJob.findUnique({ where: { id: jobId }, select: { status: true, rows: true } });
  const st = (job?.rows ?? {}) as Stored;
  return job && job.status === "draft" && Array.isArray(st.foreign) && Array.isArray(st.plan) ? { st, was: job.rows as Prisma.InputJsonValue } : null;
};
const save = (jobId: string, rows: object) => db.importJob.update({ where: { id: jobId }, data: { rows: rows as Prisma.InputJsonValue } });

/**
 * Βγάζει γραμμές από μια προεπισκόπηση που δεν έχει εκτελεστεί (μένουν αποθηκευμένες, για επαναφορά). `replan` ξαναϋπολογίζει
 * τις υπόλοιπες· αν αποτύχει, η προσπάθεια γυρίζει όπως ήταν. Επιστρέφει πόσες έφυγαν.
 */
export async function ignoreRows(jobId: string, rowNos: number[], staffId: string, replan: () => Promise<{ error?: string }>): Promise<{ n: number; error?: string }> {
  const j = await draftJob(jobId), pick = new Set(rowNos);
  if (!j) return { n: 0, error: "Αυτή η προσπάθεια έχει ήδη εκτελεστεί: από εδώ δεν αλλάζει." };
  const out = j.st.foreign!.filter((r) => pick.has(r.rowNo));
  if (!out.length) return { n: 0 };
  await save(jobId, { ...j.st, foreign: j.st.foreign!.filter((r) => !pick.has(r.rowNo)), ignored: [...(j.st.ignored ?? []), ...out], ignoredLog: [...(j.st.ignoredLog ?? []), { at: new Date().toISOString(), by: staffId, n: out.length }] });
  const r = await replan();
  if (r.error) { await save(jobId, j.was as object); return { n: 0, error: r.error }; }
  return { n: out.length };
}

/** Ξαναβάζει στην προεπισκόπηση όσες γραμμές αγνοήθηκαν από εδώ. */
export async function restoreRows(jobId: string, replan: () => Promise<{ error?: string }>): Promise<{ n: number; error?: string }> {
  const j = await draftJob(jobId), back = j?.st.ignored ?? [];
  if (!j || !back.length) return { n: 0 };
  await save(jobId, { ...j.st, foreign: [...j.st.foreign!, ...back].sort((a, b) => a.rowNo - b.rowNo), ignored: [], ignoredLog: [] });
  const r = await replan();
  if (r.error) { await save(jobId, j.was as object); return { n: 0, error: r.error }; }
  return { n: back.length };
}

/** Στήλες μιας μισής δουλειάς του οδηγού που ο χρήστης διάλεξε να μη διαβαστούν (ό,τι κάνει το «Αγνόηση» στο βήμα «Στήλες»). */
export async function ignoreCols(draftId: string, cols: number[], staffId: string): Promise<{ n: number }> {
  const d = await db.importDraft.findUnique({ where: { id: draftId }, select: { state: true } });
  const s = (d?.state ?? null) as Record<string, unknown> | null;
  if (!s || !s.cols || typeof s.cols !== "object") return { n: 0 };
  // μόνο όσες περιμένουν πράγματι απάντηση: ποτέ στήλη που έχει ήδη δουλειά
  const ok = new Set(draftStops(s, String).flatMap((x) => x.cols)), pick = cols.filter((i) => ok.has(i));
  if (!pick.length) return { n: 0 };
  const drop = (x: unknown) => (Array.isArray(x) ? x.filter((i) => !pick.includes(Number(i))) : x), why = { ...((s.colWhy ?? {}) as Record<string, unknown>) };
  for (const i of pick) delete why[i];
  const next = { ...s, cols: { ...(s.cols as object), ...Object.fromEntries(pick.map((i) => [i, "ignore"])) }, unsure: drop(s.unsure), decoded: drop(s.decoded), colWhy: why };
  await db.importDraft.update({ where: { id: draftId }, data: { state: next as Prisma.InputJsonValue, updatedById: staffId } });
  return { n: pick.length };
}
