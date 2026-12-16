import "server-only";
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { checkFile, KINDS, type NeedKind } from "./core";

const sha = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex");
const MAX_FILES = 80;

export interface NewFile { requestId: string; kind: string; byName: string; staffId?: string; file?: { name: string; data: Uint8Array }; url?: string; /** από δοκιμή: ποια, και πόσα προϊόντα */ testId?: string; rows?: number }

/** Κοινό για προμηθευτή και προσωπικό. Ο καλών έχει ήδη ελέγξει ότι ο χρήστης μπορεί να γράψει σε αυτό το αίτημα. */
export async function storeFile(f: NewFile): Promise<{ ok: true; id: string; name: string } | { ok: false; error: string }> {
  if (!KINDS.includes(f.kind as NeedKind)) return { ok: false, error: "Διαλέξτε τι περιέχει το αρχείο." };
  const base = { requestId: f.requestId, kind: f.kind, byName: f.byName, staffId: f.staffId ?? null, testId: f.testId ?? null, rows: f.rows ?? null };
  let data: Prisma.SupplierFileUncheckedCreateInput;
  if (f.file) {
    const used = await db.supplierFile.aggregate({ where: { requestId: f.requestId }, _sum: { size: true }, _count: { _all: true } });
    if (used._count._all >= MAX_FILES) return { ok: false, error: `Έως ${MAX_FILES} αρχεία ανά αίτημα. Για τα υπόλοιπα στείλτε μας σύνδεσμο.` };
    const name = f.file.name.normalize("NFC").replace(/[\\/\u0000-\u001f]/g, " ").trim().slice(-160);
    const c = checkFile(name, f.file.data, used._sum.size ?? 0);
    if (!c.ok) return c;
    data = { ...base, name, size: f.file.data.length, mime: c.mime, hash: sha(f.file.data), data: Buffer.from(f.file.data) };
  } else {
    let u: URL;
    try { u = new URL((f.url ?? "").trim()); } catch { return { ok: false, error: "Γράψτε ολόκληρο τον σύνδεσμο, με το https:// στην αρχή." }; }
    if (!["https:", "http:"].includes(u.protocol) || u.href.length > 1000) return { ok: false, error: "Γράψτε ολόκληρο τον σύνδεσμο, με το https:// στην αρχή." };
    data = { ...base, name: u.hostname, hash: sha(u.href), url: u.href };
  }
  try {
    const row = await db.$transaction(async (tx) => {
      const r = await tx.supplierFile.create({ data, select: { id: true, name: true } });
      await tx.supplierRequest.update({ where: { id: f.requestId }, data: { lastFileAt: new Date() } });
      return r;
    });
    return { ok: true, ...row };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { ok: false, error: f.file ? "Αυτό το αρχείο το έχουμε ήδη." : "Αυτόν τον σύνδεσμο τον έχουμε ήδη." };
    throw e;
  }
}

/** Απάντηση λήψης: πάντα «κατέβασμα», ποτέ άνοιγμα μέσα στο site (ένα XML ή HTML δεν εκτελείται στο domain μας). */
export function downloadResponse(name: string, mime: string | null, data: Uint8Array) {
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return new Response(new Uint8Array(data), { headers: { "Content-Type": mime ?? "application/octet-stream", "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
