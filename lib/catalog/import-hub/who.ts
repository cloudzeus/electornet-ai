import "server-only";
import { db } from "@/lib/db";
import { readWorkbook } from "@/lib/catalog/foreign-import/read";
import { RESERVED } from "@/lib/catalog/supplier-sheet";
import { detectHeaderRow } from "@/lib/data-import/values";
import { cfgOf } from "@/lib/catalog/xml-import/feed";
import { overwriteNotes, pickSupplier, type Over, type SupplierHit } from "@/lib/catalog/import-hub/who-core";

/**
 * **Ποιος στέλνει αυτό το αρχείο, και τι θα πατήσει αν μπει στη δουλειά του.** Μόνο αναγνώσεις.
 *
 * Υπάρχει επειδή ο ίδιος προμηθευτής στέλνει το ίδιο template τρεις φορές, κάθε φορά με άλλες στήλες (μια φορά μόνο
 * τιμές, μια με τα χαρακτηριστικά, μια με τις φωτογραφίες). Χωρίς αυτό, κάθε αρχείο γίνεται ξεχωριστή δουλειά και ποιο
 * γράφει πάνω σε ποιο το κρίνει η σειρά που θα πατηθούν τα κουμπιά.
 */

/** Στήλες που κρατούν κωδικό προϊόντος — από εκεί βρίσκουμε τον προμηθευτή. */
const KEY_HEADER = /^(κωδικ|code|sku|ean|barcode|mtrl|γραμμωτ|αρ\.?\s*είδους)/i;
/** Αρκετά για να βγει ασφαλής πλειοψηφία χωρίς βαριά ερώτηση στη βάση. */
const MAX_KEYS = 300;

export interface WhoDTO {
  supplier: { id: string; name: string; code: string };
  /** πόσες γραμμές του αρχείου αναγνωρίστηκαν, και πόσες από αυτές είναι δικές του */
  matched: number;
  rows: number;
  /** έχει ήδη ανοιχτή δουλειά (φάκελο με αρχεία); */
  work: { products: number; files: number; lastFile: string | null; lastAt: string | null } | null;
  over: Over[];
  fresh: string[];
  kept: string[];
  /** ίδιο όνομα αρχείου έχει ξαναμπεί: διόρθωση, όχι δεύτερη δουλειά */
  sameFile: boolean;
}

export async function whoSent(buf: ArrayBuffer, fileName: string): Promise<WhoDTO | null> {
  const { sheets } = await readWorkbook(buf, fileName).catch(() => ({ sheets: [] as { name: string; matrix: string[][] }[] }));
  // Τα δικά μας templates έχουν «Οδηγίες» και «_lists» μπροστά και ΠΟΛΛΑ φύλλα προϊόντων (κινητά, τηλεοράσεις, tablets):
  // μαζεύουμε κωδικούς από καθένα που έχει στήλη κωδικού, αλλιώς πέφταμε πάνω στις οδηγίες και δεν βρίσκαμε τίποτα.
  const data = sheets
    .filter((sh) => !RESERVED.has(sh.name) && sh.matrix.length > 1)
    .map((sh) => { const hr = detectHeaderRow(sh.matrix); const headers = (sh.matrix[hr] ?? []).map((c) => String(c ?? "").trim()); return { sh, hr, headers, keyCols: headers.map((h, i) => (KEY_HEADER.test(h) ? i : -1)).filter((i) => i >= 0) }; })
    .filter((x) => x.keyCols.length);
  if (!data.length) return null;
  const headers = data[0].headers;

  let rows = 0;
  const vals = new Set<string>();
  for (const { sh, hr, keyCols } of data) {
    const body = sh.matrix.slice(hr + 1).filter((r) => r.some((c) => String(c ?? "").trim()));
    rows += body.length;
    for (const row of body) for (const i of keyCols) { const v = String(row[i] ?? "").trim(); if (v) vals.add(v); }
  }
  if (!vals.size) return null;
  const list = [...vals].slice(0, MAX_KEYS);
  const nums = list.map(Number).filter((n) => Number.isInteger(n) && n > 0);

  const items = await db.s1Item.findMany({
    where: { OR: [{ code: { in: list } }, { barcode: { in: list } }, { factoryCode: { in: list } }, ...(nums.length ? [{ mtrl: { in: nums } }] : [])] },
    select: { supplierTrdr: true },
  });
  const by = new Map<number, number>();
  for (const it of items) if (it.supplierTrdr) by.set(it.supplierTrdr, (by.get(it.supplierTrdr) ?? 0) + 1);
  const hits: SupplierHit[] = [...by].map(([trdr, rows]) => ({ trdr, rows }));
  const top = pickSupplier(hits, items.filter((i) => i.supplierTrdr).length);
  if (!top) return null;

  const supplier = await db.supplier.findFirst({ where: { s1Trdr: top.trdr }, select: { id: true, name: true, code: true } });
  if (!supplier) return null;

  const feed = await db.supplierFeed.findFirst({ where: { supplierId: supplier.id, format: "file" }, orderBy: { createdAt: "desc" }, select: { id: true, config: true, lastRunAt: true, url: true } });
  const cfg = feed ? cfgOf(feed.config) : null;
  const sources = cfg?.sources ?? null;
  const files = sources ? new Set(Object.values(sources).map((s) => s.file)).size : 0;
  const last = sources ? Object.values(sources).sort((a, b) => b.at.localeCompare(a.at))[0] ?? null : null;
  const products = feed ? await db.supplierFeedItem.count({ where: { feedId: feed.id } }) : 0;

  return {
    supplier,
    matched: top.rows,
    rows,
    work: feed && products ? { products, files, lastFile: last?.file ?? null, lastAt: last?.at ?? null } : null,
    ...overwriteNotes(headers, sources, fileName),
    sameFile: !!sources && Object.values(sources).some((s) => s.file === fileName),
  };
}
