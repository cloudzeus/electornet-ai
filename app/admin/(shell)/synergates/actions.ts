"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac/guard";
import { audit } from "@/lib/rbac/audit";
import { importPartners, type ImportSummary } from "@/lib/b2b/partners-import";
import { createMissingStores, createStoreFromBranch, setStoreVisible } from "@/lib/b2b/branch-stores";
import { geocodeStore } from "@/lib/stores/geocode";
import { advanceRestock, decideRestock, pickupOptions, staffCancelRestock } from "@/lib/partner-portal/restock";
import { isShipMode } from "@/lib/partner-portal/restock-model";
import { resetPartnerCache } from "@/lib/delivery/server";

/** Εισαγωγή μελών/υποκαταστημάτων από το SoftOne (μόνο ανάγνωση από το ERP). `dryRun` = μόνο προεπισκόπηση. */
export async function runPartnerImport(dryRun: boolean): Promise<{ ok: true; summary: ImportSummary } | { ok: false; error: string }> {
  const user = await requirePermission("stores.partners.write");
  try {
    const summary = await importPartners({ dryRun, staffId: user.id });
    if (!dryRun) revalidatePath("/admin/synergates");
    return { ok: true, summary };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Η εισαγωγή απέτυχε" };
  }
}

/** Σύνδεση (ή αποσύνδεση με `storeId` null) υποκαταστήματος SoftOne με κατάστημα του eshop. */
export async function linkBranchStore(branchId: string, storeId: string | null) {
  const user = await requirePermission("stores.partners.write");
  const branch = await db.partnerBranch.findUnique({ where: { id: branchId } });
  if (!branch) return { ok: false as const, error: "Το υποκατάστημα δεν βρέθηκε" };
  if (storeId) {
    const other = await db.partnerBranch.findUnique({ where: { storeId }, include: { partner: { select: { name: true } } } });
    if (other && other.id !== branchId) return { ok: false as const, error: `Το κατάστημα είναι ήδη συνδεδεμένο με «${other.name}» (${other.partner.name}). Αποσύνδεσέ το πρώτα από εκεί.` };
  }
  await db.$transaction(async (tx) => {
    if (branch.storeId && branch.storeId !== storeId) {
      // το προηγούμενο κατάστημα αποσυνδέεται από το μέλος
      await tx.store.update({ where: { id: branch.storeId }, data: { partnerId: null } });
    }
    await tx.partnerBranch.update({ where: { id: branchId }, data: { storeId, matchedBy: "manual" } }); // «manual» και χωρίς κατάστημα: η εισαγωγή δεν το ξανασυνδέει
    if (storeId) await tx.store.update({ where: { id: storeId }, data: { partnerId: branch.partnerId } });
  });
  await audit(user.id, "b2b.branch.link", "PartnerBranch", branchId, { storeId: branch.storeId }, { storeId });
  revalidatePath(`/admin/synergates/${branch.partnerId}`);
  revalidatePath("/admin/synergates");
  return { ok: true as const };
}

/** Νέο κατάστημα (κρυφό) από υποκατάστημα· δοκιμάζει αμέσως και τη γεωκωδικοποίηση. */
export async function createBranchStore(branchId: string) {
  const user = await requirePermission("stores.partners.write");
  try {
    const r = await createStoreFromBranch(branchId);
    const geo = await geocodeStore(r.storeId).catch(() => ({ ok: false as const }));
    await audit(user.id, "b2b.branch.store-create", "PartnerBranch", branchId, null, { storeId: r.storeId, geocoded: geo.ok });
    revalidatePath("/admin/synergates", "layout");
    return { ok: true as const, geocoded: geo.ok };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Αποτυχία" };
  }
}

/** Όλα τα υποκαταστήματα χωρίς κατάστημα → κρυφά καταστήματα (χωρίς σημείο· μετά «Γεωκωδικοποίηση»). */
export async function createAllMissingStores() {
  const user = await requirePermission("stores.partners.write");
  const r = await createMissingStores();
  await audit(user.id, "b2b.stores.create-missing", "Store", "*", null, r);
  revalidatePath("/admin/synergates", "layout");
  return { ok: true as const, ...r };
}

