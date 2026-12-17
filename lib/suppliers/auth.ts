import "server-only";
import bcrypt from "bcryptjs";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { headers } from "next/headers";
import { after } from "next/server";
import { db } from "@/lib/db";
import { maskEmail } from "@/lib/auth/otp";
import { sendSupplierMail } from "./mail";
import { createSupplierSession } from "./session";
import { readLink } from "./token";

/** Είσοδος προμηθευτή χωρίς λογαριασμό: 6 ψηφία στο email του. Ίδιοι κανόνες με την πύλη συνεργατών, στη βάση μόνο hash. */
export const OTP_MIN = 10;
const TRIES = 5, PER_EMAIL = 5, PER_IP = 30, WINDOW = 15 * 60_000;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const EXPIRED = "Αυτός ο κωδικός δεν ισχύει πια. Πατήστε το κουμπί και θα σας στείλουμε αμέσως καινούργιο.";

type Start = { ok: true; challengeId: string; masked: string } | { ok: false; error: string };

export async function startSupplierLogin(input: { email?: string; link?: string }): Promise<Start> {
  const link = input.link ? await readLink(input.link) : null;
  const typed = (input.email ?? "").trim().toLowerCase();
  const where = link ? { id: link.contactId, active: true } : typed ? { email: typed, active: true } : null;
  const contact = where && (await db.supplierContact.findFirst({ where, include: { supplier: { select: { name: true } } } }));
  if (input.link && !contact) return { ok: false, error: "Ο σύνδεσμος της πρόσκλησης δεν ισχύει πια, αλλά μπορείτε να μπείτε κανονικά με το email σας." };
  const email = contact?.email ?? typed;
  if (!email) return { ok: false, error: "Γράψτε το email σας." };

  // η τελευταία διεύθυνση είναι του δικού μας proxy· ό,τι προηγείται μπορεί να το γράψει ο επισκέπτης
  const ip = ((await headers()).get("x-forwarded-for") ?? "").split(",").at(-1)?.trim() || null;
  const since = { gte: new Date(Date.now() - WINDOW) };
  const [mine, fromIp] = await Promise.all([db.supplierToken.count({ where: { email, createdAt: since } }), ip ? db.supplierToken.count({ where: { ip, createdAt: since } }) : 0]);
  if (mine >= PER_EMAIL || fromIp >= PER_IP) return { ok: false, error: "Σας έχουμε στείλει ήδη αρκετούς κωδικούς. Κοιτάξτε τον τελευταίο στο email σας, ή δοκιμάστε ξανά σε 15 λεπτά." };

  const challengeId = randomBytes(24).toString("base64url"), code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  // άγνωστο email: ίδια γραμμή, ίδια απάντηση, κανένα email — δεν φαίνεται ποιοι είναι προμηθευτές μας
  await db.$transaction([
    db.supplierToken.updateMany({ where: { email, usedAt: null }, data: { usedAt: new Date() } }),
    db.supplierToken.create({ data: { email, tokenHash: sha(challengeId), codeHash: await bcrypt.hash(code, 8), expiresAt: new Date(Date.now() + OTP_MIN * 60_000), ip } }),
  ]);
  if (contact) {
    const send = () => sendSupplierMail(contact.email, "supplier-otp", { supplier: contact.supplier.name, code, minutes: OTP_MIN });
    if (link) {
      const r = await send();
      if (!r.ok) return { ok: false, error: "Δεν μπορέσαμε να στείλουμε τον κωδικό. Δοκιμάστε ξανά σε λίγο." };
    } else after(async () => { await send(); }); // δεν περιμένουμε την αποστολή: ο χρόνος θα πρόδιδε ποια email υπάρχουν
  }
  return { ok: true, challengeId, masked: maskEmail(email) };
}

export async function finishSupplierLogin(challengeId: string, code: string): Promise<{ ok: true } | { ok: false; error: string; restart?: boolean }> {
  const tokenHash = sha(challengeId);
  const live = { tokenHash, usedAt: null, expiresAt: { gt: new Date() } };
  // η προσπάθεια μετρά ΠΡΙΝ από τον έλεγχο, ώστε ταυτόχρονες δοκιμές να μην ξεπερνούν το όριο
  const took = await db.supplierToken.updateMany({ where: { ...live, attempts: { lt: TRIES } }, data: { attempts: { increment: 1 } } });
  if (!took.count) return { ok: false, error: EXPIRED, restart: true };
  const t = await db.supplierToken.findUniqueOrThrow({ where: { tokenHash } });
  if (!/^\d{6}$/.test(code) || !(await bcrypt.compare(code, t.codeHash))) {
    const left = TRIES - t.attempts;
    return left > 0 ? { ok: false, error: `Ο κωδικός δεν ταιριάζει με αυτόν που σας στείλαμε. Κοιτάξτε τον ξανά στο email, έχετε ακόμη ${left === 1 ? "1 προσπάθεια" : `${left} προσπάθειες`}.` } : { ok: false, error: "Πολλές λάθος προσπάθειες. Ζητήστε νέο κωδικό.", restart: true };
  }
  const used = await db.supplierToken.updateMany({ where: live, data: { usedAt: new Date() } });
  const known = used.count ? await db.supplierContact.updateMany({ where: { email: t.email, active: true }, data: { lastLoginAt: new Date() } }) : used;
  if (!known.count) return { ok: false, error: EXPIRED, restart: true };
  await createSupplierSession(t.email);
  return { ok: true };
}
