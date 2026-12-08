import { adTier } from "./ad-order";
import type { BannerDesign } from "./banner-design";
import { zoneFromDesign, type BannerProps } from "./banner-props";
import { SLOTS } from "./landing-blocks";

/**
 * «Βάλε banner»: από ό,τι διάλεξε ο χρήστης στο παράθυρο → η εγγραφή που θα σωθεί και ποια banners της ζώνης μπαίνουν σε παύση.
 * Καθαρό αρχείο· η ενέργεια (zone-actions.ts) ξαναδιαβάζει σχέδιο και καμπάνια από τη βάση πριν το καλέσει.
 */
export type SlotShape = "wide" | "square";
const ALL: SlotShape[] = ["wide", "square"];
export const slotShape = (slot: string): SlotShape => (SLOTS.find((s) => s.key === slot)?.square ? "square" : "wide");
/** Σε ποιες ζώνες ταιριάζει ένα σχέδιο της βιβλιοθήκης· χωρίς δήλωση (όλα τα παλιά σχέδια) ταιριάζει παντού. */
export function shapesOf(v: unknown): SlotShape[] {
  const got = ALL.filter((s) => Array.isArray(v) && v.includes(s));
  return got.length ? got : ALL;
}
export const designFits = (d: { shapes: SlotShape[] }, slot: string) => d.shapes.includes(slotShape(slot));

export interface PlaceChoice {
  slot: string;
  kind: "design" | "image";
  design?: { key: string; name: string; design: BannerDesign };
  image?: string; imageMobile?: string | null; alt?: string; href?: string | null;
  campaign: { id: string; title: string; startsAt: string; endsAt: string; landingId: string | null } | null;
  promotionId: string | null;
  /** η εμφάνιση της καμπάνιας (banner.campaign-look) */
  look: BannerProps;
  /** τι γίνεται με τα ισότιμα banners που έχει ήδη η ζώνη */
  mode: "replace" | "rotate";
}
/** ίδιο σχήμα με το PlacementInput του prosfores/actions.ts (δεν εισάγεται από εκεί: εκείνο είναι αρχείο "use server") */
export interface PlacementDraft { id: null; slot: string; title: string; image: string | null; imageMobile: string | null; alt: string | null; href: string | null; promotionId: string | null; landingId: string | null; status: "active"; startsAt: string | null; endsAt: string | null; priority: number; categories: string[]; design: BannerDesign | null }

/** `top` = η μικρότερη προτεραιότητα των ενεργών ισότιμων banners της ζώνης (χωρίς τιμή = κανένα): το νέο μπαίνει από πάνω, ή δίπλα τους όταν εναλλάσσονται. */
export function buildPlacement(c: PlaceChoice, top: number | undefined): PlacementDraft {
  const zone = (SLOTS.find((s) => s.key === c.slot)?.label ?? c.slot).split(" · ")[0];
  const lib = c.kind === "design" ? c.design : undefined;
  const design = lib ? zoneFromDesign(lib.key, lib.design, c.look, c.promotionId && !lib.design.noProducts ? "promotion" : "none") : null;
  const landingId = c.campaign?.landingId ?? null;
  return {
    id: null, slot: c.slot, title: `${c.campaign?.title ?? lib?.name ?? "Εικόνα"} · ${zone}`,
    image: lib ? null : c.image?.trim() || null, imageMobile: lib ? null : c.imageMobile?.trim() || null,
    alt: lib ? null : c.alt?.trim() || c.campaign?.title || null,
    href: c.href?.trim() || (landingId ? null : "/prosfores"), promotionId: c.promotionId, landingId,
    status: "active", startsAt: c.campaign?.startsAt ?? null, endsAt: c.campaign?.endsAt ?? null,
    // ποτέ 0: το savePlacementAction το διαβάζει ως «χωρίς τιμή» και το στέλνει στο 100
    priority: c.mode === "rotate" && top !== undefined ? top : Math.max(1, Math.min(100, (top ?? 101) - 1)), categories: [], design,
  };
}

/** «Παίρνει τη θέση του»: τα ενεργά της ίδιας ζώνης και της ίδιας βαθμίδας με το νέο. Το διαρκές δεν παύει ποτέ από banner καμπάνιας. */
export function toPause(existing: { id: string; slot: string; status: string; campaignId: string | null; promotionId: string | null; startsAt: string | null; endsAt: string | null }[], c: PlaceChoice, now: Date): string[] {
  // καμπάνια που ξεκινά αργότερα: το σημερινό banner μένει, αλλιώς η ζώνη θα άδειαζε μέχρι τότε
  if (c.mode !== "replace" || (c.campaign && +new Date(c.campaign.startsAt) > +now)) return [];
  const tier = adTier({ campaignId: c.campaign?.id ?? null, promotionId: c.promotionId, endsAt: c.campaign?.endsAt ?? null });
  return existing.filter((r) => r.slot === c.slot && r.status === "active" && !(r.startsAt && +new Date(r.startsAt) > +now) && adTier(r) === tier).map((r) => r.id);
}
