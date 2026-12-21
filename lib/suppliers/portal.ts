import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/rbac/audit";
import { CAN_UPLOAD, EMAIL_RE, SENDS_LABEL, type Need } from "./core";
import { storeFile, type NewFile } from "./files";
import { sendSupplierMail } from "./mail";
import type { SupplierUser } from "./session";
import { adminUrl } from "./url";

/**
 * Ό,τι κάνει ο προμηθευτής στη σελίδα του. ΚΑΘΕ ερώτημα περνά από το `scope`: το id του αιτήματος έρχεται από τον
 * browser, άρα δεν αρκεί ποτέ μόνο του. Ξένο αίτημα = «δεν βρέθηκε», ίδιο με ανύπαρκτο.
 */
export type Who = Pick<SupplierUser, "name" | "email" | "supplierIds">;
export type Out = { ok: true } | { ok: false; error: string };
export const GONE: Out & { ok: false } = { ok: false, error: "Το αίτημα δεν βρέθηκε." };
export const CLOSED: Out & { ok: false } = { ok: false, error: "Το αίτημα δεν δέχεται αλλαγές αυτή τη στιγμή. Γράψτε μας στα μηνύματα." };
/** Και μετά την υποβολή: συχνά στέλνουν τις τιμές σήμερα και τις φωτογραφίες την άλλη εβδομάδα. */
export const TAKES_FILES = [...CAN_UPLOAD, "submitted"];
export const scope = (u: Who, id?: string): Prisma.SupplierRequestWhereInput => ({ ...(id ? { id } : {}), supplierId: { in: u.supplierIds }, status: { notIn: ["draft", "cancelled"] } });

export const portalRequests = (u: Who) => db.supplierRequest.findMany({ where: scope(u), orderBy: [{ closedAt: { sort: "desc", nulls: "first" } }, { dueAt: "asc" }], take: 30, select: { id: true, number: true, status: true, dueAt: true, needs: true, submittedAt: true, supplier: { select: { name: true } }, _count: { select: { files: true } } } });

export async function portalRequest(u: Who, id: string) {
  const r = await db.supplierRequest.findFirst({
    where: scope(u, id),
    select: { id: true, number: true, status: true, dueAt: true, needs: true, message: true, submittedAt: true, askedAt: true, ownerId: true, supplier: { select: { id: true, name: true, s1Trdr: true } }, files: { orderBy: { createdAt: "asc" }, select: { id: true, kind: true, name: true, size: true, url: true, byName: true, staffId: true, createdAt: true, rows: true } }, tests: { orderBy: { updatedAt: "desc" }, take: 12, select: { id: true, kind: true, name: true, sheet: true, total: true, ready: true, sentRows: true, updatedAt: true } }, messages: { orderBy: { createdAt: "asc" }, select: { id: true, fromSupplier: true, authorName: true, text: true, createdAt: true } } },
  });
  if (!r) return null;
  // «άνοιξε» = είδε τη σελίδα με κωδικό, όχι ότι άνοιξε το email
  if (r.status === "sent" && (await db.supplierRequest.updateMany({ where: { id, status: "sent" }, data: { status: "opened", openedAt: new Date() } })).count) await audit(null, "suppliers.opened", "SupplierRequest", id, undefined, { by: u.name });
  const [colleagues, owner] = await Promise.all([
    db.supplierContact.findMany({ where: { supplierId: r.supplier.id, OR: [{ active: true }, { source: "supplier" }] }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, email: true, sends: true, active: true } }),
    r.ownerId ? db.staff.findUnique({ where: { id: r.ownerId }, select: { name: true } }) : null,
  ]);
  return { ...r, needs: r.needs as unknown as Need[], canUpload: TAKES_FILES.includes(r.status), canRemove: CAN_UPLOAD.includes(r.status), fresh: freshFiles(r), colleagues, owner: owner?.name ?? null };
}

/** Όσα ανέβηκαν μετά την τελευταία υποβολή (ή το τελευταίο μας αίτημα) και δεν μας τα έχει στείλει ακόμη. */
const freshFiles = (r: { status: string; askedAt: Date | null; submittedAt: Date | null; files: { createdAt: Date }[] }) => {
  const since = r.status === "submitted" ? r.submittedAt : r.askedAt;
  return r.files.filter((f) => !since || f.createdAt > since).length;
};

