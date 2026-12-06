import { db } from "../lib/db";

async function main() {
  const doc = await db.cmsDocument.findFirst({ where: { collection: "wellness.config", key: "wellness" }, select: { data: true } });
  const d = doc?.data as { showcaseIds?: string[]; blogCategories?: string[] };
  const ids = d?.showcaseIds ?? [];
  const prods = await db.product.findMany({
    where: { id: { in: ids } },
    select: { id: true, title: true, price: true, brand: { select: { name: true } }, media: { where: { kind: "image", hidden: false }, orderBy: { sortNo: "asc" }, take: 1, select: { url: true } } },
  });
  const by = new Map(prods.map((p) => [p.id, p]));
  for (const id of ids) {
    const p = by.get(id);
    if (p) console.log(JSON.stringify({ t: p.title, b: p.brand?.name, pr: p.price, im: p.media[0]?.url ?? null }));
  }
  const posts = await db.blogPost.findMany({
    where: { category: { slug: { in: d?.blogCategories ?? [] } }, publishAt: { not: null } },
    orderBy: { publishAt: "desc" }, take: 5,
    select: { title: true, cover: true },
  });
  console.log("ARTICLES", JSON.stringify(posts));
}
main().then(() => process.exit(0));
