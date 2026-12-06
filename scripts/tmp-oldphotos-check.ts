import { db } from "../lib/db";
import { projectPublishReady } from "../lib/catalog/publish-ready-server";
async function main() {
  const codes = ["158261","158350","158633","157883","159069","154942","154982","158857","154936"];
  const ids = (await db.product.findMany({ where: { erpCode: { in: codes } }, select: { id: true } })).map((p) => p.id);
  console.log("ενημερώθηκαν", await projectPublishReady(ids));
  const rows = await db.product.findMany({ where: { erpCode: { in: codes } }, select: { erpCode: true, slug: true, active: true, price: true, publishReady: true, publishMissing: true, _count: { select: { media: { where: { kind: "image", hidden: false } } } } } });
  for (const r of rows) console.log(r.erpCode, r._count.media, "φωτ.", r.active ? "ενεργό" : "ανενεργό", r.price, "ready:", r.publishReady, r.publishMissing.join(","), "/proion/" + r.slug);
  await db.$disconnect();
}
main();