async function tellOwner(id: string, title: string, text: string) {
  const r = await db.supplierRequest.findUnique({ where: { id }, select: { number: true, ownerId: true, supplier: { select: { name: true } } } });
  const owner = r?.ownerId ? await db.staff.findFirst({ where: { id: r.ownerId, active: true }, select: { email: true } }) : null;
  // αποτυχία εδώ δεν χαλά την κίνηση του προμηθευτή: φαίνεται ήδη στη λίστα «Περιμένουν εμάς»
  if (r && owner) await sendSupplierMail(owner.email, "supplier-activity", { supplier: r.supplier.name, number: r.number, title, text, url: adminUrl(`/${id}`) }, id).catch((e) => console.error("[suppliers]", e));
}

export async function addPortalFile(u: Who, f: Omit<NewFile, "byName" | "staffId">): Promise<Out> {
  const r = await db.supplierRequest.findFirst({ where: scope(u, f.requestId), select: { status: true } });
  if (!r) return GONE;
  if (!TAKES_FILES.includes(r.status)) return CLOSED;
  const out = await storeFile({ ...f, byName: u.name });
  if (out.ok) await audit(null, "suppliers.file", "SupplierRequest", f.requestId, undefined, { by: u.name, file: out.name });
  return out.ok ? { ok: true } : out;
}

/** Μετά από αφαίρεση: αν δεν έμεινε κάτι, ούτε αρχείο ούτε δοκιμή ούτε φωτογραφία, ξαναρχίζουν οι υπενθυμίσεις. */
export async function touchLast(requestId: string) {
  const latest = { where: { requestId }, orderBy: { createdAt: "desc" }, select: { createdAt: true } } as const;
  const last = [await db.supplierFile.findFirst(latest), await db.supplierTest.findFirst(latest), await db.supplierPhoto.findFirst(latest)].flatMap((x) => x?.createdAt ?? []).sort((a, b) => b.getTime() - a.getTime())[0];
  await db.supplierRequest.update({ where: { id: requestId }, data: { lastFileAt: last ?? null } });
}

export async function removePortalFile(u: Who, fileId: string): Promise<Out> {
  const f = await db.supplierFile.findFirst({ where: { id: fileId, staffId: null, request: { AND: [scope(u), { status: { in: CAN_UPLOAD } }] } }, select: { name: true, requestId: true } });
  if (!f) return GONE;
  await db.supplierFile.delete({ where: { id: fileId } });
  await touchLast(f.requestId);
  await audit(null, "suppliers.file-removed", "SupplierRequest", f.requestId, undefined, { by: u.name, file: f.name });
  return { ok: true };
}

/**
 * «Δεν βγαίνει πια»: ο προμηθευτής σημαδεύει μοντέλο που σταμάτησε. ΔΕΝ αγγίζει τον κατάλογο — το κλείσιμο ενός είδους
 * είναι δική μας απόφαση. Γράφεται ως εγγραφή ελέγχου στο αίτημα (χωρίς νέο πίνακα, όπως και η σύνδεση αρχείου με
 * προμηθευτή) και η νεότερη εγγραφή ανά κωδικό κερδίζει, ώστε να γίνεται και αναίρεση.
 */
export async function setGone(u: Who, requestId: string, code: string, gone: boolean): Promise<Out> {
  const r = await db.supplierRequest.findFirst({ where: scope(u, requestId), select: { status: true } });
  if (!r) return GONE;
  if (!TAKES_FILES.includes(r.status)) return CLOSED;
  const key = code.trim().slice(0, 40);
  if (!key) return { ok: false, error: "Άγνωστο προϊόν." };
  // φρένο για φόρμα που πατιέται σε βρόχο
  if ((await db.auditLog.count({ where: { action: "suppliers.gone", entityId: requestId } })) >= 500) return { ok: false, error: "Σημειώσατε πολλά προϊόντα μαζί. Γράψτε μας στα μηνύματα." };
  await audit(null, "suppliers.gone", "SupplierRequest", requestId, undefined, { code: key, gone, by: u.name });
  return { ok: true };
}

/** Οι κωδικοί που ο προμηθευτής έχει σημαδέψει ως «δεν βγαίνει πια» — η τελευταία του κίνηση ανά κωδικό. */
export async function goneCodes(requestId: string): Promise<string[]> {
  const rows = await db.auditLog.findMany({ where: { action: "suppliers.gone", entityId: requestId }, orderBy: { createdAt: "asc" }, select: { after: true } });
  const state = new Map<string, boolean>();
  for (const r of rows) { const a = r.after as { code?: string; gone?: boolean } | null; if (a?.code) state.set(a.code, a.gone !== false); }
  return [...state].filter(([, on]) => on).map(([code]) => code);
}

