import "server-only";
import { cache } from "react";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { swr } from "@/lib/cache/swr";
import type { BrandBlock } from "@/lib/cms/brand-store";
import { getPublishedZones, getZonesDoc } from "@/lib/cms/page-zones";
import { DEFAULT_WELLNESS, normalizeWellness, type WellnessDoc } from "./model";

/**
 * Ρυθμίσεις της ενότητας Wellness: ΕΝΑ CmsDocument (collection «wellness.config», key «wellness»).
 *  - `data`      = πρόχειρο του διαχειριστή
 *  - `published` = ό,τι βλέπει ο κόσμος στο /wellness — αλλάζει ΜΟΝΟ με δημοσίευση
 */
export const COLLECTION = "wellness.config";
const KEY = "wellness";
const WHERE = { collection_key_locale: { collection: COLLECTION, key: KEY, locale: "el" } };
const obj = (j: Prisma.JsonValue | null | undefined): j is Prisma.JsonObject => !!j && typeof j === "object" && !Array.isArray(j);
/**
 * Έγγραφο πριν από τις περιοχές: τα banners του έμεναν χωριστά, στις «Ζώνες σελίδων» (κλειδί «wellness»). Διαβάζονται μαζί
 * (`zones`) και γίνονται περιοχές· μόλις το έγγραφο αποθηκευτεί με περιοχές, εκείνες οι ζώνες δεν μετράνε πια.
 */
const asDoc = async (j: Prisma.JsonValue | null | undefined, zones: () => Promise<BrandBlock[]>): Promise<WellnessDoc | null> =>
  obj(j) ? normalizeWellness(j, Array.isArray(j.regions) ? [] : await zones().catch(() => [])) : null;
const PAGE = "wellness";

const published = swr(async (): Promise<WellnessDoc | null> => {
  const d = await db.cmsDocument.findUnique({ where: WHERE, select: { published: true } }).catch(() => null);
  return asDoc(d?.published, () => getPublishedZones(PAGE));
}, 30_000, { maxStaleMs: 60_000 });

/** Η δημοσιευμένη έκδοση (null αν η ενότητα δεν έχει δημοσιευτεί ή είναι κρυφή). */
export const getPublishedWellness = cache(async () => {
  const doc = await published();
  return doc?.visible ? doc : null;
});

export async function getWellnessDoc() {
  const d = await db.cmsDocument.findUnique({ where: WHERE });
  if (!d) return { draft: null, published: null, updatedAt: null, publishedAt: null };
  const [draft, pub] = await Promise.all([asDoc(d.data, async () => (await getZonesDoc(PAGE))?.draft ?? []), asDoc(d.published, () => getPublishedZones(PAGE))]);
  return { draft, published: pub, updatedAt: d.updatedAt, publishedAt: d.publishedAt };
}

/** Ό,τι δουλεύει τώρα ο διαχειριστής (για τον καμβά του editor): το πρόχειρο· αν δεν υπάρχει ακόμη, το δημοσιευμένο ή το αρχικό. */
export async function getWellnessDraft(): Promise<WellnessDoc> {
  const d = await getWellnessDoc();
  return d.draft ?? d.published ?? DEFAULT_WELLNESS;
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
