"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { renderTemplate } from "@/lib/email/templates";
import { audit } from "@/lib/rbac/audit";
import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { gapsCached } from "@/lib/suppliers/board";
import { EMAIL_RE, hasPrices, KINDS, needsFor, SENDS_LABEL, type NeedKind } from "@/lib/suppliers/core";
import { addNote, changePlan, closeRequest, createRequests, dueDate, longDay, remind, sendInvite, writeToSupplier, type CreateInput, type Result } from "@/lib/suppliers/requests";
import { syncSupplierLinks } from "@/lib/suppliers/softone";
import { finishFacts, finishRequest, previewFinish, type FinishInput } from "@/lib/suppliers/finish";
import { attachPhotos, movePhotos, rejectPhotos } from "@/lib/suppliers/photos";
import { PHOTO_NO } from "@/lib/suppliers/core";
import { openInHub, propose, withdraw } from "@/lib/suppliers/trials";
import { recheckFeeds, recheckFiles, recheckPhotos } from "@/lib/suppliers/recheck";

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
export async function previewInvite(input: { supplierId: string; kinds: string[]; dueDay: string; message: string }): Promise<{ subject: string; html: string; needs: number } | null> {
  const a = await actor();
  const s = await db.supplier.findUnique({ where: { id: input.supplierId }, select: { name: true, s1Trdr: true, contacts: { where: { active: true }, take: 1, select: { name: true } } } });
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(input.dueDay)) return null;
  const g = (await gapsCached()).get(s.s1Trdr) ?? null;
  const needs = needsFor(KINDS.filter((k): k is NeedKind => input.kinds.includes(k)), g);
  const m = await renderTemplate("supplier-request", { supplier: s.name, contact: s.contacts[0]?.name ?? null, number: "ΑΠ-…", due: longDay(dueDate(input.dueDay)), needs, products: g?.products ?? 0, brands: g?.brands ?? [], message: input.message.trim() || null, sender: a.name, url: "#" });
  return { subject: m.subject, html: m.html, needs: needs.length };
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
export async function recheck(supplierId: string, step: "feed" | "files" | "links" | "photos"): Promise<{ text: string; left: number }> {
  const u = await requirePermission("suppliers.write"), id = String(supplierId);
  try {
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
