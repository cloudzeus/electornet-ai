-- Διαχείριση Προμηθειών, φάση 3: φωτογραφίες και XML. Μόνο προσθήκες, τρέχει άφοβα δεύτερη φορά. Πρώτα το SQL, μετά το deploy.
ALTER TABLE "SupplierTest" ADD COLUMN IF NOT EXISTS "url" TEXT;
ALTER TABLE "SupplierTest" ADD COLUMN IF NOT EXISTS "every" TEXT;

CREATE TABLE IF NOT EXISTS "SupplierPhoto" (
  "id"        TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "path"      TEXT NOT NULL,
  "hash"      TEXT NOT NULL,
  "width"     INTEGER NOT NULL,
  "height"    INTEGER NOT NULL,
  "size"      INTEGER NOT NULL,
  "data"      BYTEA,
  "thumb"     BYTEA NOT NULL,
  "phash"     TEXT NOT NULL,
  "plainEdge" DOUBLE PRECISION,
  "itemId"    TEXT,
  "model"     TEXT,
  "status"    TEXT NOT NULL DEFAULT 'new',
  "sentAt"    TIMESTAMP(3),
  "decidedAt" TIMESTAMP(3),
  "decidedBy" TEXT,
  "why"       TEXT,
  "byName"    TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupplierPhoto_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierPhoto_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "SupplierRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SupplierPhoto_requestId_hash_key" ON "SupplierPhoto"("requestId", "hash");
CREATE INDEX IF NOT EXISTS "SupplierPhoto_status_createdAt_idx" ON "SupplierPhoto"("status", "createdAt");
