"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac/guard";
import { audit } from "@/lib/rbac/audit";
import { recordConsent } from "@/lib/gdpr/consent";
import { pushCustomerToErp, pullCustomerFromErp, searchErpCustomers, linkCustomerToErp } from "@/lib/softone/customers";
import { requestPasswordReset } from "@/lib/account/password-reset";
import { approveB2b, rejectB2b, resendB2bInvite } from "@/lib/epaggelmaties/decide";
import { geocodeCustomerAddress } from "@/lib/customers/geocode-address";
import type { ContactInput } from "@/lib/epaggelmaties/contacts-core";
import { createServiceTicket, updateServiceTicket } from "@/lib/service/tickets";

export interface CustomerInput {
  type: "individual" | "business"; email: string; firstName: string; lastName: string; company: string; vatNumber: string; doy: string; profession: string;
  phone: string; mobile: string; birthday: string; gender: string; status: "active" | "blocked"; newsletter: boolean; tags: string[]; preferredStoreId: string; loyaltyTier: string; loyaltyCard: string; notes: string;
}
export interface AddressInput { label: string; kind: string; recipient: string; street: string; number: string; floor: string; doorbell: string; city: string; zip: string; region: string; phone: string; notes: string; isDefault: boolean; isBilling: boolean; lat?: number | null; lng?: number | null }

const ev = (customerId: string, kind: string, meta: unknown, staffId: string) => db.customerEvent.create({ data: { customerId, kind, meta: meta as object, staffId } }).catch(() => null);
const paths = (id?: string) => { revalidatePath("/admin/customers"); if (id) revalidatePath(`/admin/customers/${id}`); };

export async function saveCustomer(id: string | null, input: CustomerInput) {
  const user = await requirePermission("customers.write");
  const email = input.email.trim().toLowerCase();
  if (!email || !input.firstName.trim() || !input.lastName.trim()) return { ok: false as const, error: "Email, όνομα και επώνυμο είναι υποχρεωτικά." };
  if (input.type === "business" && !input.company.trim()) return { ok: false as const, error: "Η εταιρεία χρειάζεται επωνυμία." };
  if (input.vatNumber && !/^\d{9}$/.test(input.vatNumber.trim())) return { ok: false as const, error: "Το ΑΦΜ έχει 9 ψηφία." };
  const clash = await db.customer.findUnique({ where: { email } });
  if (clash && clash.id !== id) return { ok: false as const, error: "Υπάρχει ήδη πελάτης με αυτό το email." };
  const before = id ? await db.customer.findUnique({ where: { id } }) : null;
  const data = {
    type: input.type, email, firstName: input.firstName.trim(), lastName: input.lastName.trim(), company: input.company.trim() || null, vatNumber: input.vatNumber.trim() || null, doy: input.doy.trim() || null, profession: input.profession.trim() || null,
    phone: input.phone.trim() || null, mobile: input.mobile.trim() || null, birthday: input.birthday ? new Date(input.birthday) : null, gender: input.gender || null, status: input.status, newsletter: input.newsletter, tags: input.tags, preferredStoreId: input.preferredStoreId || null, loyaltyTier: input.loyaltyTier || null, loyaltyCard: input.loyaltyCard.trim() || null, notes: input.notes.trim() || null,
  };
  const row = id ? await db.customer.update({ where: { id }, data }) : await db.customer.create({ data: { ...data, source: "store" } });
  await audit(user.id, id ? "customer.update" : "customer.create", "Customer", row.id, before ? { email: before.email, name: `${before.lastName} ${before.firstName}`, status: before.status, vat: before.vatNumber } : null, { email, name: `${data.lastName} ${data.firstName}`, status: data.status, vat: data.vatNumber });
  await ev(row.id, "profile", { by: user.name, fields: Object.keys(data).filter((k) => before && (before as Record<string, unknown>)[k] !== (data as Record<string, unknown>)[k]) }, user.id);
  if (before && before.newsletter !== data.newsletter) await db.consent.create({ data: { customerId: row.id, topic: "newsletter", channel: "email", granted: data.newsletter, source: "admin", staffId: user.id } });
  if (before?.erpTrdr && before.erpSyncStatus !== "failed") await db.customer.update({ where: { id: row.id }, data: { erpSyncStatus: "queued" } });
  paths(row.id);
  return { ok: true as const, id: row.id };
}

