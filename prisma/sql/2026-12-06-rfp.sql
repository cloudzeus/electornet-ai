-- Αιτήματα προσφοράς επαγγελματιών (RFP). Μόνο προσθήκη, καμία αλλαγή σε υπάρχοντα δεδομένα.

ALTER TABLE "Supplier" ADD COLUMN IF NOT EXISTS "email"       TEXT;
ALTER TABLE "Supplier" ADD COLUMN IF NOT EXISTS "contactName" TEXT;

CREATE TABLE IF NOT EXISTS "Rfp" (
  "id"           TEXT PRIMARY KEY,
  "number"       TEXT NOT NULL UNIQUE,
  "customerId"   TEXT NOT NULL REFERENCES "Customer"("id") ON DELETE CASCADE,
  "projectKind"  TEXT NOT NULL DEFAULT 'other',
  "title"        TEXT,
  "place"        TEXT,
  "wantedBy"     TIMESTAMP(3),
  "budget"       DECIMAL(12,2),
  "installation" TEXT,
  "note"         TEXT,
  "answers"      JSONB,
  "spaces"       JSONB NOT NULL,
  "status"       TEXT NOT NULL DEFAULT 'draft',
  "files"        JSONB,
  "ownerId"      TEXT,
  "validUntil"   TIMESTAMP(3),
  "terms"        TEXT,
  "submittedAt"  TIMESTAMP(3),
  "quotedAt"     TIMESTAMP(3),
  "seenAt"       TIMESTAMP(3),
  "timeline"     JSONB,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "Rfp_customerId_createdAt_idx" ON "Rfp"("customerId", "createdAt");
CREATE INDEX IF NOT EXISTS "Rfp_status_idx"                ON "Rfp"("status");

CREATE TABLE IF NOT EXISTS "RfpQuoteLine" (
  "id"       TEXT PRIMARY KEY,
  "rfpId"    TEXT NOT NULL REFERENCES "Rfp"("id") ON DELETE CASCADE,
  "label"    TEXT NOT NULL,
  "qty"      INTEGER NOT NULL DEFAULT 1,
  "options"  JSONB NOT NULL,
  "chosen"   INTEGER,
  "pickedAt" TIMESTAMP(3),
  "sort"     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS "RfpQuoteLine_rfpId_idx" ON "RfpQuoteLine"("rfpId");

CREATE TABLE IF NOT EXISTS "RfpSupplierRequest" (
  "id"         TEXT PRIMARY KEY,
  "rfpId"      TEXT NOT NULL REFERENCES "Rfp"("id") ON DELETE CASCADE,
  "supplierId" TEXT REFERENCES "Supplier"("id") ON DELETE SET NULL,
  "toName"     TEXT NOT NULL,
  "toEmail"    TEXT NOT NULL,
  "lines"      JSONB NOT NULL,
  "status"     TEXT NOT NULL DEFAULT 'sent',
  "sentAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "repliedAt"  TIMESTAMP(3),
  "reply"      TEXT,
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "RfpSupplierRequest_rfpId_idx"             ON "RfpSupplierRequest"("rfpId");
CREATE INDEX IF NOT EXISTS "RfpSupplierRequest_supplierId_sentAt_idx" ON "RfpSupplierRequest"("supplierId", "sentAt");
