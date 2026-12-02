import "server-only";
import { db } from "@/lib/db";

/**
 * Κέντρο εισαγωγής → οδηγός: το αρχείο που ανέβηκε στο κέντρο κρατιέται ως ImportJob «upload» (base64 στο `rows`), ώστε ο
 * οδηγός που ανοίγει με `?job=…` να το διαβάσει χωρίς δεύτερο ανέβασμα. Δεν φαίνεται στις «Πρόσφατες εισαγωγές».
 * Όσα είναι παλαιότερα από μία μέρα σβήνονται στο επόμενο ανέβασμα.
 */
export const UPLOAD_STATUS = "upload";
const DAY_MS = 24 * 60 * 60 * 1000;
type Stashed = { upload: { b64: string; type: string } };

export async function stashUpload(file: File, staffId: string): Promise<string> {
  await db.importJob.deleteMany({ where: { status: UPLOAD_STATUS, createdAt: { lt: new Date(Date.now() - DAY_MS) } } });
  const rows: Stashed = { upload: { b64: Buffer.from(await file.arrayBuffer()).toString("base64"), type: file.type || "application/octet-stream" } };
  const job = await db.importJob.create({ data: { fileName: file.name, rows: rows as object, counts: {}, status: UPLOAD_STATUS, createdById: staffId }, select: { id: true } });
  return job.id;
}

export async function readUpload(id: string): Promise<{ name: string; type: string; bytes: Buffer } | null> {
  const job = await db.importJob.findFirst({ where: { id, status: UPLOAD_STATUS }, select: { fileName: true, rows: true } });
  const up = (job?.rows as Stashed | null)?.upload;
  return job && up?.b64 ? { name: job.fileName, type: up.type, bytes: Buffer.from(up.b64, "base64") } : null;
}
