"use server";

import { revalidatePath } from "next/cache";
import { UserError } from "@/lib/catalog/foreign-import/core";
import { addDelivery, type DeliveryResult } from "@/lib/catalog/xml-import/delivery";
import { audit } from "@/lib/rbac/audit";
import { requirePermission } from "@/lib/rbac/guard";
import { loadFolder, sendReady, type FolderData } from "@/lib/suppliers/folder";
import { recheckFeeds } from "@/lib/suppliers/recheck";
import { saveItem } from "@/app/admin/(shell)/catalog/templates/xml/actions";
import { db } from "@/lib/db";
import { groupedCategories, suggestProductCategories } from "@/lib/catalog/category-ai";

/**
 * Οι κινήσεις του φακέλου προμηθευτή. Λεπτό στρώμα: δικαίωμα, ίχνος, και οι έτοιμες συναρτήσεις του
 * `lib/suppliers/folder` + η υπάρχουσα ουρά. Καμία νέα λογική εδώ μέσα.
 */

type Fail = { error: string };
const MAX = 16 * 1024 * 1024;

async function guard<T>(where: string, fn: () => Promise<T>): Promise<T | Fail> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    console.error(`[folder/${where}]`, e);
    return { error: "Κάτι πήγε στραβά. Ξαναδοκίμασε — αν ξανασυμβεί, πες το μας." };
  }
}

const fresh = (supplierId: string) => revalidatePath(`/admin/promithies/promitheutes/${supplierId}`);

/** Ρίχνει ένα αρχείο στον φάκελο: μπαίνει στην ίδια λίστα με τα XML, χωρίς να σβήσει τίποτα. */
export async function uploadDelivery(supplierId: string, form: FormData): Promise<DeliveryResult | Fail> {
  const user = await requirePermission("catalog.products.write");
  return guard("upload", async () => {
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new UserError("Διάλεξε ένα αρχείο .xlsx ή .csv.");
    if (file.size > MAX) throw new UserError("Το αρχείο ξεπερνά τα 16 MB — στείλε το σε κομμάτια ή ζήτησέ το χωρίς φωτογραφίες μέσα.");
    if (!/\.(xlsx|xls|csv|txt)$/i.test(file.name)) throw new UserError("Δεκτά είναι αρχεία Excel (.xlsx) και κειμένου (.csv).");
    const r = await addDelivery(supplierId, file.name, Buffer.from(await file.arrayBuffer()), user.id);
    await audit(user.id, "suppliers.folder.delivery", "SupplierFeed", r.feedId, null, { file: r.fileName, products: r.products, mapped: !r.needsMapping });
    fresh(supplierId);
    return r;
  });
}

/** «Στείλε τα έτοιμα»: μόνο οι γραμμές χωρίς ελλείψεις μπαίνουν στην υπάρχουσα ουρά. Ο φάκελος μένει ανοιχτός. */
export async function sendReadyAction(supplierId: string): Promise<{ queued: number; feeds: number; notChosen: number } | Fail> {
  const user = await requirePermission("catalog.products.write");
  return guard("send", async () => {
    const r = await sendReady(supplierId);
    await audit(user.id, "suppliers.folder.send", "Supplier", supplierId, null, r);
    fresh(supplierId);
    return r;
  });
}

/**
 * **Το ίδιο κουμπί για τις συνδέσεις.** Το ανεβασμένο αρχείο έρχεται με το χέρι· το XML και το PIM με λήψη. Για να μη
 * χρειάζεται άλλη οθόνη, ο φάκελος τραβά εδώ ό,τι νέο έχουν — με το όριο λήψεων του προμηθευτή και την αποθηκευμένη
 * αντιστοίχιση, όπως και το «Έλεγξε ξανά». Καμία εγγραφή σε προϊόν ή στο SoftOne: μόνο η λίστα του φακέλου γεμίζει.
 */
export async function pullFeedsAction(supplierId: string): Promise<{ lines: string[] } | Fail> {
  const user = await requirePermission("catalog.products.write");
  return guard("pull", async () => {
    const lines = await recheckFeeds(supplierId);
    if (!lines.length) throw new UserError("Αυτός ο προμηθευτής δεν έχει ενεργή σύνδεση — μόνο αρχεία.");
    await audit(user.id, "suppliers.folder.pull", "Supplier", supplierId, null, { lines });
    fresh(supplierId);
    return { lines };
  });
}

/** Διόρθωση επί τόπου: ξαναγράφει ΟΛΕΣ τις διορθώσεις και τις φωτογραφίες της γραμμής (όπως η λίστα του οδηγού). */
export async function saveRowAction(supplierId: string, itemId: string, edits: Record<string, string>, images: string[]): Promise<{ ok: true } | Fail> {
  await requirePermission("catalog.products.write");
  return guard("save", async () => {
    const r = await saveItem(itemId, { edits, images, softone: null });
    // Το ItemDTO έχει κι αυτό πεδίο `error` (το σφάλμα της γραμμής): η αποτυχία ξεχωρίζει από το ότι δεν έχει `sku`.
    if (!("sku" in r)) throw new UserError(r.error);
    fresh(supplierId);
    return { ok: true } as const;
  });
}

/** Η λίστα ξανά, μετά από αποθήκευση ή αποστολή — χωρίς να φύγει ο χειριστής από τη σελίδα. */
/**
 * **Η ίδια απάντηση σε όσα την περιμένουν.** Ο χειριστής συμπληρώνει μία φορά (π.χ. την κατηγορία) και την περνά
 * σε όλες τις γραμμές που λείπει το ίδιο. Κάθε γραμμή σώζεται με τον υπάρχοντα έλεγχο του οδηγού — καμία παράκαμψη.
 */
