import "server-only";
import { cache } from "react";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { swr } from "@/lib/cache/swr";
import { normalizeWellness, type WellnessDoc } from "./model";

/**
 * Ρυθμίσεις της ενότητας Wellness: ΕΝΑ CmsDocument (collection «wellness.config», key «wellness»).
 *  - `data`      = πρόχειρο του διαχειριστή
 *  - `published` = ό,τι βλέπει ο κόσμος στο /wellness — αλλάζει ΜΟΝΟ με δημοσίευση
 */
export const COLLECTION = "wellness.config";
const KEY = "wellness";
const WHERE = { collection_key_locale: { collection: COLLECTION, key: KEY, locale: "el" } };
const asDoc = (j: Prisma.JsonValue | null | undefined): WellnessDoc | null => (j && typeof j === "object" && !Array.isArray(j) ? normalizeWellness(j) : null);

const published = swr(async (): Promise<WellnessDoc | null> => {
  const d = await db.cmsDocument.findUnique({ where: WHERE, select: { published: true } }).catch(() => null);
  return asDoc(d?.published);
}, 30_000, { maxStaleMs: 60_000 });

/** Η δημοσιευμένη έκδοση (null αν η ενότητα δεν έχει δημοσιευτεί ή είναι κρυφή). */
export const getPublishedWellness = cache(async () => {
  const doc = await published();
  return doc?.visible ? doc : null;
});

export async function getWellnessDoc() {
  const d = await db.cmsDocument.findUnique({ where: WHERE });
  if (!d) return { draft: null, published: null, updatedAt: null, publishedAt: null };
  return { draft: asDoc(d.data), published: asDoc(d.published), updatedAt: d.updatedAt, publishedAt: d.publishedAt };
}

export async function saveWellnessDraft(doc: WellnessDoc, by: string) {
  const data = doc as unknown as Prisma.InputJsonValue;
  return db.cmsDocument.upsert({ where: WHERE, update: { data, updatedBy: by, version: { increment: 1 } }, create: { ...WHERE.collection_key_locale, data, updatedBy: by } });
}

export async function publishWellness(by: string) {
  const d = await db.cmsDocument.findUnique({ where: WHERE });
  if (!d) throw new Error("Δεν υπάρχει πρόχειρο.");
  const r = await db.cmsDocument.update({ where: WHERE, data: { published: d.data as Prisma.InputJsonValue, publishedAt: new Date(), updatedBy: by } });
  published.reset();
  return r;
}

export async function unpublishWellness(by: string) {
  const r = await db.cmsDocument.update({ where: WHERE, data: { published: Prisma.DbNull, updatedBy: by } });
  published.reset();
  return r;
}
