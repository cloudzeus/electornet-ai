import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { getProductsByIds } from "@/lib/data/repo";
import { categoryPosts, getCategories, postsBySlugs, recentPosts } from "@/lib/blog/store";
import { listIssueDocs } from "@/lib/katalogos/store";
import { DEFAULT_WELLNESS } from "@/lib/wellness/model";
import { getWellnessDoc } from "@/lib/wellness/store";
import { WellnessEditor } from "@/components/admin/wellness/WellnessEditor";
import type { PickProduct } from "@/app/admin/(shell)/cms/brand-stores/actions";

export const metadata = { title: "Euronics Wellness" };
export const dynamic = "force-dynamic";

export default async function WellnessAdminPage() {
  const user = await requirePermission("cms.pages.write");
  const { draft, published, updatedAt } = await getWellnessDoc();
  const doc = draft ?? DEFAULT_WELLNESS;
  const [issues, blogCats, products] = await Promise.all([
    listIssueDocs(),
    getCategories(),
    // και όσα προϊόντα έχουν διαλεχτεί στα components των περιοχών, για να φαίνονται με όνομα και εικόνα στις λίστες του editor
    getProductsByIds([...new Set([...doc.showcaseIds, ...doc.calc.recos.bmi, ...doc.calc.recos.tdee, ...doc.calc.recos.whtr,
      ...doc.blocks.flatMap((b) => ("productIds" in b && Array.isArray(b.productIds) ? b.productIds : b.type === "series" ? b.items.flatMap((i) => i.productIds) : []))])]),
  ]);
  const info: Record<string, PickProduct> = Object.fromEntries(products.map((p) => [p.id, { id: p.id, title: p.title, sku: p.sku, price: p.noPrice ? null : p.price, image: p.image }]));
  const visCats = blogCats.filter((c) => c.visible);
  const [artLists, recent, chosen] = await Promise.all([
    Promise.all(visCats.map((c) => categoryPosts(c.slug, 4).catch(() => ({ slug: c.slug, posts: [] })))),
    recentPosts(40),
    postsBySlugs(doc.articles),
  ]);
  // Πρώτα τα άρθρα ανά τσεκαρισμένη κατηγορία (για την αυτόματη προεπισκόπηση), μετά τα υπόλοιπα για τον επιλογέα.
  const arts = visCats.flatMap((c, i) => artLists[i].posts.map((p) => ({ cat: c.slug, catName: c.name, slug: p.slug, title: p.title, cover: p.cover, at: +(p.publishAt ?? p.createdAt) })));
  const seen = new Set(arts.map((a) => a.slug));
  for (const p of [...chosen, ...recent]) {
    if (seen.has(p.slug)) continue;
    seen.add(p.slug);
    arts.push({ cat: p.category?.slug ?? "", catName: p.category?.name ?? "Blog", slug: p.slug, title: p.title, cover: p.cover, at: +(p.publishAt ?? p.createdAt) });
  }
  return (
    <WellnessEditor
      initial={doc}
      published={published}
      savedAt={updatedAt?.toISOString() ?? null}
      info={info}
      issues={issues.flatMap((i) => (i.draft ? [{ key: i.key, title: i.draft.title, live: !!i.published }] : []))}
      blogCats={visCats.map((c, i) => ({ slug: c.slug, name: c.name, count: artLists[i].posts.length }))}
      arts={arts}
      canPublish={can(user.permissions, "cms.publish")}
    />
  );
}