export async function saveManyAction(supplierId: string, rows: { id: string; edits: Record<string, string>; images: string[] }[]): Promise<{ saved: number; failed: number } | Fail> {
  const user = await requirePermission("catalog.products.write");
  return guard("saveMany", async () => {
    let saved = 0, failed = 0;
    for (const r of rows.slice(0, 500)) {
      const out = await saveItem(r.id, { edits: r.edits, images: r.images, softone: null }).catch(() => null);
      if (out && "sku" in out) saved++; else failed++;
    }
    await audit(user.id, "suppliers.folder.save-many", "Supplier", supplierId, null, { rows: rows.length, saved, failed });
    fresh(supplierId);
    return { saved, failed };
  });
}

/**
 * **Μία αντιστοίχιση, όλα τα προϊόντα της.** Γράφει στον χάρτη κατηγοριών της πηγής: ισχύει για κάθε προϊόν με
 * αυτή την τιμή, τώρα και στα επόμενα τρεξίματα. Καμία εγγραφή σε προϊόν και τίποτα προς SoftOne.
 */
export async function mapCategoryAction(supplierId: string, feedId: string, value: string, categoryId: string): Promise<{ ok: true } | Fail> {
  const user = await requirePermission("catalog.products.write");
  return guard("mapCat", async () => {
    const feed = await db.supplierFeed.findFirst({ where: { id: feedId, supplierId }, select: { id: true, config: true } });
    if (!feed) throw new UserError("Η πηγή δεν ανήκει σε αυτόν τον προμηθευτή.");
    if (!(await groupedCategories()).some((o) => o.id === categoryId)) throw new UserError("Αυτή η κατηγορία δεν έχει ομάδα χαρακτηριστικών — διάλεξε άλλη.");
    const cfg = (feed.config ?? {}) as { saved?: { categoryMap?: Record<string, string | null> } };
    await db.supplierFeed.update({ where: { id: feedId }, data: { config: { ...cfg, saved: { ...cfg.saved, categoryMap: { ...cfg.saved?.categoryMap, [value]: categoryId } } } as object } });
    await audit(user.id, "suppliers.folder.map-category", "SupplierFeed", feedId, null, { value, categoryId });
    fresh(supplierId);
    return { ok: true } as const;
  });
}

/**
 * **Πρότεινε τις με AI, όλες μαζί.** Μία ερώτηση ανά κατηγορία του προμηθευτή (με δείγμα ονομάτων), όχι ανά προϊόν.
 * Δεν αποθηκεύει τίποτα: γεμίζει τις επιλογές και ο χειριστής πατά «Ξεκόλλα» σε όποια τον βρίσκει σύμφωνο.
 */
/** Πολλές αντιστοιχίσεις μαζί — για το «ταίριαξε τις ίδιες», όπου η κατηγορία του προμηθευτή είναι ήδη δική μας διαδρομή. */
export async function mapCategoriesAction(supplierId: string, pairs: { feedId: string; value: string; categoryId: string }[]): Promise<{ done: number } | Fail> {
  const user = await requirePermission("catalog.products.write");
  return guard("mapCats", async () => {
    const ok = new Set((await groupedCategories()).map((o) => o.id));
    const feeds = new Map((await db.supplierFeed.findMany({ where: { supplierId }, select: { id: true, config: true } })).map((f) => [f.id, f]));
    const byFeed = new Map<string, Record<string, string>>();
    for (const p of pairs.slice(0, 500)) if (ok.has(p.categoryId) && feeds.has(p.feedId) && p.value.trim()) byFeed.set(p.feedId, { ...byFeed.get(p.feedId), [p.value]: p.categoryId });
    let done = 0;
    for (const [feedId, map] of byFeed) {
      const cfg = (feeds.get(feedId)!.config ?? {}) as { saved?: { categoryMap?: Record<string, string | null> } };
      await db.supplierFeed.update({ where: { id: feedId }, data: { config: { ...cfg, saved: { ...cfg.saved, categoryMap: { ...cfg.saved?.categoryMap, ...map } } } as object } });
      done += Object.keys(map).length;
    }
    if (!done) throw new UserError("Καμία από αυτές δεν ταιριάζει σε δική μας κατηγορία με ομάδα χαρακτηριστικών.");
    await audit(user.id, "suppliers.folder.map-categories", "Supplier", supplierId, null, { done });
    fresh(supplierId);
    return { done };
  });
}

export async function suggestCatsAction(supplierId: string, cats: { value: string; sample: string[] }[]): Promise<{ picks: Record<string, string>; sure: number } | Fail> {
  await requirePermission("catalog.products.write");
  return guard("suggestCats", async () => {
    const asks = cats.filter((c) => c.sample.length).slice(0, 120).map((c) => ({ key: c.value, name: c.sample.join(" · "), extra: `Κατηγορία προμηθευτή: ${c.value}` }));
    if (!asks.length) throw new UserError("Δεν υπάρχουν ονόματα προϊόντων για να προταθεί κατηγορία — διάλεξέ τες με το χέρι.");
    const { guesses } = await suggestProductCategories(asks);
    const picks: Record<string, string> = {};
    let sure = 0;
    for (const g of guesses) if (g.categoryId) { picks[g.key] = g.categoryId; if (g.sure) sure++; }
    return { picks, sure };
  });
}

export async function folderAgain(supplierId: string): Promise<FolderData | Fail> {
  await requirePermission("suppliers.read");
  return guard("load", () => loadFolder(supplierId));
}
