import "server-only";
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/rbac/audit";
import { syncItem } from "@/lib/softone/catalog";
import { projectItem } from "@/lib/softone/project";
import { parseDescription } from "@/lib/softone/describe";
import { ITEM_FIELDS, norm, readFields, readExtra, writeItem, writeWebPrice, writeInitialWebPrice, writeWebExcluded, itemWriteEnabled, webPriceWriteEnabled, webFlagWriteEnabled, WEB_PRICE_OFF, WEB_FLAG_OFF, type ItemChanges, type ItemField, type WriteResult } from "@/lib/softone/item-write";
import { undoPlan, specRowsLeft, isUndoable, CREATED, NOT_UNDOABLE, type Written } from "@/lib/data-import/undo";
import { UserError } from "@/lib/catalog/foreign-import/core";
import { isTableMissing } from "./spec-memory-core";
import { isAutoRun, runName, AUTO_NO_UNDO } from "./history-core";

/**
 * Ιστορικό εκτελέσεων του κέντρου εισαγωγής και αναίρεση. Κάθε εγγραφή που έπιασε (`ok` ή `stored`) γίνεται μία γραμμή
 * `ImportWrite` ανά πεδίο, με το «πριν» που ήξερε ήδη η εγγραφή. Χωρίς τον πίνακα (prisma/sql/2026-12-03-import-write.sql)
 * η εισαγωγή δουλεύει κανονικά: η καταγραφή σωπαίνει και το ιστορικό λέει ότι δεν έχει ενεργοποιηθεί.
 */
export const HISTORY_OFF = "Το ιστορικό δεν έχει ενεργοποιηθεί ακόμη.";

/** Η εκτέλεση στην οποία ανήκουν οι εγγραφές. */
export interface RunRef { jobId: string; staffId: string | null; fileName: string | null }

// Χωρίς τον πίνακα: καμία προσπάθεια εγγραφής για 60″ (όχι ένα αποτυχημένο insert ανά πεδίο)· μετά ξαναδοκιμάζει, και μια
// ανάγνωση ιστορικού που βρίσκει τον πίνακα καθαρίζει αμέσως την παύση — όταν τρέξει το SQL, χωρίς επανεκκίνηση.
const RECHECK_MS = 60_000;
let missingUntil = 0, warned = false;
const warn = (e: unknown) => {
  if (!isTableMissing(e)) { console.warn("[import-history] η καταγραφή απέτυχε — η εισαγωγή συνεχίζει:", e); return; }
  missingUntil = Date.now() + RECHECK_MS;
  if (!warned) { warned = true; console.warn("[import-history] ο πίνακας ImportWrite δεν υπάρχει ακόμη — χωρίς ιστορικό (prisma/sql/2026-12-03-import-write.sql)"); }
};

/**
 * Εκτελέσεις χωρίς ImportJob (template, απενεργοποίηση από Excel): σταθερό id από είδος + άτομο + αρχείο + μέρα (Αθήνα),
 * ώστε οι παρτίδες του ίδιου «Εκτέλεση» να είναι μία εκτέλεση στο ιστορικό.
 */
export function runIdOf(kind: "tpl" | "deact", staffId: string | null, fileName: string): string {
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Athens" });
  return `${kind}-${createHash("sha1").update(`${staffId ?? ""}|${fileName}|${day}`).digest("hex").slice(0, 16)}`;
}

/** Η τιμή όπως συγκρίνεται: η `norm` της εγγραφής για τα πεδία του είδους· τιμή web με 2 δεκαδικά· «Εξαίρεση Web» 1/0. */
export function normWrite(field: string, v: unknown): string | null {
  const f = ITEM_FIELDS[field as ItemField];
  if (f) return norm(f.kind, v) || null;
  if (field === "webPrice" || field === "initialWebPrice") { const n = Number(String(v ?? "").replace(",", ".")); return n > 0 ? String(Math.round(n * 100) / 100) : null; }
  if (field === "webExcluded") return /^(1|true)$/i.test(String(v ?? "").trim()) ? "1" : "0";
  return v == null ? null : String(v);
}

/** Μία γραμμή ιστορικού· η περιγραφή κρατά και το πλήθος χαρακτηριστικών, ώστε το ιστορικό να μην ξαναδιαβάζει κείμενα. */
export type Rec = Written & { specsBefore?: number | null; specsAfter?: number | null };

