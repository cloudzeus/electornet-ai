import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac/permissions";
import { audit } from "@/lib/rbac/audit";
import { saveManualEnergyLabel, ENERGY_SCALES } from "@/lib/catalog/energy-manual";
import { IMAGE_MIMES } from "@/lib/media/process";
import { resetCatalogCache } from "@/lib/data/db-catalog";

export const runtime = "nodejs";
export const maxDuration = 60;

/** POST multipart `class` + `scale` (+ προαιρετικό `file`: φωτογραφία πινακίδας CE) → χειροκίνητη ενεργειακή ετικέτα. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user || !can(session.user.permissions, "catalog.products.write")) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { id } = await params;
  const form = await req.formData();
  const cls = String(form.get("class") ?? "").trim();
  const scale = String(form.get("scale") ?? "").trim();
  if (!cls || !ENERGY_SCALES[scale]) return NextResponse.json({ error: "Λείπει η κλάση ή η κλίμακα." }, { status: 400 });
  const file = form.get("file");
  let photo: { bytes: Buffer; filename: string; mime: string } | undefined;
  if (file instanceof File) {
    if (!IMAGE_MIMES.includes(file.type) || file.type === "image/svg+xml") return NextResponse.json({ error: "Δεκτά: JPEG, PNG, WebP." }, { status: 415 });
    if (file.size > 10 * 1024 * 1024) return NextResponse.json({ error: "Μέγιστο μέγεθος 10 MB." }, { status: 413 });
    photo = { bytes: Buffer.from(await file.arrayBuffer()), filename: file.name, mime: file.type };
  }
  const r = await saveManualEnergyLabel(id, { cls, scale, photo });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  resetCatalogCache();
  await audit(session.user.id, "catalog.product.energy.manual", "Product", id, null, { class: cls, scale, photo: !!photo });
  return NextResponse.json({ ok: true, cls, scale, ceImageUrl: r.ceImageUrl });
}
