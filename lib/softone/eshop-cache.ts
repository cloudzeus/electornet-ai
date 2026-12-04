import type { EshopPresence } from "@/lib/catalog/import-hub/eshop-gaps-core";

// shortcut: cache ανά διεργασία (Map στη μνήμη, TTL 10')· αν τρέξουν πολλές instances να γίνει κοινή cache (π.χ. Redis/βάση)
const TTL_MS = 10 * 60_000;
const cache = new Map<number, { at: number; p: EshopPresence }>();

export function getCachedPresence(mtrl: number): EshopPresence | null {
  const hit = cache.get(mtrl);
  if (!hit) return null;
  if (Date.now() - hit.at >= TTL_MS) { cache.delete(mtrl); return null; } // ληγμένη: φεύγει στην ανάγνωση
  return hit.p;
}
export const setCachedPresence = (mtrl: number, p: EshopPresence) => { cache.set(mtrl, { at: Date.now(), p }); };
/** Καλείται από κάθε εγγραφή στο είδος (item-write.ts), ώστε η επόμενη ανάγνωση να είναι φρέσκια. */
export const invalidateEshopPresence = (mtrl: number) => { cache.delete(mtrl); };