export async function saveAddress(customerId: string, addressId: string | null, a: AddressInput) {
  const user = await requirePermission("customers.write");
  if (!a.street.trim() || !a.city.trim() || !a.zip.trim()) return { ok: false as const, error: "Οδός, πόλη και ΤΚ είναι υποχρεωτικά." };
  const data = { label: a.label.trim() || null, kind: a.kind || "shipping", recipient: a.recipient.trim() || null, street: a.street.trim(), number: a.number.trim() || null, floor: a.floor.trim() || null, doorbell: a.doorbell.trim() || null, city: a.city.trim(), zip: a.zip.trim(), region: a.region.trim(), phone: a.phone.trim() || null, notes: a.notes.trim() || null, isDefault: a.isDefault, isBilling: a.isBilling };
  if (a.isDefault) await db.address.updateMany({ where: { customerId }, data: { isDefault: false } });
  if (a.isBilling) await db.address.updateMany({ where: { customerId }, data: { isBilling: false } });
  const row = addressId ? await db.address.update({ where: { id: addressId }, data: { ...data, ...(a.lat && a.lng ? { lat: a.lat, lng: a.lng, geoSource: "manual" } : { geoSource: null }) } }) : await db.address.create({ data: { ...data, customerId, ...(a.lat && a.lng ? { lat: a.lat, lng: a.lng, geoSource: "manual" } : {}) } });
  const geo = await geocodeCustomerAddress(row.id).catch(() => null);
  await ev(customerId, "address", { by: user.name, id: row.id, label: row.label, city: row.city, geocoded: geo?.ok ?? false, nearestStore: geo && geo.ok ? geo.nearestStore?.city : null }, user.id);
  paths(customerId);
  return { ok: true as const, id: row.id, geocoded: geo?.ok ?? false, nearestStore: geo && geo.ok ? geo.nearestStore : null };
}
export async function deleteAddress(customerId: string, addressId: string) {
  const user = await requirePermission("customers.write");
  await db.address.delete({ where: { id: addressId } });
  await ev(customerId, "address", { by: user.name, deleted: addressId }, user.id);
  paths(customerId);
  return { ok: true as const };
}

export async function setConsent(customerId: string, topic: string, channel: string, granted: boolean) {
  const user = await requirePermission("customers.write");
  await recordConsent({ customerId, topic, channel, granted, method: "admin", source: "admin", staffId: user.id, evidence: { by: user.name } });
  if (topic === "newsletter" && channel === "email") await db.customer.update({ where: { id: customerId }, data: { newsletter: granted } });
  await ev(customerId, "consent", { by: user.name, topic, channel, granted }, user.id);
  await audit(user.id, "customer.consent", "Customer", customerId, null, { topic, channel, granted });
  paths(customerId);
  return { ok: true as const };
}

export async function addNote(customerId: string, text: string, pinned: boolean) {
  const user = await requirePermission("customers.write");
  if (!text.trim()) return { ok: false as const, error: "Κενή σημείωση." };
  await db.customerNote.create({ data: { customerId, text: text.trim(), pinned, staffId: user.id, staffName: user.name ?? null } });
  await ev(customerId, "note", { by: user.name }, user.id);
  paths(customerId);
  return { ok: true as const };
}

