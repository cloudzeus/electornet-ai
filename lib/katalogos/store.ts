import "server-only";
import { cache } from "react";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { swr } from "@/lib/cache/swr";
import type { CatalogDoc } from "./model";

/**
 * Τεύχη καταλόγου στη βάση: CmsDocument (collection «catalog.issues», key = slug τεύχους).
 *  - `data`      = πρόχειρο που δουλεύει ο διαχειριστής (αυτόματη αποθήκευση)
 *  - `published` = η έκδοση που βλέπει ο κόσμος στο /katalogos — αλλάζει ΜΟΝΟ με δημοσίευση
 */
export const COLLECTION = "catalog.issues";
const LOCALE = "el";
const where = (key: string) => ({ collection_key_locale: { collection: COLLECTION, key, locale: LOCALE } });
const asDoc = (j: Prisma.JsonValue | null | undefined) => (j && typeof j === "object" && !Array.isArray(j) ? (j as unknown as CatalogDoc) : null);

export const getPublishedIssue = cache(async (key: string): Promise<CatalogDoc | null> => {
  const d = await db.cmsDocument.findUnique({ where: where(key), select: { published: true } }).catch(() => null);
  const doc = asDoc(d?.published);
  return doc && !doc.archived ? doc : null;
});

/** Οι δημοσιευμένοι (όχι αρχειοθετημένοι) κατάλογοι, νεότερη δημοσίευση πρώτη — 30″ μνήμη. */
const publishedIssues = swr(async (): Promise<(CatalogDoc & { publishedAt: string })[]> => {
  const rows = await db.cmsDocument.findMany({ where: { collection: COLLECTION, locale: LOCALE, published: { not: Prisma.DbNull } }, orderBy: { publishedAt: "desc" }, select: { published: true, publishedAt: true } }).catch(() => []);
  const now = Date.now();
  return rows
    .map((r) => { const d = asDoc(r.published); return d ? { ...d, publishedAt: r.publishedAt?.toISOString() ?? "" } : null; })
    .filter((d): d is CatalogDoc & { publishedAt: string } => !!d && !d.archived && (!d.validTo || Date.parse(d.validTo) > now));
}, 30_000, { maxStaleMs: 60_000 });
export const resetPublishedIssues = () => publishedIssues.reset();
export const getPublishedIssues = cache(() => publishedIssues());

export async function getIssueDoc(key: string) {
  const d = await db.cmsDocument.findUnique({ where: where(key) });
  if (!d) return null;
  return { draft: asDoc(d.data), published: asDoc(d.published), version: d.version, updatedAt: d.updatedAt, publishedAt: d.publishedAt, updatedBy: d.updatedBy };
}

export async function listIssueDocs() {
  const rows = await db.cmsDocument.findMany({ where: { collection: COLLECTION, locale: LOCALE }, orderBy: { updatedAt: "desc" }, select: { key: true, data: true, published: true, updatedAt: true, publishedAt: true } });
  return rows.map((r) => ({ key: r.key, draft: asDoc(r.data), published: asDoc(r.published), updatedAt: r.updatedAt, publishedAt: r.publishedAt }));
}

export async function saveIssueDraft(key: string, doc: CatalogDoc, by: string) {
  const data = doc as unknown as Prisma.InputJsonValue;
  return db.cmsDocument.upsert({ where: where(key), update: { data, updatedBy: by, version: { increment: 1 } }, create: { collection: COLLECTION, key, locale: LOCALE, data, updatedBy: by } });
}

/** Δημοσίευση: το πρόχειρο (με ήδη γραμμένο το pdf πεδίο) γίνεται η δημόσια έκδοση. */
export async function publishIssue(key: string, by: string) {
  const d = await db.cmsDocument.findUnique({ where: where(key) });
  if (!d) throw new Error("Δεν υπάρχει πρόχειρο.");
  const r = await db.cmsDocument.update({ where: where(key), data: { published: d.data as Prisma.InputJsonValue, publishedAt: new Date(), updatedBy: by } });
  publishedIssues.reset();
  return r;
}

export async function unpublishIssue(key: string, by: string) {
  const r = await db.cmsDocument.update({ where: where(key), data: { published: Prisma.DbNull, updatedBy: by } });
  publishedIssues.reset();
  return r;
}

export async function deleteIssue(key: string) {
  await db.cmsDocument.delete({ where: where(key) }).catch(() => null);
  publishedIssues.reset();
}
