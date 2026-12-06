import "server-only";
import { Prisma } from "@prisma/client";
import { clarifyFor } from "@/lib/advisor/clarify";
import { chat, getAi, overBudget, parseJson } from "@/lib/ai/openrouter";
import { db } from "@/lib/db";
import { sendMail } from "@/lib/email/send";
import { renderTemplate } from "@/lib/email/templates";
import { getCustomerSession } from "@/lib/account/session";
import { canMoveRfp, guardSubmit, isStale, nextRfpNumber } from "./core";
import { nextQuestion, progress, SPACE_TEMPLATES, spaceFromTemplate } from "./questions";
import { parseLines, quoteTotals } from "./quote";
import { parseSpaces, rid, totalUnits, type RfpSpaceDoc } from "./types";

/**
 * Ένα σημείο για όλες τις γραφές του αιτήματος προσφοράς: πρόχειρο, αυτόματη αποθήκευση, υποβολή. Ίδιο μοτίβο
 * με το lib/service/tickets.ts (αριθμός με ξαναδοκιμή σε σύγκρουση, timeline, customerEvent), ώστε η οθόνη του
 * πελάτη και η διαχείριση να κάνουν ακριβώς το ίδιο πράγμα.
 */

export interface Actor { name: string; staffId?: string | null }
export interface TimelineEntry { at: string; status: string; note?: string; by?: string }

const json = (v: unknown) => v as Prisma.InputJsonValue;
const tl = (v: unknown): TimelineEntry[] => (Array.isArray(v) ? (v as TimelineEntry[]) : []);
const push = (prev: unknown, e: Omit<TimelineEntry, "at">) => json([...tl(prev), { at: new Date().toISOString(), ...e }]);

/** Ο συνδεδεμένος πελάτης, μόνο αν είναι εγκεκριμένος επαγγελματίας. */
export async function requireB2b() {
  const me = await getCustomerSession();
  if (!me) return null;
  const c = await db.customer.findUnique({ where: { id: me.id }, select: { id: true, email: true, firstName: true, lastName: true, company: true, phone: true, mobile: true, b2bStatus: true } });
  return c?.b2bStatus === "approved" ? c : null;
}

export const NOT_B2B = "Η προσφορά για επαγγελματίες είναι διαθέσιμη σε εγκεκριμένους επαγγελματικούς λογαριασμούς.";

/** Το ανοιχτό πρόχειρο του πελάτη, ή null. Ένα τη φορά — δεύτερο αίτημα ξεκινά αφού σταλεί το πρώτο. */
export const openDraft = (customerId: string) =>
  db.rfp.findFirst({ where: { customerId, status: "draft" }, orderBy: { createdAt: "desc" } });

export async function createDraft(customerId: string, patch: { projectKind?: string; title?: string; place?: string; spaces?: RfpSpaceDoc[] } = {}) {
  const existing = await openDraft(customerId);
  if (existing) return existing;
  return db.rfp.create({
    data: {
      number: `πρόχειρο-${rid()}`, customerId, projectKind: patch.projectKind ?? "other",
      title: patch.title ?? null, place: patch.place ?? null, spaces: json(patch.spaces ?? []), status: "draft",
    },
  });
}

export interface DraftPatch {
  projectKind?: string; title?: string | null; place?: string | null; note?: string | null;
  wantedBy?: string | null; installation?: string | null; budget?: string | null; spaces?: unknown;
}

/**
 * Αυτόματη αποθήκευση. Ο browser στέλνει το `updatedAt` που κρατά· αν η εγγραφή στη βάση είναι νεότερη, κάποιος
 * άλλος (δεύτερη καρτέλα) έγραψε στο μεταξύ και δεν πατάμε από πάνω του.
 */
