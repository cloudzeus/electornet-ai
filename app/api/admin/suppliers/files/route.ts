import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/rbac/audit";
import { can } from "@/lib/rbac/permissions";
import { FILE_MB } from "@/lib/suppliers/core";
import { storeFile } from "@/lib/suppliers/files";

export const runtime = "nodejs";

/** Αρχείο που ήρθε με email ή USB: το βάζει ο χρήστης στο αίτημα και το αίτημα μετρά ως απαντημένο. */
export async function POST(req: Request) {
  const user = (await auth())?.user;
  if (!user || !can(user.permissions, "suppliers.write")) return NextResponse.json({ error: "Δεν έχεις δικαίωμα." }, { status: 403 });
  if (Number(req.headers.get("content-length") ?? 0) > (FILE_MB + 1) * 1024 * 1024) return NextResponse.json({ error: `Το αρχείο ξεπερνά τα ${FILE_MB} MB.` }, { status: 413 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file"), id = String(form?.get("requestId") ?? "");
  if (!(file instanceof File)) return NextResponse.json({ error: "Δεν ήρθε αρχείο." }, { status: 400 });
  const r = await db.supplierRequest.findFirst({ where: { id, status: { notIn: ["done", "cancelled"] } }, select: { id: true } });
  if (!r) return NextResponse.json({ error: "Το αίτημα δεν είναι ανοιχτό." }, { status: 404 });
  const name = user.name ?? "Euronics";
  const out = await storeFile({ requestId: id, kind: String(form?.get("kind") ?? ""), byName: name, staffId: user.id, file: { name: file.name, data: new Uint8Array(await file.arrayBuffer()) } });
  if (!out.ok) return NextResponse.json({ error: out.error }, { status: 400 });
  await db.supplierRequest.update({ where: { id }, data: { status: "submitted", submittedAt: new Date() } });
  await audit(user.id, "suppliers.file", "SupplierRequest", id, undefined, { by: name, file: out.name, staff: true });
  return NextResponse.json({ ok: true });
}
