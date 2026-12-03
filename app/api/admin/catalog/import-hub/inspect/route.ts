import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac/permissions";
import { UserError } from "@/lib/catalog/foreign-import/core";
import { inspectUpload } from "@/lib/catalog/import-hub/detect";
import { HUB_MAX_MB } from "@/lib/catalog/import-hub/hub-core";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Κέντρο εισαγωγής — αναγνώριση αρχείου (multipart: `file`, έως HUB_MAX_MB). Μόνο ανάγνωση, καμία εγγραφή. */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user || !can(session.user.permissions, "catalog.products.write")) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  // πριν διαβαστεί το σώμα: όχι πολλά MB στη μνήμη για να απορριφθούν μετά (+64 KB για τα πλαίσια του multipart)
  if (Number(req.headers.get("content-length") ?? 0) > HUB_MAX_MB * 1024 * 1024 + 64 * 1024) return NextResponse.json({ error: `Μέγιστο μέγεθος ${HUB_MAX_MB} MB.` }, { status: 413 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Δεν ήρθε αρχείο." }, { status: 400 });
  if (file.size > HUB_MAX_MB * 1024 * 1024) return NextResponse.json({ error: `Μέγιστο μέγεθος ${HUB_MAX_MB} MB.` }, { status: 413 });
  try {
    return NextResponse.json(await inspectUpload(file));
  } catch (e) {
    if (e instanceof UserError) return NextResponse.json({ error: e.message }, { status: 422 });
    console.error("[import-hub/inspect]", e);
    return NextResponse.json({ error: "Κάτι πήγε στραβά στην ανάγνωση του αρχείου." }, { status: 500 });
  }
}
