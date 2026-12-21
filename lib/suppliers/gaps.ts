import "server-only";
import { db } from "@/lib/db";
import type { Gaps } from "./core";

/** `any`: σε πόσα προϊόντα λείπει τουλάχιστον ένα από τα τέσσερα. */
export interface SupplierGaps extends Gaps { brands: string[]; any: number }

/**
 * Τι λείπει από τα ενεργά προϊόντα κάθε προμηθευτή (κλειδί: TRDR). Όρια: κάτω από 3 φωτογραφίες, μεγαλύτερη πλευρά
 * κάτω από 800 px, περιγραφή κάτω από 120 χαρακτήρες, κάτω από 5 χαρακτηριστικά. Φωτογραφία χωρίς γνωστή διάσταση δεν
 * μετρά ως μικρή.
 */
export async function supplierGaps(trdr?: number): Promise<Map<number, SupplierGaps>> {
  const rows = await db.$queryRaw<({ trdr: number; brands: string[] | null; any: number } & Record<keyof Gaps, number>)[]>`
    SELECT i."supplierTrdr" AS trdr, count(*)::int AS products,
      count(*) FILTER (WHERE coalesce(m.n, 0) < 3)::int AS "fewPhotos",
      count(*) FILTER (WHERE m.side < 800)::int AS "smallPhotos",
      count(*) FILTER (WHERE length(coalesce(p."description", '')) < 120)::int AS "weakText",
      count(*) FILTER (WHERE coalesce(s.n, 0) < 5)::int AS "fewSpecs",
      count(*) FILTER (WHERE coalesce(m.n, 0) < 3 OR m.side < 800)::int AS "badPhotos",
      count(*) FILTER (WHERE length(coalesce(p."description", '')) < 120 OR coalesce(s.n, 0) < 5)::int AS "badText",
      count(*) FILTER (WHERE coalesce(m.n, 0) < 3 OR m.side < 800 OR length(coalesce(p."description", '')) < 120 OR coalesce(s.n, 0) < 5)::int AS "any",
      array_agg(DISTINCT b."name") FILTER (WHERE b."name" IS NOT NULL) AS brands
    FROM "Product" p
    JOIN "S1Item" i ON i."mtrl"::text = p."erpCode"
    LEFT JOIN "Brand" b ON b."id" = p."brandId"
    LEFT JOIN (SELECT "productId", count(*) AS n, max(greatest("width", "height")) AS side FROM "Media" WHERE "kind" = 'image' AND NOT "hidden" GROUP BY 1) m ON m."productId" = p."id"
    LEFT JOIN (SELECT "productId", count(*) AS n FROM "Spec" GROUP BY 1) s ON s."productId" = p."id"
    WHERE p."active" AND i."supplierTrdr" IS NOT NULL AND (${trdr ?? null}::int IS NULL OR i."supplierTrdr" = ${trdr ?? null}::int)
    GROUP BY 1`;
  return new Map(rows.map((r) => [r.trdr, { ...r, brands: r.brands ?? [] }]));
}
