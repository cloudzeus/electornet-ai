import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { getProductsByIds } from "@/lib/data/repo";
import { categoryPosts, getCategories } from "@/lib/blog/store";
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
  const visCats = blogCats.filter((c) => c.visible);
  const artLists = await Promise.all(visCats.map((c) => categoryPosts(c.slug, 4).catch(() => ({ slug: c.slug, posts: [] }))));
  return (
    <WellnessEditor
      initial={doc}
      info={info}
      issues={issues.flatMap((i) => (i.draft ? [{ key: i.key, title: i.draft.title, live: !!i.published }] : []))}
      blogCats={visCats.map((c, i) => ({ slug: c.slug, name: c.name, count: artLists[i].posts.length }))}
      arts={visCats.flatMap((c, i) => artLists[i].posts.map((p) => ({ cat: c.slug, slug: p.slug, title: p.title, cover: p.cover, at: +(p.publishAt ?? p.createdAt) })))}
      status={{ published: !!published, publishedAt: publishedAt?.toISOString() ?? null, changed: !!published && JSON.stringify(published) !== JSON.stringify(doc) }}
      canPublish={can(user.permissions, "cms.publish")}
    />
  );
}
