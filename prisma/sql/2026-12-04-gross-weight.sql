-- Μικτό βάρος / βάρος συσκευασίας (MTRL.GWEIGHT) στον καθρέφτη ειδών. Το διαβάζει ο συγχρονισμός καταλόγου· οι courier το προτιμούν.
-- Μόνο προσθήκη, idempotent. Εφαρμογή (ΠΡΙΝ το deploy): npx prisma db execute --url "$DIRECT_URL" --file prisma/sql/2026-12-04-gross-weight.sql

ALTER TABLE "S1Item" ADD COLUMN IF NOT EXISTS "grossWeightKg" DOUBLE PRECISION;
