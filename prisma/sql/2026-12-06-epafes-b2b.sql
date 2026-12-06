-- Επαφές επαγγελματιών πελατών (CustomerContact). Μόνο προσθήκη, καμία αλλαγή σε υπάρχοντα δεδομένα.
CREATE TABLE IF NOT EXISTS "CustomerContact" (
  "id"         TEXT PRIMARY KEY,
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON DELETE CASCADE,
  "firstName"  TEXT NOT NULL,
  "lastName"   TEXT NOT NULL,
  "role"       TEXT,
  "email"      TEXT,
  "phone"      TEXT,
  "mobile"     TEXT,
  "notes"      TEXT,
  "isPrimary"  BOOLEAN NOT NULL DEFAULT false,
  "s1Prsn"     INTEGER,
  "s1SyncedAt" TIMESTAMP(3),
  "s1Error"    TEXT,
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "CustomerContact_customerId_idx" ON "CustomerContact"("customerId");
