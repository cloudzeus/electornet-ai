-- Κέντρο εισαγωγής: μνήμη «ετικέτα αρχείου → χαρακτηριστικό ομάδας» (στήλη specCell), κοινή για όλους τους προμηθευτές.
-- Χωρίς τον πίνακα η εισαγωγή δουλεύει κανονικά, απλώς δεν θυμάται τις αντιστοιχίσεις. Μόνο προσθήκη, idempotent.
-- Εφαρμογή (μετά από έγκριση): npx prisma db execute --url "$DIRECT_URL" --file prisma/sql/2026-12-02-import-hub.sql
CREATE TABLE IF NOT EXISTS "SpecLabelAlias" (
  "id"        TEXT PRIMARY KEY,
  "label"     TEXT NOT NULL,
  "groupS1Id" INTEGER NOT NULL,
  "specName"  TEXT,
  "uses"      INTEGER NOT NULL DEFAULT 1,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "SpecLabelAlias_label_groupS1Id_key" ON "SpecLabelAlias"("label", "groupS1Id");

-- Κέντρο εισαγωγής: μνήμη «τιμή/διαδρομή κατηγορίας αρχείου → κατηγορία site», κοινή για όλους τους προμηθευτές.
CREATE TABLE IF NOT EXISTS "CategoryAlias" (
  "id"         TEXT PRIMARY KEY,
  "value"      TEXT NOT NULL,
  "categoryId" TEXT,
  "uses"       INTEGER NOT NULL DEFAULT 1,
  "updatedAt"  TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "CategoryAlias_value_key" ON "CategoryAlias"("value");

-- Κέντρο εισαγωγής: μνήμη «τιμή χαρακτηριστικού αρχείου → επιλογή μας», ανά χαρακτηριστικό ομάδας.
CREATE TABLE IF NOT EXISTS "SpecValueAlias" (
  "id"        TEXT PRIMARY KEY,
  "groupS1Id" INTEGER NOT NULL,
  "specCode"  INTEGER NOT NULL,
  "value"     TEXT NOT NULL,
  "option"    TEXT NOT NULL,
  "uses"      INTEGER NOT NULL DEFAULT 1,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "SpecValueAlias_groupS1Id_specCode_value_key" ON "SpecValueAlias"("groupS1Id", "specCode", "value");
