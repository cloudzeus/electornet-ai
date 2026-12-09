-- Φάση 2 B2B βήμα 4: «Έναρξη διάθεσης» ανά συνεργάτη. Μόνο προσθήκη στήλης, προεπιλογή κλειστή.
ALTER TABLE "Partner" ADD COLUMN IF NOT EXISTS "liveStock" BOOLEAN NOT NULL DEFAULT false;
