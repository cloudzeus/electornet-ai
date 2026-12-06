-- B2B επαγγελματίες (/epaggelmaties): κατάσταση αίτησης στον πελάτη.
-- Μόνο προσθήκη, idempotent. Εφαρμογή (ΠΡΙΝ το deploy): npx prisma db execute --url "$DIRECT_URL" --file prisma/sql/2026-12-06-epaggelmaties.sql

ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "b2bStatus" TEXT;
ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "b2bAppliedAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "Customer_b2bStatus_idx" ON "Customer"("b2bStatus");
