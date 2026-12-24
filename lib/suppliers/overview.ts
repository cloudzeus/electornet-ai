import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { cfgOf, headerFor, isMapped } from "@/lib/catalog/xml-import/feed";
import { loadBoard, loadSuppliers } from "./board";
import { dayOf, needsFor, OPEN } from "./core";
import { loadFileTries } from "./file-tries";
import { decide, feedCounts, feedFlow, feedReason, fileFlow, fileNow, fileProblem, fileState, group, requestFlow, XML_PAGE, type FileTry, type Problem, type Req } from "./overview-core";
import { fileName, GOOD_PX } from "./photo-core";

/**
 * Η σελίδα «Προμηθευτές»: κάθε προμηθευτής με το στάδιο όπου βρίσκεται, τα προβλήματά του ανά αιτία και το επόμενο βήμα.
 * Μόνο ανάγνωση. Ό,τι αφορά τιμές φαίνεται μόνο με το δικαίωμα των τιμών.
 */
const day = (d: Date) => d.toLocaleDateString("el-GR", { day: "numeric", month: "short", timeZone: "Europe/Athens" });
const when = (d: Date) => d.toLocaleString("el-GR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Athens" });
const num = (x: number) => x.toLocaleString("el-GR");
const SHORT = { photos: "Φωτογραφίες", content: "Περιγραφές" } as const;
type Finding = { level: string; title: string; cell: string; n: number; before: string; money: boolean };
type Check = { photos?: { checked: number; broken: number; rows: { sku: string; why: string }[] } };

const ORDER = ["stuck", "now", "done", "todo"];
/** Ένα αρχείο του Κέντρου εισαγωγής όπως το δείχνει η σελίδα: όνομα, πότε και ποιος, πού βρίσκεται, τι το προχωρά. */
const fileRow = (t: FileTry, i: number) => {
  const st = fileState(t);
  return {
    key: `file-${i}`, name: t.name, ext: /\.csv$/i.test(t.name) ? "CSV" as const : "XLSX" as const, own: t.own, kind: st.kind, text: st.text, act: st.act, bar: fileFlow(t, day).map((s) => s.kind),
    meta: [`${num(t.tries)} ${t.tries === 1 ? "προσπάθεια" : "προσπάθειες"}`, `τελευταία ${day(t.at)}`, t.by, t.hint].filter(Boolean).join(" · "),
    /** μισή εισαγωγή με αποθηκευμένες γραμμές: το «Έλεγξε ξανά» μπορεί να την ξαναϋπολογίσει */ jobId: ["now", "stuck"].includes(st.kind) ? t.jobId : null,
    /** για το παράθυρο του αρχείου: η προσπάθεια που μετρά (μισή δουλειά του οδηγού ή προεπισκόπηση/εκτέλεση) */ ref: { name: t.name, jobId: t.jobId, draftId: t.draftId },
  };
};
export type FileRow = ReturnType<typeof fileRow>;