/** Γεωκωδικοποίηση έως 20 καταστημάτων μελών χωρίς σημείο (Nominatim, 1 αίτημα/δευτ.). Δεν αλλάζει την εμφάνιση. */
export async function geocodePartnerStores() {
  const user = await requirePermission("stores.partners.write");
  const where = { partnerId: { not: null }, lat: 0, lng: 0, geoLat: null };
  const rows = await db.store.findMany({ where, take: 20, select: { id: true } });
  let done = 0;
  for (const r of rows) {
    const g = await geocodeStore(r.id).catch(() => ({ ok: false as const }));
    if (g.ok) done++;
    else await db.store.update({ where: { id: r.id }, data: { geoLat: 0, geoLng: 0, geoLabel: "δεν βρέθηκε" } }); // για να μην ξαναδοκιμάζεται σε κάθε γύρο
    await new Promise((res) => setTimeout(res, 1100));
  }
  const left = await db.store.count({ where });
  await audit(user.id, "b2b.stores.geocode", "Store", "*", null, { done, left });
  revalidatePath("/admin/synergates", "layout");
  return { ok: true as const, done, failed: rows.length - done, left };
}

/** Εμφάνιση ή απόκρυψη καταστήματος μέλους στο eshop. */
export async function setPartnerStoreVisible(storeId: string, visible: boolean) {
  const user = await requirePermission("stores.partners.write");
  const r = await setStoreVisible(storeId, visible);
  if (!r.ok) return r;
  await audit(user.id, visible ? "store.show" : "store.hide", "Store", storeId, { active: r.before }, { active: visible });
  revalidatePath("/admin/synergates", "layout");
  revalidatePath("/admin/stores");
  return { ok: true as const };
}

// ---------- Επαφές και πρόσβαση στην πύλη συνεργατών ----------

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Νέα επαφή μέλους (τις δημιουργεί μόνο το προσωπικό). */
export async function addPartnerContact(partnerId: string, c: { name: string; email: string; phone: string; role: string; isPrimary: boolean }) {
  const user = await requirePermission("stores.partners.write");
  const { CONTACT_ROLES } = await import("@/lib/partner-portal/contact-roles");
  const name = c.name.trim(), email = c.email.trim().toLowerCase(), phone = c.phone.replace(/[^\d+]/g, "");
  const fields: Record<string, string> = {};
  if (name.length < 2) fields.name = "Γράψε ονοματεπώνυμο";
  if (email && !EMAIL_RE.test(email)) fields.email = "Το email δεν είναι έγκυρο";
  if (phone && !/^\+?\d{10,14}$/.test(phone)) fields.phone = "10 ψηφία (ή με +30)";
  if (!(c.role in CONTACT_ROLES)) fields.role = "Διάλεξε ρόλο";
  if (Object.keys(fields).length) return { ok: false as const, error: "Διόρθωσε τα σημειωμένα πεδία", fields };
  const created = await db.$transaction(async (tx) => {
    if (c.isPrimary) await tx.partnerContact.updateMany({ where: { partnerId }, data: { isPrimary: false } });
    return tx.partnerContact.create({ data: { partnerId, name, email: email || null, phone: phone || null, role: c.role, isPrimary: c.isPrimary } });
  });
  await audit(user.id, "b2b.contact.create", "PartnerContact", created.id, null, { partnerId, name, role: c.role, isPrimary: c.isPrimary });
  revalidatePath(`/admin/synergates/${partnerId}`);
  return { ok: true as const, id: created.id };
}

/**
 * Πρόσβαση στην πύλη για μια επαφή: λογαριασμός με το email της + link ορισμού κωδικού (72 ώρες).
 * `send`: με email στην επαφή· αλλιώς επιστρέφεται το link για να το δώσει ο υπάλληλος (καταγράφεται).
 */
