/** Φωτογραφίες από το παλιό euronics.gr στα προϊόντα χωρίς καμία (ίδιο MTRL). Προσωρινό. */
import fs from "node:fs";
import { db } from "../lib/db";
import { probeImage } from "../lib/catalog/photo-candidates";
import { checkImage } from "../lib/catalog/photo-fill-core";
import { uploadProductImage } from "../lib/catalog/product-images";
import { fetchPublicBytes } from "../lib/net/safe-fetch";

async function main() {
  const [file, mode] = process.argv.slice(2);
  const apply = mode === "--apply";
  const rows = (JSON.parse(fs.readFileSync(file, "utf8")) as { id: string; erpCode: string; title: string; match: { how: string; url: string; imgs: string[] } | null }[]).filter((r) => r.match?.how === "MTRL");
  let total = 0;
  for (const r of rows) {
    const has = await db.media.count({ where: { productId: r.id, kind: "image", hidden: false } });
    if (has) { console.log("παράλειψη (έχει ήδη φωτογραφία):", r.erpCode); continue; }
    const ok: string[] = [];
    for (const u of r.match!.imgs) {
      // όλες οι φωτογραφίες του παλιού site (ζήτημα χρήστη)· οι έλεγχοι ποιότητας μόνο ενημερώνουν — εκτός αν δεν είναι εικόνα
      const { probe, error } = await probeImage(u);
      const why = probe ? checkImage(probe) : error;
      if (!probe || !probe.mime.startsWith("image/")) { console.log("  ✗", u, why); continue; }
      if (why) console.log("  ⚠", u, why);
      ok.push(u);
    }
    console.log(r.erpCode, r.title.slice(0, 50), "→", ok.length, "φωτογραφίες");
    if (!apply) continue;
    for (const u of ok) {
      const f = await fetchPublicBytes(u, { max: 15_000_000, accept: "image/*" });
      const img = await uploadProductImage(r.id, { bytes: f.bytes, filename: u.split("/").pop()!, mime: f.mime.startsWith("image/") ? f.mime : "image/jpeg" }, null);
      await db.media.update({ where: { id: img.id }, data: { importFile: u, source: "old-euronics" } });
      total++;
    }
  }
  console.log(apply ? `Ανέβηκαν ${total} φωτογραφίες.` : "Δοκιμή — τίποτα δεν ανέβηκε.");
  await db.$disconnect();
}
main();
