import { NextResponse } from "next/server";
import { FILE_MB } from "@/lib/suppliers/core";
import { addPortalFile } from "@/lib/suppliers/portal";
import { getSupplierUser } from "@/lib/suppliers/session";

export const runtime = "nodejs";

/** Ανέβασμα από τον προμηθευτή. Route Handler επειδή το αρχείο δεν χωρά σε Server Action. */
export async function POST(req: Request) {
  const u = await getSupplierUser();
  if (!u) return NextResponse.json({ error: "Η σύνδεσή σας έληξε. Ανοίξτε ξανά τη σελίδα και μπείτε με νέο κωδικό." }, { status: 401 });
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return NextResponse.json({ error: "Μη έγκυρο αίτημα." }, { status: 403 });
  if (Number(req.headers.get("content-length") ?? 0) > (FILE_MB + 1) * 1024 * 1024) return NextResponse.json({ error: `Το αρχείο ξεπερνά τα ${FILE_MB} MB.` }, { status: 413 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Δεν ήρθε αρχείο." }, { status: 400 });
  const r = await addPortalFile(u, { requestId: String(form?.get("requestId") ?? ""), kind: String(form?.get("kind") ?? ""), file: { name: file.name, data: new Uint8Array(await file.arrayBuffer()) } });
  return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: 400 });
}