export async function loadOverview(prices: boolean) {
  const [suppliers, board] = await Promise.all([loadSuppliers(), loadBoard()]);
  const tries = await loadFileTries(suppliers.map((s) => ({ id: s.id, s1Trdr: s.s1Trdr, brands: s.gaps?.brands ?? [] })));
  const today = dayOf(new Date()), ids = suppliers.map((s) => s.id);
  // ανά προμηθευτή: το ανοιχτό αίτημα, αλλιώς το πιο πρόσφατο (η λίστα έρχεται από το νεότερο)
  const reqOf = new Map<string, (typeof board)[number]>();
  for (const r of board) { const was = reqOf.get(r.supplierId); if (!was || (!OPEN.includes(was.status) && OPEN.includes(r.status))) reqOf.set(r.supplierId, r); }
  const openIds = [...reqOf.values()].filter((r) => OPEN.includes(r.status)).map((r) => r.id);

  const feeds = await db.supplierFeed.findMany({ where: { supplierId: { in: ids }, active: true }, select: { id: true, supplierId: true, format: true, config: true, priceMode: true, lastRunAt: true } });
  const feedIds = feeds.map((f) => f.id);
  const [byStatus, blocked, bad, checks, tests, files, photos] = await Promise.all([
    db.supplierFeedItem.groupBy({ by: ["feedId", "status"], where: { feedId: { in: feedIds } }, _count: { _all: true } }),
    db.supplierFeedItem.groupBy({ by: ["feedId"], where: { feedId: { in: feedIds }, status: "review", problem: { not: null } }, _count: { _all: true } }),
    // shortcut: έως 3.000 μπλοκαρισμένα είδη συνολικά· με περισσότερα, οι ομάδες θέλουν μέτρηση στη βάση
    db.supplierFeedItem.findMany({ where: { feedId: { in: feedIds }, OR: [{ status: "review", problem: { not: null } }, { status: "error" }] }, orderBy: { sku: "asc" }, take: 3000, select: { feedId: true, sku: true, problem: true, error: true, status: true } }),
    db.auditLog.findMany({ where: { entity: "Supplier", action: "suppliers.recheck", entityId: { in: ids } }, orderBy: { createdAt: "desc" }, take: 400, select: { entityId: true, after: true, createdAt: true } }),
    db.supplierTest.findMany({ where: { requestId: { in: openIds } }, orderBy: { updatedAt: "desc" }, select: { requestId: true, kind: true, name: true, findings: true } }),
    db.supplierFile.findMany({ where: { requestId: { in: openIds }, draftId: { not: null } }, orderBy: { createdAt: "desc" }, select: { requestId: true, draftId: true } }),
    db.supplierPhoto.findMany({ where: { requestId: { in: openIds }, OR: [{ status: "rejected" }, { status: { in: ["new", "sent"] }, width: { lt: GOOD_PX }, height: { lt: GOOD_PX } }] }, take: 3000, select: { requestId: true, path: true, status: true, why: true, width: true, height: true } }),
  ]);
  const drafts = new Map((await db.importDraft.findMany({ where: { id: { in: files.map((f) => f.draftId!) } }, select: { id: true, step: true } })).map((d) => [d.id, d.step]));
  const hubStep = (requestId: string) => files.filter((f) => f.requestId === requestId).map((f) => drafts.get(f.draftId!)).find((s) => s != null) ?? null;
  const lastCheck = new Map<string, (typeof checks)[number]>();
  for (const c of checks) if (c.entityId && !lastCheck.has(c.entityId)) lastCheck.set(c.entityId, c);
  // η πιο πρόσφατη δοκιμή κάθε είδους αρχείου: η παλιότερη είναι το ίδιο αρχείο πριν από τη διόρθωση
  const newest = new Map<string, (typeof tests)[number]>();
  for (const t of tests) if (!newest.has(`${t.requestId}:${t.kind}`)) newest.set(`${t.requestId}:${t.kind}`, t);

  // νέα είδη (δεν τα έχουμε) που το feed δεν τους δίνει τιμή: αυτά δεν μπορούν να μπουν όσο κι αν περάσουν τον έλεγχο
  const noPrice = new Map<string, { n: number; skus: string[]; header: string | null }>();
  for (const f of feeds) {
    const cfg = cfgOf(f.config);
    if (!isMapped(cfg)) continue;
    const header = headerFor(cfg, (t) => t.kind === (f.priceMode === "retail" ? "rrp" : "cost"));
    const blank = header ? Prisma.sql`AND coalesce(nullif(btrim("edits"->>${header}), ''), "payload"->>${header}, '') !~ '[1-9]' AND coalesce("s1Status", 'new') = 'new'` : Prisma.sql`AND "s1Status" = 'new'`;
    const [r] = await db.$queryRaw<{ n: number; skus: string[] | null }[]>`SELECT count(*)::int AS n, (array_agg("sku" ORDER BY "sku"))[1:3] AS skus FROM "SupplierFeedItem" WHERE "feedId" = ${f.id} AND "mtrl" IS NULL AND "productId" IS NULL AND "diff" <> 'gone' AND "status" NOT IN ('skipped', 'done') ${blank}`;
    if (r?.n) noPrice.set(f.id, { n: r.n, skus: r.skus ?? [], header });
  }

  const rows = suppliers.map((s) => {
    // πρώτα ό,τι κόλλησε, μετά ό,τι προχωρά, μετά τα τελειωμένα· μέσα σε κάθε ομάδα το πιο πρόσφατο
    const sent = [...(tries.by.get(s.id) ?? [])].sort((a, b) => ORDER.indexOf(fileState(a).kind) - ORDER.indexOf(fileState(b).kind) || b.at.getTime() - a.at.getTime()), file = fileNow(sent);
    const mine = feeds.filter((f) => f.supplierId === s.id), feed = mine[0] ?? null, name = s.via === "pim" ? "PIM" : "XML", mail = s.contacts.some((c) => c.active);
    const counts = feed ? feedCounts(Object.fromEntries(byStatus.filter((x) => x.feedId === feed.id).map((x) => [x.status, x._count._all])), blocked.find((x) => x.feedId === feed.id)?._count._all ?? 0) : null;
    const mapped = !!feed && isMapped(cfgOf(feed.config)), np = feed ? noPrice.get(feed.id) : undefined;
    const b = reqOf.get(s.id) ?? null, open = !!b && OPEN.includes(b.status), found = open ? [...newest.values()].filter((t) => t.requestId === b!.id).flatMap((t) => (t.findings as unknown as Finding[]).filter((x) => x.level !== "tip").map((x) => ({ ...x, file: t.name }))) : [];
    const lateDays = b && open && b.late ? Math.max(1, Math.round((Date.parse(today) - Date.parse(dayOf(b.dueAt))) / 86_400_000)) : 0;
    const req: Req | null = b ? { id: b.id, number: b.number, status: b.status, why: b.why, turn: b.turn, sentAt: b.sentAt, openedAt: b.openedAt, submittedAt: b.submittedAt, closedAt: b.closedAt, askedAt: b.askedAt, dueAt: b.dueAt, files: b.files, open: found.length, hubStep: open ? hubStep(b.id) : null, lateDays } : null;
    const verdict = decide({ id: s.id, mail, gaps: s.gaps ? s.gaps.any : null, feed: counts, feedName: name, mapped, noPrice: np?.n ?? 0, feedAt: feed?.lastRunAt ?? null, req, file }, day);
    const ask = mail && !open ? { label: "Ζήτα τιμές", href: `/admin/promithies/neo?gia=${s.id}` } : undefined, card = b ? { label: "Δες το αίτημα", href: `/admin/promithies/${b.id}` } : undefined;
    const check = lastCheck.get(s.id), shots = (check?.after as Check | null)?.photos;

    const probs: Problem[] = [];
    if (feed && !mapped) probs.push({ key: "unmapped", n: 1, text: `Το ${name} έχει μόνο διεύθυνση: δεν έχει οριστεί τι είναι κάθε στήλη`, act: { label: `Ρύθμισε το ${name}`, href: XML_PAGE }, rows: [] });
    if (feed) probs.push(...group(bad.filter((x) => x.feedId === feed.id), feedReason, (x) => [x.sku, "", feedReason(x).startsWith("·") ? "" : x.problem ?? x.error ?? ""]).map((p) => ({ ...p, text: `${p.n === 1 ? "είδος" : "είδη"} ${p.text}`, act: { label: "Άνοιξε τη λίστα", href: XML_PAGE } })));
    if (np) probs.push({ key: "no-price", n: np.n, text: `νέα είδη χωρίς τιμή: ${np.header ? `το πεδίο «${np.header}» του ${name} είναι κενό` : `το ${name} δεν έχει στήλη τιμής`}`, act: ask ?? card, rows: np.skus.map((sku) => [sku, "", np.header ? "κενό πεδίο τιμής" : "δεν υπάρχει στήλη τιμής"]) });
    if (shots?.broken) probs.push({ key: "feed-photos", n: shots.broken, text: `φωτογραφίες του ${name} που δεν ανοίγουν, από ${num(shots.checked)} που δοκιμάστηκαν`, act: mail && !open ? { label: "Ζήτα φωτογραφίες", href: `/admin/promithies/neo?gia=${s.id}` } : card, rows: shots.rows.slice(0, 3).map((x) => [x.sku, "", x.why]) });
    probs.push(...group(found, (x) => x.title, (x) => [x.cell, x.money && !prices ? "" : x.before, x.file], (x) => Math.max(1, x.n)).map((p) => ({ ...p, text: `${p.n === 1 ? "γραμμή" : "γραμμές"}: ${p.text}`, act: card && { ...card, label: "Δες τα ευρήματα" } })));
    if (open) probs.push(...group(photos.filter((p) => p.requestId === b!.id), (p) => (p.status === "rejected" ? `δεν μπήκαν: ${p.why ?? "χωρίς λόγο"}` : `μικρές, κάτω από ${GOOD_PX} px`), (p) => [fileName(p.path), "", `${p.width} × ${p.height} px`]).map((p) => ({ ...p, text: `${p.n === 1 ? "φωτογραφία" : "φωτογραφίες"}: ${p.text}`, act: card && { ...card, label: "Δες τις φωτογραφίες" } })));
    probs.push(...sent.flatMap((t, i) => fileProblem(t, `file-${i}`) ?? []));
    if (lateDays) probs.push({ key: "late", n: 1, text: `πέρασε η προθεσμία του ${b!.number}, πριν από ${lateDays} ${lateDays === 1 ? "μέρα" : "μέρες"}`, act: card, rows: [] });
    if (!mail && (s.gaps?.any || feed || open)) probs.push({ key: "no-mail", n: 1, text: "δεν έχουμε email για να του γράψουμε", rows: [] });

    const lacks = needsFor(["photos", "content"], s.gaps).filter((x) => x.count).map((x) => `${SHORT[x.kind as keyof typeof SHORT]} ${num(x.count!)}`);
    const flows = counts ? feedFlow(counts, name) : null;
    return {
      id: s.id, name: s.name, brands: s.gaps?.brands ?? [], via: s.via, phone: s.phone, contacts: s.contacts, ...verdict,
      /** για την προεπισκόπηση «δες τι μας στέλνει»: XML ή Keyvoto */ feedId: feed?.id ?? null,
      under: [lacks.length ? `Ελλείψεις: ${lacks.join(" · ")}` : "", counts ? `Στο ${name}: ${num(counts.total)} είδη` : "", sent.length ? `Αρχεία εισαγωγής: ${num(sent.length)}` : ""].filter(Boolean).join(" · "),
      gap: s.gaps ? s.gaps.any : null, total: s.gaps?.products ?? 0, probs, problems: probs.reduce((a, p) => a + p.n, 0),
      // χωρίς σύνδεση και χωρίς ανοιχτό αίτημα, η εισαγωγή του είναι το αρχείο που ανέβασε κάποιος δικός μας
      flow: flows?.flow ?? (sent.length && !open ? fileFlow(file ?? sent[0], day) : requestFlow(req, mail, day)), split: flows?.split ?? null, files: sent.map(fileRow),
      link: feed ? `${s.via === "pim" ? "Keyvoto PIM" : "XML feed"}${feed.lastRunAt ? ` · τελευταία ανάγνωση ${when(feed.lastRunAt)}` : " · δεν έχει διαβαστεί ακόμη"}` : "Χωρίς σύνδεση: στέλνει αρχεία όταν του τα ζητάμε",
      history: b ? `${b.number} · ${b.closedAt ? `έκλεισε ${day(b.closedAt)}` : b.sentAt ? `στάλθηκε ${day(b.sentAt)}` : "δεν έχει φύγει"}` : "Κανένα αίτημα ακόμη", requestId: b?.id ?? null,
      checked: check ? `${when(check.createdAt)}${shots?.checked ? ` · ${num(shots.checked)} φωτογραφίες δοκιμάστηκαν` : ""}` : null, hasFeed: !!feed, hasFiles: open && [...newest.keys()].some((k) => k.startsWith(`${b!.id}:`)),
    };
  }).sort((a, b) => b.problems - a.problems || (b.gap ?? 0) - (a.gap ?? 0) || a.name.localeCompare(b.name, "el"));
  // `loose`: αρχεία που δεν δέθηκαν με κανέναν προμηθευτή· φαίνονται χωριστά, για να μη μένει καμία προσπάθεια αόρατη
  return { rows, loose: [...tries.loose].sort((a, b) => ORDER.indexOf(fileState(a).kind) - ORDER.indexOf(fileState(b).kind) || b.at.getTime() - a.at.getTime()).map(fileRow) };
}
export type OverviewRow = Awaited<ReturnType<typeof loadOverview>>["rows"][number];
