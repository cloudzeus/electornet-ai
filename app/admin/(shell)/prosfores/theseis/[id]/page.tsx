import { openPromoWhere } from "@/lib/promo/open";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/rbac/guard";
import { db } from "@/lib/db";
import { SLOTS } from "@/lib/promo/landing-blocks";
import { DEFAULT_BANNER_DESIGN, normalizeBannerDesign } from "@/lib/promo/banner-design";
import { bannerSticker } from "@/lib/promo/banner-products";
import { BannerEditor } from "@/components/admin/promos/BannerEditor";
import { campaignLook, loadDesigns } from "@/lib/promo/design-library";
import { zoneFromDesign } from "@/lib/promo/banner-props";

export const dynamic = "force-dynamic";
export const metadata = { title: "Banner" };

/** Editor ενός banner: /theseis/new?slot=home-strip για νέο, /theseis/<id> για υπάρχον. */
export default async function BannerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ slot?: string; design?: string }> }) {
  await requirePermission("catalog.promos.write");
  const { id } = await params;
  const row = id === "new" ? null : await db.adPlacement.findUnique({ where: { id }, include: { campaign: { select: { code: true, title: true } } } });
  if (id !== "new" && !row) notFound();
  const { slot, design: from } = await searchParams;
  const [designs, look] = await Promise.all([loadDesigns(), campaignLook(row?.campaignId)]);
  // «Νέο banner με αυτό το σχέδιο»: ξεκινά με όλη την εμφάνιση του σχεδίου και το ακολουθεί
  const lib = id === "new" ? designs.find((x) => x.key === from) : undefined;
  const fresh = lib ? zoneFromDesign(lib.key, lib.design, {}, lib.design.layout === "posts" ? "promotion" : "none") : DEFAULT_BANNER_DESIGN;
  const [promos, landings, cats] = await Promise.all([
    db.promotion.findMany({ where: openPromoWhere(row?.promotionId), orderBy: { createdAt: "desc" }, select: { id: true, name: true, code: true } }),
    db.landingPage.findMany({ where: { status: { not: "archived" } }, select: { id: true, title: true, slug: true } }),
    db.category.findMany({ where: { depth: 0, active: true }, orderBy: { sortNo: "asc" }, select: { slug: true, name: true } }),
  ]);
  const sticker = await bannerSticker((row ? normalizeBannerDesign(row.design) : fresh)?.stickerKey ?? null);
  return (
    <BannerEditor
      sticker={sticker}
      initial={row
        ? { id: row.id, slot: row.slot, title: row.title, image: row.image, imageMobile: row.imageMobile, alt: row.alt, href: row.href, promotionId: row.promotionId, landingId: row.landingId, status: row.status as "draft", startsAt: row.startsAt?.toISOString() ?? null, endsAt: row.endsAt?.toISOString() ?? null, priority: row.priority, categories: ((row.audience as { categories?: string[] } | null)?.categories) ?? [], design: normalizeBannerDesign(row.design) }
        : { id: null, slot: SLOTS.some((s) => s.key === slot) ? slot! : SLOTS[0].key, title: "", image: null, imageMobile: null, alt: null, href: null, promotionId: null, landingId: null, status: "draft", startsAt: null, endsAt: null, priority: 100, categories: [], design: fresh }}
      designs={designs.map((x) => ({ key: x.key, name: x.name, builtIn: x.builtIn, design: x.design }))} look={look} campaign={row?.campaign ? `${row.campaign.code ?? ""} ${row.campaign.title}`.trim() : null}
      stats={row ? { impressions: row.impressions, clicks: row.clicks } : null}
      promos={promos.map((p) => ({ id: p.id, label: `${p.name} · ${p.code}` }))}
      landings={landings.map((l) => ({ id: l.id, label: `${l.title} · /prosfores/${l.slug}` }))}
      categories={cats.map((c) => ({ id: c.slug, label: c.name }))}
    />
  );
}
