import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { audit } from "@/lib/rbac/audit";
import { syncItem } from "@/lib/softone/catalog";
import { projectItem } from "@/lib/softone/project";
import { parseDescription } from "@/lib/softone/describe";
import { ITEM_FIELDS, norm, readFields, readExtra, writeItem, writeWebPrice, writeWebExcluded, itemWriteEnabled, webPriceWriteEnabled, webFlagWriteEnabled, WEB_PRICE_OFF, WEB_FLAG_OFF, type ItemChanges, type ItemField } from "@/lib/softone/item-write";
import { undoPlan, runCounts, isUndoable, CREATED, NOT_UNDOABLE, type Written } from "@/lib/data-import/undo";
import { UserError } from "@/lib/catalog/foreign-import/core";
import { isTableMissing } from "./spec-memory-core";

/**
 * Ιστορικό εκτελέσεων του κέντρου εισαγωγής και αναίρεση. Κάθε εγγραφή που έπιασε (`ok` ή `stored`) γίνεται μία γραμμή
 * `ImportWrite` ανά πεδίο, με το «πριν» που ήξερε ήδη η εγγραφή. Χωρίς τον πίνακα (prisma/sql/2026-12-03-import-write.sql)
 * η εισαγωγή δουλεύει κανονικά: η καταγραφή σωπαίνει και το ιστορικό λέει ότι δεν έχει ενεργοποιηθεί.
 */
export const HISTORY_OFF = "Το ιστορικό δεν έχει ενεργοποιηθεί ακόμη.";

/** Η εκτέλεση στην οποία ανήκουν οι εγγραφές. */
export interface RunRef { jobId: string; staffId: string | null; fileName: string | null }

let warned = false;
const warn = (e: unknown) => {
  if (!isTableMissing(e)) { console.warn("[import-history] η καταγραφή απέτυχε — η εισαγωγή συνεχίζει:", e); return; }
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
  if (field === "webPrice") { const n = Number(String(v ?? "").replace(",", ".")); return n > 0 ? String(Math.round(n * 100) / 100) : null; }
  if (field === "webExcluded") return /^(1|true)$/i.test(String(v ?? "").trim()) ? "1" : "0";
  return v == null ? null : String(v);
}

/** Τα πεδία που γράφτηκαν (`written` της writeItem) με το «πριν/μετά» του `changes` — και πόσα χαρακτηριστικά πρόσθεσε η νέα
 *  περιγραφή στον πίνακα του SoftOne (το setItemSpecs μόνο ενημερώνει/προσθέτει: η επαναφορά της περιγραφής δεν τα σβήνει). */
export function itemWrites(mtrl: number, changes: ItemChanges, written: ItemField[]): Written[] {
  const out: Written[] = written.filter((k) => changes[k]).map((k) => ({ mtrl, field: k, before: normWrite(k, changes[k]!.from), after: normWrite(k, changes[k]!.to) }));
  if (written.includes("longDesc")) {
    const had = new Set(parseDescription(String(changes.longDesc!.from ?? "")).specs.map((s) => s.key.toLowerCase()));
    const added = parseDescription(String(changes.longDesc!.to ?? "")).specs.filter((s) => !had.has(s.key.toLowerCase())).length;
    if (added) out.push({ mtrl, field: "specTable", before: null, after: String(added) });
  }
  return out;
}

/** Καταγραφή — ποτέ δεν ρίχνει ούτε καθυστερεί την εισαγωγή (μία εισαγωγή στη βάση, σφάλμα = προειδοποίηση). */
export async function recordWrites(run: RunRef | undefined, rows: Written[]): Promise<void> {
  if (!run || !rows.length) return;
  try {
    await db.importWrite.createMany({ data: rows.map((r) => ({ ...r, jobId: run.jobId, staffId: run.staffId, fileName: run.fileName?.slice(0, 200) ?? null })) });
  } catch (e) { warn(e); }
}

// ---------- Ιστορικό ----------

export interface RunSummary {
  jobId: string; at: string; fileName: string | null; staff: string | null; auto: boolean;
  items: number; fields: number; undone: number; updated: number; created: number; deactivated: number;
  notUndone: { media: number; siteSpecs: number; specTable: number };
  /** ό,τι δεν έχει αναιρεθεί ακόμη: πεδία (χωρίς τα νέα) σε πόσα είδη, και νέα είδη που θα απενεργοποιηθούν */
  left: { fields: number; items: number; created: number };
  /** τελευταία επαναφορά (όταν έγινε έστω και μία) */
  undoneAt: string | null;
}

