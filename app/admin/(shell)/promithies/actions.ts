"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { renderTemplate } from "@/lib/email/templates";
import { audit } from "@/lib/rbac/audit";
import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { gapsCached } from "@/lib/suppliers/board";
import { EMAIL_RE, hasPrices, KIND_LABEL, KINDS, needsFor, recipientsFor, SENDS_LABEL, type NeedKind } from "@/lib/suppliers/core";
import { addNote, changePlan, closeRequest, createRequests, dueDate, longDay, remind, sendInvite, writeToSupplier, type CreateInput, type Result } from "@/lib/suppliers/requests";
import { syncSupplierLinks } from "@/lib/suppliers/softone";
import { finishFacts, finishRequest, previewFinish, type FinishInput } from "@/lib/suppliers/finish";
import { attachPhotos, movePhotos, rejectPhotos } from "@/lib/suppliers/photos";
import { PHOTO_NO } from "@/lib/suppliers/core";
import { openInHub, propose, withdraw } from "@/lib/suppliers/trials";
import { recheckFeeds, recheckFiles, recheckPhotos } from "@/lib/suppliers/recheck";
import { replanJob } from "@/app/admin/(shell)/catalog/templates/import/actions";
import { XML_JOB_PREFIX } from "@/lib/catalog/import-hub/history-core";
import { ignoreCols, ignoreRows, loadFileDetail, restoreRows, type FileRef } from "@/lib/suppliers/file-detail";
import { loadFileRaw, type RawResult } from "@/lib/suppliers/raw";
import { gapsExcel } from "@/lib/suppliers/gaps-excel";
import { checkLinks } from "@/lib/suppliers/links";
import type { LinkBad, LinkCheck } from "@/lib/suppliers/links-core";
import { LINKS_SAMPLE } from "@/lib/suppliers/raw-core";
import { supplierItems } from "@/lib/suppliers/items";
import { likeThis } from "@/lib/suppliers/like";
import { draftCopyAction, enrichNowAction, photoCandidatesAction } from "@/app/admin/(shell)/catalog/enrich-actions";
import type { FileDetail } from "@/lib/suppliers/file-detail-core";

/** Οι κινήσεις του προσωπικού στη Διαχείριση Προμηθειών. Κάθε μία ελέγχει το δικαίωμα suppliers.write. */
async function actor() {
  const u = await requirePermission("suppliers.write");
  return { id: u.id, name: u.name ?? "Euronics" };
}
async function run(id: string, fn: (a: { id: string; name: string }) => Promise<Result>): Promise<Result> {
  const r = await fn(await actor());
  revalidatePath("/admin/promithies");
  revalidatePath(`/admin/promithies/${id}`);
  return r;
}

export async function create(input: CreateInput) {
  const r = await createRequests(input, await actor());
  revalidatePath("/admin/promithies");
  return r;
}
export async function resend(id: string) { return run(id, (a) => sendInvite(id, a)); }
export async function remindOne(id: string, text: string) { return run(id, (a) => remind(id, { text }, a)); }
export async function write(id: string, text: string, fixDueDay: string | null) { return run(id, (a) => writeToSupplier(id, text, fixDueDay, a)); }
export async function close(id: string, to: "done" | "cancelled") { return run(id, (a) => closeRequest(id, to === "done" ? "done" : "cancelled", a)); }
export async function plan(id: string, patch: { dueDay?: string; remindersOn?: boolean }) { return run(id, (a) => changePlan(id, { dueDay: patch.dueDay, remindersOn: patch.remindersOn }, a)); }
export async function note(id: string, text: string) { return run(id, (a) => addNote(id, text, a)); }


/** Πρόταση διόρθωσης πάνω στη δοκιμή του προμηθευτή. Την αποφασίζει εκείνος, email δεν φεύγει. */
export async function suggest(id: string, testId: string, x: { cell: string; after: string; why: string }) {
  const u = await requirePermission("suppliers.write");
  return run(id, (a) => propose(String(testId), { cell: String(x.cell), after: String(x.after), why: String(x.why) }, a, can(u.permissions, "suppliers.prices")));
}
export async function unsuggest(id: string, testId: string, proposalId: string) { return run(id, () => withdraw(String(testId), String(proposalId))); }

