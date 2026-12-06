/** Εγκρίνει μόνο τις φωτογραφίες που πέρασαν οπτικό έλεγχο (θέσεις 1-based στο picks.json). Προσωρινό. */
import fs from "node:fs";
import { db } from "../lib/db";
import { approveImages } from "../lib/catalog/enrich-suggestions";
import { projectPublishReady } from "../lib/catalog/publish-ready-server";

const KEEP: Record<string, number[]> = {
  "207-94-ASNVB151M": [1, 2, 3, 4, 6], // 5 = banner Windows
  "220227222": [1, 2, 3, 4, 5],        // 6 = εξωτερική μονάδα (το είδος είναι η εσωτερική)
  "260002779": [1, 2, 3, 4],
  "911472053": [1],
  "940002750": [1, 2, 3],
  "WUP140ZG9": [5, 6],                 // 1-2 placeholder, 3-4 σχέδια άλλων μοντέλων
};
async function main() {
  const picks: { sku: string; photos: { url: string }[] }[] = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const ids: string[] = [];
  for (const p of picks) {
    const urls = (KEEP[p.sku] ?? []).map((i) => p.photos[i - 1].url);
    const prod = await db.product.findFirst({ where: { sku: p.sku, source: "softone" }, select: { id: true } });
    if (!prod || !urls.length) continue;
    const rows = await db.enrichSuggestion.findMany({ where: { productId: prod.id, kind: "image", status: "pending", url: { in: urls } } });
    const ordered = urls.map((u) => rows.find((r) => r.url === u)).filter((r): r is (typeof rows)[number] => !!r);
    const r = await approveImages(prod.id, ordered, null);
    console.log(p.sku, `${r.images}/${urls.length}`, r.failed.map((f) => f.message).join("; "));
    ids.push(prod.id);
  }
  console.log("publishReady:", await projectPublishReady(ids));
  const { resetCatalogCache } = await import("../lib/data/db-catalog");
  resetCatalogCache();
  await db.$disconnect();
}
main();