/** Οι τελευταίες εκτελέσεις (νεότερη πρώτη). `enabled: false` = δεν υπάρχει ακόμη ο πίνακας. */
export async function recentRuns(take = 20): Promise<{ enabled: boolean; runs: RunSummary[] }> {
  try {
    const groups = await db.importWrite.groupBy({ by: ["jobId"], _min: { createdAt: true }, _max: { createdAt: true, undoneAt: true }, orderBy: { _max: { createdAt: "desc" } }, take: Math.min(Math.max(take, 1), 50) });
    const ids = groups.map((g) => g.jobId);
    if (!ids.length) return { enabled: true, runs: [] };
    // το «μετά» μόνο όπου χρειάζεται (μικρά πεδία): η περιγραφή μπορεί να είναι χιλιάδες χαρακτήρες
    const [rows, small, jobs] = await Promise.all([
      db.importWrite.findMany({ where: { jobId: { in: ids } }, select: { id: true, jobId: true, mtrl: true, field: true, undoneAt: true, staffId: true, fileName: true } }),
      db.importWrite.findMany({ where: { jobId: { in: ids }, field: { in: ["active", "webExcluded", ...NOT_UNDOABLE] } }, select: { id: true, after: true } }),
      db.importJob.findMany({ where: { id: { in: ids } }, select: { id: true, fileName: true, createdById: true } }),
    ]);
    const afterOf = new Map(small.map((s) => [s.id, s.after]));
    const jobOf = new Map(jobs.map((j) => [j.id, j]));
    const staffIds = [...new Set([...rows.map((r) => r.staffId), ...jobs.map((j) => j.createdById)].filter((x): x is string => !!x))];
    const names = new Map((await db.staff.findMany({ where: { id: { in: staffIds } }, select: { id: true, name: true } })).map((s) => [s.id, s.name]));
    return {
      enabled: true,
      runs: groups.map((g) => {
        const mine = rows.filter((r) => r.jobId === g.jobId);
        const staffId = mine.find((r) => r.staffId)?.staffId ?? jobOf.get(g.jobId)?.createdById ?? null;
        return {
          jobId: g.jobId, at: g._min.createdAt!.toISOString(),
          fileName: mine.find((r) => r.fileName)?.fileName ?? jobOf.get(g.jobId)?.fileName ?? null,
          staff: staffId ? names.get(staffId) ?? null : null, auto: !staffId,
          ...runCounts(mine.map((r) => ({ mtrl: r.mtrl, field: r.field, after: afterOf.get(r.id) ?? null, undone: !!r.undoneAt }))),
          undoneAt: g._max.undoneAt?.toISOString() ?? null,
        };
      }),
    };
  } catch (e) {
    if (isTableMissing(e)) return { enabled: false, runs: [] };
    throw e;
  }
}

const LABEL: Record<string, string> = { webPrice: "Τιμή web", webExcluded: "Εμφάνιση στο site", [CREATED]: "Δημιουργία" };
export const fieldLabel = (f: string) => ITEM_FIELDS[f as ItemField]?.label ?? LABEL[f] ?? f;