export async function grantPortalAccess(contactId: string, send: boolean) {
  const user = await requirePermission("stores.partners.write");
  const c = await db.partnerContact.findUnique({ where: { id: contactId }, include: { account: true } });
  if (!c) return { ok: false as const, error: "Η επαφή δεν βρέθηκε" };
  if (!c.email) return { ok: false as const, error: "Η επαφή δεν έχει email — πρόσθεσέ το πρώτα" };
  if (c.account) return { ok: false as const, error: "Η επαφή έχει ήδη πρόσβαση — στείλε νέο link" };
  const taken = await db.partnerAccount.findUnique({ where: { email: c.email }, select: { id: true } });
  if (taken) return { ok: false as const, error: "Υπάρχει ήδη λογαριασμός πύλης με αυτό το email" };
  const acc = await db.partnerAccount.create({ data: { contactId: c.id, email: c.email } });
  const { issuePasswordLink, sendPasswordLink } = await import("@/lib/partner-portal/auth");
  const r = send ? await sendPasswordLink(acc.id, "set", user.id) : await issuePasswordLink(acc.id, "set", user.id);
  await audit(user.id, send ? "b2b.portal.invite-email" : "b2b.portal.invite-link", "PartnerAccount", acc.id, null, { contactId, email: c.email });
  revalidatePath(`/admin/synergates/${c.partnerId}`);
  return { ok: true as const, url: send ? null : r.url, hours: r.hours, email: c.email };
}

/** Νέο link κωδικού (ορισμού αν δεν όρισε ποτέ, αλλιώς αλλαγής) — ακυρώνει τα προηγούμενα. */
export async function newPasswordLink(accountId: string, send: boolean) {
  const user = await requirePermission("stores.partners.write");
  const a = await db.partnerAccount.findUnique({ where: { id: accountId }, include: { contact: { select: { partnerId: true } } } });
  if (!a) return { ok: false as const, error: "Ο λογαριασμός δεν βρέθηκε" };
  if (!a.active) return { ok: false as const, error: "Ο λογαριασμός είναι ανενεργός — ενεργοποίησέ τον πρώτα" };
  const purpose = a.passwordHash ? "reset" : "set";
  const { issuePasswordLink, sendPasswordLink } = await import("@/lib/partner-portal/auth");
  const r = send ? await sendPasswordLink(a.id, purpose, user.id) : await issuePasswordLink(a.id, purpose, user.id);
  await audit(user.id, send ? "b2b.portal.link-email" : "b2b.portal.link-copy", "PartnerAccount", a.id, null, { purpose });
  revalidatePath(`/admin/synergates/${a.contact.partnerId}`);
  return { ok: true as const, url: send ? null : r.url, hours: r.hours, email: a.email };
}

/** Ενεργοποίηση/απενεργοποίηση πρόσβασης· η απενεργοποίηση ακυρώνει αμέσως τις συνεδρίες (passwordAt). */
export async function setPortalAccountActive(accountId: string, active: boolean) {
  const user = await requirePermission("stores.partners.write");
  const a = await db.partnerAccount.update({ where: { id: accountId }, data: { active, ...(active ? { failedCount: 0, lockedUntil: null } : { passwordAt: new Date() }) }, include: { contact: { select: { partnerId: true } } } });
  if (!active) await db.partnerToken.updateMany({ where: { accountId, usedAt: null }, data: { usedAt: new Date() } });
  await audit(user.id, active ? "b2b.portal.enable" : "b2b.portal.disable", "PartnerAccount", accountId, { active: !active }, { active });
  revalidatePath(`/admin/synergates/${a.contact.partnerId}`);
  return { ok: true as const };
}

/** Αίτημα αναπλήρωσης μέλους: έγκριση (τρόπος αποστολής / κατάστημα παραλαβής) ή απόρριψη με απάντηση· email στο μέλος. */
export async function decidePartnerRestock(id: string, approve: boolean, mode: string, pickupStoreId: string | null, reply: string) {
  const user = await requirePermission("stores.partners.write");
  const r = await decideRestock(id, user.id, { approve, mode: isShipMode(mode) ? mode : undefined, pickupStoreId, reply });
  if (r.ok) { await audit(user.id, approve ? "b2b.restock.approve" : "b2b.restock.reject", "PartnerRestock", id, null, { mode, pickupStoreId, reply }); revalidateRestocks(); }
  return r;
}

