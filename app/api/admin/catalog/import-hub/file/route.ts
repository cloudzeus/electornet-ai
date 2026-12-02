import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac/permissions";
import { stashUpload, readUpload } from "@/lib/catalog/import-hub/stash";

export const runtime = "nodejs";
const MAX_FILE = 15 * 1024 * 1024;

async function allowed() {
  const session = await auth();
  return session?.user && can(session.user.permissions, "catalog.products.write") ? session.user : null;
}

/** Κέντρο εισαγωγής: κρατά το αρχείο (multipart `file`) για τον οδηγό που ακολουθεί → `{ jobId }`. Μόνο το ImportJob, καμία άλλη εγγραφή. */
export async function POST(req: Request) {
  const user = await allowed();
  if (!user) return NextResponse.json({ error: "Δεν έχεις δικαίωμα εισαγωγής προϊόντων." }, { status: 403 });
  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Δεν ήρθε αρχείο." }, { status: 400 });
  if (file.size > MAX_FILE) return NextResponse.json({ error: "Το αρχείο ξεπερνά τα 15 MB." }, { status: 413 });
  return NextResponse.json({ jobId: await stashUpload(file, user.id) });
}

/** Ο οδηγός παίρνει πίσω το αρχείο του κέντρου (`?job=…`). */
export async function GET(req: Request) {
  if (!(await allowed())) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const id = new URL(req.url).searchParams.get("job") ?? "";
  const f = id ? await readUpload(id) : null;
  if (!f) return NextResponse.json({ error: "Το αρχείο δεν βρέθηκε — ανέβασέ το ξανά στο Κέντρο εισαγωγής." }, { status: 404 });
  return new Response(new Uint8Array(f.bytes), { headers: { "content-type": f.type, "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`, "cache-control": "no-store" } });
}