/** Η τιμή όπως τη διαβάζει ο άνθρωπος (κενό = null· η περιγραφή ως πλήθος χαρακτηριστικών). */
function show(field: string, v: string | null): string | null {
  if (v == null || v === "") return null;
  const money = (n: number) => `${n.toLocaleString("el-GR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
  if (field === "active") return v === "1" ? "ενεργό" : "ανενεργό";
  if (field === "webExcluded") return v === "1" ? "κρυφό" : "εμφανές";
  if (field === "webPrice") return money(Number(v));
  if (field === "longDesc") { const n = parseDescription(v).specs.length; if (n) return `${n} ${n === 1 ? "χαρακτηριστικό" : "χαρακτηριστικά"}`; }
  const f = ITEM_FIELDS[field as ItemField];
  if (f && (f.kind === "num" || f.kind === "int") && !field.startsWith("web")) return Number(v).toLocaleString("el-GR");
  return v.length > 80 ? `${v.slice(0, 79)}…` : v;
}

export interface RunItem {
  mtrl: number; code: string | null; name: string | null; created: boolean;
  fields: { field: string; label: string; before: string | null; after: string | null; undone: boolean }[];
}

/** Οι αλλαγές μιας εκτέλεσης ανά είδος (όνομα/κωδικός από τον καθρέφτη). Ίδιο πεδίο πολλές φορές: πρώτο «πριν», τελευταίο «μετά». */
export async function runWrites(jobId: string, take = 300): Promise<{ enabled: boolean; items: RunItem[]; total: number }> {
  try {
    const rows = await db.importWrite.findMany({ where: { jobId }, orderBy: [{ mtrl: "asc" }, { createdAt: "asc" }], select: { mtrl: true, field: true, before: true, after: true, undoneAt: true } });
    const byItem = new Map<number, RunItem["fields"]>();
    for (const r of rows.filter((x) => isUndoable(x.field))) {
      const list = byItem.get(r.mtrl) ?? [];
      const prev = list.find((x) => x.field === r.field);
      if (prev) { prev.after = show(r.field, r.after); prev.undone &&= !!r.undoneAt; }
      else list.push({ field: r.field, label: fieldLabel(r.field), before: show(r.field, r.before), after: r.field === CREATED ? r.after : show(r.field, r.after), undone: !!r.undoneAt });
      byItem.set(r.mtrl, list);
    }
    const mtrls = [...byItem.keys()].slice(0, take);
    const names = new Map((await db.s1Item.findMany({ where: { mtrl: { in: mtrls } }, select: { mtrl: true, code: true, name: true } })).map((i) => [i.mtrl, i]));
    return {
      enabled: true, total: byItem.size,
      items: mtrls.map((m) => {
        const f = byItem.get(m)!, created = f.find((x) => x.field === CREATED);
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
  try { mtrls = (await db.importWrite.findMany({ where, distinct: ["mtrl"], orderBy: { mtrl: "asc" }, select: { mtrl: true }, take: maxItems + 1 })).map((r) => r.mtrl); }
  catch (e) { if (isTableMissing(e)) throw new UserError(HISTORY_OFF); throw e; }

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
      if (rows.some((r) => r.field === "webPrice" || r.field === "webExcluded")) {
        const x = await readExtra(mtrl).catch(() => null);
        if (x && !x.error) { cur.webPrice = normWrite("webPrice", x.row?.NUM04); cur.webExcluded = normWrite("webExcluded", x.row?.BOOL04); }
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
      for (const r of plan.restore.filter((x) => x.field === "webPrice" || x.field === "webExcluded")) {
        if (r.field === "webPrice" && !webPriceWriteEnabled()) { skip(r, WEB_PRICE_OFF); continue; }
        if (r.field === "webExcluded" && !webFlagWriteEnabled()) { skip(r, WEB_FLAG_OFF); continue; }
        const w = r.field === "webPrice" ? await writeWebPrice(mtrl, Number(r.before), { expect: Number(r.after), mode: "any" }) : await writeWebExcluded(mtrl, r.before === "1");
        if (w.stored) wrote = true;
        if (w.ok) { back.push(r.field); restored++; } else skip(r, w.error ?? "Δεν γράφτηκε.");
      }
    } catch (e) {
      console.error("[import-undo]", mtrl, e);
      for (const r of rows) if (!back.includes(r.field) && !skipped.some((s) => s.mtrl === mtrl && s.field === r.field)) skip(r, "Απρόσμενο σφάλμα· ξαναδοκιμάστε με «Επαναφορά υπολοίπων»");
    }
    // όλες οι γραμμές του πεδίου (και οι ενδιάμεσες της ίδιας εκτέλεσης)
    if (back.length) await db.importWrite.updateMany({ where: { jobId, mtrl, field: { in: [...new Set(back)] }, undoneAt: null }, data: { undoneAt: new Date() } });
    // το κατάστημα και ο καθρέφτης παίρνουν αμέσως ό,τι γύρισε
    if (wrote) { try { await syncItem(mtrl, "manual"); await projectItem(mtrl); } catch (e) { console.error("[import-undo/sync]", mtrl, e); } await sleep(150); }
  }
  const codes = new Map((await db.s1Item.findMany({ where: { mtrl: { in: [...new Set(skipped.map((s) => s.mtrl))] } }, select: { mtrl: true, code: true } })).map((i) => [i.mtrl, i.code]));
  await audit(staffId, "catalog.import.undo", "ImportJob", jobId, null, { from: opts.from ?? 0, items: done, restored, skipped: skipped.map((s) => ({ mtrl: s.mtrl, field: s.field, why: s.why })), next });
  return { restored, skipped: skipped.map((s) => ({ ...s, code: codes.get(s.mtrl) ?? null })), next };
}
