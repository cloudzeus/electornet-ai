"use server";

import { shapesOf } from "@/lib/promo/place-core";
import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac/guard";
import { audit } from "@/lib/rbac/audit";
import { SLOTS } from "@/lib/promo/landing-blocks";
import { lookOf, normalizeBannerDesign, type BannerDesign } from "@/lib/promo/banner-design";
import { CAMPAIGN_PATHS, baseProps, cleanProps, getProp, libraryDesign, rebase, sameValue, withoutDesign, type BannerProps, type PropChange } from "@/lib/promo/banner-props";
import { LOOK, TPL, campaignLook, campaignLooks, designedPlacements, getDesign, loadDesigns, type ZoneRow } from "@/lib/promo/design-library";

const PERM = "catalog.promos.write";
const slotLabel = (k: string) => SLOTS.find((s) => s.key === k)?.label ?? k;
const slug = (n: string) => n.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9α-ω]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const json = (d: BannerDesign) => d as unknown as Prisma.InputJsonValue;

/** Τι παθαίνει μια ζώνη όταν αλλάξει η βάση της: τι παίρνει, τι κρατά επειδή το έχει αλλάξει η ίδια ή το ορίζει η καμπάνια. */
export interface ZoneImpact { id: string; title: string; slot: string; status: string; campaign: string | null; rows: PropChange[] }
type Planned = ZoneImpact & { next: BannerDesign; before: BannerDesign };
const planned = (z: ZoneRow, r: { design: BannerDesign; rows: PropChange[] }): Planned => ({ id: z.id, title: z.title, slot: slotLabel(z.slot), status: z.status, campaign: z.campaign ? `${z.campaign.code ?? ""} ${z.campaign.title}`.trim() : null, rows: r.rows, next: r.design, before: z.design });
const strip = (z: Planned): ZoneImpact => ({ id: z.id, title: z.title, slot: z.slot, status: z.status, campaign: z.campaign, rows: z.rows });

async function planDesign(key: string, next: BannerDesign): Promise<Planned[]> {
  const old = await getDesign(key);
  if (!old) return [];
  const zones = (await designedPlacements()).filter((z) => z.design.designKey === key);
  const looks = await campaignLooks([...new Set(zones.map((z) => z.campaignId).filter((x): x is string => !!x))]);
  return zones.map((z) => {
    const look = (z.campaignId && looks.get(z.campaignId)) || {};
    // props του σχεδίου που άλλαξαν αλλά σε αυτή τη ζώνη τα ορίζει η καμπάνια
    const also = Object.fromEntries(Object.keys(look).filter((p) => !sameValue(getProp(old.design, p), getProp(next, p))).map((p) => [p, getProp(next, p)]));
    return planned(z, rebase(z.design, baseProps(old.design, look), baseProps(next, look), also));
  });
}
async function planLook(campaignId: string, next: BannerProps): Promise<Planned[]> {
  const [zones, old, designs] = await Promise.all([designedPlacements({ campaignId }), campaignLook(campaignId), loadDesigns()]);
  return zones.flatMap((z) => { const d = designs.find((x) => x.key === z.design.designKey); return d ? [planned(z, rebase(z.design, baseProps(d.design, old), baseProps(d.design, next)))] : []; });
}
async function apply(userId: string, plan: Planned[], action: string): Promise<number> {
  const todo = plan.filter((z) => z.rows.some((r) => r.kind === "change"));
  for (const z of todo) {
    await db.adPlacement.update({ where: { id: z.id }, data: { design: json(z.next) } });
    await audit(userId, action, "AdPlacement", z.id, { design: z.before }, { design: z.next });
  }
  if (todo.length) (await import("@/lib/promo/landing")).invalidateAds();
  revalidatePath("/admin/prosfores/banner-design");
  revalidatePath("/admin/prosfores/theseis");
  return todo.length;
}

/** Πριν την αποθήκευση: ποιες ζώνες ακολουθούν το σχέδιο και τι αλλάζει στην καθεμία. Δεν γράφει τίποτα. */
export async function designImpactAction(key: string, design: BannerDesign): Promise<ZoneImpact[]> {
  await requirePermission(PERM);
  const d = normalizeBannerDesign(design);
  return d ? (await planDesign(key, libraryDesign(d))).map(strip) : [];
}

/**
 * Αποθήκευση σχεδίου. `key` κενό = νέο σχέδιο (το κλειδί βγαίνει από το όνομα)· αλλιώς ενημερώνεται το υπάρχον ΚΑΙ κάθε ζώνη
 * που το ακολουθεί παίρνει τις αλλαγές, εκτός από όσα props έχει αλλάξει η ίδια ή ορίζει η καμπάνια της.
 */
