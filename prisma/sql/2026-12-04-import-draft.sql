-- Δουλειά του οδηγού εισαγωγής σε εξέλιξη (αυτόματη αποθήκευση): το αρχείο του προμηθευτή + όλες οι επιλογές, ώστε να
-- συνεχίζει από οποιονδήποτε υπολογιστή / χρήστη. Το αρχείο μένει ΜΟΝΟ στη βάση (τιμοκατάλογοι με κόστος — όχι στο CDN).
-- Μόνο προσθήκη, idempotent. Εφαρμογή (ΠΡΙΝ το deploy): npx prisma db execute --url "$DIRECT_URL" --file prisma/sql/2026-12-04-import-draft.sql

CREATE TABLE IF NOT EXISTS "ImportDraft" (
  "id"          TEXT PRIMARY KEY,
  "fileName"    TEXT NOT NULL,
  "fileType"    TEXT NOT NULL,
  "fileSize"    INTEGER NOT NULL,
  "fileHash"    TEXT NOT NULL,            -- sha256: ίδιο αρχείο ξανά → ίδια δουλειά
  "fileData"    BYTEA NOT NULL,
  "state"       JSONB NOT NULL,           -- φύλλο, γραμμή τίτλων, στήλες, αντιστοιχίσεις, κατηγορίες, εξαιρέσεις, τιμές…
  "step"        INTEGER NOT NULL DEFAULT 1,
  "progress"    JSONB,                    -- σύνοψη για τη λίστα («66 διαδρομές, 9 με κατηγορία»)
  "createdById" TEXT,
  "updatedById" TEXT,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "ImportDraft_updatedAt_idx" ON "ImportDraft" ("updatedAt");
CREATE INDEX IF NOT EXISTS "ImportDraft_fileHash_idx" ON "ImportDraft" ("fileHash");
