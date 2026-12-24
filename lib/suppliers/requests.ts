import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/rbac/audit";
import { OPEN, CAN_UPLOAD, dayOf, fixText, KINDS, needsFor, nextNumber, recipientsFor, reminderDue, type Need, type NeedKind, type ReminderState } from "./core";
import { supplierExcel } from "./excel";
import type { MailAttachment } from "@/lib/email/send";
import { supplierGaps } from "./gaps";
import { mailMode, sendSupplierMail } from "./mail";
import { linkToken } from "./token";
import { supplierUrl } from "./url";

/** Κινήσεις του προσωπικού πάνω στα αιτήματα προμηθευτών. Κάθε μία γράφεται στο AuditLog, από όπου βγαίνει το ιστορικό. */
export interface Actor { id: string; name: string }
export type Result = { ok: true; warning?: string } | { ok: false; error: string };
const ENTITY = "SupplierRequest";
export const fail = (error: string): Result => ({ ok: false, error });

export const dueDate = (day: string) => new Date(`${day}T12:00:00Z`);
export const longDay = (d: Date) => d.toLocaleDateString("el-GR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Athens" });
export const goodDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(dueDate(day).getTime()) && day > dayOf(new Date());

export function stateOf(r: { status: string; remindersOn: boolean; dueAt: Date; askedAt: Date | null; autoReminders: number; lastReminderAt: Date | null; lastFileAt: Date | null }): ReminderState {
  return {
    status: r.status, remindersOn: r.remindersOn, dueDay: dayOf(r.dueAt), askedDay: r.askedAt && dayOf(r.askedAt), autoReminders: r.autoReminders,
    lastReminderDay: r.lastReminderAt && dayOf(r.lastReminderAt), uploadedSinceAsk: !!r.lastFileAt && (!r.askedAt || r.lastFileAt > r.askedAt),
  };
}

export const full = { supplier: { include: { contacts: true } } } as const;
type Full = Prisma.SupplierRequestGetPayload<{ include: typeof full }>;
const needsOf = (r: { needs: Prisma.JsonValue }) => r.needs as unknown as Need[];
export const ownerName = async (r: { ownerId: string | null }) => (r.ownerId ? (await db.staff.findUnique({ where: { id: r.ownerId }, select: { name: true } }))?.name : null) ?? "Τμήμα προϊόντων";

/** Στέλνει το ίδιο email σε όσους αφορά. Επιτυχία = έφυγε τουλάχιστον ένα. */
export async function toContacts(r: Full, send: (c: { name: string | null; email: string }, url: string) => Promise<{ ok: true } | { ok: false; error: string }>): Promise<Result> {
  const to = recipientsFor(r.supplier.contacts, needsOf(r).map((n) => n.kind));
  if (!to.length) return fail("Ο προμηθευτής δεν έχει ενεργή επαφή με email. Πρόσθεσέ την και ξαναστείλε.");
  const out = await Promise.all(to.map(async (c) => ({ c, r: await send(c, supplierUrl(`/eisodos?k=${await linkToken(c.id, r.id)}`)) })));
  const bad = out.filter((x) => !x.r.ok);
  if (bad.length === out.length) return bad[0].r;
  return { ok: true, ...(bad.length ? { warning: `Δεν έφυγε προς ${bad.map((x) => x.c.email).join(", ")}.` } : {}) };
}

export interface CreateInput { batchId: string; supplierIds: string[]; kinds: string[]; dueDay: string; message: string; remindersOn: boolean }
export interface CreateOutcome { supplier: string; id?: string; error?: string }