export async function saveDesignAction(input: { key: string | null; name: string; help: string; design: BannerDesign; shapes?: string[] }): Promise<{ ok: true; key: string; zones: number } | { ok: false; error: string }> {
  const user = await requirePermission(PERM);
  const name = input.name.trim().slice(0, 60), d = normalizeBannerDesign(input.design);
  if (name.length < 2) return { ok: false, error: "Δώσε όνομα στο σχέδιο (τουλάχιστον 2 χαρακτήρες)." };
  if (!d) return { ok: false, error: "Το σχέδιο δεν είναι έγκυρο." };
  if (input.key?.startsWith("t:")) return { ok: false, error: "Τα έτοιμα σχέδια δεν αλλάζουν. Αποθήκευσέ το ως νέο σχέδιο με δικό σου όνομα." };
  const design = libraryDesign(d), id = input.key ? input.key.slice(2) : slug(name) || `s-${Date.now()}`;
  const where = { collection_key_locale: { collection: TPL, key: id, locale: "el" } };
  const exists = await db.cmsDocument.findUnique({ where, select: { id: true } });
  if (!input.key && exists) return { ok: false, error: `Υπάρχει ήδη σχέδιο με όνομα «${name}». Δώσε άλλο όνομα.` };
  if (input.key && !exists) return { ok: false, error: "Το σχέδιο δεν υπάρχει πια. Αποθήκευσέ το ως νέο σχέδιο." };
  const plan = input.key ? await planDesign(input.key, design) : [];
  const data = { name, help: input.help.trim().slice(0, 160), shapes: shapesOf(input.shapes), look: lookOf(design), design } as unknown as Prisma.InputJsonValue;
  await db.cmsDocument.upsert({ where, update: { data, updatedBy: user.id }, create: { collection: TPL, key: id, locale: "el", data, updatedBy: user.id } });
  await audit(user.id, input.key ? "banner-design.update" : "banner-design.create", "CmsDocument", id, null, { name });
  return { ok: true, key: `d:${id}`, zones: await apply(user.id, plan, "ad.design-sync") };
}

/** Διαγραφή σχεδίου: οι ζώνες που το ακολουθούσαν μένουν όπως είναι, απλώς δεν ακολουθούν πια σχέδιο. */
export async function deleteDesignAction(key: string): Promise<{ ok: boolean; zones: number }> {
  const user = await requirePermission(PERM);
  if (!key.startsWith("d:")) return { ok: false, zones: 0 };
  const zones = (await designedPlacements()).filter((z) => z.design.designKey === key);
  for (const z of zones) await db.adPlacement.update({ where: { id: z.id }, data: { design: json(withoutDesign(z.design)) } });
  await db.cmsDocument.deleteMany({ where: { collection: TPL, key: key.slice(2), locale: "el" } });
  await audit(user.id, "banner-design.delete", "CmsDocument", key.slice(2), { zones: zones.map((z) => z.id) }, null);
  revalidatePath("/admin/prosfores/banner-design");
  return { ok: true, zones: zones.length };
}

/** Δένει banners με ένα σχέδιο (ή τα λύνει με `key` κενό). Η εμφάνισή τους ΔΕΝ αλλάζει: ό,τι διαφέρει από το σχέδιο μένει ως «Εδώ». */
export async function linkPlacementsAction(ids: string[], key: string | null): Promise<{ ok: true; n: number } | { ok: false; error: string }> {
  const user = await requirePermission(PERM);
  if (key && !(await getDesign(key))) return { ok: false, error: "Το σχέδιο δεν υπάρχει πια." };
  const zones = (await designedPlacements()).filter((z) => ids.includes(z.id) && (z.design.designKey ?? null) !== key);
  for (const z of zones) {
    await db.adPlacement.update({ where: { id: z.id }, data: { design: json(key ? { ...z.design, designKey: key } : withoutDesign(z.design)) } });
    await audit(user.id, "ad.design-link", "AdPlacement", z.id, { designKey: z.design.designKey ?? null }, { designKey: key });
  }
  revalidatePath("/admin/prosfores/banner-design");
  revalidatePath("/admin/prosfores/theseis");
  return { ok: true, n: zones.length };
}

/** «Κάνε το σχέδιο»: το σχέδιο ενός banner μπαίνει στη βιβλιοθήκη με όνομα, και τα banners που δόθηκαν το ακολουθούν. */
export async function designFromBannerAction(placementId: string, name: string, linkIds: string[]): Promise<{ ok: true; key: string } | { ok: false; error: string }> {
  await requirePermission(PERM);
  const z = (await designedPlacements()).find((x) => x.id === placementId);
  if (!z) return { ok: false, error: "Το banner δεν βρέθηκε." };
  const r = await saveDesignAction({ key: null, name, help: "", design: z.design });
  if (!r.ok) return r;
  await linkPlacementsAction(linkIds, r.key);
  return { ok: true, key: r.key };
}

/** Πριν την αποθήκευση της εμφάνισης καμπάνιας: τι αλλάζει σε κάθε banner της που ακολουθεί σχέδιο. Δεν γράφει τίποτα. */
export async function lookImpactAction(campaignId: string, look: BannerProps): Promise<ZoneImpact[]> {
  await requirePermission(PERM);
  return (await planLook(campaignId, cleanProps(look, CAMPAIGN_PATHS))).map(strip);
}
/** Η εμφάνιση της καμπάνιας: τα props που ορίζει για όλα τα banners της που ακολουθούν σχέδιο. Prop που βγαίνει από εδώ γυρίζει στην τιμή του σχεδίου. */
export async function saveCampaignLookAction(campaignId: string, look: BannerProps): Promise<{ ok: true; zones: number } | { ok: false; error: string }> {
  const user = await requirePermission(PERM);
  if (!(await db.campaign.findUnique({ where: { id: campaignId }, select: { id: true } }))) return { ok: false, error: "Η καμπάνια δεν βρέθηκε." };
  const next = cleanProps(look, CAMPAIGN_PATHS), plan = await planLook(campaignId, next), before = await campaignLook(campaignId);
  const data = next as unknown as Prisma.InputJsonValue;
  await db.cmsDocument.upsert({ where: { collection_key_locale: { collection: LOOK, key: campaignId, locale: "el" } }, update: { data, updatedBy: user.id }, create: { collection: LOOK, key: campaignId, locale: "el", data, updatedBy: user.id } });
  await audit(user.id, "campaign.look", "Campaign", campaignId, before, next);
  revalidatePath(`/admin/prosfores/kampanies/${campaignId}`);
  return { ok: true, zones: await apply(user.id, plan, "ad.look-sync") };
}
