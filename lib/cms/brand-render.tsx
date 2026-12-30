import "server-only";
import type { ReactNode } from "react";
import type { BrandStore } from "./brand-store";
import { blockActive, validateBrandStore, withRegions } from "./brand-store";
import { resolveBlocks } from "./blocks-render";
import { BrandFrame } from "@/components/brand/BrandFrame";
import { BrandHero } from "@/components/brand/BrandHero";
import { RegionsView } from "@/components/site/RegionsView";

/**
 * Brand store renderer: validates the CMS record, resolves the «live» blocks and all products in one read, then renders the
 * page's regions in order (RegionsView) in the brand's colours. Το hero και ο κατάλογος είναι σταθερά κομμάτια μέσα στις περιοχές.
 * design: ο καμβάς του editor (μόνο σε προεπισκόπηση προσωπικού) — βλ. RegionsView.
 */
export async function renderBrandStore(store0: BrandStore, now = new Date(), opts: { design?: boolean; /** ο σύνδεσμος «όλα τα προϊόντα» της μάρκας */ catalog?: ReactNode } = {}): Promise<ReactNode> {
  const store = withRegions(store0);
  const problems = validateBrandStore(store);
  if (problems.length && process.env.NODE_ENV !== "production") console.warn(`[cms] brand store ${store.slug}:`, problems);
  const blocks = store.blocks.filter((b) => blockActive(b, now));
  const d = await resolveBlocks(blocks, { brandSlug: store.slug, extraProductIds: [store.hero.productId] });
  return (
    <BrandFrame theme={store.theme}>
      <RegionsView regions={store.regions!} blocks={blocks} d={d} design={!!opts.design} theme={store.theme} brandName={store.name}
        fixed={{ hero: <BrandHero store={store} product={d.products[store.hero.productId] ?? null} />, catalog: opts.catalog }} />
    </BrandFrame>
  );
}
