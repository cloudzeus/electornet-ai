-- Διαχείριση Προμηθειών, φάση 1: επαφές, αιτήματα, αρχεία, μηνύματα, κωδικοί μίας χρήσης. Μόνο προσθήκες.
ALTER TABLE "Supplier" ADD COLUMN IF NOT EXISTS "phone" TEXT;
ALTER TABLE "S1Item" ADD COLUMN IF NOT EXISTS "supplierTrdr" INTEGER;
CREATE INDEX IF NOT EXISTS "S1Item_supplierTrdr_idx" ON "S1Item"("supplierTrdr");

CREATE TABLE IF NOT EXISTS "SupplierContact" (
  "id"          TEXT NOT NULL,
  "supplierId"  TEXT NOT NULL,
  "name"        TEXT,
  "email"       TEXT NOT NULL,
  "phone"       TEXT,
  "sends"       TEXT NOT NULL DEFAULT 'all',
  "source"      TEXT NOT NULL DEFAULT 'staff',
  "active"      BOOLEAN NOT NULL DEFAULT true,
  "lastLoginAt" TIMESTAMP(3),
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"   TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SupplierContact_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierContact_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SupplierContact_supplierId_email_key" ON "SupplierContact"("supplierId", "email");
CREATE INDEX IF NOT EXISTS "SupplierContact_email_idx" ON "SupplierContact"("email");

CREATE TABLE IF NOT EXISTS "SupplierRequest" (
  "id"             TEXT NOT NULL,
  "number"         TEXT NOT NULL,
  "supplierId"     TEXT NOT NULL,
  "batchId"        TEXT NOT NULL,
  "needs"          JSONB NOT NULL,
  "message"        TEXT,
  "dueAt"          TIMESTAMP(3) NOT NULL,
  "status"         TEXT NOT NULL DEFAULT 'draft',
  "ownerId"        TEXT,
  "remindersOn"    BOOLEAN NOT NULL DEFAULT true,
  "autoReminders"  INTEGER NOT NULL DEFAULT 0,
  "lastReminderAt" TIMESTAMP(3),
  "sentAt"         TIMESTAMP(3),
  "askedAt"        TIMESTAMP(3),
  "openedAt"       TIMESTAMP(3),
  "lastFileAt"     TIMESTAMP(3),
  "submittedAt"    TIMESTAMP(3),
  "closedAt"       TIMESTAMP(3),
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"      TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SupplierRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierRequest_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SupplierRequest_number_key" ON "SupplierRequest"("number");
CREATE UNIQUE INDEX IF NOT EXISTS "SupplierRequest_supplierId_batchId_key" ON "SupplierRequest"("supplierId", "batchId");
CREATE INDEX IF NOT EXISTS "SupplierRequest_status_dueAt_idx" ON "SupplierRequest"("status", "dueAt");

CREATE TABLE IF NOT EXISTS "SupplierFile" (
  "id"        TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "kind"      TEXT NOT NULL,
  "name"      TEXT NOT NULL,
  "size"      INTEGER NOT NULL DEFAULT 0,
  "mime"      TEXT,
  "hash"      TEXT NOT NULL,
  "data"      BYTEA,
  "url"       TEXT,
  "byName"    TEXT NOT NULL,
  "staffId"   TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupplierFile_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierFile_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "SupplierRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SupplierFile_requestId_hash_key" ON "SupplierFile"("requestId", "hash");

CREATE TABLE IF NOT EXISTS "SupplierMessage" (
  "id"           TEXT NOT NULL,
  "requestId"    TEXT NOT NULL,
  "fromSupplier" BOOLEAN NOT NULL,
  "authorName"   TEXT NOT NULL,
  "text"         TEXT NOT NULL,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupplierMessage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierMessage_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "SupplierRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "SupplierMessage_requestId_createdAt_idx" ON "SupplierMessage"("requestId", "createdAt");

CREATE TABLE IF NOT EXISTS "SupplierToken" (
  "id"        TEXT NOT NULL,
  "email"     TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "codeHash"  TEXT NOT NULL,
  "attempts"  INTEGER NOT NULL DEFAULT 0,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt"    TIMESTAMP(3),
  "ip"        TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupplierToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SupplierToken_tokenHash_key" ON "SupplierToken"("tokenHash");
CREATE INDEX IF NOT EXISTS "SupplierToken_email_createdAt_idx" ON "SupplierToken"("email", "createdAt");

-- Δικαιώματα: νέα ομάδα, χωρίς ανάθεση σε ρόλους (ο super-admin τα έχει όλα· οι υπόλοιποι από Διαχείριση → Ρόλοι)
INSERT INTO "Permission" ("id", "key", "group") VALUES
  (gen_random_uuid()::text, 'suppliers.read', 'suppliers'),
  (gen_random_uuid()::text, 'suppliers.write', 'suppliers'),
  (gen_random_uuid()::text, 'suppliers.prices', 'suppliers')
ON CONFLICT ("key") DO NOTHING;