export async function addLoyalty(customerId: string, points: number, reason: string, note: string) {
  const user = await requirePermission("customers.write");
  if (!points || !Number.isInteger(points)) return { ok: false as const, error: "Δώσε ακέραιο αριθμό πόντων (+/−)." };
  await db.$transaction([db.loyaltyTransaction.create({ data: { customerId, points, reason: reason || "manual", note: note || null, staffId: user.id } }), db.customer.update({ where: { id: customerId }, data: { loyaltyPoints: { increment: points } } })]);
  await ev(customerId, "loyalty", { by: user.name, points, reason }, user.id);
  await audit(user.id, "customer.loyalty", "Customer", customerId, null, { points, reason, note });
  paths(customerId);
  return { ok: true as const };
}

export async function saveDevice(customerId: string, deviceId: string | null, d: { brand: string; title: string; model: string; serial: string; purchasedAt: string; warrantyMonths: number; extendedUntil: string; extendedPlan: string; invoiceNo: string; notes: string }) {
  const user = await requirePermission("customers.write");
  if (!d.brand.trim() || !d.title.trim()) return { ok: false as const, error: "Μάρκα και περιγραφή είναι υποχρεωτικά." };
  const purchasedAt = d.purchasedAt ? new Date(d.purchasedAt) : null;
  const warrantyUntil = purchasedAt ? new Date(new Date(purchasedAt).setMonth(purchasedAt.getMonth() + (d.warrantyMonths || 24))) : null;
  const data = { brand: d.brand.trim(), title: d.title.trim(), model: d.model.trim() || null, serial: d.serial.trim() || null, purchasedAt, warrantyMonths: d.warrantyMonths || 24, warrantyUntil, extendedUntil: d.extendedUntil ? new Date(d.extendedUntil) : null, extendedPlan: d.extendedPlan.trim() || null, invoiceNo: d.invoiceNo.trim() || null, notes: d.notes.trim() || null, registeredBy: "staff" };
  const row = deviceId ? await db.customerDevice.update({ where: { id: deviceId }, data }) : await db.customerDevice.create({ data: { ...data, customerId } });
  await ev(customerId, "device", { by: user.name, id: row.id, title: row.title }, user.id);
  paths(customerId);
  return { ok: true as const, id: row.id };
}

export async function updateTicket(customerId: string, ticketId: string, patch: { status?: string; scheduledAt?: string; slot?: string; technician?: string; note?: string; erpJob?: string; notify?: boolean }) {
  const user = await requirePermission("service.tickets.write");
  // ίδια λογική με την ουρά service: έλεγχος μετάβασης, πορεία, email στον πελάτη
  const r = await updateServiceTicket(ticketId, { ...patch, scheduledAt: patch.scheduledAt === undefined ? undefined : patch.scheduledAt || null }, { name: user.name ?? "staff", staffId: user.id });
  paths(customerId);
  return r.ok ? { ok: true as const } : r;
}

export async function createTicket(customerId: string, t: { kind: string; description: string; deviceId: string; mode: string; scheduledAt: string; slot: string; storeId: string }) {
  const user = await requirePermission("service.tickets.write");
  if (!t.description.trim()) return { ok: false as const, error: "Περιέγραψε το αίτημα." };
  const scheduledAt = t.scheduledAt ? new Date(t.scheduledAt) : null;
  const row = await createServiceTicket({ customerId, kind: t.kind || "repair", description: t.description, deviceId: t.deviceId || null, mode: t.mode || null, scheduledAt: scheduledAt && !isNaN(+scheduledAt) ? scheduledAt : null, slot: t.slot || null, storeId: t.storeId || null, note: "Καταχώρηση από διαχείριση", by: { name: user.name ?? "staff", staffId: user.id } });
  paths(customerId);
  return { ok: true as const, id: row.id };
}

/* ---------- ERP ---------- */
export async function b2bApprove(customerId: string) {
  const user = await requirePermission("customers.write");
  const r = await approveB2b(customerId, user.id);
  await audit(user.id, "customer.b2b.approve", "Customer", customerId, null, r);
  paths(customerId);
  return r;
}
export async function b2bReject(customerId: string, reason?: string) {
  const user = await requirePermission("customers.write");
  const r = await rejectB2b(customerId, user.id, reason);
  await audit(user.id, "customer.b2b.reject", "Customer", customerId, null, r);
  paths(customerId);
  return r;
}

