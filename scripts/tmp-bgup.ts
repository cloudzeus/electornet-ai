import "dotenv/config";
import fs from "fs";
import sharp from "sharp";
import { db } from "../lib/db";
import { ingest } from "../lib/media/repo";
import { attachAssets, productFolderId, reorderImages } from "../lib/catalog/product-images";
const W = "/private/tmp/claude-501/-Users-kozyris-EURONICS-euronics-redesign/bfde1cd7-60e3-4a61-bd49-ce2dcb9a685f/scratchpad/inv", BACKUP = "docs/reports/fonto-inventor/arxikes.json";
const only = process.argv.slice(2);
(async () => {
  const index: { n: number; productId: string; title: string; mediaId: string; url: string }[] = JSON.parse(fs.readFileSync(W + "/index.json", "utf8"));
  const backup: Record<string, unknown> = fs.existsSync(BACKUP) ? JSON.parse(fs.readFileSync(BACKUP, "utf8")) : {};
  const folderId = await productFolderId();
  let ok = 0, skip = 0, fail = 0;
  for (const r of index) {
    if (only.length && !only.includes(r.productId) && !only.includes(String(r.n))) continue;
    if (backup[r.productId]) { skip++; continue; }
    try {
      const imgs = await db.media.findMany({ where: { productId: r.productId, kind: "image", hidden: false }, orderBy: { sortNo: "asc" }, select: { id: true, url: true, sortNo: true } });
      // η κύρια πρέπει να είναι ακόμη αυτή που επεξεργάστηκα — αν άλλαξε στο μεταξύ, δεν την αγγίζω
      if (imgs[0]?.id !== r.mediaId || imgs[0].url !== r.url) { console.log("ΠΑΡΑΛΕΙΨΗ (άλλαξε η κύρια)", r.n, r.title); skip++; continue; }
      const white = await sharp(W + "/out/" + r.productId + ".png").flatten({ background: "#ffffff" }).png().toBuffer();
      const cut = sharp(white).trim({ background: "#ffffff", threshold: 6 });
      const { info } = await cut.toBuffer({ resolveWithObject: true });
      // τετράγωνο σε λευκό με περιθώριο 6%, χωρίς μεγέθυνση: όπως οι υπόλοιπες κύριες φωτογραφίες του καταλόγου
      const side = Math.round(Math.max(info.width, info.height) * 1.12);
      const tight = await sharp(await cut.png().toBuffer()).resize(side, side, { fit: "contain", background: "#ffffff" }).png().toBuffer();
      const name = (r.url.split("/").pop() ?? "photo.webp").replace(/\.[^.]+$/, "") + "-kathari.png";
      const asset = await ingest({ bytes: tight, filename: name, mime: "image/png", folderId, createdBy: null, title: r.title });
      const { added } = await attachAssets(r.productId, [asset.id], "upload");
      if (!added[0]) throw new Error("δεν δέθηκε στο προϊόν");
      await db.media.update({ where: { id: r.mediaId }, data: { hidden: true } }); // η αρχική μένει, κρυμμένη
      await reorderImages(r.productId, [added[0].id, ...imgs.slice(1).map((m) => m.id)]);
      backup[r.productId] = { n: r.n, title: r.title, originalMediaId: r.mediaId, originalUrl: r.url, originalSortNo: imgs[0].sortNo, newMediaId: added[0].id, newAssetId: asset.id, newUrl: asset.url, at: new Date().toISOString() };
      fs.writeFileSync(BACKUP, JSON.stringify(backup, null, 1));
      ok++; console.log("OK", r.n, r.title, "→", asset.url);
    } catch (e) { fail++; console.log("ΣΦΑΛΜΑ", r.n, r.title, e instanceof Error ? e.message : e); }
  }
  console.log(JSON.stringify({ ok, skip, fail }));
  process.exit(0);
})();
