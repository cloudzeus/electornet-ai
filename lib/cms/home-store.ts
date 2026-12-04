import "server-only";
import { swr } from "@/lib/cache/swr";
import { cache } from "react";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { defaultHomeDoc, normalizeHomeDoc, patchSectionProps, type HomeDoc, type HomeSectionId } from "./home-sections";

/**
 * Η αρχική στη διαχείριση: CmsDocument «home.layout»/«home». `data` = πρόχειρο, `published` = ό,τι βλέπει ο πελάτης.
 * Χωρίς δημοσιευμένη έκδοση η αρχική είναι η προεπιλογή (η σημερινή, βλ. home-sections).
 */
const COLLECTION = "home.layout";
const where = { collection_key_locale: { collection: COLLECTION, key: "home", locale: "el" } };

/** Η δημοσιευμένη αρχική — σε κάθε επίσκεψη· κοινή μνήμη 15″ (έως 1′), μηδενίζεται σε κάθε δημοσίευση / σενάριο. */
const publishedHome = swr(async (): Promise<HomeDoc> => {
  const d = await db.cmsDocument.findUnique({ where, select: { published: true } }).catch(() => null);
  return d?.published ? normalizeHomeDoc(d.published) : defaultHomeDoc();
}, 15_000, { maxStaleMs: 60_000 });
export const resetPublishedHome = () => publishedHome.reset();
export const getPublishedHome = cache(() => publishedHome());

export async function getHomeDoc() {
  const d = await db.cmsDocument.findUnique({ where });
  return {
    draft: d?.data ? normalizeHomeDoc(d.data) : d?.published ? normalizeHomeDoc(d.published) : defaultHomeDoc(),
    published: d?.published ? normalizeHomeDoc(d.published) : null,
    updatedAt: d?.updatedAt ?? null, publishedAt: d?.publishedAt ?? null,
  };
}

export async function saveHomeDraft(doc: HomeDoc, by: string) {
  const data = normalizeHomeDoc(doc) as unknown as Prisma.InputJsonValue;
  return db.cmsDocument.upsert({ where, update: { data, updatedBy: by, version: { increment: 1 } }, create: { collection: COLLECTION, key: "home", locale: "el", data, updatedBy: by } });
}

export async function publishHome(by: string) {
  const d = await db.cmsDocument.findUnique({ where });
  if (!d?.data) throw new Error("Δεν υπάρχει πρόχειρο.");
  const r = await db.cmsDocument.update({ where, data: { published: d.data as Prisma.InputJsonValue, publishedAt: new Date(), updatedBy: by } });
  publishedHome.reset();
  return r;
}

/**
 * Αλλαγή props ΜΙΑΣ ενότητας κατευθείαν στο site: γράφεται και στο πρόχειρο και στη δημοσιευμένη έκδοση, ώστε να μη
 * δημοσιευτεί μαζί ό,τι άλλο πρόχειρο περιμένει στον επεξεργαστή της αρχικής.
 */
export async function patchHomeSectionLive(id: HomeSectionId, props: Record<string, unknown>, by: string) {
  const d = await getHomeDoc();
  const data = patchSectionProps(d.draft, id, props) as unknown as Prisma.InputJsonValue;
  const published = patchSectionProps(d.published ?? defaultHomeDoc(), id, props) as unknown as Prisma.InputJsonValue;
  const set = { data, published, publishedAt: new Date(), updatedBy: by };
  await db.cmsDocument.upsert({ where, update: { ...set, version: { increment: 1 } }, create: { collection: COLLECTION, key: "home", locale: "el", ...set } });
  publishedHome.reset();
}

export async function revertHome(by: string) {
  const d = await db.cmsDocument.findUnique({ where });
  if (!d?.published) throw new Error("Δεν υπάρχει δημοσιευμένη έκδοση.");
  return db.cmsDocument.update({ where, data: { data: d.published as Prisma.InputJsonValue, updatedBy: by, version: { increment: 1 } } });
}