export async function b2bResend(customerId: string) {
  const user = await requirePermission("customers.write");
  const r = await resendB2bInvite(customerId, user.id);
  await audit(user.id, "customer.b2b.invite", "Customer", customerId, null, r);
  paths(customerId);
  return r;
}

/* ---------- Επαγγελματίες: επαφές και υποκαταστήματα ---------- */

/** Γράφουμε στο SoftOne μόνο με τη ρύθμιση «Αποστολή επαγγελματιών στο SoftOne» ανοιχτή. */
async function b2bCanWrite() {
  const { getSetting } = await import("@/lib/settings/store");
  return (await getSetting("softone")).data.b2bErpWrite === true;
}

/**
 * Νέα επαφή επαγγελματία. Μένει πάντα στη βάση μας· φεύγει στο SoftOne (PRSNOUT) μόνο όταν
 * ο διακόπτης είναι ανοιχτός και ο πελάτης έχει καρτέλα — αλλιώς περιμένει σε ουρά.
 */
export async function b2bAddContact(customerId: string, input: ContactInput) {
  const user = await requirePermission("customers.write");
  const { contactError, contactFields } = await import("@/lib/epaggelmaties/contacts-core");
  const bad = contactError(input);
  if (bad) return { ok: false as const, error: bad };
  const f = contactFields(input);
  if (f.isPrimary) await db.customerContact.updateMany({ where: { customerId, isPrimary: true }, data: { isPrimary: false } });
  const c = await db.customerContact.create({ data: { ...f, customerId } });
  await ev(customerId, "b2b-contact", { by: user.name, name: `${f.firstName} ${f.lastName}`, role: f.role }, user.id);
  let erp: { ok: boolean; error?: string } | null = null;
  if (await b2bCanWrite()) {
    const { pushContactToErp } = await import("@/lib/softone/contacts");
    const r = await pushContactToErp(c.id, user.id);
    erp = r.ok ? { ok: true } : { ok: false, error: r.error };
  }
  await audit(user.id, "customer.b2b.contact", "Customer", customerId, null, { contactId: c.id, erp });
  paths(customerId);
  return { ok: true as const, erp };
}

/** Διαγραφή επαφής από το e-shop. Στο SoftOne δεν σβήνουμε τίποτα — το κάνει άνθρωπος εκεί. */
export async function b2bRemoveContact(customerId: string, contactId: string) {
  const user = await requirePermission("customers.write");
  const c = await db.customerContact.findUnique({ where: { id: contactId }, select: { customerId: true, firstName: true, lastName: true, s1Prsn: true } });
  if (!c || c.customerId !== customerId) return { ok: false as const, error: "Η επαφή δεν βρέθηκε." };
  await db.customerContact.delete({ where: { id: contactId } });
  await ev(customerId, "b2b-contact", { by: user.name, removed: `${c.firstName} ${c.lastName}`, prsn: c.s1Prsn }, user.id);
  await audit(user.id, "customer.b2b.contact.remove", "Customer", customerId, { contactId, prsn: c.s1Prsn }, null);
  paths(customerId);
  return { ok: true as const, inErp: !!c.s1Prsn };
}

/**
 * Νέο υποκατάστημα: διεύθυνση του πελάτη (όχι τιμολόγησης) + σημείο στον χάρτη από τη διεύθυνση.
 * Στο SoftOne γίνεται γραμμή CUSBRANCH με τις συντεταγμένες, μέσω της κανονικής αποστολής πελάτη.
 */
