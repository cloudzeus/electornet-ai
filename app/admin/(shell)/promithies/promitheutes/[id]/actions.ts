"use server";

import { revalidatePath } from "next/cache";
import { UserError } from "@/lib/catalog/foreign-import/core";
import { addDelivery, type DeliveryResult } from "@/lib/catalog/xml-import/delivery";
import { audit } from "@/lib/rbac/audit";
import { requirePermission } from "@/lib/rbac/guard";
import { loadFolder, sendReady, type FolderData } from "@/lib/suppliers/folder";
import { saveItem } from "@/app/admin/(shell)/catalog/templates/xml/actions";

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

export async function folderAgain(supplierId: string): Promise<FolderData | Fail> {
  await requirePermission("suppliers.read");
  return guard("load", () => loadFolder(supplierId));
}
