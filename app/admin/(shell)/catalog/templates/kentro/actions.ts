"use server";
import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { resetCatalogCache } from "@/lib/data/db-catalog";
import { UserError } from "@/lib/catalog/foreign-import/core";
import { runWrites, undoRun, type RunItem, type UndoResult } from "@/lib/catalog/import-hub/history";

/** Οι αλλαγές μιας εκτέλεσης ανά είδος (όταν ανοίγει η γραμμή του ιστορικού). Μόνο ανάγνωση. */
export async function importRunWrites(jobId: string): Promise<{ items: RunItem[]; total: number } | { error: string }> {
  await requirePermission("catalog.products.write");
  try {
    const r = await runWrites(String(jobId));
    return r.enabled ? { items: r.items, total: r.total } : { error: "Το ιστορικό δεν έχει ενεργοποιηθεί ακόμη." };
  } catch (e) { console.error("[import-history/writes]", e); return { error: "Οι αλλαγές δεν φορτώθηκαν — ξαναδοκιμάστε." }; }
}

/**
 * Μία παρτίδα της «Επαναφοράς» (έως 15 είδη ή ~40 s): το UI ξανακαλεί με το `next` μέχρι να γίνει null. Γράφει στο SoftOne,
 * άρα θέλει ό,τι και η εισαγωγή: «Αλλαγές προϊόντων» + «Εκτέλεση συγχρονισμού ERP», και τον ανοιχτό διακόπτη εγγραφών.
 */
export async function undoImportRun(jobId: string, from?: number | null): Promise<UndoResult | { error: string }> {
  const user = await requirePermission("catalog.products.write");
  if (!can(user.permissions, "catalog.sync.run")) return { error: "Για επαναφορά χρειάζεται και το δικαίωμα «Εκτέλεση συγχρονισμού ERP»." };
  try {
    const res = await undoRun(String(jobId), user.id, { from: Number.isInteger(from) ? Number(from) : 0 });
    if (res.restored) resetCatalogCache();
    return res;
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error("[import-history/undo]", e);
    return { error: "Κάτι πήγε στραβά στην επαναφορά — ξαναδοκιμάστε." };
  }
}
