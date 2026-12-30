import "server-only";
import { cache } from "react";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { swr } from "@/lib/cache/swr";
import type { CustomPage } from "./custom-pages-core";

/**
 * Σελίδες του διαχειριστή: CmsDocument «page.custom», key = η διεύθυνση (π.χ. «starlink» → /starlink).
 * `data` = πρόχειρο, `published` = ό,τι βλέπει ο πελάτης (null = δεν φαίνεται στο site). Σχήμα: CustomPage.
 * Δημοσίευση / επαναφορά: publishZones / revertZones του page-zones.ts με αυτή τη συλλογή.
 */
export const PAGES_COLLECTION = "page.custom";
const where = (slug: string) => ({ collection_key_locale: { collection: PAGES_COLLECTION, key: slug, locale: "el" } });
const asPage = (j: Prisma.JsonValue | null | undefined): CustomPage | null => {
  const p = j as unknown as Partial<CustomPage> | null;
  return p && typeof p === "object" && typeof p.title === "string" && Array.isArray(p.regions) && Array.isArray(p.blocks) ? (p as CustomPage) : null;
};

/** Οι δημοσιευμένες σελίδες ανά διεύθυνση — 30″ στη μνήμη (έως 1′): η ρίζα του site δέχεται και άσχετες διευθύνσεις από bots. */
const published = swr(async () => {
  const rows = await db.cmsDocument.findMany({ where: { collection: PAGES_COLLECTION, locale: "el", published: { not: Prisma.DbNull } }, select: { key: true, published: true, publishedAt: true } }).catch(() => []);
  return new Map(rows.flatMap((r) => { const p = asPage(r.published); return p ? [[r.key, { page: p, publishedAt: r.publishedAt }] as const] : []; }));
}, 30_000, { maxStaleMs: 60_000 });
export const resetPublishedPages = () => published.reset();
export const getPublishedPage = cache(async (slug: string) => (await published()).get(slug)?.page ?? null);
/** Για το sitemap. */
export const publishedPageList = async () => [...(await published())].map(([slug, v]) => ({ slug, title: v.page.title, publishedAt: v.publishedAt }));

const row = (d: { key: string; data: Prisma.JsonValue; published: Prisma.JsonValue | null; updatedAt: Date; publishedAt: Date | null }) => {
  const draft = asPage(d.data);
  return draft ? { slug: d.key, draft, published: asPage(d.published), updatedAt: d.updatedAt, publishedAt: d.publishedAt } : null;
};
export async function getPageDoc(slug: string) {
  const d = await db.cmsDocument.findUnique({ where: where(slug) });
  return d ? row(d) : null;
}
export async function listPageDocs() {
  const rows = await db.cmsDocument.findMany({ where: { collection: PAGES_COLLECTION, locale: "el" }, orderBy: { updatedAt: "desc" } });
  return rows.flatMap((d) => row(d) ?? []);
}
/** Αποτυγχάνει (unique) αν η διεύθυνση υπάρχει ήδη. */
export const createPage = (slug: string, page: CustomPage, by: string) =>
  db.cmsDocument.create({ data: { collection: PAGES_COLLECTION, key: slug, locale: "el", data: page as unknown as Prisma.InputJsonValue, updatedBy: by } });
export const savePageDraft = (slug: string, page: CustomPage, by: string) =>
  db.cmsDocument.update({ where: where(slug), data: { data: page as unknown as Prisma.InputJsonValue, updatedBy: by, version: { increment: 1 } } });
/** Η σελίδα φεύγει από το site· το πρόχειρο μένει. */
export const unpublishPage = (slug: string, by: string) => db.cmsDocument.update({ where: where(slug), data: { published: Prisma.DbNull, publishedAt: null, updatedBy: by } });
export const deletePage = (slug: string) => db.cmsDocument.delete({ where: where(slug) });
