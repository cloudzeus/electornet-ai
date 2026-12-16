-- Διαχείριση Προμηθειών, φάση 2: δοκιμές αρχείων. Μόνο προσθήκες, τρέχει άφοβα δεύτερη φορά. Πρώτα το SQL, μετά το deploy.
ALTER TABLE "Supplier" ADD COLUMN IF NOT EXISTS "columnMaps" JSONB;
ALTER TABLE "SupplierFile" ADD COLUMN IF NOT EXISTS "testId" TEXT;
ALTER TABLE "SupplierFile" ADD COLUMN IF NOT EXISTS "rows" INTEGER;
ALTER TABLE "SupplierFile" ADD COLUMN IF NOT EXISTS "draftId" TEXT;

CREATE TABLE IF NOT EXISTS "SupplierTest" (
  "id"        TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "kind"      TEXT NOT NULL,
  "name"      TEXT NOT NULL,
  "size"      INTEGER NOT NULL,
  "hash"      TEXT NOT NULL,
  "data"      BYTEA,
  "sheet"     TEXT NOT NULL,
  "sheets"    JSONB NOT NULL,
  "headerRow" INTEGER NOT NULL,
  "cells"     JSONB NOT NULL,
  "columns"   JSONB NOT NULL,
  "unsure"    JSONB NOT NULL DEFAULT '[]',
  "answers"   JSONB NOT NULL DEFAULT '[]',
  "proposals" JSONB NOT NULL DEFAULT '[]',
  "links"     JSONB NOT NULL DEFAULT '{}',
  "findings"  JSONB NOT NULL DEFAULT '[]',
  "total"     INTEGER NOT NULL DEFAULT 0,
  "ready"     INTEGER NOT NULL DEFAULT 0,
  "sentRows"  JSONB NOT NULL DEFAULT '[]',
  "sentAt"    TIMESTAMP(3),
  "rev"       INTEGER NOT NULL DEFAULT 0,
  "byName"    TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SupplierTest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierTest_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "SupplierRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SupplierTest_requestId_hash_sheet_key" ON "SupplierTest"("requestId", "hash", "sheet");
CREATE INDEX IF NOT EXISTS "SupplierTest_updatedAt_idx" ON "SupplierTest"("updatedAt");