/** Το αρχείο μπαίνει στον οδηγό εισαγωγής ως πρόχειρο· τίποτα δεν γράφεται σε προϊόντα ή στο SoftOne από εδώ. */
export async function openHub(id: string, fileId: string): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const u = await requirePermission("suppliers.read");
  if (!can(u.permissions, "catalog.products.write")) return { ok: false, error: "Η εισαγωγή προϊόντων χρειάζεται δικαίωμα επεξεργασίας προϊόντων." };
  const f = await db.supplierFile.findFirst({ where: { id: String(fileId), requestId: String(id) }, select: { kind: true, name: true } });
  if (!f) return { ok: false, error: "Το αρχείο δεν βρέθηκε." };
  if (hasPrices(f.kind) && !can(u.permissions, "suppliers.prices")) return { ok: false, error: "Έχει χονδρικές τιμές. Χρειάζεται το δικαίωμα «χονδρικές τιμές»." };
  const r = await openInHub(String(fileId), u.id);
  if (r.ok) await audit(u.id, "suppliers.import", "SupplierRequest", id, undefined, { by: u.name ?? "Euronics", file: f.name });
  return r;
}

const strings = (ids: unknown) => [ids].flat().map(String).slice(0, 200);
/** Οι φωτογραφίες ανεβαίνουν στο CDN και μπαίνουν στο προϊόν. Χρειάζεται και το δικαίωμα επεξεργασίας προϊόντων. */
export async function photosUse(id: string, item: string, ids: string[], first: boolean) {
  const a = await actor();
  if (!can((await requirePermission("suppliers.write")).permissions, "catalog.products.write")) return { ok: false as const, error: "Χρειάζεται δικαίωμα επεξεργασίας προϊόντων." };
  const r = await attachPhotos(String(id), String(item), strings(ids), first === true, a);
  revalidatePath(`/admin/promithies/${id}`);
  return r;
}
export async function photosMove(id: string, item: string, ids: string[]) { return run(id, () => movePhotos(String(id), String(item), strings(ids))); }
/** `why`: κλειδί από το PHOTO_NO· null = αναίρεση της απόρριψης. */
export async function photosReject(id: string, ids: string[], why: number | null) { return run(id, (a) => rejectPhotos(String(id), strings(ids), why == null ? null : PHOTO_NO[Number(why)] ?? PHOTO_NO[0], a)); }

const finishInput = (x: FinishInput): FinishInput => ({ count: Number(x?.count), keepUntil: x?.keepUntil ? String(x.keepUntil) : null });
export async function finishStart(id: string) { await actor(); const { count, left, waiting, what } = await finishFacts(String(id)); return { count, left, waiting, what }; }
export async function finishPreview(id: string, x: FinishInput) { return previewFinish(String(id), finishInput(x), await actor()); }
export async function finish(id: string, x: FinishInput) { return run(id, (a) => finishRequest(String(id), finishInput(x), a)); }

/** Μαζική υπενθύμιση από τη λίστα: ό,τι δεν γίνεται (π.χ. πήρε χθες) το λέει με το όνομά του. */
export async function remindMany(ids: string[]): Promise<{ sent: number; skipped: { number: string; why: string }[] }> {
  const a = await actor();
  const rows = await db.supplierRequest.findMany({ where: { id: { in: ids.slice(0, 100) } }, select: { id: true, number: true } });
  const skipped: { number: string; why: string }[] = [];
  let sent = 0;
  for (const r of rows) {
    const out = await remind(r.id, {}, a);
    if (out.ok) sent++; else skipped.push({ number: r.number, why: out.error });
  }
  revalidatePath("/admin/promithies");
  return { sent, skipped };
}

