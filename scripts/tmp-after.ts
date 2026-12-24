import { db } from "@/lib/db";
const SUP = "cmvrvj3kh0054d48encpqrnek";
async function main() {
  const feeds = await db.supplierFeed.findMany({ where: { supplierId: SUP }, select: { id: true, format: true, url: true, active: true, config: true, createdAt: true } });
  console.log("ΜΕΤΑ — feeds GLOBALSAT:", feeds.length);
  for (const f of feeds) console.log("  ", f.id, f.format, "| active", f.active, "|", f.url, "| config:", JSON.stringify(f.config));
  console.log("ΜΕΤΑ — σύνολο SupplierFeed:", await db.supplierFeed.count(), "(πριν 2)");
  console.log("ΜΕΤΑ — σύνολο SupplierFeedItem:", await db.supplierFeedItem.count(), "(πριν 3276)");
  console.log("ΜΕΤΑ — items αυτού του feed:", await db.supplierFeedItem.count({ where: { feedId: { in: feeds.map((f) => f.id) } } }));
  console.log("ΜΕΤΑ — σύνολο FeedSnapshot:", await db.feedSnapshot.count(), "(πριν 2)");
  const a = await db.auditLog.findFirst({ where: { action: "suppliers.folder.delivery" }, orderBy: { createdAt: "desc" }, select: { createdAt: true, after: true } });
  console.log("ΜΕΤΑ — audit:", JSON.stringify(a));
  await db.$disconnect();
}
main();
