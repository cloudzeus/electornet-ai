import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/rbac/guard";
import { db } from "@/lib/db";
import { SLOTS } from "@/lib/promo/landing-blocks";
import { bannerProducts, bannerSticker } from "@/lib/promo/banner-products";
import { campaignLook, designedPlacements, loadDesigns, sampleBannerProducts } from "@/lib/promo/design-library";
import { PromoTabs } from "@/components/admin/promos/PromoTabs";
import { CampaignLook } from "@/components/admin/promos/design/CampaignLook";

export const metadata = { title: "Εμφάνιση καμπάνιας" };
export const dynamic = "force-dynamic";

/** Η εμφάνιση μιας καμπάνιας: τα props που ορίζει για όλα τα banners της (φόντο, χρώματα, σήμα, sticker, υπέρτιτλος). */
export default async function CampaignLookPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("catalog.promos.write");
  const { id } = await params;
  const c = await db.campaign.findUnique({ where: { id }, select: { id: true, code: true, title: true } });
  if (!c) notFound();
  const [look, zones, designs] = await Promise.all([campaignLook(id), designedPlacements({ campaignId: id }), loadDesigns()]);
  const rows = await Promise.all(zones.map(async (z) => {
    const lib = designs.find((d) => d.key === z.design.designKey) ?? null;
    const own = await bannerProducts(z.design, z.promotionId).catch(() => []);
    return { id: z.id, title: z.title, slot: SLOTS.find((s) => s.key === z.slot)?.label ?? z.slot, status: z.status, design: z.design, base: lib?.design ?? null, baseName: lib?.name ?? null, products: own.length ? own : await sampleBannerProducts(z.design).catch(() => []), sticker: await bannerSticker(z.design.stickerKey).catch(() => null) };
  }));
  return (
    <div className="@container grid gap-4 min-w-0">
      <PromoTabs active="campaigns" title={`Εμφάνιση · ${c.title}`} lead={`${c.code ?? ""} · ό,τι ορίσεις εδώ το παίρνουν όλα τα banners της καμπάνιας που ακολουθούν σχέδιο: φόντο, χρώματα, σήμα, sticker, υπέρτιτλος.`} />
      <CampaignLook campaignId={c.id} initial={look} zones={rows} />
    </div>
  );
}