/** `title`: τι υπέβαλε, όταν δεν το λέει το «Υπέβαλε 1 αρχείο» (έλεγχος αρχείου, φωτογραφίες). */
export async function submitPortal(u: Who, id: string, note: string, title?: string): Promise<Out> {
  const text = note.trim().slice(0, 4000);
  const r = await db.supplierRequest.findFirst({ where: scope(u, id), select: { status: true, askedAt: true, submittedAt: true, files: { select: { createdAt: true } } } });
  if (!r) return GONE;
  const fresh = freshFiles(r);
  if (!fresh && !title && (!text || r.status === "submitted")) return { ok: false, error: "Ανεβάστε ένα αρχείο ή γράψτε μας τι ισχύει." };
  const took = await db.supplierRequest.updateMany({ where: { AND: [scope(u, id), { status: { in: TAKES_FILES }, submittedAt: r.submittedAt }] }, data: { status: "submitted", submittedAt: new Date() } });
  if (!took.count) return CLOSED;
  if (text) await db.supplierMessage.create({ data: { requestId: id, fromSupplier: true, authorName: u.name, text } });
  const what = fresh === 1 ? "1 αρχείο" : `${fresh} αρχεία`;
  await audit(null, "suppliers.submitted", "SupplierRequest", id, undefined, { by: u.name, files: fresh, title });
  await tellOwner(id, title ?? (fresh ? `Υπέβαλε ${what}` : "Απάντησε χωρίς αρχείο"), text);
  return { ok: true };
}

export async function messagePortal(u: Who, id: string, body: string): Promise<Out> {
  const text = body.trim().slice(0, 4000);
  if (!text) return { ok: false, error: "Γράψτε το μήνυμά σας." };
  if (!(await db.supplierRequest.findFirst({ where: scope(u, id), select: { id: true } }))) return GONE;
  // φρένο για φόρμα που στέλνεται σε βρόχο: κάθε μήνυμα είναι και ένα email προς τον υπεύθυνο
  if ((await db.supplierMessage.count({ where: { requestId: id, fromSupplier: true, createdAt: { gte: new Date(Date.now() - 3600_000) } } })) >= 20) return { ok: false, error: "Λάβαμε πολλά μηνύματα μαζί. Δοκιμάστε ξανά σε λίγο." };
  await db.supplierMessage.create({ data: { requestId: id, fromSupplier: true, authorName: u.name, text } });
  await tellOwner(id, "Έγραψε μήνυμα", text);
  return { ok: true };
}

/** Ο προμηθευτής δείχνει τον σωστό άνθρωπο. Η επαφή μένει κλειστή μέχρι να την εγκρίνει κάποιος από εμάς. */
export async function suggestColleague(u: Who, id: string, c: { name: string; email: string; sends: string }): Promise<Out> {
  const r = await db.supplierRequest.findFirst({ where: scope(u, id), select: { supplierId: true } });
  if (!r) return GONE;
  const email = c.email.trim().toLowerCase(), name = c.name.trim().slice(0, 120);
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Το email δεν είναι σωστό." };
  if (!SENDS_LABEL[c.sends]) return { ok: false, error: "Διαλέξτε τι στέλνει." };
  if ((await db.supplierContact.count({ where: { supplierId: r.supplierId, source: "supplier", active: false } })) >= 10) return { ok: false, error: "Έχουμε ήδη αρκετές προτάσεις σας σε αναμονή. Γράψτε μας στα μηνύματα." };
  const made = await db.supplierContact.createMany({ data: [{ supplierId: r.supplierId, email, name: name || null, sends: c.sends, source: "supplier", active: false }], skipDuplicates: true });
  if (!made.count) return { ok: false, error: "Αυτό το email το έχουμε ήδη." };
  await audit(null, "suppliers.contact-suggested", "SupplierRequest", id, undefined, { by: u.name, contact: name || email });
  await tellOwner(id, "Πρότεινε νέα επαφή", `${name || email} (${SENDS_LABEL[c.sends]}). Μπαίνει αφού την εγκρίνεις.`);
  return { ok: true };
}