export async function b2bAddBranch(customerId: string, input: { label: string; street: string; number: string; zip: string; city: string; phone: string; notes: string }) {
  const user = await requirePermission("customers.write");
  if (!input.label.trim()) return { ok: false as const, error: "Δώσε μια περιγραφή (π.χ. «Ξενοδοχείο Μύκονος»)." };
  if (!input.street.trim() || !input.city.trim()) return { ok: false as const, error: "Συμπλήρωσε διεύθυνση και πόλη." };
  if (input.zip.replace(/\D/g, "").length !== 5) return { ok: false as const, error: "Ο ταχυδρομικός κώδικας θέλει 5 ψηφία." };
  const { regionFromZip } = await import("@/lib/stores/import");
  const zip = input.zip.replace(/\D/g, "");
  const a = await db.address.create({
    data: {
      customerId, label: input.label.trim().slice(0, 25), kind: "branch", recipient: input.label.trim().slice(0, 64),
      street: input.street.trim(), number: input.number.trim() || null, zip, city: input.city.trim(),
      region: regionFromZip(zip) ?? "", phone: input.phone.replace(/[^\d+ ]/g, "").trim() || null, notes: input.notes.trim() || null,
    },
  });
  const geo = await geocodeCustomerAddress(a.id, { force: true }).catch(() => ({ ok: false as const, error: "Ο χάρτης δεν απάντησε." }));
  await ev(customerId, "b2b-branch", { by: user.name, label: a.label, city: a.city, geo: geo.ok }, user.id);
  let erp: { ok: boolean; error?: string } | null = null;
  if (await b2bCanWrite()) {
    const r = await pushCustomerToErp(customerId, user.id);
    erp = r.ok ? { ok: true } : { ok: false, error: "error" in r ? String(r.error) : "αποτυχία" };
  }
  await audit(user.id, "customer.b2b.branch", "Customer", customerId, null, { addressId: a.id, erp });
  paths(customerId);
  return { ok: true as const, geo: geo.ok, erp };
}

export async function erpPush(customerId: string) {
  const user = await requirePermission("customers.write");
  const r = await pushCustomerToErp(customerId, user.id);
  await audit(user.id, "customer.erp.push", "Customer", customerId, null, r);
  paths(customerId);
  return r;
}
export async function erpPull(customerId: string) {
  const user = await requirePermission("customers.write");
  const r = await pullCustomerFromErp(customerId, user.id);
  paths(customerId);
  return r.ok ? { ok: true as const, name: r.row.NAME, code: r.row.CODE } : r;
}
export async function erpSearch(q: { afm?: string; email?: string; name?: string }) {
  await requirePermission("customers.write");
  try { return { ok: true as const, rows: await searchErpCustomers(q) }; } catch (e) { return { ok: false as const, error: e instanceof Error ? e.message : "Αποτυχία" }; }
}
export async function erpLink(customerId: string, trdr: string) {
  const user = await requirePermission("customers.write");
  const r = await linkCustomerToErp(customerId, trdr, user.id);
  await audit(user.id, "customer.erp.link", "Customer", customerId, null, { trdr, ok: r.ok });
  paths(customerId);
  return r.ok ? { ok: true as const } : r;
}

