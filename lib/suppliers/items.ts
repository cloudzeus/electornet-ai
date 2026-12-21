import "server-only";
import { db } from "@/lib/db";
import type { ItemLine } from "./core";
import { goneCodes } from "./portal";

/**
 * Ο κατάλογος ενός προμηθευτή, ένα προϊόν ανά γραμμή, για τη σελίδα του: τι έχουμε και τι λείπει. Ίδια όρια και ίδιο
 * φιλτράρισμα με το `supplierGaps` (ενεργά προϊόντα που κρέμονται από δικό του είδος), ώστε ο πίνακας να συμφωνεί με
 * τους αριθμούς του αιτήματος. Όσα τους λείπει κάτι μπαίνουν πρώτα: εκεί είναι η δουλειά του.
 */
export async function supplierItems(trdr: number, take = 500): Promise<{ lines: (ItemLine & { id: string })[]; total: number }> {
  const rows = await db.$queryRaw<(ItemLine & { id: string; total: number })[]>`
    SELECT p."id", i."code", p."title", b."name" AS brand, i."barcode",
      coalesce(m.n, 0)::int AS photos, coalesce(m.side, 0)::int AS side,
      coalesce(s.n, 0)::int AS specs, length(coalesce(p."description", ''))::int AS text,
      count(*) OVER ()::int AS total
    FROM "Product" p
    JOIN "S1Item" i ON i."mtrl"::text = p."erpCode"
    LEFT JOIN "Brand" b ON b."id" = p."brandId"
    LEFT JOIN (SELECT "productId", count(*) AS n, max(greatest("width", "height")) AS side FROM "Media" WHERE "kind" = 'image' AND NOT "hidden" GROUP BY 1) m ON m."productId" = p."id"
    LEFT JOIN (SELECT "productId", count(*) AS n FROM "Spec" GROUP BY 1) s ON s."productId" = p."id"
    WHERE p."active" AND i."supplierTrdr" = ${trdr}
    ORDER BY (coalesce(m.n, 0) >= 3 AND coalesce(m.side, 0) >= 800 AND length(coalesce(p."description", '')) >= 120 AND coalesce(s.n, 0) >= 5), b."name" NULLS LAST, p."title"
    LIMIT ${take}`;
  return { lines: rows.map((r) => ({ id: r.id, code: r.code, title: r.title, brand: r.brand, barcode: r.barcode, photos: r.photos, side: r.side, specs: r.specs, text: r.text })), total: rows[0]?.total ?? 0 };
}

/** Όσα ο προμηθευτής σήμανε «δεν βγαίνει πια», με το όνομά τους — για το προσωπικό, στο αίτημα. */
export async function goneItems(requestId: string): Promise<{ code: string; title: string }[]> {
  const codes = await goneCodes(requestId);
  if (!codes.length) return [];
  const rows = await db.$queryRaw<{ code: string; title: string }[]>`
    SELECT i."code", coalesce(p."title", i."name", i."code") AS title
    FROM "S1Item" i LEFT JOIN "Product" p ON p."erpCode" = i."mtrl"::text
    WHERE i."code" = ANY(${codes}::text[]) ORDER BY 2`;
  const known = new Map(rows.map((r) => [r.code, r.title]));
  return codes.map((code) => ({ code, title: known.get(code) ?? code }));
}
