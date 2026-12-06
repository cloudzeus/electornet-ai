import "server-only";
import { createHash } from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";
import { db } from "@/lib/db";
import { rateLimiter } from "@/lib/account/profile-core";
import { isValidAfm } from "@/lib/aade/afm-core";
import { lookupAfm } from "@/lib/aade/vat";
import { aadeIsActive, aadeLookupError, applicationFromAade, applyFlag, confirmOutcome, duplicateAfmBlocks, isMemberAfm, type B2bApplication } from "./apply-core";

/**
 * Αίτηση επαγγελματικού λογαριασμού, βήμα 1: ελέγχουμε το ΑΦΜ στο μητρώο και στέλνουμε σύνδεσμο
 * επιβεβαίωσης. ΤΙΠΟΤΑ δεν γράφεται στη βάση εδώ — η αίτηση ταξιδεύει μέσα σε κρυπτογραφημένο token,
 * ίδιο μοτίβο με τη λιανική εγγραφή, ώστε κανείς να μη φτιάχνει εγγραφές με ξένο email.
 */
const AUD = "b2b-apply", HOURS = 24;
const sealKey = () => createHash("sha256").update(process.env.AUTH_SECRET ?? "dev-secret").digest();
const applyLimit = rateLimiter(5, 3600000);
const SAME_ANSWER = (email: string) => ({ ok: true as const, sentTo: email, hours: HOURS });

