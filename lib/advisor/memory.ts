import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { db } from "@/lib/db";
import { toVector } from "@/lib/vector/embed";
import { askKey } from "./memory-match";

/**
 * Μνήμη του Ερμή (RAG πάνω στις δικές του απαντήσεις): κάθε ΠΡΩΤΗ ερώτηση χωρίς πλαίσιο (χωρίς νήμα, σελίδα προϊόντος,
 * διεύθυνση, χώρο) που απαντήθηκε με AI κρατιέται στο VectorDoc (kind "advisor-memory") με το embedding της. Μια παρόμοια
 * ερώτηση αργότερα (ίδιο «τι ζητά» — βλ. memory-match.ts) — το embedding κρατιέται για μελλοντική αναζήτηση παρόμοιων:
 *  - ξαναχρησιμοποιεί την ΚΑΤΑΝΟΗΣΗ (τύποι, ανάγκες, προϋπολογισμός) για 7 μέρες → χωρίς το βήμα «κατάλαβε» (~7k tokens, ~1,3″)
 *  - ξαναχρησιμοποιεί ΟΛΗ την απάντηση για 12 ώρες, μόνο αν οι τιμές των προτάσεων δεν άλλαξαν → χωρίς έρευνα και σύνταξη (~12k tokens)
 * Κάθε deploy ξεκινά με άδεια μνήμη (το build γράφεται σε κάθε εγγραφή). Παρόμοια σημασία ΔΕΝ αρκεί: ίδιοι αριθμοί («9 κιλά» ≠ «8 κιλά») και ίδιες λέξεις περιεχομένου (όχι επιπλέον «inverter»).
 */
const KIND = "advisor-memory";
const U_TTL = 7 * 86400_000, REPLY_TTL = 12 * 3600_000;

export interface Memory<U, R> { u: U | null; reply: R | null }
// ίδιο «τι ζητά» (askKey) = ίδια γραμμή: οι παραλλαγές της ίδιας ερώτησης ενημερώνουν την ίδια μνήμη
const keyOf = (q: string) => createHash("sha1").update(askKey(q)).digest("hex");
interface Meta { u: unknown; reply: unknown; at: number; hits: number; build?: string }
// κάθε deploy μπορεί να αλλάζει τον τρόπο που απαντά: η μνήμη ισχύει μόνο για το build που την έγραψε
let build: string | null = null;
const buildId = () => (build ??= (() => { try { return readFileSync(join(process.cwd(), ".next", "BUILD_ID"), "utf8").trim(); } catch { return "dev"; } })());

export async function recall<U, R>(q: string): Promise<Memory<U, R> | null> {
  const hit = await db.vectorDoc.findUnique({ where: { kind_refId: { kind: KIND, refId: keyOf(q) } }, select: { id: true, meta: true } }).catch(() => null);
  const meta = hit?.meta as Meta | null | undefined;
  if (!hit || !meta) return null;
  const age = Date.now() - (meta.at ?? 0);
  if (age > U_TTL || meta.build !== buildId()) return null;
  void db.$executeRawUnsafe(`UPDATE "VectorDoc" SET meta = jsonb_set(meta, '{hits}', to_jsonb(COALESCE((meta->>'hits')::int, 0) + 1)) WHERE id = $1`, hit.id).catch(() => null);
  return { u: meta.u as U, reply: age <= REPLY_TTL ? (meta.reply as R) : null };
}

/** Στο παρασκήνιο: ο πελάτης δεν περιμένει την εγγραφή. */
export function remember(q: string, vec: number[] | null, u: unknown, reply: unknown): void {
  const key = keyOf(q);
  const meta = JSON.stringify({ u, reply, at: Date.now(), hits: 0, build: buildId() } satisfies Meta);
  void db.$executeRawUnsafe(
    `INSERT INTO "VectorDoc" (id, kind, "refId", title, text, meta, hash, dims, embedding, stale, "embeddedAt", "updatedAt")
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $3, $7, $8::vector, false, now(), now())
     ON CONFLICT (kind, "refId") DO UPDATE SET meta = EXCLUDED.meta, embedding = COALESCE(EXCLUDED.embedding, "VectorDoc".embedding), "embeddedAt" = now(), "updatedAt" = now()`,
    randomUUID(), KIND, key, q.slice(0, 120), q.slice(0, 500), meta, vec?.length ?? null, vec ? toVector(vec) : null,
  ).catch(() => null);
}
