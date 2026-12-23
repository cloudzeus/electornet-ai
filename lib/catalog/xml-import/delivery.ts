import "server-only";
import { db } from "@/lib/db";
import { UserError } from "@/lib/catalog/foreign-import/core";
import { storeDelivery } from "@/lib/catalog/xml-import/snapshot";
import { cfgOf, mappedFor, parseSource, runFeed, type RunResult } from "@/lib/catalog/xml-import/feed";
import { noteSources } from "@/lib/suppliers/folder-core";

/**
 * **Παράδοση αρχείου στον φάκελο του προμηθευτή.** Ο χειριστής ρίχνει ό,τι του έστειλαν· το αρχείο μπαίνει στην ίδια
 * μηχανή με τα XML και τα προϊόντα του πέφτουν στη λίστα που επιβιώνει (`SupplierFeedItem`).
 *
 * Η αντιστοίχιση στηλών ζητείται **μία φορά** ανά προμηθευτή: την επόμενη φορά που θα έρθει αρχείο με τις ίδιες
 * επικεφαλίδες, η παράδοση τρέχει χωρίς καμία ερώτηση. Γι' αυτό η διεύθυνση του feed δείχνει πάντα στην τελευταία
 * παράδοση, ΧΩΡΙΣ να σβήνονται οι γραμμές: κάθε αρχείο είναι άλλη παράδοση του ίδιου προμηθευτή, όχι άλλο feed.
 */

export interface DeliveryResult {
  feedId: string;
  url: string;
  fileName: string;
  products: number;
  /** Χρειάζεται αντιστοίχιση στηλών: ο οδηγός ανοίγει ΜΟΝΟ εκείνο το βήμα, με αυτές τις επικεφαλίδες. */
  needsMapping?: { headers: string[]; sample: Record<string, string> };
  /** Τι βρήκε η παράδοση (νέα, αλλαγμένα, ίδια, προβλήματα) — όταν έτρεξε. */
  run?: RunResult;
}

export async function addDelivery(supplierId: string, fileName: string, bytes: Buffer, staffId: string | null): Promise<DeliveryResult> {
  const supplier = await db.supplier.findUnique({ where: { id: supplierId }, select: { id: true } });
  if (!supplier) throw new UserError("Ο προμηθευτής δεν βρέθηκε — ξανακάνε αναζήτηση.");

  const url = await storeDelivery(supplierId, fileName, bytes);
  const parsed = await parseSource(bytes, url);
  if (!parsed.counts.products) throw new UserError("Το αρχείο ανέβηκε αλλά δεν βρέθηκε κανένα προϊόν μέσα του. Έλεγξε ότι έχει μία γραμμή επικεφαλίδων και από κάτω τα προϊόντα.");

  const existing = await db.supplierFeed.findFirst({ where: { supplierId, format: "file" }, orderBy: { createdAt: "desc" }, select: { id: true, config: true } });
  const feedId = existing
    ? existing.id
    : (await db.supplierFeed.create({ data: { supplierId, url, format: "file", config: {}, createdById: staffId }, select: { id: true } })).id;
  // Η νέα παράδοση γίνεται η τρέχουσα πηγή· οι γραμμές ΔΕΝ αγγίζονται (σε αντίθεση με αλλαγή διεύθυνσης σε XML feed).
  if (existing) await db.supplierFeed.update({ where: { id: feedId }, data: { url, active: true } });

  const head = { feedId, url, fileName, products: parsed.counts.products };
  if (!existing || !mappedFor(cfgOf(existing.config), parsed.headers)) {
    const sample: Record<string, string> = {};
    parsed.headers.forEach((h, i) => { const v = parsed.matrix[1]?.[i]; if (v) sample[h] = v; });
    return { ...head, needsMapping: { headers: parsed.headers, sample } };
  }
  // Ποιο αρχείο έφερε ποια στήλη: η γραμμή του φακέλου το δείχνει («η τιμή ήρθε από …, 22/12»).
  const cfg = cfgOf(existing.config);
  await db.supplierFeed.update({ where: { id: feedId }, data: { config: { ...cfg, sources: noteSources(cfg.sources, parsed.headers, fileName, new Date().toISOString()) } as object } });
  return { ...head, run: await runFeed(feedId) };
}
