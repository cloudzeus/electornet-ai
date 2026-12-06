import { db } from "@/lib/db";
async function main() {
  console.log(await db.product.findMany({ where: { slug: { in: ["klimatistiko-tan-tag-09ig-ikigai-inverter-toyotomi-set","tan-09ig-toyotomi-ikigai-09k-in-dimitrioy","ue55m70hauxxh-mini-led-m70h-4k-samsung-vision-ai-smart-tv-2026","beko-psygeio-veko-rdne350k40xbn"] } }, select: { id: true, slug: true, compareAt: true } }).catch(async()=>db.product.findMany({ where: { slug: { in: ["tan-09ig-toyotomi-ikigai-09k-in-dimitrioy","beko-psygeio-veko-rdne350k40xbn"] } }, select: { id: true, slug: true } })));
  const bs = await (db as any).brandStore?.findMany({ select: { slug: true }, take: 80 });
  console.log(bs?.map((b: any) => b.slug).join(" "));
  await db.$disconnect();
}
main();
