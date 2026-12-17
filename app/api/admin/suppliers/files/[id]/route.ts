import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/rbac/audit";
import { can } from "@/lib/rbac/permissions";
import { hasPrices } from "@/lib/suppliers/core";
import { downloadResponse } from "@/lib/suppliers/files";

/** Λήψη αρχείου προμηθευτή. Οι τιμοκατάλογοι έχουν χονδρικές: χωριστό δικαίωμα, και γράφεται ποιος τους κατέβασε. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = (await auth())?.user;
  if (!user || !can(user.permissions, "suppliers.read")) return new Response("Δεν έχεις δικαίωμα.", { status: 403 });
  const { id } = await params;
  const meta = await db.supplierFile.findUnique({ where: { id }, select: { kind: true, requestId: true, name: true } });
  if (!meta) return new Response("Το αρχείο δεν βρέθηκε.", { status: 404 });
  if (hasPrices(meta.kind) && !can(user.permissions, "suppliers.prices")) return new Response("Το αρχείο έχει χονδρικές τιμές. Ζήτησε το δικαίωμα από τον διαχειριστή.", { status: 403 });
  const f = await db.supplierFile.findUnique({ where: { id }, select: { data: true, mime: true } });
  if (!f?.data) return new Response("Το αρχείο δεν βρέθηκε.", { status: 404 });
  await audit(user.id, "suppliers.download", "SupplierRequest", meta.requestId, undefined, { by: user.name, file: meta.name });
  return downloadResponse(meta.name, f.mime, f.data);
}