/* ---------- GDPR ---------- */
export async function gdprExport(customerId: string) {
  const user = await requirePermission("customers.export");
  const c = await db.customer.findUniqueOrThrow({ where: { id: customerId }, include: { addresses: true, consents: true, devices: true, tickets: true, loyalty: true, orders: { include: { lines: true } }, social: true, wishlists: { include: { items: true } }, events: true } });
  const { passwordHash, notes, ...rest } = c; void passwordHash; void notes;
  await ev(customerId, "gdpr-export", { by: user.name }, user.id);
  await audit(user.id, "customer.gdpr.export", "Customer", customerId, null, { by: user.name });
  return { ok: true as const, json: JSON.stringify({ exportedAt: new Date().toISOString(), customer: rest }, null, 2) };
}
export async function gdprAnonymise(customerId: string) {
  const user = await requirePermission("customers.write");
  const c = await db.customer.findUniqueOrThrow({ where: { id: customerId } });
  const stub = `anon-${c.id.slice(-8)}`;
  await db.$transaction([
    db.customer.update({ where: { id: customerId }, data: { email: `${stub}@anonymised.invalid`, firstName: "Ανώνυμος", lastName: "Πελάτης", company: null, vatNumber: null, doy: null, phone: null, mobile: null, birthday: null, gender: null, profession: null, passwordHash: null, loyaltyCard: null, notes: null, tags: [...c.tags.filter((t) => t !== "demo"), "anonymised"], status: "anonymised", newsletter: false, anonymisedAt: new Date() } }),
    db.address.deleteMany({ where: { customerId } }),
    db.socialAccount.deleteMany({ where: { customerId } }),
    db.savedCard.deleteMany({ where: { customerId } }),
    db.customerDevice.updateMany({ where: { customerId }, data: { serial: null, notes: null } }),
    db.consent.create({ data: { customerId, topic: "newsletter", channel: "email", granted: false, source: "admin", staffId: user.id, textVersion: "gdpr-erase" } }),
  ]);
  await ev(customerId, "gdpr-anonymise", { by: user.name }, user.id);
  await audit(user.id, "customer.gdpr.anonymise", "Customer", customerId, { email: c.email }, { status: "anonymised" });
  paths(customerId);
  return { ok: true as const };
}

/** Staff-initiated password reset: sends the OTP email to the customer (the staff never sees the code). */
export async function sendPasswordReset(customerId: string) {
  const user = await requirePermission("customers.write");
  const c = await db.customer.findUniqueOrThrow({ where: { id: customerId } });
  if (!c.email) return { ok: false as const, error: "Ο πελάτης δεν έχει email — πρόσθεσε πρώτα email στο προφίλ." };
  const r = await requestPasswordReset(c.email, { staffId: user.id });
  await audit(user.id, "customer.password.reset-request", "Customer", customerId, null, { throttled: r.throttled });
  paths(customerId);
  return r.throttled ? { ok: false as const, error: "Πολλά αιτήματα — δοκίμασε σε 15 λεπτά." } : { ok: true as const };
}

export async function regeocodeAddress(customerId: string, addressId: string) {
  await requirePermission("customers.write");
  const r = await geocodeCustomerAddress(addressId, { force: true });
  paths(customerId);
  return r;
}

/** Η γρήγορη εικόνα ενός πελάτη για το άνοιγμα γραμμής στη λίστα (μόνο ανάγνωση). */
export async function customerPeekAction(id: string) {
  await requirePermission("customers.read");
  const { customerPeek } = await import("@/lib/customers/peek");
  return customerPeek(id);
}

/** Τα στοιχεία του πελάτη για τη γρήγορη διόρθωση από τη λίστα (ίδια μορφή με την πλήρη καρτέλα → saveCustomer). */
export async function customerFormAction(id: string): Promise<(CustomerInput & { id: string; erpLinked: boolean }) | null> {
  await requirePermission("customers.write");
  const c = await db.customer.findUnique({ where: { id } });
  if (!c) return null;
  return {
    id: c.id, erpLinked: !!c.erpTrdr, type: c.type === "business" ? "business" : "individual", email: c.email ?? "", firstName: c.firstName, lastName: c.lastName, company: c.company ?? "", vatNumber: c.vatNumber ?? "", doy: c.doy ?? "", profession: c.profession ?? "",
    phone: c.phone ?? "", mobile: c.mobile ?? "", birthday: c.birthday ? c.birthday.toISOString().slice(0, 10) : "", gender: c.gender ?? "", status: c.status === "blocked" ? "blocked" : "active", newsletter: c.newsletter, tags: c.tags,
    preferredStoreId: c.preferredStoreId ?? "", loyaltyTier: c.loyaltyTier ?? "", loyaltyCard: c.loyaltyCard ?? "", notes: c.notes ?? "",
  };
}

