import "server-only";
import { db } from "@/lib/db";
import type { UpdatedMail } from "@/lib/email/supplier";
import { renderTemplate } from "@/lib/email/templates";
import { audit } from "@/lib/rbac/audit";
import { CAN_UPLOAD, products } from "./core";
import { sendSupplierMail } from "./mail";
import { photoCounts } from "./photos";
import { dueDate, fail, full, goodDay, longDay, toContacts, type Actor, type Result } from "./requests";
import { sentProducts } from "./trials";

/** Το κλείσιμο του κύκλου: «τα προϊόντα σας ενημερώθηκαν». Τον αριθμό τον επιβεβαιώνει άνθρωπος, εμείς τον προτείνουμε. */
export interface FinishInput { count: number; /** το αίτημα μένει ανοιχτό για όσα λείπουν, μέχρι αυτή την ημέρα */ keepUntil: string | null }
const MAX = 10_000;

export async function finishFacts(id: string) {
  const [sent, counts, used] = await Promise.all([sentProducts(id), photoCounts(id), db.supplierPhoto.findMany({ where: { requestId: id, status: "used", itemId: { not: null } }, distinct: ["itemId"], orderBy: { decidedAt: "desc" }, select: { itemId: true } })]);
  const withPhotos = used.map((p) => p.itemId!), ids = [...new Set([...withPhotos, ...sent.ids])];
  // πρώτα όσα πήραν φωτογραφίες: αυτά έχουν κάτι να δει ο προμηθευτής
  const live = new Map((await db.product.findMany({ where: { erpCode: { in: ids }, active: true }, select: { erpCode: true, slug: true, title: true, price: true, brand: { select: { name: true } }, media: { where: { kind: "image", hidden: false }, orderBy: [{ sortNo: "asc" }, { id: "asc" }], take: 1, select: { url: true, thumbUrl: true, emailUrl: true } } } })).map((p) => [p.erpCode, p]));
  const shown = ids.flatMap((x) => live.get(x) ?? []), pics = shown.filter((p) => p.price && p.media.length).slice(0, 2);
  const what = [sent.kinds.includes("prices") ? "τιμές" : "", withPhotos.length ? "φωτογραφίες" : "", sent.kinds.includes("content") ? "περιγραφές" : ""].filter(Boolean);
  return {
    count: shown.length, left: sent.left, /** φωτογραφίες που δεν έχουμε αποφασίσει */ waiting: counts.sent,
    what: what.length > 1 ? `${what.slice(0, -1).join(", ")} και ${what.at(-1)}` : what[0] ?? (sent.kinds.includes("new") ? "" : "τιμές"),
    items: pics.map((p) => ({ title: p.title, brand: p.brand?.name ?? "", image: p.media[0].emailUrl ?? p.media[0].thumbUrl ?? p.media[0].url, price: Number(p.price), href: `/proion/${p.slug}` })),
  };
}

const check = (x: FinishInput, left: number) => (!Number.isInteger(x.count) || x.count < 1 || x.count > MAX ? "Γράψε πόσα προϊόντα ενημερώθηκαν." : x.keepUntil && !goodDay(x.keepUntil) ? "Η νέα προθεσμία πρέπει να είναι από αύριο και μετά." : x.keepUntil && !left ? "Δεν μένουν προϊόντα για να το αφήσεις ανοιχτό." : null);
type Facts = Awaited<ReturnType<typeof finishFacts>>;
const mailOf = (r: { number: string; supplier: { name: string } }, f: Facts, x: FinishInput, sender: string, contact: string | null, url: string): Omit<UpdatedMail, "test"> => ({ supplier: r.supplier.name, contact, number: r.number, count: x.count, what: f.what, items: f.items, left: x.keepUntil ? { count: f.left, due: longDay(dueDate(x.keepUntil)) } : null, sender, url });

/** Το email όπως θα το δει. Δεν στέλνει και δεν γράφει τίποτα. */
export async function previewFinish(id: string, x: FinishInput, actor: Actor): Promise<{ subject: string; html: string } | { error: string }> {
  const r = await db.supplierRequest.findUnique({ where: { id }, include: full }), f = await finishFacts(id), bad = check(x, f.left);
  if (!r || bad) return { error: bad ?? "Το αίτημα δεν βρέθηκε." };
  const m = await renderTemplate("supplier-updated", mailOf(r, f, x, actor.name, r.supplier.contacts.find((c) => c.active)?.name ?? null, "#"));
  return { subject: m.subject, html: m.html };
}

/** Πρώτα αλλάζει η κατάσταση (διπλό πάτημα = ένα email)· αν δεν φύγει κανένα email, το αίτημα γυρνά όπως ήταν. */
export async function finishRequest(id: string, x: FinishInput, actor: Actor): Promise<Result> {
  const [r, f] = await Promise.all([db.supplierRequest.findUnique({ where: { id }, include: full }), finishFacts(id)]);
  if (!r || ![...CAN_UPLOAD, "submitted"].includes(r.status)) return fail("Το αίτημα έχει ήδη κλείσει.");
  const bad = check(x, f.left);
  if (bad) return fail(bad);
  const now = new Date(), was = { status: r.status, askedAt: r.askedAt, dueAt: r.dueAt, autoReminders: r.autoReminders, lastReminderAt: r.lastReminderAt, closedAt: r.closedAt };
  const to = x.keepUntil ? { status: "needs-fix", askedAt: now, dueAt: dueDate(x.keepUntil), autoReminders: 0, lastReminderAt: null, closedAt: null } : { status: "done", closedAt: now };
  if (!(await db.supplierRequest.updateMany({ where: { id, status: r.status, askedAt: r.askedAt }, data: to })).count) return fail("Μόλις άλλαξε το αίτημα. Ανανέωσε τη σελίδα.");
  const undo = () => db.supplierRequest.updateMany({ where: { id, status: to.status }, data: was });
  try {
    const out = await toContacts(r, (c, url) => sendSupplierMail(c.email, "supplier-updated", mailOf(r, f, x, actor.name, c.name, url), id));
    if (!out.ok) { await undo(); return out; }
    // όσα προϊόντα έχουν ήδη σταλεί μένουν σταλμένα: ζητάμε μόνο τα υπόλοιπα
    if (x.keepUntil) await db.supplierTest.updateMany({ where: { requestId: id, sentAt: { not: null } }, data: { sentAt: now } });
    if (x.keepUntil) await db.supplierMessage.create({ data: { requestId: id, fromSupplier: false, authorName: actor.name, createdAt: now, text: `Ενημερώσαμε ${products(x.count)}. ${f.left === 1 ? "Μένει 1 προϊόν που δεν είναι έτοιμο" : `Μένουν ${products(f.left)} που δεν είναι έτοιμα`}. Ανοίξτε τον έλεγχο του αρχείου σας από κάτω και δείτε τι λείπει.` } });
    await audit(actor.id, "suppliers.updated", "SupplierRequest", id, undefined, { by: actor.name, products: x.count, ...(x.keepUntil ? { left: f.left, due: x.keepUntil } : {}) });
    return out;
  } catch (e) { await undo(); throw e; }
}
