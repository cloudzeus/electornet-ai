import "server-only";
import { db } from "@/lib/db";
import { swr } from "@/lib/cache/swr";
import { dayOf, needsCall, nextReminder, turnOf, type Need } from "./core";
import { supplierGaps } from "./gaps";
import { stateOf } from "./requests";
import { stuckRequests } from "./trials";

/** Ό,τι διαβάζουν οι οθόνες της Διαχείρισης Προμηθειών. Τα περιεχόμενα των αρχείων δεν διαβάζονται ποτέ εδώ. */
export const gapsCached = swr(() => supplierGaps(), 5 * 60_000, { maxStaleMs: 60 * 60_000 });

export type Why = "draft" | "submitted" | "wrote" | "call" | "stuck" | "unsent-files" | null;
/** Γιατί βρίσκεται εκεί που βρίσκεται το αίτημα, με τη σειρά που πιέζει εμάς. */
export const whyOf = (r: { status: string; wrote: boolean; call: boolean; uploaded: boolean; stuck: boolean }): Why => r.status === "draft" ? "draft" : r.status === "submitted" ? "submitted" : turnOf(r.status) === "none" ? null : r.wrote ? "wrote" : r.call ? "call" : r.stuck ? "stuck" : r.uploaded ? "unsent-files" : null;
export async function loadBoard() {
  const today = dayOf(new Date());
  const [rows, gaps, staff] = await Promise.all([
    // shortcut: οι 500 πιο πρόσφατες· με περισσότερα ανοιχτά αιτήματα θέλει σελίδες
    db.supplierRequest.findMany({
      orderBy: { createdAt: "desc" }, take: 500,
      include: { supplier: { select: { name: true, s1Trdr: true, phone: true, contacts: { where: { active: true }, select: { id: true } } } }, _count: { select: { files: true } }, messages: { orderBy: { createdAt: "desc" }, take: 1, select: { fromSupplier: true, text: true, createdAt: true } } },
    }),
    gapsCached(), db.staff.findMany({ select: { id: true, name: true } }),
  ]);
  const name = new Map(staff.map((s) => [s.id, s.name])), stuck = await stuckRequests(rows.filter((r) => ["sent", "opened", "needs-fix"].includes(r.status)).map((r) => r.id));
  return rows.map((r) => {
    const st = stateOf(r), closed = turnOf(r.status) === "none", wrote = !closed && !!r.messages[0]?.fromSupplier;
    const why = whyOf({ status: r.status, wrote, call: needsCall(st, today), uploaded: st.uploadedSinceAsk, stuck: stuck.has(r.id) });
    const g = gaps.get(r.supplier.s1Trdr);
    return {
      id: r.id, supplierId: r.supplierId, number: r.number, status: r.status, needs: r.needs as unknown as Need[], supplier: r.supplier.name, phone: r.supplier.phone, hasContact: r.supplier.contacts.length > 0, brands: g?.brands ?? [], products: g?.products ?? 0,
      files: r._count.files, why, turn: closed ? ("none" as const) : why && why !== "unsent-files" ? ("us" as const) : ("supplier" as const), late: !closed && st.dueDay < today,
      dueAt: r.dueAt, sentAt: r.sentAt, openedAt: r.openedAt, submittedAt: r.submittedAt, closedAt: r.closedAt, lastReminderAt: r.lastReminderAt, askedAt: r.askedAt, createdAt: r.createdAt,
      lastText: wrote ? r.messages[0].text : null, next: nextReminder(st, today), owner: r.ownerId ? name.get(r.ownerId) ?? null : null,
    };
  });
}
export type BoardRow = Awaited<ReturnType<typeof loadBoard>>[number];

export const loadProjectAsks = () => db.rfpSupplierRequest.findMany({ orderBy: { sentAt: "desc" }, take: 100, select: { id: true, toName: true, status: true, sentAt: true, repliedAt: true, reply: true, lines: true, rfp: { select: { id: true, number: true } } } });

export async function loadCard(id: string) {
  const r = await db.supplierRequest.findUnique({
    where: { id },
    include: { supplier: { include: { contacts: { orderBy: [{ active: "desc" }, { createdAt: "asc" }] } } }, files: { orderBy: { createdAt: "desc" }, select: { id: true, kind: true, name: true, size: true, url: true, byName: true, staffId: true, rows: true, createdAt: true } }, messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!r) return null;
  const [gaps, history, owner] = await Promise.all([supplierGaps(r.supplier.s1Trdr), db.auditLog.findMany({ where: { entity: "SupplierRequest", entityId: id }, orderBy: { createdAt: "desc" }, take: 60, select: { id: true, action: true, after: true, createdAt: true } }), r.ownerId ? db.staff.findUnique({ where: { id: r.ownerId }, select: { name: true } }) : null]);
  const today = dayOf(new Date()), st = stateOf(r);
  return { ...r, needs: r.needs as unknown as Need[], gaps: gaps.get(r.supplier.s1Trdr) ?? null, history, owner: owner?.name ?? null, next: nextReminder(st, today), call: needsCall(st, today), uploaded: st.uploadedSinceAsk };
}
export type Card = NonNullable<Awaited<ReturnType<typeof loadCard>>>;

/** Πώς μας στέλνει ένας προμηθευτής: μόνος του με XML feed, περιεχόμενο από Keyvoto PIM, ή αρχεία όταν του τα ζητάμε. */
export type Via = "xml" | "pim" | "xlsx";
export const viaOf = (formats: string[]): Via => (formats.includes("xml") ? "xml" : formats.includes("keyvoto") ? "pim" : "xlsx");

/** Όσοι δίνουν προϊόντα που πουλάμε, όσοι έχουν ήδη επαφή και όσοι στέλνουν μόνοι τους με feed. `via`: πώς μας στέλνει. */
export async function loadSuppliers() {
  const gaps = await gapsCached();
  // και όποιος πήρε αρχείο στο χέρι: αλλιώς το αρχείο θα χανόταν, αφού ο προμηθευτής δεν έχει ακόμη προϊόντα ή επαφή
  const linked = (await db.auditLog.findMany({ where: { action: "suppliers.file-link", entity: "Supplier" }, distinct: ["entityId"], select: { entityId: true } })).flatMap((x) => (x.entityId ? [x.entityId] : []));
  const rows = await db.supplier.findMany({
    where: { OR: [{ s1Trdr: { in: [...gaps.keys()] } }, { contacts: { some: { source: { not: "softone" } } } }, { feeds: { some: { active: true } } }, { id: { in: linked } }] },
    select: { id: true, name: true, code: true, s1Trdr: true, phone: true, contacts: { orderBy: [{ active: "desc" }, { createdAt: "asc" }], select: { id: true, name: true, email: true, phone: true, sends: true, source: true, active: true, lastLoginAt: true } }, requests: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, number: true, status: true } }, feeds: { where: { active: true }, select: { format: true, _count: { select: { items: true } } } } },
  });
  return rows.map((s) => ({ ...s, gaps: gaps.get(s.s1Trdr) ?? null, requests: undefined, feeds: undefined, last: s.requests[0] ?? null, via: viaOf(s.feeds.map((f) => f.format)), feedItems: s.feeds.reduce((n, f) => n + f._count.items, 0) })).sort((a, b) => (b.gaps?.products ?? 0) - (a.gaps?.products ?? 0) || a.name.localeCompare(b.name, "el"));
}
export type SupplierRow = Awaited<ReturnType<typeof loadSuppliers>>[number];