/** Το email όπως θα το δει ο συγκεκριμένος προμηθευτής, με τους δικούς του αριθμούς. Δεν στέλνει και δεν γράφει τίποτα. */
export async function previewInvite(input: { supplierId: string; kinds: string[]; dueDay: string; message: string }): Promise<{ subject: string; html: string; needs: number; what: string[]; to: { name: string | null; email: string }[]; due: string } | null> {
  const a = await actor();
  const s = await db.supplier.findUnique({ where: { id: input.supplierId }, select: { name: true, s1Trdr: true, contacts: { where: { active: true }, select: { name: true, email: true, sends: true, active: true } } } });
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(input.dueDay)) return null;
  const g = (await gapsCached()).get(s.s1Trdr) ?? null;
  const needs = needsFor(KINDS.filter((k): k is NeedKind => input.kinds.includes(k)), g);
  const due = longDay(dueDate(input.dueDay));
  const m = await renderTemplate("supplier-request", { supplier: s.name, contact: s.contacts[0]?.name ?? null, number: "ΑΠ-…", due, needs, products: g?.products ?? 0, missing: g?.any ?? 0, attachment: needs.some((n) => n.kind !== "new") ? "Euronics ΑΠ-….xlsx" : null, brands: g?.brands ?? [], message: input.message.trim() || null, sender: a.name, url: "#" });
  // ίδιοι παραλήπτες με την πραγματική αποστολή: ο καθένας παίρνει ό,τι στέλνει (τιμές / φωτογραφίες), αλλιώς όλοι
  const to = recipientsFor(s.contacts, needs.map((n) => n.kind));
  return { subject: m.subject, html: m.html, needs: needs.length, what: needs.map((n) => `${KIND_LABEL[n.kind]}${n.count ? ` · ${n.count.toLocaleString("el-GR")}` : ""}`), to: to.map((c) => ({ name: c.name, email: c.email })), due };
}

export async function saveContact(supplierId: string, c: { id?: string; name: string; email: string; phone: string; sends: string; active: boolean }): Promise<{ ok: true } | { ok: false; error: string }> {
  const a = await actor();
  const email = c.email.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Το email δεν είναι σωστό." };
  if (!SENDS_LABEL[c.sends]) return { ok: false, error: "Διάλεξε τι στέλνει." };
  const twin = await db.supplierContact.findUnique({ where: { supplierId_email: { supplierId, email } }, select: { id: true } });
  if (twin && twin.id !== c.id) return { ok: false, error: "Ο προμηθευτής έχει ήδη επαφή με αυτό το email." };
  // «staff»: από εδώ και πέρα ο συγχρονισμός με το SoftOne δεν την αγγίζει
  const data = { name: c.name.trim().slice(0, 120) || null, email, phone: c.phone.trim().slice(0, 40) || null, sends: c.sends, active: c.active, source: "staff" };
  if (c.id) {
    const n = await db.supplierContact.updateMany({ where: { id: c.id, supplierId }, data });
    if (!n.count) return { ok: false, error: "Η επαφή δεν βρέθηκε." };
  } else await db.supplierContact.create({ data: { ...data, supplierId } });
  await audit(a.id, c.id ? "suppliers.contact-edit" : "suppliers.contact-add", "Supplier", supplierId, undefined, { by: a.name, active: c.active });
  revalidatePath("/admin/promithies", "layout");
  return { ok: true };
}

/** «Διάβασε ξανά από το SoftOne» — μόνο ανάγνωση εκεί. */
export async function refreshFromSoftone(): Promise<{ ok: boolean; message: string }> {
  await actor();
  try {
    const r = await syncSupplierLinks();
    gapsCached.reset();
    revalidatePath("/admin/promithies", "layout");
    return { ok: true, message: `${r.newContacts} νέες επαφές. ${r.linked.toLocaleString("el-GR")} από ${r.items.toLocaleString("el-GR")} προϊόντα έχουν προμηθευτή.` };
  } catch (e) {
    console.error("[suppliers] softone", e);
    return { ok: false, message: "Το SoftOne δεν απάντησε. Δοκίμασε ξανά σε λίγο." };
  }
}

/**
 * «Έλεγξε ξανά» για έναν προμηθευτή. Η σελίδα καλεί τα βήματα με τη σειρά: feed → files → links (όσο μένουν) → photos.
 * Δεν γράφει σε προϊόν ή στο SoftOne και δεν στέλνει email. Το feed το ξαναδιαβάζει μόνο όποιος αλλάζει και τον κατάλογο.
 */
