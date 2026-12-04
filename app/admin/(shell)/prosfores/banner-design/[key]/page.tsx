import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/rbac/guard";
import { SLOTS } from "@/lib/promo/landing-blocks";
import { DEFAULT_BANNER_DESIGN } from "@/lib/promo/banner-design";
import { libraryDesign } from "@/lib/promo/banner-props";
import { bannerSticker } from "@/lib/promo/banner-products";
import { designedPlacements, getDesign, sampleBannerProducts } from "@/lib/promo/design-library";
import { PromoTabs } from "@/components/admin/promos/PromoTabs";
import { DesignStudio } from "@/components/admin/promos/design/DesignStudio";

export const metadata = { title: "Σχέδιο banner" };
export const dynamic = "force-dynamic";

/** Studio ενός σχεδίου: /banner-design/new (προαιρετικά ?from=<κλειδί σχεδίου> ή ?from=b:<id banner>) ή /banner-design/<κλειδί>. */
export default async function DesignPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ from?: string }> }) {
  await requirePermission("catalog.promos.write");
  const key = decodeURIComponent((await params).key), from = (await searchParams).from;
  const all = await designedPlacements();
  const lib = key === "new" ? null : await getDesign(key);
  if (key !== "new" && !lib) notFound();
  const start = lib ?? (from?.startsWith("b:") ? (() => { const z = all.find((x) => x.id === from.slice(2)); return z ? { name: "", help: "", design: libraryDesign(z.design) } : null; })() : await getDesign(from));
  const design = start?.design ?? libraryDesign(DEFAULT_BANNER_DESIGN);
  const [products, sticker] = await Promise.all([sampleBannerProducts(design).catch(() => []), bannerSticker(design.stickerKey).catch(() => null)]);
  const zones = lib ? all.filter((z) => z.design.designKey === lib.key) : [];
  return (
    <div className="@container grid gap-4 min-w-0">
      <PromoTabs active="design" title={lib ? lib.name : "Νέο σχέδιο banner"} lead={lib ? "Ρύθμισε τα props αριστερά και δες το αποτέλεσμα δεξιά, όπως στο site." : "Ρύθμισε τα props, δες το αποτέλεσμα σε κάθε συσκευή και αποθήκευσε με ένα όνομα."} />
      <DesignStudio key={lib?.key ?? `new-${from ?? ""}`} designKey={lib?.key ?? null} builtIn={!!lib?.builtIn}
        initial={{ name: lib && !lib.builtIn ? lib.name : "", help: lib && !lib.builtIn ? lib.help : "", design }}
        zones={zones.map((z) => ({ id: z.id, title: z.title, slot: SLOTS.find((s) => s.key === z.slot)?.label ?? z.slot, status: z.status, campaign: z.campaign ? `${z.campaign.code ?? ""} ${z.campaign.title}`.trim() : null }))}
        products={products} sticker={sticker} />
    </div>
  );
}
