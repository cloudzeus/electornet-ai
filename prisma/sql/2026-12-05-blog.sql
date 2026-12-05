-- Blog: κατηγορίες σε δέντρο, συγγραφείς, άρθρα με ενότητες (κείμενο, φωτογραφίες, video, προϊόντα, παράθεμα).
-- Μόνο προσθήκη, idempotent. Εφαρμογή (ΠΡΙΝ το deploy): npx prisma db execute --url "$DIRECT_URL" --file prisma/sql/2026-12-05-blog.sql

CREATE TABLE IF NOT EXISTS "BlogCategory" (
  "id"          TEXT PRIMARY KEY,
  "slug"        TEXT NOT NULL,
  "oldSlugs"    TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],   -- παλιές διευθύνσεις → μόνιμη ανακατεύθυνση
  "name"        TEXT NOT NULL,
  "description" TEXT,
  "parentId"    TEXT REFERENCES "BlogCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "sortNo"      INTEGER NOT NULL DEFAULT 0,
  "visible"     BOOLEAN NOT NULL DEFAULT true,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "BlogCategory_slug_key" ON "BlogCategory" ("slug");
CREATE INDEX IF NOT EXISTS "BlogCategory_parentId_sortNo_idx" ON "BlogCategory" ("parentId", "sortNo");

CREATE TABLE IF NOT EXISTS "BlogAuthor" (
  "id"        TEXT PRIMARY KEY,
  "slug"      TEXT NOT NULL,
  "name"      TEXT NOT NULL,
  "role"      TEXT,
  "bio"       TEXT,
  "photo"     TEXT,
  "active"    BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "BlogAuthor_slug_key" ON "BlogAuthor" ("slug");

CREATE TABLE IF NOT EXISTS "BlogPost" (
  "id"             TEXT PRIMARY KEY,
  "slug"           TEXT NOT NULL,
  "oldSlugs"       TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "title"          TEXT NOT NULL,
  "excerpt"        TEXT NOT NULL DEFAULT '',
  "template"       TEXT NOT NULL DEFAULT 'magazine',       -- magazine | sidebar
  "header"         JSONB NOT NULL,                         -- { kind, images[], video? }
  "body"           JSONB NOT NULL,                         -- ενότητες
  "cover"          TEXT,
  "categoryId"     TEXT REFERENCES "BlogCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "authorId"       TEXT REFERENCES "BlogAuthor"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "status"         TEXT NOT NULL DEFAULT 'draft',          -- draft | published
  "publishAt"      TIMESTAMP(3),                           -- ημερομηνία προβολής
  "sortNo"         INTEGER NOT NULL DEFAULT 0,             -- σειρά εμφάνισης
  "minutes"        INTEGER NOT NULL DEFAULT 1,
  "seoTitle"       TEXT,
  "seoDescription" TEXT,
  "createdById"    TEXT,
  "updatedById"    TEXT,
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "BlogPost_slug_key" ON "BlogPost" ("slug");
CREATE INDEX IF NOT EXISTS "BlogPost_status_publishAt_idx" ON "BlogPost" ("status", "publishAt");
CREATE INDEX IF NOT EXISTS "BlogPost_sortNo_idx" ON "BlogPost" ("sortNo");
CREATE INDEX IF NOT EXISTS "BlogPost_categoryId_idx" ON "BlogPost" ("categoryId");
CREATE INDEX IF NOT EXISTS "BlogPost_authorId_idx" ON "BlogPost" ("authorId");
