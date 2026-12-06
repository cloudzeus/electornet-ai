import { db } from "../lib/db";
async function main() {
  const IMG = { kind: "image", hidden: false } as const;
  const done = await db.product.findMany({ where: { sku: { in: ["207-94-ASNVB151M","220227222","260002779","911472053","940002750","WUP140ZG9"] } }, select: { sku: true, slug: true, _count: { select: { media: { where: IMG } } } } });
  for (const d of done) console.log("✓", d.sku, d._count.media, "/proion/" + d.slug);
  const left = await db.product.findMany({ where: { source: "softone", active: true, kind: "item", media: { none: IMG } }, select: { sku: true, title: true, brand: { select: { name: true } } }, orderBy: { sku: "asc" } });
  console.log("Μένουν χωρίς φωτογραφία:", left.length);
  const by = new Map<string, number>(); for (const l of left) by.set(l.brand?.name ?? "—", (by.get(l.brand?.name ?? "—") ?? 0) + 1);
  console.log([...by].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(" · "));
  await db.$disconnect();
}
main();
