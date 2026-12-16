import { NextResponse } from "next/server";
import { FILE_MB } from "@/lib/suppliers/core";
import { downloadResponse } from "@/lib/suppliers/files";
import { getSupplierUser } from "@/lib/suppliers/session";
import { XLSX_MIME } from "@/lib/suppliers/sheet";
import { startTrial, trialExcel } from "@/lib/suppliers/trials";

export const runtime = "nodejs";
export const maxDuration = 120;
const EXPIRED = "Η σύνδεσή σας έληξε. Ανοίξτε ξανά τη σελίδα και μπείτε με νέο κωδικό.";

/** Excel ή CSV για έλεγχο. Δεν μας στέλνει τίποτα: ανοίγει μια δοκιμή που τη βλέπει μόνο ο προμηθευτής. */
export async function POST(req: Request) {
  const u = await getSupplierUser();
  if (!u) return NextResponse.json({ error: EXPIRED }, { status: 401 });
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return NextResponse.json({ error: "Μη έγκυρο αίτημα." }, { status: 403 });
  if (Number(req.headers.get("content-length") ?? 0) > (FILE_MB + 1) * 1024 * 1024) return NextResponse.json({ error: `Το αρχείο ξεπερνά τα ${FILE_MB} MB.` }, { status: 413 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Δεν ήρθε αρχείο." }, { status: 400 });
  const r = await startTrial(u, { requestId: String(form?.get("requestId") ?? ""), kind: String(form?.get("kind") ?? ""), name: file.name, data: new Uint8Array(await file.arrayBuffer()) });
  return r.ok ? NextResponse.json({ id: r.id }) : NextResponse.json({ error: r.error, plain: !!r.plain }, { status: 400 });
}

/** Το δικό του αρχείο με τις διορθώσεις πάνω του. */
export async function GET(req: Request) {
  const u = await getSupplierUser();
  if (!u) return new Response(EXPIRED, { status: 401 });
  const f = await trialExcel(u, new URL(req.url).searchParams.get("id") ?? "");
  return f ? downloadResponse(f.name, XLSX_MIME, f.data) : new Response("Η δοκιμή δεν βρέθηκε.", { status: 404 });
}