export async function recheck(supplierId: string, step: "feed" | "files" | "links" | "photos" | "import", jobId?: string): Promise<{ text: string; left: number }> {
  const u = await requirePermission("suppliers.write"), id = String(supplierId);
  try {
    if (step === "import") {
      // η ίδια «Νέα προεπισκόπηση» του οδηγού εισαγωγής (ελέγχει το δικαίωμα καταλόγου): γράφει μόνο το ImportJob
      if (!can(u.permissions, "catalog.products.write")) return { text: "Το αρχείο το ξαναϋπολογίζει όποιος έχει δικαίωμα στον κατάλογο.", left: 0 };
      const jid = String(jobId ?? ""), was = await db.importJob.findUnique({ where: { id: jid }, select: { updatedAt: true } });
      const r = await replanJob(jid);
      // ο έλεγχος δεν είναι δουλειά πάνω στο αρχείο: η τελευταία κίνηση μένει όπως ήταν, αλλιώς ό,τι κόλλησε θα φαινόταν φρέσκο
      if (was) await db.importJob.update({ where: { id: jid }, data: { updatedAt: was.updatedAt } }).catch(() => {});
      revalidatePath("/admin/promithies", "layout");
      if ("error" in r) return { text: r.error, left: 0 };
      const bad = r.rows.filter((x) => x.status === "problem").length;
      return { text: `«${r.fileName}»: ${r.rows.length} γραμμές, ${bad ? `${bad} με πρόβλημα` : "καμία με πρόβλημα"}`, left: 0 };
    }
    if (step === "feed") return { text: can(u.permissions, "catalog.products.write") ? (await recheckFeeds(id)).join(" · ") : "Το XML το ξαναδιαβάζει όποιος έχει δικαίωμα στον κατάλογο.", left: 0 };
    if (step === "files" || step === "links") { const r = await recheckFiles(id, step === "files"); return { text: r.files ? `${r.files} ${r.files === 1 ? "αρχείο ελέγχθηκε" : "αρχεία ελέγχθηκαν"} ξανά` : "", left: r.left }; }
    const r = await recheckPhotos(id, u.id);
    revalidatePath("/admin/promithies", "layout");
    return { text: r.checked ? `${r.checked} φωτογραφίες δοκιμάστηκαν, ${r.broken} δεν ανοίγουν` : "", left: 0 };
  } catch (e) {
    console.error("[suppliers] recheck", e);
    return { text: "Αυτό το βήμα δεν ολοκληρώθηκε. Δοκίμασε ξανά σε λίγο.", left: 0 };
  }
}

const ID = /^[a-z0-9]{10,40}$/i;
const fileRef = (r: FileRef): FileRef => ({ name: String(r?.name ?? "").slice(0, 300), jobId: typeof r?.jobId === "string" && ID.test(r.jobId) ? r.jobId : null, draftId: typeof r?.draftId === "string" && ID.test(r.draftId) ? r.draftId : null });
const ints = (x: unknown) => (Array.isArray(x) ? x.map(Number).filter((i) => Number.isInteger(i) && i >= 0).slice(0, 5000) : []);

/** Το παράθυρο ενός αρχείου εισαγωγής στη σελίδα «Προμηθευτές»: ιστορικό, τι δίνει για κάθε είδος, τι το σταματά. Μόνο ανάγνωση. */
export async function fileDetail(ref: FileRef): Promise<FileDetail> {
  await requirePermission("suppliers.read");
  return loadFileDetail(fileRef(ref));
}

/** Η προεπισκόπηση της πηγής: το αρχείο ή το feed όπως μας ήρθε, χωρίς τίποτα δικό μας πάνω του. Μόνο ανάγνωση. */
export async function fileRaw(ref: FileRef & { feedId?: string | null }): Promise<RawResult> {
  await requirePermission("suppliers.read");
  return loadFileRaw({ ...fileRef(ref), feedId: feedOf(ref) });
}
const feedOf = (ref: { feedId?: string | null }) => (typeof ref?.feedId === "string" && ID.test(ref.feedId) ? ref.feedId : null);

/**
 * Δοκιμή των φωτογραφιών που δίνει ο προμηθευτής: ανοίγουν ή δείχνουν σε διεύθυνση που έχει πεθάνει; Μόνο το δείγμα
 * που έβγαλε η προεπισκόπηση, μόνο δημόσιες διευθύνσεις, και χωρίς να κατεβαίνει η εικόνα.
 */