export async function saveDraft(id: string, customerId: string, patch: DraftPatch, clientUpdatedAt: Date | null) {
  const cur = await db.rfp.findFirst({ where: { id, customerId } });
  if (!cur) return { ok: false as const, error: "Το αίτημα δεν βρέθηκε." };
  if (cur.status !== "draft" && cur.status !== "needs-info") return { ok: false as const, error: "Το αίτημα έχει ήδη σταλεί." };
  if (isStale(cur.updatedAt, clientUpdatedAt)) return { ok: false as const, error: "Το αίτημα άλλαξε σε άλλη καρτέλα. Ανανεώστε τη σελίδα." };
  const budget = patch.budget != null && patch.budget !== "" ? Number(String(patch.budget).replace(/[^\d.,]/g, "").replace(",", ".")) : null;
  const row = await db.rfp.update({
    where: { id },
    data: {
      ...(patch.projectKind ? { projectKind: patch.projectKind } : {}),
      ...(patch.title !== undefined ? { title: patch.title?.slice(0, 120) || null } : {}),
      ...(patch.place !== undefined ? { place: patch.place?.slice(0, 120) || null } : {}),
      ...(patch.note !== undefined ? { note: patch.note?.slice(0, 2000) || null } : {}),
      ...(patch.wantedBy !== undefined ? { wantedBy: patch.wantedBy ? new Date(patch.wantedBy) : null } : {}),
      ...(patch.installation !== undefined ? { installation: patch.installation || null } : {}),
      ...(patch.budget !== undefined ? { budget: Number.isFinite(budget) && budget! > 0 ? new Prisma.Decimal(budget!) : null } : {}),
      ...(patch.spaces !== undefined ? { spaces: json(parseSpaces(patch.spaces)) } : {}),
    },
  });
  return { ok: true as const, updatedAt: row.updatedAt };
}

/** Νέος αριθμός και υποβολή· σε σύγκρουση (δύο ταυτόχρονα) ξαναδοκιμάζει με τον επόμενο. */
async function withNumber<T>(run: (number: string) => Promise<T>): Promise<T> {
  const year = new Date().getFullYear();
  for (let i = 0; i < 6; i++) {
    const last = await db.rfp.findMany({ where: { number: { startsWith: `ΠΡ-${year}-` } }, orderBy: { createdAt: "desc" }, take: 40, select: { number: true } });
    try {
      return await run(nextRfpNumber(last.map((x) => x.number), year));
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
    }
  }
  throw new Error("Δεν βρέθηκε ελεύθερος αριθμός αιτήματος.");
}

export async function submitRfp(id: string, customerId: string) {
  const cur = await db.rfp.findFirst({ where: { id, customerId } });
  if (!cur) return { ok: false as const, error: "Το αίτημα δεν βρέθηκε." };
  const spaces = parseSpaces(cur.spaces);
  const bad = guardSubmit(spaces, cur.status);
  if (bad) return { ok: false as const, error: bad };
  const number = cur.status === "needs-info" ? cur.number : null;
  const row = number
    ? await db.rfp.update({ where: { id }, data: { status: "submitted", timeline: push(cur.timeline, { status: "submitted", note: "Ο πελάτης συμπλήρωσε τα στοιχεία", by: "customer" }) } })
    : await withNumber((n) => db.rfp.update({ where: { id }, data: { number: n, status: "submitted", submittedAt: new Date(), timeline: push(cur.timeline, { status: "submitted", by: "customer" }) } }));
  await db.customerEvent.create({ data: { customerId, kind: "rfp", meta: { number: row.number, units: totalUnits(spaces) } } }).catch(() => null);
  await notify(row.id).catch(() => null);
  return { ok: true as const, number: row.number };
}

/** Email στον πελάτη και στο προσωπικό. Ποτέ δεν μπλοκάρει την υποβολή. */
async function notify(id: string) {
  const r = await db.rfp.findUnique({ where: { id }, include: { customer: { select: { email: true, firstName: true, lastName: true, company: true } } } });
  if (!r) return;
  const spaces = parseSpaces(r.spaces);
  const units = totalUnits(spaces);
  const left = await progress({ projectKind: r.projectKind, spaces, wantedBy: r.wantedBy, installation: r.installation, budget: r.budget }, clarifyFor);
  const url = `/epaggelmaties/prosfores/${encodeURIComponent(r.number)}`;
  if (r.customer.email) {
    const m = await renderTemplate("rfp-received", { firstName: r.customer.firstName, number: r.number, units, spaces: spaces.length, url });
    await sendMail({ to: r.customer.email, template: "rfp-received", ...m }).catch(() => null);
  }
  const { staffTo } = await import("@/lib/orders/staff-mail");
  const m = await renderTemplate("rfp-staff-new", {
    company: r.customer.company || `${r.customer.firstName} ${r.customer.lastName}`.trim(),
    contact: `${r.customer.firstName} ${r.customer.lastName}`.trim(), number: r.number, units, spaces: spaces.length,
    missing: left.total - left.answered, url: "/admin/rfp",
  });
  for (const to of staffTo()) await sendMail({ to, template: "rfp-staff-new", ...m }).catch(() => null);
}

