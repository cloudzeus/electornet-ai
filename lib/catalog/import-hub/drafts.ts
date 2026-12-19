import "server-only";
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { DRAFT_TTL_DAYS, latestAppliedAfter, type DraftListItem, type DraftProgress, type DraftState } from "./draft-core";

/**
 * Δουλειά του οδηγού εισαγωγής σε εξέλιξη (πίνακας ImportDraft, prisma/sql/2026-12-04-import-draft.sql): το αρχείο του
 * προμηθευτή μένει μόνο στη βάση (τιμοκατάλογοι με κόστος — όχι στο CDN) μαζί με τις επιλογές. Χωρίς τον πίνακα (P2021)
 * όλα γίνονται σιωπηλά «τίποτα» — ο οδηγός δουλεύει όπως πριν.
 */
const missing = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2021";

export const sha256 = (buf: Buffer) => createHash("sha256").update(buf).digest("hex");

export const staffNames = async (ids: (string | null)[]) => {
  const list = [...new Set(ids.filter((x): x is string => !!x))];
  return new Map(list.length ? (await db.staff.findMany({ where: { id: { in: list } }, select: { id: true, name: true } })).map((s) => [s.id, s.name]) : []);
};

/** Η λίστα «Σε εξέλιξη» (νεότερες πρώτα)· σβήνει πρώτα όσες έμειναν ανέγγιχτες πάνω από DRAFT_TTL_DAYS. */
export async function listDrafts(limit = 20): Promise<DraftListItem[]> {
  try {
    await db.importDraft.deleteMany({ where: { updatedAt: { lt: new Date(Date.now() - DRAFT_TTL_DAYS * 86400_000) } } });
    const rows = await db.importDraft.findMany({ orderBy: { updatedAt: "desc" }, take: limit, select: { id: true, fileName: true, step: true, progress: true, createdAt: true, updatedAt: true, createdById: true, updatedById: true } });
    const [names, applied] = await Promise.all([
      staffNames(rows.flatMap((r) => [r.createdById, r.updatedById])),
      rows.length ? db.importJob.findMany({ where: { status: "applied", fileName: { in: [...new Set(rows.map((r) => r.fileName))] } }, select: { fileName: true, createdAt: true } }) : [],
    ]);
    return rows.map((r) => ({
      id: r.id, fileName: r.fileName, step: r.step, progress: (r.progress as DraftProgress | null) ?? null,
      createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(),
      createdBy: r.createdById ? names.get(r.createdById) ?? null : null, updatedBy: r.updatedById ? names.get(r.updatedById) ?? null : null,
      appliedAt: latestAppliedAfter(r, applied),
    }));
  } catch (e) { if (missing(e)) return []; throw e; }
}

/** Η πιο πρόσφατη δουλειά για το ίδιο αρχείο (ίδιο περιεχόμενο), αν υπάρχει. */
export async function draftForHash(fileHash: string) {
  try {
    const d = await db.importDraft.findFirst({ where: { fileHash }, orderBy: { updatedAt: "desc" }, select: { id: true, step: true, updatedAt: true, updatedById: true } });
    if (!d) return null;
    const names = await staffNames([d.updatedById]);
    return { id: d.id, step: d.step, updatedAt: d.updatedAt.toISOString(), updatedBy: d.updatedById ? names.get(d.updatedById) ?? null : null };
  } catch (e) { if (missing(e)) return null; throw e; }
}

export async function createDraft(f: { name: string; type: string; data: Buffer }, body: { state: DraftState; step: number; progress: DraftProgress | null }, staffId: string) {
  const d = await db.importDraft.create({
    data: {
      fileName: f.name.slice(0, 200), fileType: f.type.slice(0, 120) || "application/octet-stream", fileSize: f.data.length, fileHash: sha256(f.data), fileData: new Uint8Array(f.data),
      state: body.state as Prisma.InputJsonValue, step: body.step, progress: (body.progress ?? Prisma.DbNull) as Prisma.InputJsonValue, createdById: staffId, updatedById: staffId,
    },
    select: { id: true, updatedAt: true },
  });
  return { id: d.id, updatedAt: d.updatedAt.toISOString() };
}

/** Μόνο επιλογές — το αρχείο ανεβαίνει μία φορά, στη δημιουργία. null = δεν υπάρχει πια (σβήστηκε από άλλον).
 *  progress null = «δεν ξέρω ακόμη» (οι διαδρομές μαζεύονται): κρατιέται η υπάρχουσα σύνοψη, δεν μηδενίζεται. */
export async function updateDraft(id: string, body: { state: DraftState; step: number; progress: DraftProgress | null }, staffId: string) {
  const r = await db.importDraft.updateMany({ where: { id }, data: { state: body.state as Prisma.InputJsonValue, step: body.step, ...(body.progress ? { progress: body.progress as Prisma.InputJsonValue } : {}), updatedById: staffId, updatedAt: new Date() } });
  return r.count ? { updatedAt: new Date().toISOString() } : null;
}

export async function loadDraft(id: string) {
  return db.importDraft.findUnique({ where: { id }, select: { id: true, fileName: true, fileType: true, state: true, step: true, updatedAt: true } });
}

export async function draftFile(id: string) {
  return db.importDraft.findUnique({ where: { id }, select: { fileName: true, fileType: true, fileData: true } });
}

export async function deleteDraft(id: string) {
  await db.importDraft.deleteMany({ where: { id } });
}
