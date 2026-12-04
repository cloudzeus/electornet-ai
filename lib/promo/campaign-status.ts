import "server-only";
import { db } from "@/lib/db";
import type { PlacementInput } from "@/app/admin/(shell)/prosfores/actions";
import type { StickerParams } from "@/lib/stickers/model";
import { normalizeBannerDesign, type BannerProduct } from "./banner-design";
import { bannerProducts, bannerSticker } from "./banner-products";
import { campaignProducts, displayStatus, type CampaignStatus } from "./campaign-core";
import { bannerState, type BannerState } from "./campaign-status-core";
import { MECHANISM_LABEL } from "./catalog";
import { promotionLive } from "./landing";
import { getPublishedHome } from "@/lib/cms/home-store";
import { sectionActive, sectionDef, tickerItems, type TickerItem } from "@/lib/cms/home-sections";
import { getHeroAdminDoc, heroDealInfo } from "@/lib/cms/hero-slides";
import { DEFAULT_HERO_DOC, pickSlides, slideStatus, type SlideText } from "@/lib/cms/hero-slides-model";

export interface StatusBanner {
  /** ό,τι χρειάζεται η αποθήκευση (savePlacementAction) — η γρήγορη επεξεργασία αλλάζει μόνο κείμενα και σύνδεσμο */
  input: PlacementInput & { id: string };
  state: BannerState; impressions: number; clicks: number;
  /** τα προϊόντα που δείχνει τώρα το site σε αυτό το banner, και το sticker του */
  products: BannerProduct[]; sticker: StickerParams | null;
}
/** Η κορυφή της αρχικής όπως είναι δημοσιευμένη τώρα: κυλιόμενη λωρίδα και οι 3 ζώνες του hero. Κοινά για όλο το site. */
export interface StatusHome {
  /** `on` = η ενότητα φαίνεται τώρα στην αρχική· τα μηνύματα με `off` μένουν αποθηκευμένα αλλά δεν κυλούν */
  ticker: { on: boolean; items: TickerItem[] };
  hero: {
    on: boolean;
    /** κεντρική ζώνη: όλα τα slides του εγγράφου· `live` = ο πελάτης το βλέπει τώρα */
    slides: (SlideText & { id: string; live: boolean; label: string; image: string })[];
    /** πάνω δεξιά: η σημερινή «Προσφορά ημέρας»· null = το πλακίδιο δεν φαίνεται */
    deal: { title: string; image: string | null; manual: boolean; price: number | null } | null;
    /** κάτω δεξιά: δίπλα στο κοντινό κατάστημα φαίνονται και οι υπηρεσίες; */
    services: boolean;
  };
}
export interface StatusData {
  /** η στιγμή της ανάγνωσης: ο χρόνος που μένει υπολογίζεται από εδώ, ίδιος σε server και browser */
  now: string;
  id: string; code: string; title: string; status: CampaignStatus; startsAt: string; endsAt: string; budgetEur: number | null; cartOpensAt: string | null;
  promotions: { id: string; code: string; name: string; kind: string; status: string; live: boolean; startsAt: string | null; endsAt: string | null; products: number; groups: number; coupons: string[] }[];
  landings: { id: string; slug: string; title: string; status: string }[];
  banners: StatusBanner[];
  home: StatusHome;
  /** με τι συγκρίνονται τα κείμενα των banners (textIssues) */
  check: { endsAt: string; coupons: string[]; products: number | null };
  /** η προηγούμενη καμπάνια, για σύγκριση απόδοσης στην ίδια θέση */
  prev: { title: string; bySlot: Record<string, { impressions: number; clicks: number }> } | null;
}

async function loadHome(now: Date): Promise<StatusHome> {
  const [home, hero, deal] = await Promise.all([getPublishedHome(), getHeroAdminDoc(), heroDealInfo().catch(() => null)]);
  const t = home.sections.find((x) => x.id === "ticker"), h = home.sections.find((x) => x.id === "hero");
  const live = new Set(pickSlides(hero.published, now).map((x) => x.id));
  return {
    ticker: { on: !!t && sectionActive(t, now, "guest"), items: tickerItems(t?.props?.items ?? sectionDef("ticker")?.widget?.props.items) },
    hero: {
      on: !!h && sectionActive(h, now, "guest"),
      slides: (hero.published ?? DEFAULT_HERO_DOC).slides.map((x) => ({ id: x.id, live: live.has(x.id), label: slideStatus(x, now).label, kicker: x.kicker, title: x.title, body: x.body, primary: x.primary, image: x.image.url })),
      deal: deal && { title: deal.title, image: deal.image, manual: deal.manual, price: deal.price },
      services: h?.props?.services !== "hide",
    },
  };
}

