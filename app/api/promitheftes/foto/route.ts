import { NextResponse } from "next/server";
import { PHOTO_MB } from "@/lib/suppliers/photo-core";
import { addPhoto, photoResponse, portalPhotoBytes } from "@/lib/suppliers/photos";
import { getSupplierUser } from "@/lib/suppliers/session";

export const runtime = "nodejs";
export const maxDuration = 120;
const EXPIRED = "Η σύνδεσή σας έληξε. Ανοίξτε ξανά τη σελίδα και μπείτε με νέο κωδικό.";

/** Μία εικόνα τη φορά. Τον φάκελο και το ZIP τα ανοίγει ο browser: εδώ δεν αποσυμπιέζεται τίποτα. */
export async function POST(req: Request) {
  const u = await getSupplierUser();
  if (!u) return NextResponse.json({ error: EXPIRED, stop: true }, { status: 401 });
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return NextResponse.json({ error: "Μη έγκυρο αίτημα.", stop: true }, { status: 403 });
  if (Number(req.headers.get("content-length") ?? 0) > (PHOTO_MB + 1) * 1024 * 1024) return NextResponse.json({ error: `Ξεπερνά τα ${PHOTO_MB} MB.` }, { status: 413 });
  const form = await req.formData().catch(() => null), file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Δεν ήρθε αρχείο." }, { status: 400 });
  const r = await addPhoto(u, { requestId: String(form?.get("requestId") ?? ""), path: String(form?.get("path") || file.name), data: new Uint8Array(await file.arrayBuffer()) });
  return NextResponse.json(r.ok ? { dup: !!r.dup } : { error: r.error }, { status: r.ok ? 200 : 400 });
}

/** `?id=…` μικρογραφία, `&m=1` ολόκληρη. */
export async function GET(req: Request) {
  const u = await getSupplierUser();
  if (!u) return new Response(EXPIRED, { status: 401 });
  const q = new URL(req.url).searchParams;
  return photoResponse(await portalPhotoBytes(u, q.get("id") ?? "", q.has("m")));
}