/** Η επόμενη ερώτηση και η πρόοδος για ένα αίτημα. */
export async function askNext(r: { projectKind: string; spaces: unknown; wantedBy: unknown; installation: unknown; budget: unknown }) {
  const like = { projectKind: r.projectKind, spaces: parseSpaces(r.spaces), wantedBy: r.wantedBy, installation: r.installation, budget: r.budget };
  return { question: await nextQuestion(like, clarifyFor), ...(await progress(like, clarifyFor)) };
}

/** Κατηγορίες καταλόγου με προϊόντα — για να δένουν τα είδη με τις ερωτήσεις του Ερμή. */
async function categoryByName(term: string) {
  if (!term.trim()) return null;
  const rows = await db.category.findMany({
    where: { active: true, productCount: { gt: 0 }, name: { contains: term.trim(), mode: "insensitive" } },
    orderBy: { productCount: "desc" }, take: 1, select: { id: true },
  }).catch(() => []);
  return rows[0]?.id ?? null;
}

/** Δένει τα είδη ενός χώρου με κατηγορίες του καταλόγου, όπου βρεθεί ταίριασμα. */
export async function linkCategories(spaces: RfpSpaceDoc[]): Promise<RfpSpaceDoc[]> {
  const cache = new Map<string, string | null>();
  for (const s of spaces) {
    for (const it of s.items) {
      if (it.categoryId) continue;
      const key = it.title.toLowerCase();
      if (!cache.has(key)) cache.set(key, await categoryByName(it.title));
      it.categoryId = cache.get(key) ?? null;
    }
  }
  return spaces;
}

const KINDS = ["hotel", "food", "office", "retail", "other"];

/**
 * Η πρώτη πρόταση του πελάτη («ξενοδοχείο 30 δωματίων στο Λουτράκι») σε αρχικούς χώρους. Προαιρετικό: σε
 * αποτυχία ή εκτός προϋπολογισμού AI γυρίζει null και ο πελάτης χτίζει μόνος τη λίστα — τίποτα δεν χαλάει.
 */
export async function suggestSpaces(sentence: string): Promise<{ projectKind: string; title: string | null; place: string | null; spaces: RfpSpaceDoc[] } | null> {
  const q = sentence.trim().slice(0, 400);
  if (q.length < 4) return null;
  const cfg = await getAi();
  if (!cfg || (await overBudget(cfg))) return null;
  const templates = Object.entries(SPACE_TEMPLATES).map(([k, v]) => `${k}: ${v.map((t) => t.name).join(", ")}`).join("\n");
  const r = await chat({
    feature: "rfp-start",
    messages: [
      { role: "system", content: `Διαβάζεις τι θέλει να εξοπλίσει ένας επαγγελματίας και γυρίζεις ΜΟΝΟ JSON.\nprojectKind: ένα από ${KINDS.join(", ")}.\nΔιαθέσιμα πρότυπα χώρων ανά τύπο:\n${templates}\nΓύρνα {"projectKind","title","place","spaces":[{"name","qty"}]} όπου name είναι ΑΚΡΙΒΩΣ ένα από τα πρότυπα του τύπου και qty ο αριθμός που είπε (αλλιώς 1). Μόνο χώρους που προκύπτουν από τα λόγια του. Χωρίς σχόλια.` },
      { role: "user", content: q },
    ],
  }).catch(() => null);
  const out = r ? parseJson<{ projectKind?: string; title?: string; place?: string; spaces?: { name?: string; qty?: number }[] }>(r.text) : null;
  if (!out) return null;
  const kind = KINDS.includes(out.projectKind ?? "") ? out.projectKind! : "other";
  const spaces = (out.spaces ?? []).flatMap((s) => {
    const t = spaceFromTemplate(kind, String(s.name ?? ""));
    if (!t) return [];
    const n = Math.round(Number(s.qty));
    return [{ ...t, qty: Number.isFinite(n) && n > 0 ? Math.min(n, 9999) : 1 }];
  });
  return { projectKind: kind, title: out.title?.slice(0, 120) || null, place: out.place?.slice(0, 120) || null, spaces: await linkCategories(spaces) };
}