/** Όλα τα στοιχεία της οθόνης κατάστασης μιας καμπάνιας: φάκελος, προσφορές, banners όπως τα σχεδιάζει το site, προηγούμενη καμπάνια. */
export async function loadCampaignStatus(id: string, now = new Date()): Promise<StatusData | null> {
  const c = await db.campaign.findUnique({
    where: { id },
    include: {
      promotions: { where: { status: { not: "archived" } }, orderBy: { createdAt: "asc" }, select: { id: true, code: true, name: true, status: true, held: true, mechanism: true, startsAt: true, endsAt: true, reward: true, targets: { select: { kind: true, refId: true, exclude: true } }, coupons: { select: { code: true } } } },
      landings: { where: { status: { not: "archived" } }, orderBy: { createdAt: "asc" }, select: { id: true, slug: true, title: true, status: true } },
    },
  });
  if (!c?.code) return null;
  const [ads, before, home] = await Promise.all([
    db.adPlacement.findMany({ where: { campaignId: id, status: { not: "archived" } }, orderBy: [{ priority: "asc" }, { createdAt: "asc" }] }),
    db.campaign.findFirst({ where: { id: { not: id }, code: { not: null }, status: { notIn: ["archived", "draft"] }, startsAt: { lt: c.startsAt } }, orderBy: { startsAt: "desc" }, select: { id: true, title: true } }),
    loadHome(now),
  ]);
  // προσφορές που δείχνουν τα banners αλλά δεν είναι στον φάκελο: χρειάζονται μόνο για το «ζει τώρα;»
  const inFolder = new Map(c.promotions.map((p) => [p.id, promotionLive(p, now)]));
  const foreign = [...new Set(ads.map((a) => a.promotionId).filter((x): x is string => !!x && !inFolder.has(x)))];
  for (const p of foreign.length ? await db.promotion.findMany({ where: { id: { in: foreign } }, select: { id: true, status: true, held: true, startsAt: true, endsAt: true } }) : []) inFolder.set(p.id, promotionLive(p, now));

  const banners = await Promise.all(ads.map(async (a): Promise<StatusBanner> => {
    const design = normalizeBannerDesign(a.design);
    return {
      input: { id: a.id, slot: a.slot, title: a.title, image: a.image, imageMobile: a.imageMobile, alt: a.alt, href: a.href, promotionId: a.promotionId, landingId: a.landingId, status: a.status as "draft", startsAt: a.startsAt?.toISOString() ?? null, endsAt: a.endsAt?.toISOString() ?? null, priority: a.priority, categories: (a.audience as { categories?: string[] } | null)?.categories ?? [], design },
      state: bannerState({ status: a.status, startsAt: a.startsAt, endsAt: a.endsAt, promoLive: a.promotionId ? inFolder.get(a.promotionId) ?? false : null }, now),
      impressions: a.impressions, clicks: a.clicks,
      products: design ? await bannerProducts(design, a.promotionId).catch(() => []) : [],
      sticker: design ? await bannerSticker(design.stickerKey).catch(() => null) : null,
    };
  }));
  const prevAds = before ? await db.adPlacement.groupBy({ by: ["slot"], where: { campaignId: before.id, status: { not: "archived" } }, _sum: { impressions: true, clicks: true } }) : [];
  const all = campaignProducts(c.promotions);
  return {
    now: now.toISOString(),
    id: c.id, code: c.code, title: c.title, status: displayStatus(c.status, c.startsAt, c.endsAt, now), startsAt: c.startsAt.toISOString(), endsAt: c.endsAt.toISOString(),
    budgetEur: c.budgetEur == null ? null : Number(c.budgetEur), cartOpensAt: c.cartOpensAt?.toISOString() ?? null,
    promotions: c.promotions.map((p) => ({ id: p.id, code: p.code, name: p.name, kind: MECHANISM_LABEL[p.mechanism] ?? p.mechanism, status: p.status, live: promotionLive(p, now), startsAt: p.startsAt?.toISOString() ?? null, endsAt: p.endsAt?.toISOString() ?? null, ...campaignProducts([p]), coupons: p.coupons.map((x) => x.code) })),
    landings: c.landings,
    banners,
    home,
    check: { endsAt: c.endsAt.toISOString(), coupons: c.promotions.flatMap((p) => p.coupons.map((x) => x.code)), products: all.groups || !all.products ? null : all.products },
    prev: before ? { title: before.title, bySlot: Object.fromEntries(prevAds.map((r) => [r.slot, { impressions: r._sum.impressions ?? 0, clicks: r._sum.clicks ?? 0 }])) } : null,
  };
}