export async function applyForB2b(input: {
  afm: string; firstName: string; lastName: string; email: string; phone: string; acceptTerms: boolean; origin: string;
}): Promise<{ ok: true; sentTo: string; hours: number } | { ok: false; error: string }> {
  const email = input.email.trim().toLowerCase();
  if (!input.firstName.trim() || !input.lastName.trim()) return { ok: false, error: "Συμπλήρωσε όνομα και επώνυμο." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Το email δεν φαίνεται σωστό." };
  if (input.phone.replace(/\D+/g, "").length < 10) return { ok: false, error: "Το τηλέφωνο επικοινωνίας θέλει 10 ψηφία." };
  if (!input.acceptTerms) return { ok: false, error: "Χρειάζεται η αποδοχή των όρων χρήσης." };
  if (!isValidAfm(input.afm)) return { ok: false, error: "Ο ΑΦΜ δεν είναι έγκυρος." };

  const { captureEvidence } = await import("@/lib/gdpr/evidence");
  const ev = await captureEvidence();
  // και τα δύο κλειδιά μετράνε πάντα (όχι ||), ώστε να μη στέλνουμε σωρό email σε ξένη διεύθυνση
  if ([applyLimit.hit(`e:${email}`), applyLimit.hit(`i:${ev.ip ?? "?"}`)].some(Boolean))
    return { ok: false, error: "Στείλαμε ήδη αρκετά email επιβεβαίωσης. Δοκίμασε ξανά σε μία ώρα." };

  const look = await lookupAfm(input.afm);
  const lookErr = aadeLookupError(look);
  if (lookErr || !look.ok) return { ok: false, error: lookErr ?? "Δεν μπορέσαμε να ελέγξουμε το ΑΦΜ." };
  if (!aadeIsActive(look.company)) return { ok: false, error: "Το μητρώο της ΑΑΔΕ δεν δείχνει ενεργή επιχείρηση με αυτό το ΑΦΜ." };

  const app = applicationFromAade(look.company, { firstName: input.firstName, lastName: input.lastName, email, phone: input.phone });

  // Μέλος ή ΑΦΜ που κρατά ήδη άλλος επαγγελματικός λογαριασμός: ο χρήστης βλέπει ΤΗΝ ΙΔΙΑ απάντηση
  // (καμία αποκάλυψη για το ποιος είναι πελάτης μας) και η ροή συνεχίζει κανονικά· η προειδοποίηση
  // ταξιδεύει μαζί με την αίτηση, φαίνεται στην καρτέλα και αποφασίζει άνθρωπος.
  const partners = await db.partner.findMany({ where: { afm: { not: null } }, select: { afm: true } });
  const sameAfm = await db.customer.findMany({ where: { vatNumber: app.afm }, select: { vatNumber: true, b2bStatus: true } });
  app.flag = applyFlag({
    isMember: isMemberAfm(app.afm, new Set(partners.map((p) => (p.afm ?? "").replace(/\D+/g, "")))),
    duplicate: duplicateAfmBlocks(app.afm, sameAfm),
  });

  const token = await new EncryptJWT({ ...app })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" }).setAudience(AUD).setIssuedAt().setExpirationTime(`${HOURS}h`)
    .encrypt(sealKey());
  const { sendMail } = await import("@/lib/email/send");
  const { renderTemplate } = await import("@/lib/email/templates");
  const m = await renderTemplate("b2b-verify", { firstName: app.firstName, company: app.company, verifyUrl: `${input.origin}/api/epaggelmaties/verify?token=${encodeURIComponent(token)}` });
  try { await sendMail({ to: email, template: "b2b-verify", ...m }); }
  catch { return { ok: false, error: "Δεν μπορέσαμε να στείλουμε το email επιβεβαίωσης. Δοκίμασε ξανά σε λίγο." }; }
  return SAME_ANSWER(email);
}

/**
 * Βήμα 2 (ο σύνδεσμος του email): τώρα πρώτη φορά αγγίζουμε τη βάση. Τα στοιχεία της εταιρείας ΔΕΝ
 * γράφονται στον πελάτη — μένουν στο CustomerEvent μέχρι να εγκρίνει ο διαχειριστής.
 */
export async function confirmB2bApplication(token: string): Promise<{ ok: true; customerId: string; already: boolean } | { ok: false; error: string }> {
  let app: B2bApplication;
  try {
    const { payload } = await jwtDecrypt(token, sealKey(), { audience: AUD, keyManagementAlgorithms: ["dir"], contentEncryptionAlgorithms: ["A256GCM"] });
    app = payload as unknown as B2bApplication;
    if (!app.email || !app.afm || !app.company) return { ok: false, error: "expired" };
  } catch { return { ok: false, error: "expired" }; }

  const found = await db.customer.findUnique({ where: { email: app.email }, select: { id: true, b2bStatus: true } });
  const wasRejected = found?.b2bStatus === "rejected";
  const outcome = confirmOutcome(found ? { customerId: found.id, b2bStatus: found.b2bStatus } : null);
  if (outcome === "already") return { ok: true, customerId: found!.id, already: true };

  const now = new Date();
  let customerId: string;
  if (outcome === "flag") {
    // υπάρχων πελάτης λιανικής: ΜΟΝΟ η σήμανση· όνομα, τηλέφωνο, ΑΦΜ του μένουν ως είναι
    await db.customer.update({ where: { id: found!.id }, data: { b2bStatus: "pending", b2bAppliedAt: now } });
    customerId = found!.id;
  } else {
    const created = await db.customer.create({
      data: { email: app.email, firstName: app.firstName, lastName: app.lastName, phone: app.phone, type: "business", source: "web", emailVerifiedAt: now, b2bStatus: "pending", b2bAppliedAt: now },
    }).catch((e: { code?: string }) => (e?.code === "P2002" ? null : Promise.reject(e)));
    if (!created) { // δύο αιτήσεις με το ίδιο email ταυτόχρονα: η δεύτερη βρίσκει τον πελάτη της πρώτης
      const again = await db.customer.findUnique({ where: { email: app.email }, select: { id: true } });
      return again ? { ok: true, customerId: again.id, already: true } : { ok: false, error: "expired" };
    }
    customerId = created.id;
  }

  await db.customerEvent.create({ data: { customerId, kind: "b2b-applied", meta: { ...app } } }).catch(() => null);
  const note = outcome === "flag" ? (wasRejected ? "Νέα αίτηση μετά από προηγούμενη απόρριψη." : "Υπάρχων πελάτης λιανικής ζητά επαγγελματικό λογαριασμό.") : null;
  await notifyStaff(app, [app.flag, note].filter(Boolean).join(" · ") || null);
  return { ok: true, customerId, already: false };
}

/** Ειδοποίηση προσωπικού. Ποτέ δεν μπλοκάρει τη ροή του χρήστη. */
async function notifyStaff(app: B2bApplication, flag: string | null) {
  try {
    const { staffTo } = await import("@/lib/orders/staff-mail");
    const { sendMail } = await import("@/lib/email/send");
    const { renderTemplate } = await import("@/lib/email/templates");
    const m = await renderTemplate("b2b-staff-new", { company: app.company, afm: app.afm, doy: app.doy, activity: app.activity, city: app.city, contact: `${app.firstName} ${app.lastName}`, email: app.email, phone: app.phone, flag });
    for (const to of staffTo()) await sendMail({ to, template: "b2b-staff-new", ...m });
  } catch { /* η αίτηση δεν χάνεται αν πέσει το email */ }
}