export async function fileLinks(urls: string[]): Promise<LinkCheck> {
  await requirePermission("suppliers.read");
  return checkLinks((Array.isArray(urls) ? urls : []).filter((u) => typeof u === "string").slice(0, LINKS_SAMPLE));
}

/** Το φύλλο των εκκρεμοτήτων για κατέβασμα: base64, γιατί τα server actions δεν γυρίζουν αρχείο. */
export async function gapsFile(ref: FileRef & { feedId?: string | null }, bad: LinkBad[] = []): Promise<{ b64: string; name: string; rows: number; fields: number } | { note: string }> {
  await requirePermission("suppliers.read");
  const r = await gapsExcel({ ...fileRef(ref), feedId: feedOf(ref) }, bad.slice(0, LINKS_SAMPLE));
  return "note" in r ? r : { b64: Buffer.from(r.bytes).toString("base64"), name: r.name, rows: r.rows, fields: r.fields };
}

/**
 * Το ίδιο φύλλο, συνημμένο στο μήνυμα του αιτήματος: ο προμηθευτής το γεμίζει και μας το ξαναστέλνει. Φεύγει από το
 * ίδιο σημείο με κάθε άλλο email προμηθευτή, άρα σέβεται τον διακόπτη αποστολής — κλειστός σημαίνει email δοκιμών.
 */