/** Οι γραμμές της προσφοράς όπως τις βλέπει ο πελάτης — μόνο όταν η προσφορά έχει σταλεί. */
export const SHOWN_TO_CUSTOMER = ["quoted", "won", "lost"];

export async function customerQuote(number: string, customerId: string) {
  const r = await db.rfp.findFirst({
    where: { number, customerId },
    include: { lines: { orderBy: { sort: "asc" } } },
  });
  if (!r || !SHOWN_TO_CUSTOMER.includes(r.status)) return null;
  const lines = r.lines.map((l) => ({ ...parseLines([{ id: l.id, label: l.label, qty: l.qty, chosen: l.chosen, options: l.options }])[0], dbId: l.id }));
  return { rfp: r, lines, totals: quoteTotals(lines) };
}

/** Ο πελάτης διαλέγει μία από τις επιλογές μιας γραμμής. Το won/lost το ορίζει πάντα ο χειριστής. */
export async function chooseOption(number: string, customerId: string, lineId: string, index: number) {
  const q = await customerQuote(number, customerId);
  if (!q) return { ok: false as const, error: "Η προσφορά δεν βρέθηκε." };
  if (q.rfp.status !== "quoted") return { ok: false as const, error: "Η προσφορά έχει κλείσει — τηλεφωνήστε μας για αλλαγή." };
  const line = q.lines.find((l) => l.dbId === lineId);
  if (!line || !line.options[index]) return { ok: false as const, error: "Η επιλογή δεν βρέθηκε." };
  await db.rfpQuoteLine.update({ where: { id: lineId }, data: { chosen: index, pickedAt: new Date() } });
  await tellStaff(q.rfp.id, "Ο πελάτης διάλεξε επιλογή", `${line.label}: ${line.options[index].title}`);
  return { ok: true as const };
}

/** «Θέλω αλλαγές»: μπαίνει στο ιστορικό και φεύγει email στον χειριστή. */
export async function askChanges(number: string, customerId: string, text: string) {
  const message = text.trim().slice(0, 2000);
  if (message.length < 3) return { ok: false as const, error: "Γράψτε τι θέλετε να αλλάξει." };
  const r = await db.rfp.findFirst({ where: { number, customerId } });
  if (!r || !SHOWN_TO_CUSTOMER.includes(r.status)) return { ok: false as const, error: "Η προσφορά δεν βρέθηκε." };
  await db.rfp.update({ where: { id: r.id }, data: { timeline: push(r.timeline, { status: r.status, note: `Ζήτησε αλλαγές: ${message}`, by: "customer" }) } });
  await tellStaff(r.id, "Ο πελάτης ζήτησε αλλαγές", message);
  return { ok: true as const };
}

async function tellStaff(id: string, what: string, detail: string) {
  const r = await db.rfp.findUnique({ where: { id }, include: { customer: { select: { firstName: true, lastName: true, company: true } } } });
  if (!r) return;
  const { staffTo } = await import("@/lib/orders/staff-mail");
  const m = await renderTemplate("rfp-staff-reply", {
    company: r.customer.company || `${r.customer.firstName} ${r.customer.lastName}`.trim(),
    number: r.number, what, detail, url: `/admin/rfp/${r.id}`,
  });
  for (const to of staffTo()) await sendMail({ to, template: "rfp-staff-reply", ...m }).catch(() => null);
}

export { canMoveRfp };
