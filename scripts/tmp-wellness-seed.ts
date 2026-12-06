import { PrismaClient } from "@prisma/client";
import { DEFAULT_WELLNESS } from "../lib/wellness/model";
const db = new PrismaClient();
const main = async () => {
  const data = DEFAULT_WELLNESS as object;
  const r = await db.cmsDocument.upsert({
    where: { collection_key_locale: { collection: "wellness.config", key: "wellness", locale: "el" } },
    update: {},
    create: { collection: "wellness.config", key: "wellness", locale: "el", data, published: data, publishedAt: new Date(), updatedBy: "seed" },
  });
  console.log("wellness.config:", r.key, "published:", !!r.published);
  await db.$disconnect();
};
main();
