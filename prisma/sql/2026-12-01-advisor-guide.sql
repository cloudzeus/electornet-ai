-- Ερμής: οδηγοί αγοράς ανά κατηγορία στη βάση (αντί μόνο για lib/advisor/guides.json), ώστε η εργασία advisor-guides
-- να μαθαίνει νέες/αλλαγμένες κατηγορίες χωρίς deploy. Χωρίς τον πίνακα ο Ερμής πέφτει στο guides.json. Μόνο προσθήκη, idempotent.
-- Εφαρμογή: npx prisma db execute --url "$DIRECT_URL" --file prisma/sql/2026-12-01-advisor-guide.sql
CREATE TABLE IF NOT EXISTS "AdvisorGuide" (
  "categoryId" TEXT PRIMARY KEY,
  "name"       TEXT NOT NULL,
  "slug"       TEXT NOT NULL,
  "keysHash"   TEXT NOT NULL,
  "guide"      TEXT NOT NULL,
  "rules"      JSONB NOT NULL,
  "model"      TEXT NOT NULL,
  "updatedAt"  TIMESTAMP(3) NOT NULL
);
