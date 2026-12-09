-- Φάση 2 B2B βήμα 7: αυτόματη αναπλήρωση. Στήλη autoRestock στον Partner + πίνακας κανόνων. Μόνο προσθήκη.
ALTER TABLE "Partner" ADD COLUMN IF NOT EXISTS "autoRestock" TEXT NOT NULL DEFAULT 'off';

CREATE TABLE IF NOT EXISTS "RestockRule" (
  "id"        TEXT NOT NULL PRIMARY KEY,
  "partnerId" TEXT NOT NULL REFERENCES "Partner"("id") ON DELETE CASCADE,
  "storeId"   TEXT NOT NULL REFERENCES "Store"("id") ON DELETE CASCADE,
  "variantId" TEXT NOT NULL REFERENCES "Variant"("id") ON DELETE CASCADE,
  "minQty"    INTEGER NOT NULL DEFAULT 1,
  "targetQty" INTEGER NOT NULL DEFAULT 2,
  "active"    BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "RestockRule_storeId_variantId_key" ON "RestockRule"("storeId", "variantId");
CREATE INDEX IF NOT EXISTS "RestockRule_partnerId_active_idx" ON "RestockRule"("partnerId", "active");