/** Ένα αίτημα ανά προμηθευτή, με τους δικούς του αριθμούς. Ξανατρέχει άφοβα: το ίδιο batchId δεν στέλνει δεύτερη φορά. */
export async function createRequests(input: CreateInput, actor: Actor): Promise<{ ok: false; error: string } | { ok: true; results: CreateOutcome[] }> {
  const kinds = KINDS.filter((k): k is NeedKind => input.kinds.includes(k));
  const ids = [...new Set(input.supplierIds)];
  if (!kinds.length) return { ok: false, error: "Διάλεξε τι ζητάμε." };
  if (!ids.length || ids.length > 100) return { ok: false, error: ids.length ? "Έως 100 προμηθευτές τη φορά." : "Διάλεξε έναν τουλάχιστον προμηθευτή." };
  if (!goodDay(input.dueDay)) return { ok: false, error: "Η προθεσμία πρέπει να είναι από αύριο και μετά." };
  if (!/^[\w-]{8,64}$/.test(input.batchId)) return { ok: false, error: "Ανανέωσε τη σελίδα και δοκίμασε ξανά." };
  const mode = await mailMode();
  if (!mode.live && !mode.testEmail) return { ok: false, error: "Δεν έχει οριστεί email για δοκιμές. Συμπλήρωσέ το στις «Ρυθμίσεις αποστολής»." };

  const [suppliers, gaps] = await Promise.all([db.supplier.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, s1Trdr: true, contacts: { where: { active: true }, select: { id: true } }, requests: { where: { status: { in: OPEN }, batchId: { not: input.batchId } }, take: 1, select: { number: true } } } }), supplierGaps()]);
  const results: CreateOutcome[] = [], made: { id: string; i: number }[] = [];
  for (const s of suppliers) {
    const needs = needsFor(kinds, gaps.get(s.s1Trdr) ?? null);
    const i = results.push({ supplier: s.name }) - 1;
    if (!s.contacts.length) results[i].error = "Λείπει email";
    else if (s.requests.length) results[i].error = `Έχει ήδη ανοιχτό αίτημα (${s.requests[0].number})`;
    else if (!needs.length) results[i].error = "Δεν του λείπει κάτι από όσα ζητάμε";
    else {
      const row = await insertNumbered({ supplierId: s.id, batchId: input.batchId, needs: needs as unknown as Prisma.InputJsonValue, message: input.message.trim().slice(0, 2000) || null, dueAt: dueDate(input.dueDay), remindersOn: input.remindersOn, ownerId: actor.id });
      if (!row) results[i].error = "Έχει ήδη σταλεί";
      else { results[i].id = row.id; made.push({ id: row.id, i }); }
    }
  }
  for (let k = 0; k < made.length; k += 4) {
    await Promise.all(made.slice(k, k + 4).map(async (m) => { const r = await sendInvite(m.id, actor); if (!r.ok) results[m.i].error = r.error; }));
  }
  return { ok: true, results };
}

async function insertNumbered(data: Omit<Prisma.SupplierRequestUncheckedCreateInput, "number">) {
  const year = Number(dayOf(new Date()).slice(0, 4));
  for (let i = 0; ; i++) {
    const last = await db.supplierRequest.findMany({ where: { number: { startsWith: `ΑΠ-${year}-` } }, orderBy: { createdAt: "desc" }, take: 120, select: { number: true } });
    try {
      return await db.supplierRequest.create({ data: { ...data, number: nextNumber(last.map((x) => x.number), year) } });
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError) || e.code !== "P2002") throw e;
      if (await db.supplierRequest.findUnique({ where: { supplierId_batchId: { supplierId: data.supplierId, batchId: data.batchId } }, select: { id: true } })) return null;
      if (i >= 5) throw e;
    }
  }
}

