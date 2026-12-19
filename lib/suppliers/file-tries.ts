import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { staffNames } from "@/lib/catalog/import-hub/drafts";
import { XML_JOB_PREFIX } from "@/lib/catalog/import-hub/history-core";
import type { FileTry } from "./overview-core";

/**
 * Οι εισαγωγές από αρχείο του Κέντρου εισαγωγής (ξένο Excel/CSV και δικά μας templates) των τελευταίων 90 ημερών, ένα
 * στοιχείο ανά όνομα αρχείου, δεμένες με προμηθευτή. Το Κέντρο δεν ρωτά ποιανού είναι το αρχείο, άρα το βρίσκουμε εμείς:
 * από τα είδη του (συνήθης προμηθευτής στο SoftOne), αλλιώς από μάρκα που έχει ένας μόνο προμηθευτής. Ό,τι έδεσε ο
 * χρήστης στο χέρι από τη σελίδα «Προμηθευτές» υπερισχύει της εικασίας. Μόνο ανάγνωση.
 */
const DAYS = 90, DAY = 86_400_000;
export interface Who { id: string; s1Trdr: number | null; brands: string[] }
type Counts = Partial<Record<"update" | "new" | "waiting" | "problem", number>> & { applied?: Partial<Record<"done" | "waiting" | "pending" | "errors", number>> };
const words = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9α-ω]+/g, " ").trim();
const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
const plan = Prisma.sql`jsonb_array_elements(CASE WHEN jsonb_typeof(j."rows"->'plan') = 'array' THEN j."rows"->'plan' ELSE '[]'::jsonb END)`;

