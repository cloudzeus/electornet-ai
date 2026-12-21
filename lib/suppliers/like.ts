import "server-only";
import { db } from "@/lib/db";
import { semanticProducts } from "@/lib/vector";

/**
 * «Όμοια προϊόντα»: με το ίδιο διανυσματικό ευρετήριο (pgvector) που απαντά ο Ερμής, βρίσκουμε τα κοντινότερα
 * και δείχνουμε τι χαρακτηριστικά έχουν τα περισσότερα από αυτά και λείπουν από το δικό μας. Δεν συμπληρώνει
 * τίποτα: λέει τι να ζητήσουμε από τον προμηθευτή ή τι να βρει η αναζήτηση στις πηγές.
 */
export async function likeThis(productId: string): Promise<{ ok: true; near: string[]; missing: string[] } | { ok: false; text: string }> {
  const p = await db.product.findUnique({ where: { id: productId }, select: { erpCode: true, title: true, brand: { select: { name: true } }, specs: { select: { key: true } } } });
  if (!p) return { ok: false, text: "Δεν βρέθηκε το προϊόν." };
  const hits = (await semanticProducts(`${p.brand.name} ${p.title}`, {}, 6)).filter((h) => h.refId !== p.erpCode).slice(0, 5);
  if (!hits.length) return { ok: false, text: "Δεν βρέθηκαν όμοια στο ευρετήριο (μπορεί να μην έχει ευρετηριαστεί ακόμη)." };
  const others = await db.product.findMany({ where: { erpCode: { in: hits.map((h) => h.refId) } }, select: { title: true, specs: { select: { key: true } } } });
  const mine = new Set(p.specs.map((s) => s.key));
  const count = new Map<string, number>();
  for (const o of others) for (const k of new Set(o.specs.map((s) => s.key))) if (!mine.has(k)) count.set(k, (count.get(k) ?? 0) + 1);
  const half = Math.max(2, Math.ceil(others.length / 2));
  return { ok: true, near: others.map((o) => o.title).slice(0, 5), missing: [...count].filter(([, n]) => n >= half).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k} (${n}/${others.length})`) };
}