/** Η πρόσκληση. Πρώτα «κλειδώνει» το πρόχειρο (διπλό πάτημα = μία αποστολή)· αν δεν φύγει, ξαναγίνεται πρόχειρο. */
export async function sendInvite(id: string, actor: Actor): Promise<Result> {
  const now = new Date();
  const took = await db.supplierRequest.updateMany({ where: { id, status: "draft" }, data: { status: "sent", sentAt: now, askedAt: now, autoReminders: 0, lastReminderAt: null } });
  if (!took.count) return fail("Το αίτημα έχει ήδη σταλεί.");
  const undo = () => db.supplierRequest.updateMany({ where: { id, status: "sent" }, data: { status: "draft", sentAt: null, askedAt: null } });
  try {
    const r = await db.supplierRequest.findUniqueOrThrow({ where: { id }, include: full });
    const [sender, gaps] = await Promise.all([ownerName(r), supplierGaps(r.supplier.s1Trdr)]);
    const g = gaps.get(r.supplier.s1Trdr);
    // το Excel του προμηθευτή φεύγει συνημμένο: δεν χρειάζεται να μπει στη σελίδα για να δει τι λείπει (δικές μας τιμές δεν έχει μέσα)
    const kinds = needsOf(r).map((n) => n.kind).filter((k) => k !== "new");
    const file = kinds.length ? await supplierExcel(r.supplier.s1Trdr, kinds).then((content) => ({ filename: `Euronics ${r.number}.xlsx`, content, type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), (e) => { console.error("[suppliers] excel", e); return null; }) : null;
    const out = await toContacts(r, (c, url) => sendSupplierMail(c.email, "supplier-request", { supplier: r.supplier.name, contact: c.name, number: r.number, due: longDay(r.dueAt), needs: needsOf(r), products: g?.products ?? 0, missing: g?.any ?? 0, attachment: file?.filename ?? null, brands: g?.brands ?? [], message: r.message, sender, url }, r.id, file ? [file] : undefined));
    if (!out.ok) await undo();
    await audit(actor.id, out.ok ? "suppliers.sent" : "suppliers.send-failed", ENTITY, id, undefined, { by: actor.name, ...(out.ok ? {} : { error: out.error }) });
    return out;
  } catch (e) { await undo(); throw e; }
}

/** Υπενθύμιση με το χέρι (`text` προαιρετικό) ή από την εργασία (`auto` = πόσα ραντεβού μετράμε ως περασμένα). */
export async function remind(id: string, opts: { text?: string; auto?: number }, actor: Actor | null): Promise<Result> {
  const r = await db.supplierRequest.findUnique({ where: { id }, include: full });
  if (!r || !CAN_UPLOAD.includes(r.status)) return fail("Σε αυτό το αίτημα δεν περιμένουμε κάτι από τον προμηθευτή.");
  const now = new Date();
  if (r.lastReminderAt && now.getTime() - r.lastReminderAt.getTime() < 46 * 3600_000) return fail("Στείλαμε υπενθύμιση μέσα στις τελευταίες δύο ημέρες. Άφησέ τους λίγο χρόνο ή πάρε τηλέφωνο.");
  // δύο ταυτόχρονες υπενθυμίσεις: περνά μόνο όποια βρει την ίδια προηγούμενη ημερομηνία
  const took = await db.supplierRequest.updateMany({ where: { id, lastReminderAt: r.lastReminderAt }, data: { lastReminderAt: now, ...(opts.auto ? { autoReminders: opts.auto } : {}) } });
  if (!took.count) return fail("Μόλις στάλθηκε υπενθύμιση.");
  const undo = () => db.supplierRequest.updateMany({ where: { id, lastReminderAt: now }, data: { lastReminderAt: r.lastReminderAt, autoReminders: r.autoReminders } });
  try {
    const sender = await ownerName(r);
    const fix = r.status === "needs-fix" ? fixText(r.status, r.askedAt, await db.supplierMessage.findMany({ where: { requestId: id, fromSupplier: false }, orderBy: { createdAt: "asc" } })) : null;
    const asked = (r.askedAt ?? r.createdAt).toLocaleDateString("el-GR", { day: "numeric", month: "long", timeZone: "Europe/Athens" });
    const out = await toContacts(r, (c, url) => sendSupplierMail(c.email, "supplier-reminder", { supplier: r.supplier.name, contact: c.name, number: r.number, due: longDay(r.dueAt), late: dayOf(r.dueAt) < dayOf(now), asked, needs: needsOf(r), text: opts.text?.trim().slice(0, 2000) || null, fix, sender, url }, id));
    if (!out.ok) await undo();
    else await audit(actor?.id ?? null, opts.auto ? "suppliers.auto-reminder" : "suppliers.reminder", ENTITY, id, undefined, { by: actor?.name ?? "Αυτόματα", ...(opts.text?.trim() ? { text: opts.text.trim().slice(0, 300) } : {}) });
    return out;
  } catch (e) { await undo(); throw e; }
}

/** Μήνυμα στη συνομιλία, ή «ζήτα διόρθωση» όταν δίνεται νέα προθεσμία: η σειρά ξαναπερνά στον προμηθευτή. */
export async function writeToSupplier(id: string, text: string, fixDueDay: string | null, actor: Actor, file?: MailAttachment | null): Promise<Result> {
  const body = text.trim().slice(0, 4000);
  if (!body) return fail("Γράψε το μήνυμα.");
  if (fixDueDay && !goodDay(fixDueDay)) return fail("Η νέα προθεσμία πρέπει να είναι από αύριο και μετά.");
  const r = await db.supplierRequest.findUnique({ where: { id }, include: full });
  if (!r || r.status === "draft" || r.status === "cancelled") return fail("Το αίτημα δεν είναι ανοιχτό.");
  const now = new Date();
  if (fixDueDay) {
    const took = await db.supplierRequest.updateMany({ where: { id, status: { in: ["submitted", "done"] } }, data: { status: "needs-fix", askedAt: now, dueAt: dueDate(fixDueDay), autoReminders: 0, lastReminderAt: null, closedAt: null } });
    if (!took.count) return fail("Διόρθωση ζητάμε αφού υποβάλει αρχείο.");
  }
  await db.supplierMessage.create({ data: { requestId: id, fromSupplier: false, authorName: actor.name, text: body, createdAt: now } });
  if (fixDueDay) await audit(actor.id, "suppliers.fix", ENTITY, id, undefined, { by: actor.name, due: fixDueDay });
  const out = await toContacts(r, (c, url) => sendSupplierMail(c.email, "supplier-message", { supplier: r.supplier.name, contact: c.name, number: r.number, text: body, sender: actor.name, url, fix: fixDueDay ? { due: longDay(dueDate(fixDueDay)) } : null }, id, file ? [file] : undefined));
  // το μήνυμα υπάρχει ήδη στη σελίδα του προμηθευτή — λέμε μόνο ότι δεν ειδοποιήθηκε
  return out.ok ? out : { ok: true, warning: `Το μήνυμα γράφτηκε, αλλά δεν έφυγε email: ${out.error}` };
}

export async function closeRequest(id: string, to: "done" | "cancelled", actor: Actor): Promise<Result> {
  const from = to === "done" ? ["submitted", "needs-fix", "opened", "sent"] : ["draft", "sent", "opened", "needs-fix", "submitted"];
  const took = await db.supplierRequest.updateMany({ where: { id, status: { in: from } }, data: { status: to, closedAt: new Date() } });
  if (!took.count) return fail("Το αίτημα έχει ήδη κλείσει.");
  await audit(actor.id, `suppliers.${to}`, ENTITY, id, undefined, { by: actor.name });
  return { ok: true };
}

export async function changePlan(id: string, patch: { dueDay?: string; remindersOn?: boolean }, actor: Actor): Promise<Result> {
  if (patch.dueDay && !goodDay(patch.dueDay)) return fail("Η προθεσμία πρέπει να είναι από αύριο και μετά.");
  // νέα προθεσμία = νέα ραντεβού υπενθύμισης
  const data = { ...(patch.dueDay ? { dueAt: dueDate(patch.dueDay), autoReminders: 0 } : {}), ...(patch.remindersOn != null ? { remindersOn: patch.remindersOn } : {}) };
  const took = await db.supplierRequest.updateMany({ where: { id, status: { notIn: ["done", "cancelled"] } }, data });
  if (!took.count) return fail("Το αίτημα έχει κλείσει.");
  await audit(actor.id, "suppliers.plan", ENTITY, id, undefined, { by: actor.name, ...patch });
  return { ok: true };
}

/** Εσωτερική σημείωση (π.χ. τηλεφώνημα). Πάει μόνο στο ιστορικό, δεν υπάρχει τρόπος να τη δει ο προμηθευτής. */
export async function addNote(id: string, text: string, actor: Actor): Promise<Result> {
  if (!text.trim()) return fail("Γράψε τη σημείωση.");
  await audit(actor.id, "suppliers.note", ENTITY, id, undefined, { by: actor.name, text: text.trim().slice(0, 1000) });
  return { ok: true };
}

/** Εργασία 09:30. Τις μη εργάσιμες και ό,τι δεν είναι η ώρα του τα κόβει το `reminderDue`. */
export async function runSupplierReminders(now = new Date()): Promise<{ ok: boolean; message: string; idle?: boolean }> {
  if (!(await mailMode()).reminders) return { ok: true, message: "Κλειστές στις Ρυθμίσεις αποστολής", idle: true };
  const rows = await db.supplierRequest.findMany({ where: { status: { in: CAN_UPLOAD }, remindersOn: true }, orderBy: { dueAt: "asc" } });
  let sent = 0;
  const errors: string[] = [];
  for (const r of rows) {
    const auto = reminderDue(stateOf(r), dayOf(now));
    if (auto == null) continue;
    const out = await remind(r.id, { auto }, null).catch((e: Error) => fail(e.message));
    if (out.ok) sent++; else errors.push(`${r.number}: ${out.error}`);
  }
  return { ok: !errors.length, message: [`${sent} υπενθυμίσεις από ${rows.length} ανοιχτά`, ...errors.slice(0, 5)].join(" · "), idle: !sent && !errors.length };
}