export async function loadFileTries(suppliers: Who[], now = new Date()): Promise<{ by: Map<string, FileTry[]>; loose: FileTry[] }> {
  const by = new Map<string, FileTry[]>(), loose: FileTry[] = [];
  try {
    const since = new Date(now.getTime() - DAYS * DAY);
    const [jobs, drafts, linked, own, links] = await Promise.all([
      db.importJob.findMany({ where: { createdAt: { gt: since }, NOT: { fileName: { startsWith: XML_JOB_PREFIX } } }, orderBy: { createdAt: "asc" }, select: { id: true, fileName: true, status: true, counts: true, createdAt: true, updatedAt: true, createdById: true } }),
      // όχι το στιγμιότυπο ούτε το αρχείο: μόνο η μάρκα που δήλωσε ο χρήστης για όλο το φύλλο
      db.$queryRaw<{ id: string; fileName: string; step: number; createdAt: Date; updatedAt: Date; updatedById: string | null; brandId: string | null }[]>`SELECT "id", "fileName", "step", "createdAt", "updatedAt", "updatedById", nullif("state"->>'sheetBrandId', '') AS "brandId" FROM "ImportDraft"`,
      db.supplierFile.findMany({ where: { draftId: { not: null } }, select: { draftId: true, request: { select: { supplierId: true } } } }),
      // δικά μας αρχεία (template, απενεργοποίηση): δεν έχουν ImportJob, μόνο τις εγγραφές τους· ό,τι αναιρέθηκε δεν μετρά
      db.$queryRaw<{ id: string; name: string | null; staff: string | null; at: Date; trdr: number | null; n: number }[]>`SELECT w."jobId" AS id, max(w."fileName") AS name, max(w."staffId") AS staff, max(w."createdAt") AS at, i."supplierTrdr" AS trdr, count(DISTINCT w."mtrl")::int AS n
        FROM "ImportWrite" w LEFT JOIN "S1Item" i ON i."mtrl" = w."mtrl"
        WHERE w."createdAt" > ${since} AND w."undoneAt" IS NULL AND (w."jobId" LIKE 'tpl-%' OR w."jobId" LIKE 'deact-%') GROUP BY w."jobId", i."supplierTrdr"`,
      // χειροκίνητες συνδέσεις αρχείου → προμηθευτή, από τη σελίδα «Προμηθευτές»
      db.auditLog.findMany({ where: { action: "suppliers.file-link", entity: "Supplier" }, orderBy: { createdAt: "desc" }, take: 500, select: { entityId: true, after: true } }),
    ]);

    const byTrdr = new Map(suppliers.flatMap((s) => (s.s1Trdr == null ? [] : [[s.s1Trdr, s.id] as const])));
    // μάρκα → ο ένας προμηθευτής που την έχει· null = την έχουν περισσότεροι, άρα δεν λέει ποιανού είναι το αρχείο
    const owner = new Map<string, string | null>();
    for (const s of suppliers) for (const b of s.brands) { const k = words(b); if (k.length >= 3) owner.set(k, owner.has(k) && owner.get(k) !== s.id ? null : s.id); }
    const one = (ids: (string | null | undefined)[]) => { const set = new Set(ids.filter((x) => x !== undefined)); return set.size === 1 ? [...set][0] ?? null : null; };
    const ofBrands = (names: string[]) => one(names.map((b) => owner.get(words(b))));
    const ofName = (file: string) => { const hay = ` ${words(file.replace(/\.[a-z0-9]{2,5}$/i, ""))} `; return one([...owner].filter(([b]) => hay.includes(` ${b} `)).map(([, id]) => id)); };

    // ανά αρχείο: η εκτέλεση που μετρά είναι η τελευταία που έγραψε κάτι· μια νέα προεπισκόπηση πάνω της δεν το ξανανοίγει
    const names = [...new Set([...jobs, ...drafts].map((x) => x.fileName))];
    const pick = names.map((name) => {
      const js = jobs.filter((j) => j.fileName === name), eff = [...js].reverse().find((j) => j.status !== "draft") ?? js.at(-1) ?? null;
      const mine = drafts.filter((d) => d.fileName === name), live = mine.filter((d) => !js.some((j) => j.createdAt > d.createdAt)).sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0] ?? null;
      return { name, js, eff, live };
    }).filter((x) => x.live || x.eff);
    const ids = pick.flatMap((x) => (x.eff ? [x.eff.id] : []));
    const [items, bad, staff, brands] = await Promise.all([
      ids.length ? db.$queryRaw<{ id: string; trdr: number | null; brand: string | null; n: number }[]>`SELECT j."id", i."supplierTrdr" AS trdr, nullif(r->'card'->>'brand', '') AS brand, count(*)::int AS n
        FROM "ImportJob" j CROSS JOIN LATERAL ${plan} r LEFT JOIN "S1Item" i ON i."mtrl" = CASE WHEN r->>'mtrl' ~ '^[0-9]{1,9}$' THEN (r->>'mtrl')::int END
        WHERE j."id" IN (${Prisma.join(ids)}) GROUP BY 1, 2, 3` : [],
      ids.length ? db.$queryRaw<{ id: string; code: string | null; title: string | null; problem: string | null }[]>`SELECT j."id", x.r->>'code' AS code, x.r->>'title' AS title, x.r->>'problem' AS problem
        FROM "ImportJob" j CROSS JOIN LATERAL (SELECT r FROM ${plan} r WHERE r->>'status' = 'problem' LIMIT 3) x WHERE j."id" IN (${Prisma.join(ids)})` : [],
      staffNames([...jobs.map((j) => j.createdById), ...drafts.map((d) => d.updatedById), ...own.map((o) => o.staff)]),
      db.brand.findMany({ where: { id: { in: drafts.flatMap((d) => (d.brandId ? [d.brandId] : [])) } }, select: { id: true, name: true } }),
    ]);
    // ό,τι έδεσε ο χρήστης στο χέρι υπερισχύει της εικασίας· νεότερη εγγραφή ανά αρχείο, άρα διορθώνεται με νέα σύνδεση
    const known = new Set(suppliers.map((s) => s.id)), manual = new Map<string, string>();
    for (const l of links) { const f = (l.after as { file?: string } | null)?.file; if (f && l.entityId && known.has(l.entityId) && !manual.has(f)) manual.set(f, l.entityId); }
    const put = (sid: string | null, t: FileTry) => {
      const mine = manual.get(t.name);
      if (mine) { sid = mine; t = { ...t, hint: "το έδεσες εσύ" }; }
      if (sid) by.set(sid, [...(by.get(sid) ?? []), t]); else loose.push(t);
    };

    for (const { name, js, eff, live } of pick) {
      const rows = eff ? items.filter((x) => x.id === eff.id) : [], perTrdr = new Map<number, number>();
      for (const x of rows) if (x.trdr != null) perTrdr.set(x.trdr, (perTrdr.get(x.trdr) ?? 0) + x.n);
      const top = [...perTrdr].sort((a, b) => b[1] - a[1])[0], all = [...perTrdr.values()].reduce((a, b) => a + b, 0);
      let sid: string | null = null, hint: string | undefined;
      const from = (id: string | null | undefined, why?: string) => { if (!sid && id) { sid = id; hint = why; } };
      from(live && linked.find((l) => l.draftId === live.id)?.request.supplierId, "από το αίτημά του");
      from(top && top[1] * 2 >= all ? byTrdr.get(top[0]) : null);
      from(ofBrands([...new Set(rows.flatMap((x) => (x.brand ? [x.brand] : [])))]), "το δέσαμε από τη μάρκα των ειδών");
      from(live?.brandId ? ofBrands(brands.filter((b) => b.id === live.brandId).map((b) => b.name)) : null, "το δέσαμε από τη μάρκα που δηλώθηκε");
      from(ofName(name), "το δέσαμε από τη μάρκα στο όνομα του αρχείου");
      const c = (live ? {} : eff?.counts ?? {}) as Counts, ap = c.applied ?? {}, at = live ? live.updatedAt : eff!.updatedAt;
      put(sid, {
        name, own: false, tries: js.length + (live ? 1 : 0), at, by: staff.get((live ? live.updatedById : eff!.createdById) ?? "") ?? null, idleDays: Math.max(0, Math.floor((now.getTime() - at.getTime()) / DAY)),
        step: live ? live.step : null, draftId: live?.id ?? null, jobId: live ? null : eff!.id, status: live ? null : eff!.status === "applied" || eff!.status === "partial" ? eff!.status : "draft",
        ready: num(c.update) + num(c.new), bad: num(c.problem), waiting: num(ap.waiting ?? c.waiting), done: num(ap.done), pending: num(ap.pending), errors: num(ap.errors),
        rows: live || !eff ? [] : bad.filter((x) => x.id === eff.id).map((x) => [x.code ?? "", x.title ?? "", x.problem ?? ""]), hint,
      });
    }

    // δικά μας αρχεία: φαίνονται σε κάθε προμηθευτή που άγγιξαν, με τα δικά του είδη· τα υπόλοιπα μαζί, χωρίς προμηθευτή
    const merged = new Map<string, { sid: string | null; t: FileTry; runs: Set<string> }>();
    for (const o of own) {
      const sid = (o.trdr != null && byTrdr.get(o.trdr)) || null, name = o.name ?? (o.id.startsWith("deact-") ? "Απενεργοποίηση από Excel" : "Excel template"), key = `${sid}|${name}`, was = merged.get(key);
      const at = was && was.t.at > o.at ? was.t.at : o.at, runs = (was?.runs ?? new Set<string>()).add(o.id);
      merged.set(key, { sid, runs, t: { name, own: true, tries: runs.size, at, by: staff.get(o.staff ?? "") ?? was?.t.by ?? null, idleDays: Math.max(0, Math.floor((now.getTime() - at.getTime()) / DAY)), step: null, draftId: null, jobId: null, status: "applied", ready: 0, bad: 0, waiting: 0, done: (was?.t.done ?? 0) + o.n, pending: 0, errors: 0, rows: [] } });
    }
    for (const { sid, t } of merged.values()) put(sid, t);
  } catch (e) {
    // η σελίδα «Προμηθευτές» δεν πέφτει επειδή δεν διαβάστηκε το Κέντρο εισαγωγής (π.χ. πίνακας που λείπει)
    console.error("[suppliers] file tries", e);
    by.clear(); loose.length = 0;
  }
  const newest = (a: FileTry, b: FileTry) => b.at.getTime() - a.at.getTime();
  for (const list of by.values()) list.sort(newest);
  return { by, loose: loose.sort(newest) };
}
