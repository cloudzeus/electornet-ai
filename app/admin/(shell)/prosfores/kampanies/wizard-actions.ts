"use server";
import { revalidatePath } from "next/cache";
import { requirePermission, hasPermission } from "@/lib/rbac/guard";
import { audit } from "@/lib/rbac/audit";
import { duplicatePromotion } from "@/lib/promo/admin";
import { applyVisuals, copyBanners, copyCampaign, linkPages, wizardData, wizardPromos, wizardSources } from "@/lib/promo/banner-wizard";
import type { VisualSwap, WizardScope } from "@/lib/promo/banner-wizard-core";

const PERM = "catalog.promos.write";
const done = (t?: WizardScope) => { revalidatePath("/admin/prosfores"); revalidatePath("/admin/prosfores/kampanies"); revalidatePath("/admin/prosfores/theseis"); if (t?.kind === "campaign") revalidatePath(`/admin/prosfores/kampanies/${t.id}`); };
const scope = (t: WizardScope): WizardScope => ({ kind: t.kind === "campaign" ? "campaign" : "promotion", id: String(t.id) });

export async function wizardSourcesAction(exclude: WizardScope | null) {
  await requirePermission(PERM);
  return wizardSources(exclude && scope(exclude));
}

export async function wizardDataAction(target: WizardScope) {
  await requirePermission(PERM);
  return wizardData(scope(target));
}

export async function linkPagesAction() {
  await requirePermission(PERM);
  return linkPages();
}

export async function wizardPromosAction() {
  await requirePermission(PERM);
  return wizardPromos();
}

export async function copyCampaignAction(sourceId: string, d: { title: string; startsAt: string | null; endsAt: string | null; promotionId?: string | null }) {
  const user = await requirePermission(PERM);
  const r = await copyCampaign(sourceId, d, { id: user.id, canApprove: hasPermission(user, "catalog.promos.approve") });
  if (r.ok) done({ kind: "campaign", id: r.id });
  return r;
}

/** «Αντιγραφή με Banner Wizard»: πρόχειρο αντίγραφο της προσφοράς (όπως το «Αντιγραφή»), για να πάρει μετά τα banners της. */
export async function copyPromotionAction(id: string): Promise<{ ok: true; id: string; code: string; name: string } | { ok: false; error: string }> {
  const user = await requirePermission(PERM);
  const p = await duplicatePromotion(id, user.id);
  if (!p) return { ok: false, error: "Η προσφορά δεν βρέθηκε." };
  await audit(user.id, "promo.bulk.duplicate", "Promotion", p.id, null, { from: id });
  done();
  return { ok: true, id: p.id, code: p.code, name: p.name };
}

export async function copyBannersAction(target: WizardScope, adIds: string[]) {
  const user = await requirePermission(PERM);
  const r = await copyBanners(scope(target), adIds, user.id);
  if (r.ok) done(target);
  return r;
}

export async function applyVisualsAction(target: WizardScope, swaps: VisualSwap[]) {
  const user = await requirePermission(PERM);
  const r = await applyVisuals(scope(target), swaps, user.id);
  if (r.changed) { const { invalidateAds } = await import("@/lib/promo/landing"); invalidateAds(); done(target); }
  return r;
}
