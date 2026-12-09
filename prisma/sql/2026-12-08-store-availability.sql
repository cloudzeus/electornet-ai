-- Φάση 2 B2B: διαθεσιμότητα προϊόντος σε κατάστημα συνεργάτη (προβολή). Μόνο προσθήκη.
CREATE TABLE IF NOT EXISTS "StoreAvailability" (
  "variantId"   TEXT NOT NULL REFERENCES "Variant"("id") ON DELETE CASCADE,
  "storeId"     TEXT NOT NULL REFERENCES "Store"("id") ON DELETE CASCADE,
  "partnerId"   TEXT NOT NULL REFERENCES "Partner"("id") ON DELETE CASCADE,
  "state"       TEXT NOT NULL,
  "qty"         INTEGER,
  "externalSku" TEXT,
  "shadow"      BOOLEAN NOT NULL DEFAULT true,
  "seenAt"      TIMESTAMP(3) NOT NULL,
  "updatedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("variantId", "storeId")
);
CREATE INDEX IF NOT EXISTS "StoreAvailability_storeId_idx" ON "StoreAvailability"("storeId");
CREATE INDEX IF NOT EXISTS "StoreAvailability_partnerId_idx" ON "StoreAvailability"("partnerId");
CREATE INDEX IF NOT EXISTS "StoreAvailability_variantId_shadow_state_idx" ON "StoreAvailability"("variantId", "shadow", "state");
