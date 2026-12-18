import "server-only";
import { db } from "@/lib/db";
import { UserError } from "@/lib/catalog/foreign-import/core";
import { runFeed } from "@/lib/catalog/xml-import/feed";
import { feedBytes } from "@/lib/catalog/xml-import/snapshot";
import { audit } from "@/lib/rbac/audit";
import { OPEN } from "./core";
import { opens, recheckTrial } from "./trials";

/**
 * «Έλεγξε ξανά» για έναν προμηθευτή, σε τρία βήματα που τα καλεί η σελίδα με τη σειρά. Κανένα δεν γράφει σε προϊόν ή στο
 * SoftOne και κανένα δεν στέλνει email: αλλάζουν μόνο η λίστα ελέγχου του feed και τα ευρήματα των δοκιμών του.
 */
const num = (x: number) => x.toLocaleString("el-GR");
/** shortcut: η κύρια φωτογραφία των 48 πιο πρόσφατων ειδών που δεν πέρασαν ακόμη· για όλες θέλει εργασία στο παρασκήνιο */
const PHOTOS = 48;

/** Ξαναδιαβάζει το XML ή το PIM με την αποθηκευμένη αντιστοίχιση. Σέβεται το όριο λήψεων του προμηθευτή. */
export async function recheckFeeds(supplierId: string): Promise<string[]> {
  const feeds = await db.supplierFeed.findMany({ where: { supplierId, active: true }, select: { id: true, url: true, format: true, minFetchMin: true } }), out: string[] = [];
  for (const f of feeds) {
    const name = f.format === "keyvoto" ? "PIM" : "XML";
    try {
      const got = await feedBytes(f.url, { intent: "fresh", minFetchMin: f.minFetchMin }), r = await runFeed(f.id, async () => got.bytes);
      out.push(`${name}: ${num(r.total)} είδη, ${num(r.counts.new)} νέα, ${num(r.counts.changed)} άλλαξαν${got.from === "snapshot" ? `. Νέα λήψη επιτρέπεται σε ${got.waitMin}′, διάβασα την αποθηκευμένη` : ""}`);
    } catch (e) {
      if (!(e instanceof UserError)) console.error("[suppliers.recheck]", e);
      out.push(`${name}: ${e instanceof UserError ? e.message : "δεν διαβάστηκε. Δοκίμασε ξανά σε λίγο."}`);
    }
  }
  return out;
}

/** Τα αρχεία του ανοιχτού αιτήματος. `again`: νέα ευρήματα και μηδενισμός των συνδέσμων· μετά, ένα πακέτο συνδέσμων τη φορά. */
export async function recheckFiles(supplierId: string, again: boolean): Promise<{ files: number; left: number }> {
  const tests = await db.supplierTest.findMany({ where: { request: { supplierId, status: { in: OPEN } } }, orderBy: { updatedAt: "desc" }, take: 6, select: { id: true } });
  let left = 0;
  for (const t of tests) { const r = await recheckTrial(t.id, again); left += r.left; if (!again && r.left) break; }
  return { files: tests.length, left };
}

/** Δοκιμάζει αν ανοίγουν οι φωτογραφίες του feed και κρατά το αποτέλεσμα στο ιστορικό, από όπου το διαβάζει η σελίδα. */
export async function recheckPhotos(supplierId: string, staffId: string): Promise<{ checked: number; broken: number }> {
  const items = await db.supplierFeedItem.findMany({ where: { feed: { supplierId, active: true }, status: { in: ["review", "queued", "waiting", "error"] }, diff: { not: "gone" } }, orderBy: { updatedAt: "desc" }, take: PHOTOS * 3, select: { sku: true, images: true } });
  const todo = items.flatMap((i) => { const u = (i.images as unknown as unknown[])?.[0]; return typeof u === "string" && u.trim() ? [{ sku: i.sku, url: u.trim() }] : []; }).slice(0, PHOTOS), broken: { sku: string; why: string }[] = [];
  for (let i = 0; i < todo.length; i += 12) await Promise.all(todo.slice(i, i + 12).map(async (x) => { const r = await opens(x.url); if (!r.ok) broken.push({ sku: x.sku, why: r.why ?? "Δεν άνοιξε." }); }));
  await audit(staffId, "suppliers.recheck", "Supplier", supplierId, null, { photos: { checked: todo.length, broken: broken.length, rows: broken.slice(0, 20) } });
  return { checked: todo.length, broken: broken.length };
}
