import Link from "next/link";
import { requirePermission } from "@/lib/rbac/guard";
import { db } from "@/lib/db";
import { PromoTabs } from "@/components/admin/promos/PromoTabs";
import { DEFAULT_BANNER_DESIGN, normalizeBannerDesign } from "@/lib/promo/banner-design";
import { bannerProducts, bannerSticker } from "@/lib/promo/banner-products";
import { loadDesigns, sampleBannerProducts } from "@/lib/promo/design-library";
import { PlacementsEditor } from "@/components/admin/promos/PlacementsEditor";

export const metadata = { title: "Banners" };
export const dynamic = "force-dynamic";

export default async function PlacementsPage() {
  await requirePermission("catalog.promos.write");
  const [rows, promos] = await Promise.all([
    db.adPlacement.findMany({ where: { status: { not: "archived" } }, orderBy: [{ slot: "asc" }, { priority: "asc" }], include: { campaign: { select: { id: true, code: true, title: true } } } }),
    db.promotion.findMany({ where: { status: { not: "archived" } }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, code: true, status: true } }),
  ]);
  const promoStatus = Object.fromEntries(promos.map((p) => [p.id, p.status]));
  // η πραγματική μικρογραφία κάθε σχεδιασμένου banner (ίδιο component με το site) και το σχέδιο που ακολουθεί
  const [designs, sample] = await Promise.all([loadDesigns(), sampleBannerProducts(DEFAULT_BANNER_DESIGN).catch(() => [])]);
  const thumbs = new Map(await Promise.all(rows.map(async (r) => {
    const d = normalizeBannerDesign(r.design);
    if (!d) return [r.id, null] as const;
    const own = await bannerProducts(d, r.promotionId).catch(() => []);
    return [r.id, { design: d, products: own.length ? own : sample, sample: !own.length && d.products.source !== "none", sticker: await bannerSticker(d.stickerKey).catch(() => null), designName: designs.find((x) => x.key === d.designKey)?.name ?? null }] as const;
  })));
  return (
    <div className="grid gap-5 min-w-0">
      <PromoTabs help="ads" active="ads" title="Banners (διαφημιστικές θέσεις)" lead="Banners σε σταθερά σημεία της βιτρίνας. Δεμένα με προσφορά, εμφανίζονται μόνο όσο εκείνη είναι ενεργή· με ίδια θέση, κερδίζει η μικρότερη προτεραιότητα. Μετρούνται προβολές και κλικ." />
      {(() => {
        // banners που ανήκουν σε καμπάνιες: ανά καμπάνια, με σύνδεσμο (η διαχείρισή τους γίνεται και από την καμπάνια)
        const by = new Map<string, { id: string; code: string; title: string; n: number }>();
        for (const r of rows) if (r.campaign?.code) { const x = by.get(r.campaign.id) ?? { id: r.campaign.id, code: r.campaign.code, title: r.campaign.title, n: 0 }; x.n++; by.set(x.id, x); }
        return by.size ? (
          <p data-help="ads.campaigns" className="m-0 flex flex-wrap items-center gap-1.5 text-[length:var(--fs-13)] text-eu-ink-3">Σε καμπάνιες:
            {[...by.values()].map((c) => <Link key={c.id} href={`/admin/prosfores/kampanies/${c.id}`} className="inline-flex items-center gap-1 rounded-full bg-eu-chip text-eu-navy font-bold px-2.5 min-h-9 hover:underline"><span className="font-mono">{c.code}</span> · {c.title} ({c.n})</Link>)}
          </p>
        ) : null;
      })()}
      <PlacementsEditor
        rows={rows.map((r) => ({ id: r.id, slot: r.slot, title: r.title, image: r.image, imageMobile: r.imageMobile, alt: r.alt, href: r.href, promotionId: r.promotionId, landingId: r.landingId, status: r.status as "draft", startsAt: r.startsAt?.toISOString() ?? null, endsAt: r.endsAt?.toISOString() ?? null, priority: r.priority, categories: ((r.audience as { categories?: string[] } | null)?.categories) ?? [], thumb: thumbs.get(r.id) ?? null, impressions: r.impressions, clicks: r.clicks, promoLive: r.promotionId ? ["active", "scheduled"].includes(promoStatus[r.promotionId] ?? "") : null }))}
      />
    </div>
  );
}
