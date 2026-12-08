import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/rbac/guard";
import { SLOTS } from "@/lib/promo/landing-blocks";
import { DEFAULT_BANNER_DESIGN } from "@/lib/promo/banner-design";
import { libraryDesign } from "@/lib/promo/banner-props";
import { bannerSticker } from "@/lib/promo/banner-products";
import { designedPlacements, getDesign, sampleBannerProducts } from "@/lib/promo/design-library";
import { DesignStudio } from "@/components/admin/promos/design/DesignStudio";

export const metadata = { title: "Σχέδιο banner" };
export const dynamic = "force-dynamic";

/** Το Banner Design μέσα σε παράθυρο (π.χ. από τις Ζώνες αρχικής): ίδιο studio, χωρίς το πλαίσιο της διαχείρισης. /new?from=<κλειδί> = αντίγραφο. */
export default async function DesignEmbed({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ from?: string }> }) {
  await requirePermission("catalog.promos.write");
  const key = decodeURIComponent((await params).key), from = (await searchParams).from;
  const lib = key === "new" ? null : await getDesign(key);
  if (key !== "new" && !lib) notFound();
  const start = lib ?? (await getDesign(from));
  const design = start?.design ?? libraryDesign(DEFAULT_BANNER_DESIGN);
  const [products, sticker, all] = await Promise.all([sampleBannerProducts(design).catch(() => []), bannerSticker(design.stickerKey).catch(() => null), lib ? designedPlacements() : []]);
  const zones = lib ? all.filter((z) => z.design.designKey === lib.key) : [];
  return (
    <DesignStudio embedded key={lib?.key ?? `new-${from ?? ""}`} designKey={lib?.key ?? null} builtIn={!!lib?.builtIn}
      initial={{ name: lib && !lib.builtIn ? lib.name : "", help: lib && !lib.builtIn ? lib.help : "", design, shapes: lib?.shapes }}
      zones={zones.map((z) => ({ id: z.id, title: z.title, slot: SLOTS.find((s) => s.key === z.slot)?.label ?? z.slot, status: z.status, campaign: z.campaign ? `${z.campaign.code ?? ""} ${z.campaign.title}`.trim() : null }))}
      products={products} sticker={sticker} />
  );
}
