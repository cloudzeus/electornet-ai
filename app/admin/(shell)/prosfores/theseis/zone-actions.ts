"use server";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/rbac/guard";
import { db } from "@/lib/db";
import { SLOTS } from "@/lib/promo/landing-blocks";
import { campaignLook, getDesign } from "@/lib/promo/design-library";
import { openPromoWhere } from "@/lib/promo/open";
import { adTier } from "@/lib/promo/ad-order";
import { MAX_BANNER_PRODUCTS, normalizeBannerDesign } from "@/lib/promo/banner-design";
import { buildPlacement, designFits, toPause, type PlaceChoice } from "@/lib/promo/place-core";
import { savePlacementAction, setPlacementStatusAction } from "../actions";
import { membershipAction } from "../kampanies/actions";

/** Ό,τι στέλνει το παράθυρο «Βάλε banner»: μόνο κλειδιά και επιλογές. Σχέδιο, καμπάνια και εμφάνιση διαβάζονται εδώ από τη βάση. */
export interface PlaceInput { slot: string; kind: "design" | "image"; designKey?: string; /** τετράγωνα ανά σειρά σε κάθε συσκευή, μόνο για αυτή τη ζώνη */ perRow?: { desktop: number; tablet: number | null; mobile: 1 | 2; rows: number }; image?: string; imageMobile?: string | null; alt?: string; href?: string | null; campaignId: string | null; promotionId: string | null; mode: "replace" | "rotate" }

/** Καμπάνιες που τρέχουν ή έχουν προγραμματιστεί: το banner τους μπαίνει ενεργό. Στις υπόλοιπες (πρόχειρη, σε παύση) μένει πρόχειρο: η δημοσίευση της καμπάνιας του δίνει τις ημερομηνίες της, την ενεργοποίηση την κάνει ο χρήστης. */
const PUBLISHED = ["scheduled", "live"];

export async function placeBannerAction(input: PlaceInput): Promise<{ ok: true; id: string; draft: boolean; paused: number } | { ok: false; error: string }> {
  await requirePermission("catalog.promos.write");
  if (!SLOTS.some((s) => s.key === input.slot)) return { ok: false, error: "Άγνωστη ζώνη." };
  const camp = input.campaignId ? await db.campaign.findUnique({ where: { id: input.campaignId }, select: { id: true, title: true, status: true, startsAt: true, endsAt: true, landings: { where: { status: { not: "archived" } }, orderBy: { createdAt: "asc" }, take: 1, select: { id: true } }, promotions: { where: openPromoWhere(), select: { id: true } } } }) : null;
  if (input.campaignId && !camp) return { ok: false, error: "Η καμπάνια δεν υπάρχει πια. Ξαναφόρτωσε τη σελίδα." };
  if (camp && camp.endsAt <= new Date()) return { ok: false, error: "Η καμπάνια έχει λήξει. Διάλεξε άλλη ή «Καμία»." };
  if (input.promotionId && !(camp ? camp.promotions.some((p) => p.id === input.promotionId) : await db.promotion.count({ where: { ...openPromoWhere(), id: input.promotionId } }))) return { ok: false, error: "Η προσφορά που διάλεξες για τα είδη δεν είναι πια ανοιχτή." };
  let design: PlaceChoice["design"];
  if (input.kind === "design") {
    const lib = await getDesign(input.designKey);
    if (!lib) return { ok: false, error: "Το σχέδιο δεν υπάρχει πια. Διάλεξε άλλο." };
    if (!designFits(lib, input.slot)) return { ok: false, error: "Το σχέδιο δεν χωρά σε αυτή τη ζώνη." };
    // το normalize κόβει ό,τι είναι εκτός ορίων· αν κάτι πάει στραβά μένει το σχέδιο όπως είναι
    const per = input.perRow && lib.design.layout === "posts" && !lib.design.slider ? normalizeBannerDesign({ ...lib.design, products: { ...lib.design.products, max: Math.max(1, Math.min(MAX_BANNER_PRODUCTS, input.perRow.desktop * Math.max(1, Math.min(3, Math.round(input.perRow.rows) || 1)))), perRow: input.perRow.desktop, perRowTablet: input.perRow.tablet ?? undefined, perRowMobile: input.perRow.mobile } }) : null;
    design = { key: lib.key, name: lib.name, design: per ?? lib.design };
  } else {
    if (!input.image?.trim()) return { ok: false, error: "Διάλεξε εικόνα." };
    if (!input.alt?.trim() && !camp) return { ok: false, error: "Γράψε τι δείχνει η εικόνα (το διαβάζουν όσοι δεν βλέπουν)." };
  }
  const draft = !!camp && !PUBLISHED.includes(camp.status);
  const choice: PlaceChoice = {
    slot: input.slot, kind: input.kind, design, image: input.image, imageMobile: input.imageMobile, alt: input.alt, href: input.href,
    campaign: camp ? { id: camp.id, title: camp.title, startsAt: camp.startsAt.toISOString(), endsAt: camp.endsAt.toISOString(), landingId: camp.landings[0]?.id ?? null } : null,
    promotionId: input.promotionId, look: await campaignLook(camp?.id), mode: input.mode,
  };
  const existing = (await db.adPlacement.findMany({ where: { slot: input.slot, status: { not: "archived" } }, select: { id: true, slot: true, status: true, priority: true, campaignId: true, promotionId: true, startsAt: true, endsAt: true } })).map((r) => ({ ...r, startsAt: r.startsAt?.toISOString() ?? null, endsAt: r.endsAt?.toISOString() ?? null }));
  const tier = adTier({ campaignId: camp?.id ?? null, promotionId: input.promotionId, endsAt: camp?.endsAt ?? null });
  const peers = existing.filter((r) => r.status === "active" && adTier(r) === tier);
  const built = buildPlacement(choice, peers.length ? Math.min(...peers.map((r) => r.priority)) : undefined);
  // πρόχειρο χωρίς ημερομηνίες: η δημοσίευση της καμπάνιας το ενεργοποιεί και του δίνει τις δικές της (publishCampaign)
  const r = await savePlacementAction(draft ? { ...built, status: "draft", startsAt: null, endsAt: null } : built);
  if (!r.ok) return { ok: false, error: r.error };
  // πρόχειρο δεν φαίνεται στο site, άρα δεν βγάζει τίποτα από τη ζώνη
  const pause = draft ? [] : toPause(existing, choice, new Date());
  for (const id of pause) await setPlacementStatusAction(id, "paused");
  // χωρίς δέσιμο, η παύση / λήξη της καμπάνιας δεν θα το αγγίξει: ο χρήστης πρέπει να το μάθει
  const linked = camp ? await membershipAction(camp.id, "ad", [r.id], true).then(() => true, () => false) : true;
  revalidatePath("/admin/prosfores/theseis");
  if (!linked) return { ok: false, error: "Το banner μπήκε στη ζώνη, αλλά δεν δέθηκε με την καμπάνια. Άνοιξέ το από τον πίνακα της ζώνης και δοκίμασε ξανά." };
  return { ok: true, id: r.id, draft, paused: pause.length };
}