/**
 * Τα πεδία που γράφτηκαν (`written` της writeItem) με το «πριν/μετά» του `changes`, και πόσες γραμμές του πίνακα
 * χαρακτηριστικών του SoftOne μένουν μετά την αναίρεση (`specRowsLeft`): το setItemSpecs μόνο ενημερώνει/προσθέτει.
 * Καλείται μόνο από την `recordWrites` (lazy), άρα μόνο όταν υπάρχει εκτέλεση και πίνακας.
 */
export function itemWrites(mtrl: number, changes: ItemChanges, w: Pick<WriteResult, "written" | "specRows">): Rec[] {
  const out: Rec[] = w.written.filter((k) => changes[k]).map((k) => ({ mtrl, field: k, before: normWrite(k, changes[k]!.from), after: normWrite(k, changes[k]!.to) }));
  const keys = (v: unknown) => parseDescription(String(v ?? "")).specs.map((s) => s.key);
  const d = w.written.includes("longDesc") && changes.longDesc ? { from: keys(changes.longDesc.from), to: keys(changes.longDesc.to) } : null;
  const desc = out.find((r) => r.field === "longDesc");
  if (d && desc) { desc.specsBefore = d.from.length; desc.specsAfter = d.to.length; }
  const left = specRowsLeft(w.written, w.specRows ?? 0, d?.from ?? [], d?.to ?? []);
  if (left) out.push({ mtrl, field: "specTable", before: null, after: String(left) });
  return out;
}

/** Καταγραφή — ποτέ δεν ρίχνει ούτε καθυστερεί την εισαγωγή. Οι γραμμές μπορούν να δοθούν ως συνάρτηση: χωρίς εκτέλεση
 *  ή χωρίς πίνακα δεν φτιάχνονται καν (καμία ανάγνωση περιγραφής). */
export async function recordWrites(run: RunRef | undefined, rows: Rec[] | (() => Rec[])): Promise<void> {
  if (!run || Date.now() < missingUntil) return;
  const data = typeof rows === "function" ? rows() : rows;
  if (!data.length) return;
  try {
    await db.importWrite.createMany({ data: data.map((r) => ({ ...r, jobId: run.jobId, staffId: run.staffId, fileName: run.fileName?.slice(0, 200) ?? null })) });
  } catch (e) { warn(e); }
}

// ---------- Ιστορικό ----------

/** Το ιστορικό δείχνει εκτελέσεις των τελευταίων 90 ημερών· τίποτα δεν σβήνεται (οι παλιότερες γραμμές απλώς δεν φαίνονται). */
export const RETENTION_DAYS = 90;

export interface RunSummary {
  jobId: string; at: string; fileName: string | null; staff: string | null;
  /** εκτέλεση του χρονοπρογραμματισμού XML: φαίνεται, αλλά δεν αναιρείται από εδώ */
  auto: boolean;
  items: number; fields: number; undone: number; updated: number; created: number; deactivated: number;
  notUndone: { media: number; siteSpecs: number; specTable: number };
  /** ό,τι δεν έχει αναιρεθεί ακόμη: πεδία (χωρίς τα νέα) σε πόσα είδη, και νέα είδη που θα απενεργοποιηθούν */
  left: { fields: number; items: number; created: number };
  /** τελευταία επαναφορά (όταν έγινε έστω και μία) */
  undoneAt: string | null;
}

interface RunAgg {
  jobId: string; at: Date; undoneAt: Date | null; fileName: string | null; staffId: string | null;
  items: number; fields: number; undone: number; created: number; deactivated: number; updated: number;
  media: number; siteSpecs: number; specTable: number; leftFields: number; leftItems: number; leftCreated: number;
}

/**
 * Οι τελευταίες εκτελέσεις (νεότερη πρώτη), μετρημένες στη βάση: ένα ερώτημα, μία γραμμή ανά εκτέλεση. Ίδιο πεδίο πολλές
 * φορές στην εκτέλεση = ένα πεδίο (αναιρεμένο όταν αναιρέθηκαν όλες οι γραμμές του)· «δεν αναιρείται» = άθροισμα. Ανά
 * είδος: νέο (έχει `created`), απενεργοποιήθηκε (κάθε πεδίο που αναιρείται είναι «ανενεργό» ή «κρυφό στο site»), αλλιώς
 * ενημερώθηκε — και όταν άλλαξε μόνο ό,τι δεν αναιρείται (π.χ. ο πίνακας χαρακτηριστικών). `enabled: false` = δεν υπάρχει πίνακας.
 */