/** Επόμενο βήμα: «έτοιμο για παραλαβή» ή «στάλθηκε / παραλήφθηκε». */
export async function advancePartnerRestock(id: string, to: "ready" | "shipped") {
  const user = await requirePermission("stores.partners.write");
  const r = await advanceRestock(id, user.id, to);
  if (r.ok) { await audit(user.id, `b2b.restock.${to}`, "PartnerRestock", id); revalidateRestocks(); }
  return r;
}

export async function cancelPartnerRestock(id: string, reply: string) {
  const user = await requirePermission("stores.partners.write");
  const r = await staffCancelRestock(id, user.id, reply);
  if (r.ok) { await audit(user.id, "b2b.restock.cancel", "PartnerRestock", id, null, { reply }); revalidateRestocks(); }
  return r;
}

/** Καταστήματα παραλαβής για το αίτημα (απόθεμα + απόσταση). */
export async function restockPickupOptions(id: string) {
  await requirePermission("stores.partners.read");
  return pickupOptions(id);
}

function revalidateRestocks() {
  revalidatePath("/admin/synergates", "layout");
  revalidatePath("/admin/orders", "layout");
}

/** Εκδήλωση ενδιαφέροντος από τη δημόσια σελίδα της πύλης: κατάσταση χειρισμού + σημείωση προσωπικού. */
export async function updateInterest(id: string, status: string, adminNote: string) {
  const user = await requirePermission("stores.partners.write");
  if (!["new", "contacted", "done", "rejected"].includes(status)) return { ok: false as const, error: "Άγνωστη κατάσταση" };
  const before = await db.partnerInterest.findUnique({ where: { id }, select: { status: true, adminNote: true } });
  if (!before) return { ok: false as const, error: "Η αίτηση δεν βρέθηκε" };
  const note = adminNote.trim().slice(0, 2000) || null;
  await db.partnerInterest.update({ where: { id }, data: { status, adminNote: note, handledBy: user.id, handledAt: new Date() } });
  await audit(user.id, "b2b.interest.update", "PartnerInterest", id, before, { status, adminNote: note });
  revalidatePath("/admin/synergates/endiaferon");
  return { ok: true as const };
}

/** Διαγραφή εκδήλωσης ενδιαφέροντος — μόνο super-admin. Οριστική· στο ιστορικό μένει ΑΦΜ και επωνυμία. */
export async function deleteInterest(id: string) {
  const user = await requirePermission("stores.partners.read");
  if (!user.roles.includes("super-admin")) return { ok: false as const, error: "Μόνο ο super-admin διαγράφει αιτήσεις." };
  const before = await db.partnerInterest.findUnique({ where: { id }, select: { afm: true, businessName: true, status: true, createdAt: true } });
  if (!before) return { ok: false as const, error: "Η αίτηση δεν βρέθηκε" };
  await db.partnerInterest.delete({ where: { id } });
  await audit(user.id, "b2b.interest.delete", "PartnerInterest", id, before, null);
  revalidatePath("/admin/synergates/endiaferon");
  revalidatePath("/admin/synergates");
  return { ok: true as const };
}

/** «Συνεργαζόμενο κατάστημα»: μόνο αυτά μπαίνουν στη δρομολόγηση παραγγελιών. Δικό μας πεδίο, η εισαγωγή δεν το αλλάζει. */
export async function setPartnerCooperating(id: string, cooperating: boolean) {
  const user = await requirePermission("stores.partners.write");
  const before = await db.partner.findUnique({ where: { id }, select: { cooperating: true } });
  if (!before) return { ok: false as const, error: "Ο συνεργάτης δεν βρέθηκε" };
  await db.partner.update({ where: { id }, data: { cooperating } });
  resetPartnerCache();
  await audit(user.id, "b2b.partner.cooperating", "Partner", id, before, { cooperating });
  revalidatePath("/admin/synergates");
  return { ok: true as const };
}

