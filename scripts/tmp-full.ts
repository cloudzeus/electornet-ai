import { db } from "../lib/db";
import { syncPurchases } from "../lib/softone/purchases";
(async () => {
  for (let y = Number(process.env.FROM_YEAR ?? 2020); y <= 2026; y++) {
    const r = await syncPurchases({ since: new Date(`${y}-01-01`), until: new Date(`${y + 1}-01-01`), trigger: "script" });
    console.log(`${y}: ok=${r.ok} παραστατικά ${r.fetched} · νέα ${r.created} · ενημερώσεις ${r.updated} · εκτός ${r.missing} · ${Math.round(r.ms / 1000)} s${r.error ? ` · ΣΦΑΛΜΑ ${r.error}` : ""}`);
  }
  console.log("ΤΕΛΟΣ αγορών", JSON.stringify({ customers: await db.customer.count({ where: { source: "softone-history" } }), purchases: await db.purchase.count({ where: { source: "softone" } }), devices: await db.customerDevice.count({ where: { registeredBy: "erp" } }) }));
  await db.$disconnect(); process.exit(0);
})();
