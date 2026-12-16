import { downloadResponse } from "@/lib/suppliers/files";
import { supplierExcel } from "@/lib/suppliers/excel";
import { portalRequest } from "@/lib/suppliers/portal";
import { getSupplierUser } from "@/lib/suppliers/session";

export const runtime = "nodejs";

/** Το Excel με τα προϊόντα του προμηθευτή, φτιαγμένο τη στιγμή της λήψης. */
export async function GET(req: Request) {
  const u = await getSupplierUser();
  if (!u) return new Response("Η σύνδεσή σας έληξε. Ανοίξτε ξανά τη σελίδα και μπείτε με νέο κωδικό.", { status: 401 });
  const r = await portalRequest(u, new URL(req.url).searchParams.get("id") ?? "");
  if (!r) return new Response("Το αίτημα δεν βρέθηκε.", { status: 404 });
  const data = await supplierExcel(r.supplier.s1Trdr, r.needs.map((n) => n.kind));
  return downloadResponse(`Euronics ${r.number}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", data);
}