export async function gapsSend(requestId: string, ref: FileRef & { feedId?: string | null }, text: string, bad: LinkBad[] = []): Promise<Result> {
  await requirePermission("suppliers.write");
  const body = String(text ?? "").trim();
  if (!body) return { ok: false, error: "Γράψε τι ζητάς, πριν φύγει." };
  const r = await gapsExcel({ ...fileRef(ref), feedId: feedOf(ref) }, bad.slice(0, LINKS_SAMPLE));
  if ("note" in r) return { ok: false, error: r.note };
  return run(requestId, (a) => writeToSupplier(requestId, body, null, a, { filename: r.name, content: r.bytes, type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
}

/**
 * «Αγνόησέ το»: βγάζει τις γραμμές που διάλεξε ο χρήστης από μια προεπισκόπηση που δεν έχει εκτελεστεί, ή σημειώνει ως
 * «Αγνόηση» τις στήλες που περίμεναν απάντηση σε μια μισή δουλειά. Δεν εκτελεί εισαγωγή και δεν γράφει στο SoftOne.
 */
export async function fileIgnore(ref: FileRef, pick: { rows?: number[]; cols?: number[] }): Promise<{ detail: FileDetail; n: number; error?: string }> {
  const u = await requirePermission("catalog.products.write"), f = fileRef(ref), rows = ints(pick?.rows), cols = ints(pick?.cols);
  const replan = async () => { const r = await replanJob(f.jobId!); return "error" in r ? { error: r.error } : {}; };
  const r: { n: number; error?: string } = f.draftId && cols.length ? await ignoreCols(f.draftId, cols, u.id) : f.jobId && rows.length ? await ignoreRows(f.jobId, rows, u.id, replan) : { n: 0 };
  if (r.n) await audit(u.id, "suppliers.file-ignore", f.draftId ? "ImportDraft" : "ImportJob", (f.draftId ?? f.jobId)!, undefined, { by: u.name, file: f.name, n: r.n });
  revalidatePath("/admin/promithies/promitheutes");
  return { detail: await loadFileDetail(f), ...r };
}

/** «Επανάφερέ τες»: ξαναβάζει στην προεπισκόπηση όσες γραμμές αγνοήθηκαν από εδώ. */
export async function fileRestore(ref: FileRef): Promise<{ detail: FileDetail; n: number; error?: string }> {
  const u = await requirePermission("catalog.products.write"), f = fileRef(ref);
  const r = f.jobId ? await restoreRows(f.jobId, async () => { const x = await replanJob(f.jobId!); return "error" in x ? { error: x.error } : {}; }) : { n: 0 };
  if (r.n) await audit(u.id, "suppliers.file-restore", "ImportJob", f.jobId!, undefined, { by: u.name, file: f.name, n: r.n });
  revalidatePath("/admin/promithies/promitheutes");
  return { detail: await loadFileDetail(f), ...r };
}

/**
 * «Δώσ’ το σε προμηθευτή»: ένα αρχείο εισαγωγής που το σύστημα δεν μπόρεσε να δέσει μόνο του, το δένει ο χρήστης.
 * shortcut: η σύνδεση ζει ως εγγραφή AuditLog (όπως τα αποτελέσματα του «Έλεγξε ξανά»), χωρίς νέο πίνακα· αν χρειαστεί
 * αναίρεση ή λίστα συνδέσεων, θέλει δικό της πίνακα. Νέα σύνδεση στο ίδιο αρχείο υπερισχύει της προηγούμενης.
 */
export async function fileLink(name: string, supplierId: string): Promise<{ ok: true; supplier: string } | { ok: false; error: string }> {
  const u = await requirePermission("suppliers.write");
  const file = String(name ?? "").slice(0, 300).trim(), sid = String(supplierId ?? "");
  const s = sid ? await db.supplier.findUnique({ where: { id: sid }, select: { name: true } }) : null;
  if (!file || !s) return { ok: false, error: "Διάλεξε προμηθευτή από τη λίστα." };
  await db.auditLog.create({ data: { staffId: u.id, action: "suppliers.file-link", entity: "Supplier", entityId: sid, after: { file, by: u.name ?? "Euronics" } } });
  revalidatePath("/admin/promithies", "layout");
  return { ok: true, supplier: s.name };
}

/**
 * «Διάγραψε το αρχείο»: σβήνει τις προσπάθειες εισαγωγής ενός αρχείου — το πρόχειρο του οδηγού (μαζί με το ίδιο το
 * αρχείο) και τις προεπισκοπήσεις που δεν εκτελέστηκαν ποτέ. Δεν αγγίζει προϊόντα ούτε το SoftOne: αν από το αρχείο
 * έχει γραφτεί έστω μία αλλαγή, δεν σβήνεται, για να μείνει το ιστορικό και η αναίρεσή της.
 */
export async function fileDelete(name: string): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const u = await requirePermission("catalog.products.write");
  const file = String(name ?? "").slice(0, 300).trim();
  if (!file || file.startsWith(XML_JOB_PREFIX)) return { ok: false, error: "Αυτό δεν είναι αρχείο που σβήνεται από εδώ." };
  const [jobs, drafts] = await Promise.all([
    db.importJob.findMany({ where: { fileName: file }, select: { id: true, status: true } }),
    db.importDraft.findMany({ where: { fileName: file }, select: { id: true } }),
  ]);
  const wrote = await db.importWrite.count({ where: { OR: [{ jobId: { in: jobs.map((j) => j.id) } }, { fileName: file }] } });
  if (wrote) return { ok: false, error: `Από αυτό το αρχείο έχ${wrote === 1 ? "ει ήδη γραφτεί 1 αλλαγή" : `ουν ήδη γραφτεί ${wrote.toLocaleString("el-GR")} αλλαγές`} σε είδη: δεν σβήνεται, για να μείνει το ιστορικό τους.` };
  if (jobs.some((j) => j.status === "applied" || j.status === "partial")) return { ok: false, error: "Το αρχείο έχει ήδη εκτελεστεί: δεν σβήνεται, για να μείνει το ιστορικό του." };
  if (!jobs.length && !drafts.length) return { ok: false, error: "Το αρχείο δεν υπάρχει πια." };
  const held = drafts.length ? await db.supplierFile.count({ where: { draftId: { in: drafts.map((d) => d.id) } } }) : 0;
  if (held) return { ok: false, error: "Το αρχείο ήρθε με αίτημα προμηθευτή: σβήνεται από την καρτέλα του αιτήματος." };
  await db.$transaction([
    db.importJob.deleteMany({ where: { id: { in: jobs.map((j) => j.id) } } }),
    db.importDraft.deleteMany({ where: { id: { in: drafts.map((d) => d.id) } } }),
  ]);
  await audit(u.id, "suppliers.file-delete", "ImportDraft", null, { file, jobs: jobs.length, drafts: drafts.length }, { by: u.name ?? "Euronics" });
  revalidatePath("/admin/promithies", "layout");
  return { ok: true, text: `Το «${file}» σβήστηκε. Δεν άλλαξε κανένα προϊόν.` };
}

/**
 * Οι καρτέλες της γραμμής του προμηθευτή. Φορτώνουν μόνο όταν τις ανοίξεις: η λίστα έχει 65 προμηθευτές
 * και ο κατάλογος του καθενός είναι δικό του ερώτημα.
 */
export async function tabProducts(supplierId: string) {
  await requirePermission("suppliers.read");
  const s = await db.supplier.findUnique({ where: { id: String(supplierId) }, select: { s1Trdr: true } });
  return s ? supplierItems(s.s1Trdr, 300) : { lines: [], total: 0 };
}

/**
 * Οι βοήθειες πάνω σε ένα προϊόν, ίδιες με της καρτέλας προϊόντος — τις καλούμε, δεν τις ξαναγράφουμε.
 * Καμία δεν αλλάζει μόνη της τον κατάλογο: φωτογραφίες και χαρακτηριστικά μπαίνουν ως προτάσεις προς έγκριση,
 * η περιγραφή επιστρέφεται για να την περάσει άνθρωπος από την καρτέλα. Το δικαίωμα το ελέγχει η καθεμία.
 */
export async function findPhotos(productId: string): Promise<{ ok: boolean; text: string }> {
  const r = await photoCandidatesAction(String(productId), true);
  const found = r.steps.reduce((n, s) => n + s.images, 0), where = r.steps.filter((s) => s.images > 0).map((s) => s.sourceName ?? s.source).join(", ");
  return r.candidates.length
    ? { ok: true, text: `${r.candidates.length} υποψήφιες φωτογραφίες${where ? ` (${where})` : ""}. Τις διαλέγεις στην καρτέλα του προϊόντος.` }
    : { ok: false, text: `Καμία νέα φωτογραφία στις πηγές μας.${found ? "" : " Οι πηγές δεν γύρισαν εικόνα."}` };
}
export async function findSpecs(productId: string): Promise<{ ok: boolean; text: string }> {
  const r = await enrichNowAction(String(productId));
  if (!r) return { ok: false, text: "Δεν βρέθηκε το προϊόν." };
  const specs = r.run.steps.reduce((n, s) => n + s.specs, 0), where = r.run.steps.filter((s) => s.specs > 0).map((s) => s.sourceName ?? s.source).join(", ");
  return r.run.suggestions > 0 || specs > 0
    ? { ok: true, text: `${r.run.suggestions || specs} προτάσεις χαρακτηριστικών${where ? ` από ${where}` : ""}. Τις εγκρίνεις στην καρτέλα του προϊόντος.` }
    : { ok: false, text: "Οι πηγές μας δεν έδωσαν χαρακτηριστικά για αυτό το προϊόν." };
}
export async function similarTo(productId: string): Promise<{ ok: boolean; text: string }> {
  await requirePermission("catalog.products.read");
  const r = await likeThis(String(productId));
  return r.ok
    ? { ok: true, text: (r.missing.length ? `Τα όμοια έχουν και: ${r.missing.join(" · ")}.\n` : "Δεν τους λείπει κάτι σε σχέση με τα όμοια.\n") + `Όμοια: ${r.near.join(" · ")}` }
    : { ok: false, text: r.text };
}

/** Οι φωτογραφίες ενός προϊόντος για το παράθυρο «Διόρθωσέ το εδώ» (ίδιο component με την καρτέλα προϊόντος). */
export async function productShots(productId: string) {
  await requirePermission("catalog.products.read");
  const { listProductImages } = await import("@/lib/catalog/product-images");
  return listProductImages(String(productId));
}

/** Ποια προτεινόμενα χαρακτηριστικά χωράνε στην ομάδα του είδους στο SoftOne και ποια μένουν μόνο στο site. */
export async function specFitAction(productId: string, keys: string[]) {
  await requirePermission("catalog.products.read");
  const { specFit } = await import("@/lib/suppliers/spec-fit");
  return specFit(String(productId), keys.slice(0, 120));
}
