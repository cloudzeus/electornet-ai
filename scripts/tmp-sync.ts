import { db } from "../lib/db";
import { syncPurchases, purchaseStats } from "../lib/softone/purchases";
(async () => {
  const before = await db.customer.count();
  const r = await syncPurchases({ since: new Date("2026-09-01"), trigger: "script" });
  console.log(JSON.stringify(r));
  console.log("customers before", before, "stats", JSON.stringify(await purchaseStats()));
  const sample = await db.customer.findMany({ where: { source: "softone-history" }, take: 5, orderBy: { lastPurchaseAt: "desc" }, select: { type: true, email: true, phoneKey: true, purchaseCount: true, purchaseTotal: true, _count: { select: { addresses: true, devices: true, purchases: true } } } });
  console.log("sample (no names)", JSON.stringify(sample.map((c) => ({ ...c, email: c.email ? "yes" : null, phoneKey: c.phoneKey ? "yes" : null }))));
  const orphan = await db.purchase.count({ where: { source: "softone", customerId: null } });
  const docsLinked = await db.purchase.count({ where: { source: "softone", kind: { not: "order" }, parentId: { not: null } } });
  const docs = await db.purchase.count({ where: { source: "softone", kind: { not: "order" } } });
  console.log("purchases without customer", orphan, "fiscal docs linked to order", docsLinked, "/", docs);
  await new Promise((res) => setTimeout(res, 3000));
  await db.$disconnect();
  process.exit(0);
})();
