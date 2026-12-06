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
import { parseLines, quoteBlocker, quoteTotals, VAT_PERCENT, type QuoteOption } from "./quote";
import { parseMoney, parseSpaces, rid, totalUnits, type RfpSpaceDoc } from "./types";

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

/**
 * Το ανοιχτό αίτημα του πελάτη, ή null. Ένα τη φορά. Μαζί με το πρόχειρο μετράει και το «needs-info»:
 * του ζητήσαμε στοιχεία, άρα η οθόνη πρέπει να το ανοίγει για συμπλήρωση και όχι να ξεκινά καινούργιο.
 */
export const openDraft = (customerId: string) =>
  db.rfp.findFirst({ where: { customerId, status: { in: ["draft", "needs-info"] } }, orderBy: { createdAt: "desc" } });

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
  /** οι απαντήσεις του έργου όπως τις είπε ο πελάτης — μπαίνουν ΠΑΝΩ στις προηγούμενες, δεν τις σβήνουν */
  answers?: Record<string, string>;
}

/** Ημερομηνία ή null — «Δεν έχω ακόμη ημερομηνία» δεν είναι ημερομηνία και δεν ρίχνει τη σελίδα. */
const dateOrNull = (v: unknown) => {
  const d = v ? new Date(String(v)) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};

/**
 * Αυτόματη αποθήκευση. Ο browser στέλνει το `updatedAt` που κρατά· αν η εγγραφή στη βάση είναι νεότερη, κάποιος
 * άλλος (δεύτερη καρτέλα) έγραψε στο μεταξύ και δεν πατάμε από πάνω του.
 */
