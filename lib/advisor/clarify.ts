import "server-only";
import { db } from "@/lib/db";
import { swr } from "@/lib/cache/swr";

/**
 * Διευκρινιστικές ερωτήσεις ανά κατηγορία («Για πόσα άτομα;», «Τι προϋπολογισμό έχεις;»), έτοιμες με απαντήσεις-κουμπιά.
 * Γράφονται μία φορά ανά κατηγορία (clarify-build.ts, νυχτερινή εργασία μαζί με τους οδηγούς) και ζουν στο RAG
 * (VectorDoc, kind "advisor-clarify", refId = categoryId). Σε γενική ερώτηση («θέλω πλυντήριο») ο Ερμής τις δείχνει
 * ΑΜΕΣΩΣ, χωρίς AI· οι επιλογές του πελάτη γίνονται μία πλήρης ερώτηση, που λόγω των λίγων συνδυασμών βρίσκεται
 * συχνά στη μνήμη (memory.ts).
 */
export interface ClarifyOption { label: string; /** η φράση που μπαίνει στην ερώτηση — με τον αριθμό που χρειάζεται η αναζήτηση */ say: string }
export interface ClarifyQuestion { q: string; options: ClarifyOption[] }
export interface CategoryClarify { noun: string; qs: ClarifyQuestion[] }
export const CLARIFY_KIND = "advisor-clarify";

const all = swr(async (): Promise<Map<string, CategoryClarify>> => {
  const rows = await db.vectorDoc.findMany({ where: { kind: CLARIFY_KIND }, select: { refId: true, meta: true } }).catch(() => []);
  return new Map(rows.flatMap((r) => { const m = r.meta as { clarify?: CategoryClarify } | null; return m?.clarify?.qs?.length ? [[r.refId, m.clarify] as const] : []; }));
}, 10 * 60_000);
export const resetClarify = () => all.reset();

export async function clarifyFor(categoryId: string): Promise<CategoryClarify | null> {
  return (await all()).get(categoryId) ?? null;
}
