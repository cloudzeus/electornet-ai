import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { regionFromZip } from "@/lib/stores/import";
import type { B2bApplication } from "./apply-core";
import { canApprove, needsInvite } from "./decide-core";

const INVITE_DAYS = 7;

/** Η αίτηση όπως την υπέβαλε ο επαγγελματίας· ζει στο CustomerEvent μέχρι την έγκριση. */
async function applicationOf(customerId: string): Promise<B2bApplication | null> {
  const ev = await db.customerEvent.findFirst({ where: { customerId, kind: "b2b-applied" }, orderBy: { at: "desc" }, select: { meta: true } });
  const m = ev?.meta as Partial<B2bApplication> | null | undefined;
  return m?.afm && m.company ? (m as B2bApplication) : null;
}

/**
 * Σύνδεσμος μιας χρήσης για να ορίσει κωδικό. Γράφεται ως PasswordReset ΗΔΗ επιβεβαιωμένο
 * (`verifiedAt`), ώστε η υπάρχουσα `resetPassword(token, password)` να δουλεύει αυτούσια —
 * χωρίς κωδικό μιας χρήσης, γιατί τον σύνδεσμο τον στέλνουμε εμείς στο επιβεβαιωμένο email.
 */
export async function issueB2bInvite(customerId: string): Promise<{ url: string; days: number }> {
  const c = await db.customer.findUniqueOrThrow({ where: { id: customerId }, select: { email: true } });
  await db.passwordReset.updateMany({ where: { customerId, usedAt: null }, data: { expiresAt: new Date() } });
  const token = randomBytes(32).toString("base64url");
  await db.passwordReset.create({
    data: { customerId, email: c.email ?? "", codeHash: "", token, verifiedAt: new Date(), expiresAt: new Date(Date.now() + INVITE_DAYS * 86400000) },
  });
  const { publicOrigin } = await import("@/lib/account/oauth-flow");
  return { url: `${await publicOrigin()}/epaggelmaties/kodikos/${token}`, days: INVITE_DAYS };
}

/**
 * Έγκριση: ΤΩΡΑ γράφονται τα στοιχεία της εταιρείας στην καρτέλα του πελάτη (μέχρι τώρα ζούσαν μόνο
 * στο CustomerEvent), και η έδρα γίνεται διεύθυνση τιμολόγησης. Αν δεν έχει κωδικό, φεύγει σύνδεσμος.
 */
export async function approveB2b(customerId: string, staffId: string): Promise<{ ok: true; invited: boolean } | { ok: false; error: string }> {
  const c = await db.customer.findUnique({ where: { id: customerId }, select: { id: true, email: true, firstName: true, status: true, b2bStatus: true, passwordHash: true, vatNumber: true, company: true } });
  if (!c) return { ok: false, error: "Ο πελάτης δεν βρέθηκε." };
  if (!canApprove(c)) return { ok: false, error: c.status !== "active" ? "Ο λογαριασμός δεν είναι ενεργός — δεν εγκρίνεται." : "Δεν υπάρχει αίτηση που εκκρεμεί." };
  const app = await applicationOf(customerId);
  if (!app) return { ok: false, error: "Δεν βρέθηκαν τα στοιχεία της αίτησης." };

  await db.customer.update({
    where: { id: customerId },
    data: { b2bStatus: "approved", type: "business", company: app.company, vatNumber: app.afm, doy: app.doy, profession: app.activity },
  });
  if (app.street && app.city && app.zip) {
    const has = await db.address.findFirst({ where: { customerId, isBilling: true }, select: { id: true } });
    if (!has) await db.address.create({ data: { customerId, label: "Έδρα", kind: "billing", isBilling: true, isDefault: false, recipient: app.company, street: app.street, city: app.city, zip: app.zip, region: regionFromZip(app.zip) ?? "", phone: app.phone } });
  }

  const invited = needsInvite(c);
  const invite = invited ? await issueB2bInvite(customerId) : null;
  await db.customerEvent.create({ data: { customerId, kind: "b2b-approved", staffId, meta: { invited, afm: app.afm, company: app.company } } }).catch(() => null);
  if (c.email) {
    const { sendMail } = await import("@/lib/email/send");
    const { renderTemplate } = await import("@/lib/email/templates");
    const m = await renderTemplate("b2b-approved", { firstName: c.firstName, company: app.company, url: invite?.url ?? null, days: invite?.days ?? 0 });
    await sendMail({ to: c.email, template: "b2b-approved", meta: { customerId }, ...m }).catch(() => null);
  }
  return { ok: true, invited };
}

/** Απόρριψη: ουδέτερο κείμενο, χωρίς αιτιολογία προς τον πελάτη· ο λόγος μένει εσωτερικά. */
export async function rejectB2b(customerId: string, staffId: string, reason?: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const c = await db.customer.findUnique({ where: { id: customerId }, select: { email: true, firstName: true, b2bStatus: true } });
  if (!c) return { ok: false, error: "Ο πελάτης δεν βρέθηκε." };
  if (c.b2bStatus !== "pending") return { ok: false, error: "Δεν υπάρχει αίτηση που εκκρεμεί." };
  await db.customer.update({ where: { id: customerId }, data: { b2bStatus: "rejected" } });
  await db.customerEvent.create({ data: { customerId, kind: "b2b-rejected", staffId, meta: { reason: reason ?? null } } }).catch(() => null);
  if (c.email) {
    const { sendMail } = await import("@/lib/email/send");
    const { renderTemplate } = await import("@/lib/email/templates");
    const m = await renderTemplate("b2b-rejected", { firstName: c.firstName });
    await sendMail({ to: c.email, template: "b2b-rejected", meta: { customerId }, ...m }).catch(() => null);
  }
  return { ok: true };
}

/** Νέος σύνδεσμος κωδικού σε ήδη εγκεκριμένο επαγγελματία (ο προηγούμενος έληξε ή χάθηκε). */
export async function resendB2bInvite(customerId: string, staffId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const c = await db.customer.findUnique({ where: { id: customerId }, select: { email: true, firstName: true, company: true, b2bStatus: true, passwordHash: true } });
  if (!c) return { ok: false, error: "Ο πελάτης δεν βρέθηκε." };
  if (c.b2bStatus !== "approved") return { ok: false, error: "Ο λογαριασμός δεν είναι εγκεκριμένος." };
  if (!needsInvite(c)) return { ok: false, error: "Ο πελάτης έχει ήδη κωδικό — ας χρησιμοποιήσει το «Ξέχασα τον κωδικό»." };
  if (!c.email) return { ok: false, error: "Ο πελάτης δεν έχει email." };
  const invite = await issueB2bInvite(customerId);
  const { sendMail } = await import("@/lib/email/send");
  const { renderTemplate } = await import("@/lib/email/templates");
  const m = await renderTemplate("b2b-approved", { firstName: c.firstName, company: c.company ?? "", url: invite.url, days: invite.days });
  await sendMail({ to: c.email, template: "b2b-approved", meta: { customerId }, ...m });
  await db.customerEvent.create({ data: { customerId, kind: "b2b-invite", staffId, meta: { days: invite.days } } }).catch(() => null);
  return { ok: true };
}