export async function saveDraft(id: string, customerId: string, patch: DraftPatch, clientUpdatedAt: Date | null) {
  const cur = await db.rfp.findFirst({ where: { id, customerId } });
  if (!cur) return { ok: false as const, error: "Το αίτημα δεν βρέθηκε." };
  if (cur.status !== "draft" && cur.status !== "needs-info") return { ok: false as const, error: "Το αίτημα έχει ήδη σταλεί." };
  if (isStale(cur.updatedAt, clientUpdatedAt)) return { ok: false as const, error: "Το αίτημα άλλαξε σε άλλη καρτέλα. Ανανεώστε τη σελίδα." };
  const budget = patch.budget != null && patch.budget !== "" ? parseMoney(patch.budget) : null;
  const answers = patch.answers ? { ...(cur.answers as Record<string, string> | null), ...patch.answers } : null;
  const row = await db.rfp.update({
    where: { id },
    data: {
      ...(patch.projectKind ? { projectKind: patch.projectKind } : {}),
      ...(patch.title !== undefined ? { title: patch.title?.slice(0, 120) || null } : {}),
      ...(patch.place !== undefined ? { place: patch.place?.slice(0, 120) || null } : {}),
      ...(patch.note !== undefined ? { note: patch.note?.slice(0, 2000) || null } : {}),
      ...(patch.wantedBy !== undefined ? { wantedBy: dateOrNull(patch.wantedBy) } : {}),
      ...(patch.installation !== undefined ? { installation: patch.installation || null } : {}),
      ...(patch.budget !== undefined ? { budget: budget != null && budget > 0 ? new Prisma.Decimal(budget) : null } : {}),
      ...(answers ? { answers: json(answers) } : {}),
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
export async function askNext(r: { projectKind: string; spaces: unknown; wantedBy: unknown; installation: unknown; budget: unknown; answers?: unknown }) {
  const like = { projectKind: r.projectKind, spaces: parseSpaces(r.spaces), wantedBy: r.wantedBy, installation: r.installation, budget: r.budget, answers: r.answers };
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
  // «ο πελάτης την είδε»: γράφεται ΕΔΩ, όταν ανοίγει τη σελίδα της προσφοράς — όχι όταν ανοίγει ο χειριστής την καρτέλα
  if (!r.seenAt && r.status === "quoted") await db.rfp.update({ where: { id: r.id }, data: { seenAt: new Date() } }).catch(() => null);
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


/* ───────────────────────── Διαχείριση ───────────────────────── */

/** Ό,τι χρειάζεται η καρτέλα: το αίτημα, οι γραμμές, τα αιτήματα σε προμηθευτές και οι προμηθευτές για επιλογή. */
export async function loadRfpCard(id: string) {
  const r = await db.rfp.findUnique({
    where: { id },
    include: {
      customer: { select: { id: true, number: true, firstName: true, lastName: true, email: true, phone: true, mobile: true, company: true, vatNumber: true, doy: true } },
      lines: { orderBy: { sort: "asc" } },
      asks: { orderBy: { sentAt: "desc" }, include: { supplier: { select: { id: true, name: true, email: true } } } },
    },
  });
  if (!r) return null;
  const lines = r.lines.map((l) => ({ ...parseLines([{ id: l.id, label: l.label, qty: l.qty, chosen: l.chosen, options: l.options }])[0], dbId: l.id, pickedAt: l.pickedAt }));
  // πρώτοι όσοι ρωτιούνται συχνότερα για έργα — δεν υπάρχει σύνδεση μάρκας↔προμηθευτή στη βάση
  const suppliers = await db.supplier.findMany({ orderBy: [{ rfpRequests: { _count: "desc" } }, { name: "asc" }], select: { id: true, name: true, email: true, contactName: true }, take: 500 });
  return { rfp: r, spaces: parseSpaces(r.spaces), lines, totals: quoteTotals(lines), suppliers, owner: r.ownerId ? await db.staff.findUnique({ where: { id: r.ownerId }, select: { name: true } }) : null };
}

/** Υποψήφια προϊόντα μιας κατηγορίας: φθηνό, μεσαίο, ακριβό. Τιμές ΧΩΡΙΣ ΦΠΑ (η λιανική τις έχει μέσα). */
async function candidates(categoryId: string | null): Promise<QuoteOption[]> {
  if (!categoryId) return [];
  const rows = await db.product.findMany({
    where: { categoryId, active: true, price: { gt: 0 } }, orderBy: { price: "asc" }, take: 120,
    select: { id: true, title: true, price: true, vatRate: true, brand: { select: { name: true } } },
  }).catch(() => []);
  if (!rows.length) return [];
  const pick = [rows[0], rows[Math.floor(rows.length / 2)], rows[rows.length - 1]].filter((p, i, a) => p && a.findIndex((x) => x?.id === p.id) === i);
  const tiers = ["value", "best", "premium"];
  return pick.map((p, i) => {
    const vat = Number(p!.vatRate ?? VAT_PERCENT) || VAT_PERCENT;
    const net = Math.round(((p!.price ?? 0) / (1 + vat / 100)) * 100) / 100;
    return { tier: tiers[i] ?? "best", variantId: p!.id, title: `${p!.brand?.name ? `${p!.brand.name} ` : ""}${p!.title}`.trim(), listPrice: net, offerPrice: net, note: null };
  });
}

/**
 * «Σύνταξη προσφοράς»: μία γραμμή ανά είδος (ίδιος τίτλος + ίδιο μέγεθος ενώνονται, ποσότητες αθροίζονται) με
 * υποψήφιες επιλογές από την κατηγορία του είδους. Ο χειριστής τα αλλάζει όλα — είναι αφετηρία, όχι απόφαση.
 */
export async function draftQuoteLines(id: string) {
  const r = await db.rfp.findUnique({ where: { id }, include: { lines: { select: { id: true } } } });
  if (!r) return { ok: false as const, error: "Το αίτημα δεν βρέθηκε." };
  if (r.lines.length) return { ok: false as const, error: "Υπάρχουν ήδη γραμμές — σβήστε τες πρώτα αν θέλετε να ξαναρχίσετε." };
  const bucket = new Map<string, { label: string; qty: number; categoryId: string | null }>();
  for (const s of parseSpaces(r.spaces)) {
    for (const it of s.items) {
      const label = `${it.title}${it.derived ? ` ${it.derived}` : ""}`;
      const b = bucket.get(label) ?? { label, qty: 0, categoryId: it.categoryId };
      b.qty += it.qty * s.qty;
      bucket.set(label, b);
    }
  }
  const rows = [...bucket.values()];
  for (const [i, b] of rows.entries()) {
    await db.rfpQuoteLine.create({ data: { rfpId: id, label: b.label, qty: Math.max(1, b.qty), options: json(await candidates(b.categoryId)), chosen: null, sort: i } });
  }
  await db.rfp.update({ where: { id }, data: { status: r.status === "submitted" || r.status === "needs-info" ? "pricing" : r.status, timeline: push(r.timeline, { status: "pricing", note: `Σύνταξη προσφοράς: ${rows.length} γραμμές` }) } });
  return { ok: true as const, lines: rows.length };
}

export interface LinePatch { label?: string; qty?: number; options?: unknown; chosen?: number | null }

/** Μία γραμμή: δημιουργία (χωρίς lineId), ενημέρωση ή διαγραφή. */
export async function saveQuoteLine(rfpId: string, lineId: string | null, patch: LinePatch | null) {
  // πάντα με rfpId: id από άλλη καρτέλα δεν αγγίζει ξένη προσφορά
  if (lineId && !patch) { await db.rfpQuoteLine.deleteMany({ where: { id: lineId, rfpId } }); return { ok: true as const }; }
  const [clean] = parseLines([{ id: lineId ?? "", label: patch?.label, qty: patch?.qty, options: patch?.options, chosen: patch?.chosen }]);
  const data = { label: clean.label, qty: clean.qty, options: json(clean.options), chosen: clean.chosen };
  if (lineId) {
    const n = await db.rfpQuoteLine.updateMany({ where: { id: lineId, rfpId }, data });
    if (!n.count) return { ok: false as const, error: "Η γραμμή δεν βρέθηκε σε αυτό το αίτημα." };
  }
  else { const n = await db.rfpQuoteLine.count({ where: { rfpId } }); await db.rfpQuoteLine.create({ data: { ...data, rfpId, sort: n } }); }
  return { ok: true as const };
}

/** Ανάληψη / αλλαγή κατάστασης από τον χειριστή. */
export async function setRfpOwner(id: string, ownerId: string | null, by: string) {
  const r = await db.rfp.findUnique({ where: { id }, select: { timeline: true, status: true } });
  if (!r) return { ok: false as const, error: "Το αίτημα δεν βρέθηκε." };
  await db.rfp.update({ where: { id }, data: { ownerId, timeline: push(r.timeline, { status: r.status, note: ownerId ? "Ανάληψη" : "Αφαίρεση χειριστή", by }) } });
  return { ok: true as const };
}

export async function setRfpStatus(id: string, status: string, by: string, note?: string) {
  const r = await db.rfp.findUnique({ where: { id }, select: { status: true, timeline: true } });
  if (!r) return { ok: false as const, error: "Το αίτημα δεν βρέθηκε." };
  if (!canMoveRfp(r.status, status)) return { ok: false as const, error: `Από «${r.status}» δεν πάει σε «${status}».` };
  await db.rfp.update({ where: { id }, data: { status, timeline: push(r.timeline, { status, note, by }) } });
  return { ok: true as const };
}

export interface AskInput { supplierId: string; email?: string; contactName?: string; lineIds: string[]; note?: string; deadline?: string }

/** Αίτημα ειδικής τιμής σε προμηθευτή. Χωρίς email δεν στέλνει τίποτα — το ζητά από τον χειριστή. */
export async function askSupplier(rfpId: string, input: AskInput, by: string) {
  const r = await db.rfp.findUnique({ where: { id: rfpId }, include: { lines: true } });
  if (!r) return { ok: false as const, error: "Το αίτημα δεν βρέθηκε." };
  const sup = await db.supplier.findUnique({ where: { id: input.supplierId } });
  if (!sup) return { ok: false as const, error: "Ο προμηθευτής δεν βρέθηκε." };
  const email = (input.email ?? sup.email ?? "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false as const, error: "Λείπει το email επικοινωνίας του προμηθευτή." };
  if (email !== sup.email || (input.contactName && input.contactName !== sup.contactName)) {
    await db.supplier.update({ where: { id: sup.id }, data: { email, contactName: input.contactName?.trim() || sup.contactName } });
  }
  const chosen = r.lines.filter((l) => input.lineIds.includes(l.id));
  if (!chosen.length) return { ok: false as const, error: "Διαλέξτε τουλάχιστον μία γραμμή." };
  const items = chosen.map((l) => ({ label: l.label, qty: l.qty, brand: null as string | null }));
  const deadline = input.deadline?.trim() || "σε 3 εργάσιμες";
  const m = await renderTemplate("rfp-supplier-ask", { supplier: sup.name, contact: input.contactName?.trim() || sup.contactName, number: r.number, deadline, items, note: input.note?.trim() || null });
  const sent = await sendMail({ to: email, template: "rfp-supplier-ask", ...m }).then(() => true).catch(() => false);
  if (!sent) return { ok: false as const, error: "Το email δεν στάλθηκε — δοκιμάστε ξανά." };
  await db.rfpSupplierRequest.create({ data: { rfpId, supplierId: sup.id, toName: sup.name, toEmail: email, lines: json(items), status: "sent" } });
  // η κατάσταση αλλάζει μόνο αν ο κανόνας το επιτρέπει — αλλιώς μένει όπου είναι (π.χ. σταλμένη προσφορά δεν γυρίζει πίσω)
  const note = `Ζητήθηκε τιμή από ${sup.name}`;
  if (canMoveRfp(r.status, "waiting-suppliers")) await setRfpStatus(rfpId, "waiting-suppliers", by, note);
  else await db.rfp.update({ where: { id: rfpId }, data: { timeline: push(r.timeline, { status: r.status, note, by }) } });
  return { ok: true as const };
}

/** Η απάντηση του προμηθευτή, όπως την αντιγράφει ο χειριστής. */
export async function recordSupplierReply(rfpId: string, askId: string, reply: string, status: "replied" | "declined" | "expired") {
  const n = await db.rfpSupplierRequest.updateMany({ where: { id: askId, rfpId }, data: { reply: reply.trim().slice(0, 4000) || null, status, repliedAt: new Date() } });
  if (!n.count) return { ok: false as const, error: "Το αίτημα στον προμηθευτή δεν βρέθηκε." };
  return { ok: true as const };
}

/** Αποστολή της προσφοράς στον πελάτη. */
export async function sendQuote(rfpId: string, opts: { validDays?: number; terms?: string }, by: string) {
  const r = await db.rfp.findUnique({ where: { id: rfpId }, include: { lines: true, customer: { select: { email: true, firstName: true, lastName: true } } } });
  if (!r) return { ok: false as const, error: "Το αίτημα δεν βρέθηκε." };
  const lines = parseLines(r.lines.map((l) => ({ id: l.id, label: l.label, qty: l.qty, chosen: l.chosen, options: l.options })));
  const blocker = quoteBlocker(lines);
  if (blocker) return { ok: false as const, error: blocker };
  if (!canMoveRfp(r.status, "quoted")) return { ok: false as const, error: `Από «${r.status}» δεν φεύγει προσφορά.` };
  const days = Math.min(365, Math.max(1, Math.round(opts.validDays ?? 30)));
  const validUntil = new Date(Date.now() + days * 86400000);
  const totals = quoteTotals(lines);
  await db.rfp.update({ where: { id: rfpId }, data: { status: "quoted", quotedAt: new Date(), validUntil, terms: opts.terms?.trim() || null, seenAt: null, timeline: push(r.timeline, { status: "quoted", note: `Στάλθηκε προσφορά ${totals.net.toFixed(2)} € χωρίς ΦΠΑ`, by }) } });
  if (r.customer.email) {
    const m = await renderTemplate("rfp-quote-ready", {
      firstName: r.customer.firstName, number: r.number, lines: lines.length,
      total: `${totals.net.toLocaleString("el-GR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`,
      validUntil: validUntil.toLocaleDateString("el-GR", { day: "numeric", month: "long", year: "numeric" }),
      url: `/epaggelmaties/prosfores/${encodeURIComponent(r.number)}`,
    });
    await sendMail({ to: r.customer.email, template: "rfp-quote-ready", ...m }).catch(() => null);
  }
  return { ok: true as const };
}