/**
 * Διαγραφή συνεργάτη από τη δική μας βάση (ποτέ από το SoftOne). Μαζί σβήνονται υποκαταστήματα, επαφές και λογαριασμοί πύλης·
 * τα καταστήματα του eshop μένουν, χωρίς μέλος. Με παραγγελίες ή αναπληρώσεις δεν σβήνεται (θα χανόταν ιστορικό).
 */
export async function deletePartner(id: string) {
  const user = await requirePermission("stores.partners.write");
  const p = await db.partner.findUnique({ where: { id }, select: { name: true, code: true, afm: true, s1Trdr: true, _count: { select: { restocks: true, routes: true } } } });
  if (!p) return { ok: false as const, error: "Ο συνεργάτης δεν βρέθηκε" };
  if (p._count.restocks || p._count.routes) return { ok: false as const, error: `Έχει ${p._count.routes} παραγγελίες και ${p._count.restocks} αναπληρώσεις, δεν διαγράφεται. Κλείσε το «Συνεργαζόμενο κατάστημα».` };
  await db.partner.delete({ where: { id } });
  resetPartnerCache();
  await audit(user.id, "b2b.partner.delete", "Partner", id, { name: p.name, code: p.code, afm: p.afm, s1Trdr: p.s1Trdr }, null);
  revalidatePath("/admin/synergates", "layout");
  return { ok: true as const };
}

// ---------- Αντιστοίχιση κωδικών (PartnerProductLink) ----------

/** Τρέχει την αυτόματη αντιστοίχιση κωδικών για έναν συνεργάτη από το απόθεμα της μηχανής. */
export async function runPartnerMatching(partnerId: string) {
  const user = await requirePermission("stores.partners.write");
  const { runMatching } = await import("@/lib/partner-portal/matching");
  const r = await runMatching(partnerId, user.id);
  if (r.ok) revalidatePath("/admin/synergates/antistoixisi");
  return r;
}

/** Απόφαση ανθρώπου σε μια συσχέτιση: έγκριση (με variant) ή απόρριψη («δεν υπάρχει στον κατάλογο»). */
export async function decidePartnerLink(id: string, action: "approve" | "reject", variantId?: string) {
  const user = await requirePermission("stores.partners.write");
  const link = await db.partnerProductLink.findUnique({ where: { id }, select: { status: true, variantId: true, partnerId: true, externalSku: true } });
  if (!link) return { ok: false as const, error: "Η συσχέτιση δεν βρέθηκε" };
  const vid = action === "approve" ? (variantId ?? link.variantId) : null;
  if (action === "approve") {
    if (!vid) return { ok: false as const, error: "Διάλεξε προϊόν του καταλόγου" };
    const v = await db.variant.findUnique({ where: { id: vid }, select: { id: true } });
    if (!v) return { ok: false as const, error: "Το προϊόν δεν βρέθηκε στον κατάλογο" };
  }
  await db.partnerProductLink.update({ where: { id }, data: { status: action === "approve" ? "approved" : "rejected", variantId: vid, method: action === "approve" && variantId && variantId !== link.variantId ? "manual" : undefined, decidedBy: user.id, decidedAt: new Date() } });
  await audit(user.id, `b2b.link.${action}`, "PartnerProductLink", id, { status: link.status, variantId: link.variantId }, { status: action === "approve" ? "approved" : "rejected", variantId: vid });
  revalidatePath("/admin/synergates/antistoixisi");
  return { ok: true as const };
}