/** Γεωδεδομένα από τη διεύθυνση: ξανά γεωκωδικοποίηση όλων των διευθύνσεων του πελάτη και κοντινότερο κατάστημα. */
export async function geocodeCustomerAction(customerId: string) {
  await requirePermission("customers.write");
  const list = await db.address.findMany({ where: { customerId }, select: { id: true, city: true } });
  if (!list.length) return { ok: false as const, error: "Ο πελάτης δεν έχει διεύθυνση." };
  let done = 0;
  const failed: string[] = [];
  for (const a of list) { const r = await geocodeCustomerAddress(a.id, { force: true }); if (r.ok) done++; else failed.push(`${a.city}: ${r.error}`); }
  paths(customerId);
  return { ok: true as const, total: list.length, done, failed };
}

/* ---------- ΑΑΔΕ (afm2info) ---------- */
/** Σύγκριση των στοιχείων του πελάτη με το μητρώο ΑΑΔΕ (μόνο ανάγνωση). */
export async function aadeCheckAction(customerId: string) {
  await requirePermission("customers.read");
  const { aadeCheck } = await import("@/lib/customers/aade-refresh");
  return aadeCheck(customerId);
}

/**
 * Εφαρμογή στοιχείων ΑΑΔΕ: πάντα στο e-shop· στο SoftOne μόνο όταν το ζητήσει ρητά ο χρήστης (`toErp`), οπότε
 * ακολουθεί η ίδια εγγραφή με την «Ενημέρωση SoftOne από e-shop».
 */
export async function aadeApplyAction(customerId: string, keys: ("company" | "doy" | "profession" | "address")[], toErp: boolean) {
  const user = await requirePermission("customers.write");
  const { aadeApply } = await import("@/lib/customers/aade-refresh");
  const r = await aadeApply(customerId, keys);
  if (!r.ok) return r;
  if (r.addressId) await geocodeCustomerAddress(r.addressId, { force: true }).catch(() => null);
  await audit(user.id, "customer.aade.refresh", "Customer", customerId, null, { fields: r.changed, toErp });
  await ev(customerId, "profile", { by: user.name, source: "ΑΑΔΕ", fields: r.changed }, user.id);
  let erp: { ok: boolean; error?: string } | null = null;
  if (toErp) { const p = await pushCustomerToErp(customerId, user.id); erp = p.ok ? { ok: true } : { ok: false, error: "error" in p ? String(p.error) : "αποτυχία" }; await audit(user.id, "customer.erp.push", "Customer", customerId, null, p); }
  paths(customerId);
  return { ok: true as const, changed: r.changed, erp, erpLinked: r.erpLinked };
}

/** Έλεγχος πριν την αποστολή στο SoftOne: τι θα σταλεί και τι λείπει (μόνο ανάγνωση, χωρίς κλήση στο SoftOne). */
export async function erpPreflightAction(customerId: string) {
  await requirePermission("customers.read");
  const { erpPreflight } = await import("@/lib/softone/customers");
  const p = await erpPreflight(customerId);
  if (!p) return null;
  const [tax, dist] = await Promise.all([
    p.row.IRSDATA ? db.taxOffice.findFirst({ where: { s1Id: p.row.IRSDATA }, select: { name: true } }) : null,
    p.row.DISTRICT ? db.district.findFirst({ where: { s1Id: p.row.DISTRICT }, select: { name: true } }) : null,
  ]);
  return { ...p, labels: { IRSDATA: tax?.name ?? null, DISTRICT: dist?.name ?? null } };
}

/** Πορεία στο SoftOne μιας παλιάς αγοράς (Purchase). Το FINDOC από τη βάση μας, όχι από τον browser. Μόνο αναγνώσεις. */
export async function purchaseChainAction(purchaseId: string) {
  await requirePermission("customers.read");
  const p = await db.purchase.findUnique({ where: { id: purchaseId }, select: { s1Findoc: true } });
  if (!p?.s1Findoc) return { ok: false as const, reason: "not-sent" as const };
  const { chainFor } = await import("@/lib/softone/order-chain");
  return chainFor(p.s1Findoc);
}
