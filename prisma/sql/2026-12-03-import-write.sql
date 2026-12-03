-- Κέντρο εισαγωγής: ιστορικό εκτελέσεων και αναίρεση — μία γραμμή ανά πεδίο που έγραψε μια εισαγωγή (πριν → μετά).
-- Χωρίς τον πίνακα η εισαγωγή δουλεύει κανονικά, απλώς δεν κρατά ιστορικό (και η αναίρεση δεν είναι διαθέσιμη). Μόνο προσθήκη, idempotent.
-- Εφαρμογή (μετά από έγκριση): npx prisma db execute --url "$DIRECT_URL" --file prisma/sql/2026-12-03-import-write.sql
CREATE TABLE IF NOT EXISTS "ImportWrite" (
  "id"        TEXT PRIMARY KEY,
  "jobId"     TEXT NOT NULL,
  "mtrl"      INTEGER NOT NULL,
  "field"     TEXT NOT NULL,
  "before"    TEXT,
  "after"     TEXT,
  "undoneAt"  TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "staffId"   TEXT,
  "fileName"  TEXT,
  "specsBefore" INTEGER,
  "specsAfter"  INTEGER
);
-- ανά εκτέλεση και είδος (αλλαγές ανά είδος, παρτίδες επαναφοράς)· ημερομηνία + εκτέλεση για τις πρόσφατες εκτελέσεις
CREATE INDEX IF NOT EXISTS "ImportWrite_jobId_mtrl_idx" ON "ImportWrite"("jobId", "mtrl");
CREATE INDEX IF NOT EXISTS "ImportWrite_createdAt_jobId_idx" ON "ImportWrite"("createdAt", "jobId");
-- Διατήρηση: τίποτα δεν σβήνεται· το ιστορικό δείχνει μόνο εκτελέσεις των τελευταίων 90 ημερών (RETENTION_DAYS στο history.ts).