/** Αναζήτηση στον κατάλογο για χειροκίνητη συσχέτιση: κωδικός, EAN ή τίτλος. */
export async function searchCatalogForLink(q: string) {
  await requirePermission("stores.partners.read");
  const term = q.trim();
  if (term.length < 2) return [];
  const rows = await db.variant.findMany({
    where: { OR: [{ erpCode: term }, { product: { OR: [{ ean: term }, { sku: term }, { title: { contains: term, mode: "insensitive" } }] } }] },
    take: 8,
    select: { id: true, erpCode: true, product: { select: { title: true, ean: true, brand: { select: { name: true } } } } },
  });
  return rows.map((v) => ({ variantId: v.id, erpCode: v.erpCode, title: v.product.title, ean: v.product.ean, brand: v.product.brand.name }));
}

/** «Έναρξη/Διακοπή διάθεσης» αποθέματος ανά συνεργάτη (κεντρικός διαχειριστής). Ενημερώνει και την ορατότητα (shadow) όλων των γραμμών. */
export async function setPartnerLiveStock(partnerId: string, on: boolean) {
  const user = await requirePermission("stores.partners.write");
  const p = await db.partner.findUnique({ where: { id: partnerId }, select: { liveStock: true } });
  if (!p) return { ok: false as const, error: "Ο συνεργάτης δεν βρέθηκε" };
  await db.partner.update({ where: { id: partnerId }, data: { liveStock: on } });
  await db.storeAvailability.updateMany({ where: { partnerId }, data: { shadow: !on } });
  await audit(user.id, "b2b.partner.live-stock", "Partner", partnerId, { liveStock: p.liveStock }, { liveStock: on });
  revalidatePath("/admin/synergates/antistoixisi");
  return { ok: true as const };
}

/** Λειτουργία αυτόματης αναπλήρωσης ανά συνεργάτη (κεντρικός διαχειριστής): off | propose | auto. */
export async function setPartnerAutoRestock(partnerId: string, mode: "off" | "propose" | "auto") {
  const user = await requirePermission("stores.partners.write");
  if (!["off", "propose", "auto"].includes(mode)) return { ok: false as const, error: "Άγνωστη λειτουργία" };
  const p = await db.partner.findUnique({ where: { id: partnerId }, select: { autoRestock: true } });
  if (!p) return { ok: false as const, error: "Ο συνεργάτης δεν βρέθηκε" };
  await db.partner.update({ where: { id: partnerId }, data: { autoRestock: mode } });
  await audit(user.id, "b2b.partner.auto-restock", "Partner", partnerId, { autoRestock: p.autoRestock }, { autoRestock: mode });
  revalidatePath("/admin/synergates/antistoixisi");
  return { ok: true as const };
}

/** Μαζικός ορισμός ορίων αναπλήρωσης σε όλα τα αντιστοιχισμένα προϊόντα του συνεργάτη, στο ενεργό κατάστημά του. */
export async function bulkSetRestockRules(partnerId: string, minQty: number, targetQty: number) {
  const user = await requirePermission("stores.partners.write");
  const min = Math.max(0, Math.floor(Number(minQty) || 0));
  const target = Math.max(min + 1, Math.floor(Number(targetQty) || 0));
  const store = await db.store.findFirst({ where: { partnerId, active: true }, select: { id: true } });
  if (!store) return { ok: false as const, error: "Ο συνεργάτης δεν έχει ενεργό κατάστημα" };
  const links = await db.partnerProductLink.findMany({ where: { partnerId, status: { in: ["auto", "approved"] }, variantId: { not: null } }, select: { variantId: true } });
  if (!links.length) return { ok: false as const, error: "Καμία αντιστοίχιση — τρέξε πρώτα την αντιστοίχιση" };
  for (let i = 0; i < links.length; i += 50) {
    await db.$transaction(links.slice(i, i + 50).map((l) => db.restockRule.upsert({
      where: { storeId_variantId: { storeId: store.id, variantId: l.variantId! } },
      create: { partnerId, storeId: store.id, variantId: l.variantId!, minQty: min, targetQty: target, active: true },
      update: { minQty: min, targetQty: target, active: true },
    })));
  }
  await audit(user.id, "b2b.restock.bulk-rules", "Partner", partnerId, null, { count: links.length, minQty: min, targetQty: target });
  revalidatePath("/admin/synergates/antistoixisi");
  return { ok: true as const, count: links.length };
}
