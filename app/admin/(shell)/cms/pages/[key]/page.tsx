import { notFound, redirect } from "next/navigation";
import { requirePermission } from "@/lib/rbac/guard";
import { infoPage } from "@/lib/cms/info-pages";
import { getZonesDoc } from "@/lib/cms/page-zones";
import { getPageDoc } from "@/lib/cms/custom-pages";
import type { BrandBlock } from "@/lib/cms/brand-store";
import { latestPostSlug } from "@/lib/blog/store";
import { getProductsByIds } from "@/lib/data/repo";
import { ZonePageEditor } from "@/components/admin/cms/ZonePageEditor";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return { title: infoPage(key) ? `Ζώνες · ${infoPage(key)!.title}` : `Σελίδα · /${key}` };
}

export default async function ZonePageEdit({ params }: { params: Promise<{ key: string }> }) {
  await requirePermission("cms.pages.write");
  const { key } = await params;
  // το Wellness έχει πια τις περιοχές του μέσα στον δικό του editor (οι παλιές ζώνες του μεταφέρονται εκεί μόνες τους)
  if (key === "wellness") redirect("/admin/wellness");
  const base = infoPage(key);
  if (!base) {
    // σελίδα του διαχειριστή (/<key>): ο ίδιος editor, με περιοχές και στήλες αντί για τις σταθερές ζώνες
    const d = await getPageDoc(key);
    if (!d) notFound();
    const { blocks, ...meta } = d.draft;
    const pubMeta = d.published ? { title: d.published.title, description: d.published.description, regions: d.published.regions } : null;
    return <ZonePageEditor page={{ key, path: `/${key}`, title: meta.title, zones: [] }} initial={blocks} published={d.published?.blocks ?? null} savedAt={d.updatedAt.toISOString()} info={await productInfo(blocks)} custom={meta} publishedCustom={pubMeta} />;
  }
  // οι ζώνες «άρθρου blog» ισχύουν για όλα τα άρθρα: η προεπισκόπηση δείχνει το πιο πρόσφατο
  const slug = base.key === "blog-arthro" ? await latestPostSlug().catch(() => null) : null;
  const page = slug ? { ...base, path: `/blog/${slug}` } : base;
  const doc = await getZonesDoc(page.key);
  const draft = doc?.draft ?? [];
  return <ZonePageEditor page={page} initial={draft} published={doc?.published ?? null} savedAt={doc?.updatedAt.toISOString() ?? null} info={await productInfo(draft)} />;
}

/** Τα προϊόντα που έχουν ήδη διαλεχτεί στα components, για να φαίνονται με όνομα και εικόνα στις λίστες του editor. */
async function productInfo(draft: BrandBlock[]) {
  const ids = [...new Set(draft.flatMap((b) => ("productIds" in b && Array.isArray(b.productIds) ? b.productIds : b.type === "series" ? b.items.flatMap((i) => i.productIds) : [])))];
  const list = ids.length ? await getProductsByIds(ids) : [];
  return Object.fromEntries(list.map((p) => [p.id, { id: p.id, title: `${p.brand} ${p.title}`, sku: p.sku ?? "", price: p.price ?? null, image: p.image ?? null, inStock: p.availability.kind === "in-stock" }]));
}
