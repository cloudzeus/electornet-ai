import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { getProductsByIds } from "@/lib/data/repo";
import { getCategories } from "@/lib/blog/store";
import { listIssueDocs } from "@/lib/katalogos/store";
import { DEFAULT_WELLNESS } from "@/lib/wellness/model";
import { getWellnessDoc } from "@/lib/wellness/store";
import { WellnessEditor } from "@/components/admin/wellness/WellnessEditor";
import type { PickProduct } from "@/app/admin/(shell)/cms/brand-stores/actions";

export const metadata = { title: "Euronics Wellness" };
export const dynamic = "force-dynamic";

export default async function WellnessAdminPage() {
  const user = await requirePermission("cms.pages.write");
  const { draft, published, publishedAt } = await getWellnessDoc();
  const doc = draft ?? DEFAULT_WELLNESS;
  const [issues, blogCats, products] = await Promise.all([
    listIssueDocs(),
    getCategories(),
    getProductsByIds([...new Set([...doc.showcaseIds, ...doc.calc.recos.bmi, ...doc.calc.recos.tdee, ...doc.calc.recos.whtr])]),
  ]);
  const info: Record<string, PickProduct> = Object.fromEntries(products.map((p) => [p.id, { id: p.id, title: p.title, sku: p.sku, price: p.noPrice ? null : p.price, image: p.image }]));
  return (
    <WellnessEditor
      initial={doc}
      info={info}
      issues={issues.flatMap((i) => (i.draft ? [{ key: i.key, title: i.draft.title, live: !!i.published }] : []))}
      blogCats={blogCats.filter((c) => c.visible).map((c) => ({ slug: c.slug, name: c.name }))}
      status={{ published: !!published, publishedAt: publishedAt?.toISOString() ?? null, changed: !!published && JSON.stringify(published) !== JSON.stringify(doc) }}
      canPublish={can(user.permissions, "cms.publish")}
    />
  );
}
