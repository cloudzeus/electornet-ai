import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac/permissions";
import { DRAFT_MAX_FILE, parseDraftBody } from "@/lib/catalog/import-hub/draft-core";
import { createDraft, draftForHash } from "@/lib/catalog/import-hub/drafts";

export const runtime = "nodejs";
const MAX_BODY = DRAFT_MAX_FILE + 3 * 1024 * 1024;

const guard = async () => {
  const session = await auth();
  return session?.user && can(session.user.permissions, "catalog.products.write") ? session.user : null;
};
const DENIED = () => NextResponse.json({ error: "Δεν έχεις δικαίωμα εισαγωγής προϊόντων." }, { status: 403 });

/** `?hash=<sha256>`: υπάρχει δουλειά σε εξέλιξη για το ίδιο αρχείο; */
export async function GET(req: Request) {
  if (!(await guard())) return DENIED();
  const hash = new URL(req.url).searchParams.get("hash") ?? "";
  if (!/^[a-f0-9]{64}$/.test(hash)) return NextResponse.json({ error: "Μη έγκυρο αρχείο." }, { status: 400 });
  return NextResponse.json({ draft: await draftForHash(hash) });
}

/** Νέα δουλειά (multipart: `file` + `body` JSON {state, step, progress}). Route Handler: το αρχείο δεν χωρά σε Server Action. */
export async function POST(req: Request) {
  const user = await guard();
  if (!user) return DENIED();
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return NextResponse.json({ error: "Το αρχείο ξεπερνά τα 15 MB." }, { status: 413 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size > DRAFT_MAX_FILE) return NextResponse.json({ error: "Δεν ήρθε αρχείο έως 15 MB." }, { status: 400 });
  let raw: unknown = null;
  try { raw = JSON.parse(String(form?.get("body") ?? "")); } catch {}
  const body = parseDraftBody(raw);
  if ("error" in body) return NextResponse.json(body, { status: 400 });
  try {
    return NextResponse.json(await createDraft({ name: file.name, type: file.type, data: Buffer.from(await file.arrayBuffer()) }, body, user.id));
  } catch (e) {
    console.error("[import-draft]", e);
    return NextResponse.json({ error: "Η αποθήκευση απέτυχε." }, { status: 500 });
  }
}
