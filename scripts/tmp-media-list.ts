// Προσωρινό: πρόσφατα assets (σήμερα) ανά φάκελο — ψάχνω τις φωτογραφίες του χρήστη.
import { db } from "@/lib/db";

async function main() {
  const since = new Date(Date.now() - 0.5 * 3600 * 1000);
  const assets = await db.mediaAsset.findMany({
    where: { createdAt: { gte: since } },
    orderBy: { createdAt: "asc" },
    select: { filename: true, title: true, url: true, mime: true, width: true, height: true, folder: { select: { name: true } }, createdBy: true },
  });
  for (const a of assets) console.log(`[${a.folder?.name ?? "—"}] ${a.title ?? a.filename} · ${a.mime} · ${a.width}x${a.height} · ${a.url}`);
  console.log(`σύνολο: ${assets.length}`);
}

main().finally(() => db.$disconnect());