export async function recentRuns(take = 20): Promise<{ enabled: boolean; runs: RunSummary[] }> {
  const since = new Date(Date.now() - RETENTION_DAYS * 86_400_000), n = Math.min(Math.max(take, 1), 50);
  const M = Prisma.join([...NOT_UNDOABLE]);
  try {
    const rows = await db.$queryRaw<RunAgg[]>(Prisma.sql`
      WITH runs AS (
        SELECT "jobId", MAX("createdAt") AS "last" FROM "ImportWrite"
        WHERE "createdAt" >= ${since} GROUP BY "jobId" ORDER BY "last" DESC LIMIT ${n}
      ), f AS (
        SELECT w."jobId", w."mtrl", w."field",
          MIN(w."createdAt") AS "at", MAX(w."undoneAt") AS "undoneAt", MAX(w."fileName") AS "fileName", MAX(w."staffId") AS "staffId",
          BOOL_AND(w."undoneAt" IS NOT NULL) AS "allUndone",
          (ARRAY_AGG(w."after" ORDER BY w."createdAt" DESC) FILTER (WHERE w."field" IN ('active', 'webExcluded')))[1] AS "lastAfter",
          COALESCE(SUM(CASE WHEN w."after" ~ '^[0-9]+$' THEN w."after"::int END) FILTER (WHERE w."field" IN (${M})), 0) AS "n"
        FROM "ImportWrite" w JOIN runs USING ("jobId")
        GROUP BY w."jobId", w."mtrl", w."field"
      ), i AS (
        SELECT "jobId", "mtrl",
          MIN("at") AS "at", MAX("undoneAt") AS "undoneAt", MAX("fileName") AS "fileName", MAX("staffId") AS "staffId",
          COUNT(*) FILTER (WHERE "field" NOT IN (${M})) AS "fields",
          COUNT(*) FILTER (WHERE "field" NOT IN (${M}) AND "allUndone") AS "undone",
          BOOL_OR("field" = 'created') AS "isNew",
          BOOL_OR("field" NOT IN (${M})) AND BOOL_AND("field" IN (${M}) OR ("field" = 'active' AND "lastAfter" = '0') OR ("field" = 'webExcluded' AND "lastAfter" = '1')) AS "off",
          COUNT(*) FILTER (WHERE "field" NOT IN (${M}) AND "field" <> 'created' AND NOT "allUndone") AS "leftFields",
          BOOL_OR("field" = 'created' AND NOT "allUndone") AS "leftNew",
          SUM("n") FILTER (WHERE "field" = 'media') AS "media",
          SUM("n") FILTER (WHERE "field" = 'siteSpecs') AS "siteSpecs",
          SUM("n") FILTER (WHERE "field" = 'specTable') AS "specTable"
        FROM f GROUP BY "jobId", "mtrl"
      )
      SELECT i."jobId", MIN(i."at") AS "at", MAX(i."undoneAt") AS "undoneAt", MAX(i."fileName") AS "fileName", MAX(i."staffId") AS "staffId",
        COUNT(*)::int AS "items", SUM(i."fields")::int AS "fields", SUM(i."undone")::int AS "undone",
        COUNT(*) FILTER (WHERE i."isNew")::int AS "created",
        COUNT(*) FILTER (WHERE NOT i."isNew" AND i."off")::int AS "deactivated",
        COUNT(*) FILTER (WHERE NOT i."isNew" AND NOT i."off")::int AS "updated",
        COALESCE(SUM(i."media"), 0)::int AS "media", COALESCE(SUM(i."siteSpecs"), 0)::int AS "siteSpecs", COALESCE(SUM(i."specTable"), 0)::int AS "specTable",
        SUM(i."leftFields")::int AS "leftFields", COUNT(*) FILTER (WHERE i."leftFields" > 0)::int AS "leftItems", COUNT(*) FILTER (WHERE i."leftNew")::int AS "leftCreated"
      FROM i JOIN runs r USING ("jobId")
      GROUP BY i."jobId", r."last" ORDER BY r."last" DESC`);
    missingUntil = 0; // ο πίνακας υπάρχει: η καταγραφή ξεκινά αμέσως
    if (!rows.length) return { enabled: true, runs: [] };
    // όνομα αρχείου / ποιος: από την εκτέλεση όταν οι γραμμές δεν τα έχουν (π.χ. έγκριση νέων)
    const jobs = new Map((await db.importJob.findMany({ where: { id: { in: rows.map((r) => r.jobId) } }, select: { id: true, fileName: true, createdById: true } })).map((j) => [j.id, j]));
    const staffOf = (r: RunAgg) => r.staffId ?? jobs.get(r.jobId)?.createdById ?? null;
    const ids = [...new Set(rows.map(staffOf).filter((x): x is string => !!x))];
    const names = new Map((await db.staff.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((s) => [s.id, s.name]));
    return {
      enabled: true,
      runs: rows.map((r) => {
        const fileName = runName(jobs.get(r.jobId)?.fileName, r.fileName), staffId = staffOf(r);
        return {
          jobId: r.jobId, at: r.at.toISOString(), fileName, staff: staffId ? names.get(staffId) ?? null : null, auto: isAutoRun(fileName),
          items: r.items, fields: r.fields, undone: r.undone, updated: r.updated, created: r.created, deactivated: r.deactivated,
          notUndone: { media: r.media, siteSpecs: r.siteSpecs, specTable: r.specTable },
          left: { fields: r.leftFields, items: r.leftItems, created: r.leftCreated },
          undoneAt: r.undoneAt?.toISOString() ?? null,
        };
      }),
    };
  } catch (e) {
    if (isTableMissing(e)) return { enabled: false, runs: [] };
    throw e;
  }
}

const LABEL: Record<string, string> = {
  webPrice: "Τιμή web", initialWebPrice: "Αρχική τιμή web (διαγραμμένη)", webExcluded: "Εμφάνιση στο site", [CREATED]: "Δημιουργία",
  media: "Φωτογραφίες, βίντεο", siteSpecs: "«Μόνο στο site»", specTable: "Πίνακας χαρακτηριστικών",
};
export const fieldLabel = (f: string) => ITEM_FIELDS[f as ItemField]?.label ?? LABEL[f] ?? f;
const UNIT: Record<string, [string, string]> = { media: ["αρχείο", "αρχεία"], siteSpecs: ["χαρακτηριστικό", "χαρακτηριστικά"], specTable: ["γραμμή στο SoftOne", "γραμμές στο SoftOne"] };

/** Η τιμή όπως τη διαβάζει ο άνθρωπος (κενό = null· η περιγραφή ως πλήθος χαρακτηριστικών, μετρημένο στην εγγραφή). */
function show(field: string, v: string | null, specs: number | null): string | null {
  if (field === "longDesc" && specs) return `${specs.toLocaleString("el-GR")} ${specs === 1 ? "χαρακτηριστικό" : "χαρακτηριστικά"}`;
  if (v == null || v === "") return null;
  const money = (n: number) => `${n.toLocaleString("el-GR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
  if (field === "active") return v === "1" ? "ενεργό" : "ανενεργό";
  if (field === "webExcluded") return v === "1" ? "κρυφό" : "εμφανές";
  if (field === "webPrice") return money(Number(v));
  const f = ITEM_FIELDS[field as ItemField];
  if (f && (f.kind === "num" || f.kind === "int") && !field.startsWith("web")) return Number(v).toLocaleString("el-GR");
  return v.length > 80 ? `${v.slice(0, 79)}…` : v;
}

export interface RunItem {
  mtrl: number; code: string | null; name: string | null; created: boolean;
  /** `undoable: false` = φαίνεται για να ξέρεις τι έμεινε (φωτογραφίες, χαρακτηριστικά, γραμμές πίνακα), με το πλήθος στο `after` */
  fields: { field: string; label: string; before: string | null; after: string | null; undone: boolean; undoable: boolean }[];
}

/**
 * Οι αλλαγές μιας εκτέλεσης ανά είδος: πρώτα τα πρώτα `take` είδη (LIMIT στη βάση), μετά μόνο οι γραμμές τους, με την αρχή
 * κάθε τιμής (η περιγραφή φαίνεται ως πλήθος χαρακτηριστικών). Ίδιο πεδίο πολλές φορές: πρώτο «πριν», τελευταίο «μετά».
 */
export async function runWrites(jobId: string, take = 300): Promise<{ enabled: boolean; items: RunItem[]; total: number }> {
  try {
    const [picked, [count]] = await Promise.all([
      db.importWrite.groupBy({ by: ["mtrl"], where: { jobId }, orderBy: { mtrl: "asc" }, take }),
      db.$queryRaw<{ n: number }[]>(Prisma.sql`SELECT COUNT(DISTINCT "mtrl")::int AS "n" FROM "ImportWrite" WHERE "jobId" = ${jobId}`),
    ]);
    const mtrls = picked.map((r) => r.mtrl);
    if (!mtrls.length) return { enabled: true, items: [], total: 0 };
    const [rows, items] = await Promise.all([
      db.$queryRaw<{ mtrl: number; field: string; before: string | null; after: string | null; specsBefore: number | null; specsAfter: number | null; undoneAt: Date | null }[]>(Prisma.sql`
        SELECT "mtrl", "field", LEFT("before", 120) AS "before", LEFT("after", 120) AS "after", "specsBefore", "specsAfter", "undoneAt"
        FROM "ImportWrite" WHERE "jobId" = ${jobId} AND "mtrl" IN (${Prisma.join(mtrls)}) ORDER BY "mtrl", "createdAt"`),
      db.s1Item.findMany({ where: { mtrl: { in: mtrls } }, select: { mtrl: true, code: true, name: true } }),
    ]);
    const names = new Map(items.map((i) => [i.mtrl, i]));
    const byItem = new Map<number, RunItem["fields"]>(), sums = new Map<string, number>();
    for (const r of rows) {
      const list = byItem.get(r.mtrl) ?? [];
      byItem.set(r.mtrl, list);
      if (!isUndoable(r.field)) {
        const k = `${r.mtrl}\u0000${r.field}`, sum = (sums.get(k) ?? 0) + (Number(r.after) || 0);
        sums.set(k, sum);
        const [one, many] = UNIT[r.field] ?? ["", ""], text = `${sum.toLocaleString("el-GR")} ${sum === 1 ? one : many}`;
        const prev = list.find((x) => x.field === r.field);
        if (prev) prev.after = text; else list.push({ field: r.field, label: fieldLabel(r.field), before: null, after: text, undone: false, undoable: false });
        continue;
      }
      const prev = list.find((x) => x.field === r.field);
      if (prev) { prev.after = show(r.field, r.after, r.specsAfter); prev.undone &&= !!r.undoneAt; }
      else list.push({ field: r.field, label: fieldLabel(r.field), before: show(r.field, r.before, r.specsBefore), after: r.field === CREATED ? r.after : show(r.field, r.after, r.specsAfter), undone: !!r.undoneAt, undoable: true });
    }
    return {
      enabled: true, total: count?.n ?? mtrls.length,
      items: mtrls.map((m) => {
        // ό,τι δεν αναιρείται στο τέλος του είδους
        const f = (byItem.get(m) ?? []).sort((a, b) => Number(b.undoable) - Number(a.undoable)), created = f.find((x) => x.field === CREATED);
        return { mtrl: m, code: names.get(m)?.code ?? created?.after ?? null, name: names.get(m)?.name ?? null, created: !!created, fields: f };
      }),
    };
  } catch (e) {
    if (isTableMissing(e)) return { enabled: false, items: [], total: 0 };
    throw e;
  }
}

// ---------- Αναίρεση ----------

export interface UndoSkip { mtrl: number; code: string | null; field: string; label: string; why: string }
export interface UndoResult {
  restored: number; skipped: UndoSkip[];
  /** συνέχεια: το επόμενο είδος (MTRL) — το UI ξανακαλεί μέχρι να γίνει null */
  next: number | null;
}

const SWITCH_OFF = "Ο διακόπτης εγγραφών προς το SoftOne είναι κλειστός (Ρυθμίσεις → SoftOne → Αλλαγές προϊόντων προς SoftOne).";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Επαναφορά μιας εκτέλεσης, ένα-ένα είδος (το SoftOne δεν θέλει παράλληλες εγγραφές· η βάση έχει κοινό pool): ζωντανή
 * ανάγνωση → `undoPlan` → εγγραφή με τις ίδιες συναρτήσεις και τους ίδιους διακόπτες με την εισαγωγή. Τα πεδία του είδους
 * γράφονται με `writeItem(from: μετά, to: πριν)`, που ξαναελέγχει τη ζωντανή τιμή λίγο πριν γράψει (δεύτερο δίχτυ). Νέο
 * είδος → ανενεργό, ποτέ διαγραφή. Το `undoneAt` μπαίνει μόνο σε ό,τι επανήλθε (ή είχε ήδη την παλιά τιμή): δεύτερη κλήση
 * δεν ξαναγράφει τίποτα. Όριο ανά κλήση (`maxItems` / `budgetMs`) με συνέχεια από το `next`. Το δικαίωμα το ελέγχει ο καλών.
 */
export async function undoRun(jobId: string, staffId: string, opts: { from?: number; maxItems?: number; budgetMs?: number } = {}): Promise<UndoResult> {
  const t0 = Date.now(), maxItems = opts.maxItems ?? 15, budget = opts.budgetMs ?? 40_000;
  if (!(await itemWriteEnabled())) throw new UserError(SWITCH_OFF);
  const where = { jobId, undoneAt: null, field: { notIn: [...NOT_UNDOABLE] }, mtrl: { gte: opts.from ?? 0 } };
  let mtrls: number[];
  try {
    // το XML θα ξανάγραφε ό,τι γυρίσει στην επόμενη ενημέρωση του feed — ίδιος κανόνας με το κουμπί
    // ίδιος κανόνας με τη λίστα (`runName`): οι γραμμές της έγκρισης νέων δεν έχουν όνομα, άρα κρίνει πρώτα η εκτέλεση
    const [job, named] = await Promise.all([
      db.importJob.findUnique({ where: { id: jobId }, select: { fileName: true } }),
      db.importWrite.findFirst({ where: { jobId, fileName: { not: null } }, select: { fileName: true } }),
    ]);
    if (isAutoRun(runName(job?.fileName, named?.fileName))) throw new UserError(AUTO_NO_UNDO);
    // GROUP BY … LIMIT στη βάση (όχι όλες οι ανοιχτές γραμμές ανά παρτίδα)
    mtrls = (await db.importWrite.groupBy({ by: ["mtrl"], where, orderBy: { mtrl: "asc" }, take: maxItems + 1 })).map((r) => r.mtrl);
  } catch (e) { if (isTableMissing(e)) throw new UserError(HISTORY_OFF); throw e; }

  let restored = 0, done = 0;
  const skipped: Omit<UndoSkip, "code">[] = [];
  const skip = (w: Written, why: string) => skipped.push({ mtrl: w.mtrl, field: w.field, label: fieldLabel(w.field), why });
  let next: number | null = null;
  for (const mtrl of mtrls) {
    if (done >= maxItems || (done && Date.now() - t0 > budget)) { next = mtrl; break; }
    done++;
    const rows = await db.importWrite.findMany({ where: { ...where, mtrl }, orderBy: { createdAt: "asc" }, select: { id: true, mtrl: true, field: true, before: true, after: true } });
    const back: string[] = []; // πεδία που επανήλθαν ή είχαν ήδη την παλιά τιμή
    let wrote = false;
    try {
      // ζωντανές τιμές: πεδία του είδους (το created ελέγχει το «ενεργό») και, αν χρειάζεται, η γραμμή MTREXTRA
      const keys = [...new Set(rows.map((r) => (r.field === CREATED ? "active" : r.field)).filter((f) => ITEM_FIELDS[f as ItemField]))] as ItemField[];
      const cur: Record<string, string | null> = {};
      const live = keys.length ? await readFields(mtrl, keys).catch(() => null) : null;
      if (live) for (const k of keys) cur[k] = normWrite(k, live[k]);
      if (rows.some((r) => r.field === "webPrice" || r.field === "webExcluded" || r.field === "initialWebPrice")) {
        const x = await readExtra(mtrl).catch(() => null);
        if (x && !x.error) { cur.webPrice = normWrite("webPrice", x.row?.NUM04); cur.initialWebPrice = normWrite("initialWebPrice", x.row?.NUM03); cur.webExcluded = normWrite("webExcluded", x.row?.BOOL04); }
      }
      const plan = undoPlan(rows, live || "webPrice" in cur ? { [mtrl]: cur } : {});
      // είχε ήδη την παλιά τιμή: μετρά ως «επανήλθε», χωρίς εγγραφή
      back.push(...plan.already.map((r) => r.field)); restored += plan.already.length;
      for (const s of plan.skipped) skip(s, s.why);

      // 1. πεδία του είδους + νέο είδος → ανενεργό, σε μία writeItem
      const itemRows = plan.restore.filter((r) => r.field === CREATED || ITEM_FIELDS[r.field as ItemField]);
      if (itemRows.length) {
        const changes: ItemChanges = {};
        for (const r of itemRows) changes[(r.field === CREATED ? "active" : r.field) as ItemField] = { from: r.after, to: r.before };
        const w = await writeItem(mtrl, changes);
        if (w.stored) wrote = true;
        for (const r of itemRows) {
          const k = (r.field === CREATED ? "active" : r.field) as ItemField;
          if (w.written.includes(k)) { back.push(r.field); restored++; continue; }
          skip(r, w.conflicts.some((c) => c.field === k) ? "Άλλαξε από άλλον μετά την εισαγωγή"
            : w.mismatches.some((m) => m.field === k) ? "Το SoftOne δεν κράτησε την παλιά τιμή· ελέγξτε το είδος στο SoftOne"
            : w.error ?? "Δεν γράφτηκε.");
        }
      }
      // 2. τιμή web και «Εξαίρεση Web»: ίδιοι διακόπτες με την εισαγωγή
      for (const r of plan.restore.filter((x) => x.field === "webPrice" || x.field === "webExcluded" || x.field === "initialWebPrice")) {
        if ((r.field === "webPrice" || r.field === "initialWebPrice") && !webPriceWriteEnabled()) { skip(r, WEB_PRICE_OFF); continue; }
        if (r.field === "webExcluded" && !webFlagWriteEnabled()) { skip(r, WEB_FLAG_OFF); continue; }
        const w = r.field === "webPrice" ? await writeWebPrice(mtrl, Number(r.before), { expect: Number(r.after), mode: "any" })
          : r.field === "initialWebPrice" ? await writeInitialWebPrice(mtrl, Number(r.before))
          : await writeWebExcluded(mtrl, r.before === "1");
        if (w.stored) wrote = true;
        if (w.ok) { back.push(r.field); restored++; } else skip(r, w.error ?? "Δεν γράφτηκε.");
      }
    } catch (e) {
      console.error("[import-undo]", mtrl, e);
      for (const r of rows) if (!back.includes(r.field) && !skipped.some((s) => s.mtrl === mtrl && s.field === r.field)) skip(r, "Απρόσμενο σφάλμα· ξαναδοκιμάστε με «Επαναφορά υπολοίπων»");
    }
    // όλες οι γραμμές του πεδίου (και οι ενδιάμεσες της ίδιας εκτέλεσης)
    // αποτυχία εδώ δεν σταματά την παρτίδα (ούτε το audit): η επόμενη «Επαναφορά υπολοίπων» τα βρίσκει ως «ήδη στην παλιά τιμή»
    if (back.length) await db.importWrite.updateMany({ where: { jobId, mtrl, field: { in: [...new Set(back)] }, undoneAt: null }, data: { undoneAt: new Date() } }).catch((e) => console.error("[import-undo/mark]", mtrl, e));
    // το κατάστημα και ο καθρέφτης παίρνουν αμέσως ό,τι γύρισε
    if (wrote) { try { await syncItem(mtrl, "manual"); await projectItem(mtrl); } catch (e) { console.error("[import-undo/sync]", mtrl, e); } await sleep(150); }
  }
  const codes = new Map((await db.s1Item.findMany({ where: { mtrl: { in: [...new Set(skipped.map((s) => s.mtrl))] } }, select: { mtrl: true, code: true } })).map((i) => [i.mtrl, i.code]));
  await audit(staffId, "catalog.import.undo", "ImportJob", jobId, null, { from: opts.from ?? 0, items: done, restored, skipped: skipped.map((s) => ({ mtrl: s.mtrl, field: s.field, why: s.why })), next });
  return { restored, skipped: skipped.map((s) => ({ ...s, code: codes.get(s.mtrl) ?? null })), next };
}
