-- Φάση 2 B2B: συσχέτιση κωδικών συνεργάτη ↔ καταλόγου Euronics. Μόνο προσθήκη.
CREATE TABLE IF NOT EXISTS "PartnerProductLink" (
  "id"          TEXT PRIMARY KEY,
  "partnerId"   TEXT NOT NULL REFERENCES "Partner"("id") ON DELETE CASCADE,
  "externalSku" TEXT NOT NULL,
  "ean"         TEXT,
  "mpn"         TEXT,
  "brand"       TEXT,
  "title"       TEXT,
  "variantId"   TEXT REFERENCES "Variant"("id") ON DELETE SET NULL,
  "status"      TEXT NOT NULL DEFAULT 'pending',
  "method"      TEXT,
  "decidedBy"   TEXT,
  "decidedAt"   TIMESTAMP(3),
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "PartnerProductLink_partnerId_externalSku_key" ON "PartnerProductLink"("partnerId", "externalSku");
CREATE INDEX IF NOT EXISTS "PartnerProductLink_partnerId_status_idx" ON "PartnerProductLink"("partnerId", "status");
CREATE INDEX IF NOT EXISTS "PartnerProductLink_variantId_idx" ON "PartnerProductLink"("variantId");
