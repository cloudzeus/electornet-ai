import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac/permissions";
import { parseDraftBody } from "@/lib/catalog/import-hub/draft-core";
import { deleteDraft, draftFile, loadDraft, updateDraft } from "@/lib/catalog/import-hub/drafts";

export const runtime = "nodejs";

const guard = async () => {
  const session = await auth();
  return session?.user && can(session.user.permissions, "catalog.products.write") ? session.user : null;
};
const DENIED = () => NextResponse.json({ error: "Δεν έχεις δικαίωμα εισαγωγής προϊόντων." }, { status: 403 });
const GONE = () => NextResponse.json({ error: "Η δουλειά δεν υπάρχει πια (σβήστηκε ή ολοκληρώθηκε)." }, { status: 404 });
type Ctx = { params: Promise<{ id: string }> };

/** Οι επιλογές της δουλειάς· `?file=1` = το αρχείο του προμηθευτή (μόνο για τον οδηγό, ποτέ cache). */
export async function GET(req: Request, { params }: Ctx) {
  if (!(await guard())) return DENIED();
  const { id } = await params;
  if (new URL(req.url).searchParams.get("file") === "1") {
    const f = await draftFile(id);
    if (!f) return GONE();
    return new Response(new Uint8Array(f.fileData), { headers: { "content-type": f.fileType, "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(f.fileName)}`, "cache-control": "private, no-store" } });
  }
  const d = await loadDraft(id);
  return d ? NextResponse.json({ ...d, updatedAt: d.updatedAt.toISOString() }) : GONE();
}

/** Αυτόματη αποθήκευση: μόνο οι επιλογές (JSON {state, step, progress}). */
export async function PATCH(req: Request, { params }: Ctx) {
  const user = await guard();
  if (!user) return DENIED();
  const { id } = await params;
  const body = parseDraftBody(await req.json().catch(() => null));
  if ("error" in body) return NextResponse.json(body, { status: 400 });
  const r = await updateDraft(id, body, user.id);
  return r ? NextResponse.json(r) : GONE();
}

export async function DELETE(_req: Request, { params }: Ctx) {
  if (!(await guard())) return DENIED();
  await deleteDraft((await params).id);
  return NextResponse.json({ ok: true });
}
