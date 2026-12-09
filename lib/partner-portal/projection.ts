import "server-only";
import { db } from "@/lib/db";
import { engine, engineConfigured } from "@/lib/b2b-engine/client";
import { portalLog } from "./log";
import { diffAvailability, stateOf, type AvailRow } from "./availability-diff";

/**
 * Προβολή του αποθέματος συνεργάτη στο eshop (StoreAvailability). Διαβάζει την τρέχουσα εικόνα της μηχανής
 * (StockState ανά σύνδεση), την περνά από τις εγκεκριμένες συσχετίσεις (PartnerProductLink → variantId) και
 * γράφει μία γραμμή ανά (προϊόν, κατάστημα) του συνεργάτη. Πάντα `shadow=true` σε αυτό το βήμα — αόρατη στους
 * πελάτες μέχρι την «Έναρξη διάθεσης» (βήμα 4). Στέλνει μόνο τις αλλαγές (upsert) και σβήνει όσες χάθηκαν.
 */

/** Όλες οι γραμμές StockState όλων των συνδέσεων ενός συνεργάτη, με storeId (αντιστοιχισμένη αποθήκη). */
async function partnerStock(partnerId: string) {
  const conns = await db.partnerConnection.findMany({ where: { partnerId }, select: { id: true } });
  const rows: { externalSku: string; storeId: string; qty: number }[] = [];
  for (const c of conns) {
    for (let offset = 0; offset < 20000; offset += 200) {
      const r = await engine.stock(c.id, { limit: 200, offset });
      if (!r.ok) { if (offset === 0) break; throw new Error(r.error); }
      for (const row of r.data.rows) if (row.storeId) rows.push({ externalSku: row.externalSku, storeId: row.storeId, qty: row.qty });
      if (r.data.rows.length < 200) break;
    }
  }
  return rows;
}

export type ProjectSummary = { stock: number; matched: number; stores: number; upserts: number; removals: number };

/** Ξαναχτίζει τη (σκιώδη) διαθεσιμότητα ενός συνεργάτη από τη μηχανή + τις συσχετίσεις. */
export async function projectPartnerStock(partnerId: string, staffId?: string): Promise<{ ok: true; summary: ProjectSummary } | { ok: false; error: string }> {
  if (!engineConfigured()) return { ok: false, error: "Η μηχανή αποθέματος δεν είναι ρυθμισμένη." };
  let stock;
  try { stock = await partnerStock(partnerId); } catch (e) { return { ok: false, error: e instanceof Error ? e.message : "Σφάλμα ανάγνωσης από τη μηχανή" }; }

  const links = await db.partnerProductLink.findMany({ where: { partnerId, status: { in: ["auto", "approved"] }, variantId: { not: null } }, select: { externalSku: true, variantId: true } });
  const linkMap = new Map(links.map((l) => [l.externalSku, l.variantId!]));
  const desired: AvailRow[] = [];
  for (const s of stock) {
    const variantId = linkMap.get(s.externalSku);
    if (variantId) desired.push({ variantId, storeId: s.storeId, qty: s.qty, externalSku: s.externalSku });
  }

  // shadow = όχι εγκεκριμένη διάθεση. Το flip του liveStock ενημερώνει όλες τις γραμμές στο setPartnerLiveStock· εδώ κρατιέται συνεπές.
  const shadow = !(await db.partner.findUnique({ where: { id: partnerId }, select: { liveStock: true } }))?.liveStock;
  const existing = await db.storeAvailability.findMany({ where: { partnerId }, select: { variantId: true, storeId: true, qty: true, state: true } });
  const { upserts, removals } = diffAvailability(desired, existing);
  const seenAt = new Date();

  const ops = [
    ...upserts.map((r) => db.storeAvailability.upsert({
      where: { variantId_storeId: { variantId: r.variantId, storeId: r.storeId } },
      create: { variantId: r.variantId, storeId: r.storeId, partnerId, state: stateOf(r.qty), qty: r.qty, externalSku: r.externalSku, shadow, seenAt },
      update: { partnerId, state: stateOf(r.qty), qty: r.qty, externalSku: r.externalSku, shadow, seenAt },
    })),
    ...(removals.length ? [db.storeAvailability.deleteMany({ where: { partnerId, OR: removals.map((r) => ({ variantId: r.variantId, storeId: r.storeId })) } })] : []),
  ];
  for (let i = 0; i < ops.length; i += 50) await db.$transaction(ops.slice(i, i + 50));

  const summary: ProjectSummary = { stock: stock.length, matched: desired.length, stores: new Set(desired.map((d) => d.storeId)).size, upserts: upserts.length, removals: removals.length };
  await portalLog(partnerId, "import", true, `Προβολή αποθέματος (σκιώδης): ${summary.matched} αντιστοιχισμένα σε ${summary.stores} καταστήματα · ${summary.upserts} αλλαγές, ${summary.removals} αφαιρέσεις`, { staffId });
  return { ok: true, summary };
}

/** Εργασία scheduler (στο site): προβολή για κάθε συνεργάτη με σύνδεση· μόνο αλλαγές γράφονται. */
export async function projectAllPartners(): Promise<{ ok: boolean; message: string; idle?: boolean }> {
  if (!engineConfigured()) return { ok: true, message: "Η μηχανή αποθέματος δεν είναι ρυθμισμένη", idle: true };
  const partners = await db.partner.findMany({ where: { active: true, connections: { some: { active: true } } }, select: { id: true } });
  let up = 0, rm = 0, fail = 0;
  for (const p of partners) {
    const r = await projectPartnerStock(p.id);
    if (r.ok) { up += r.summary.upserts; rm += r.summary.removals; } else fail++;
  }
  return { ok: fail === 0, message: `${partners.length} συνεργάτες · ${up} αλλαγές · ${rm} αφαιρέσεις${fail ? ` · ${fail} απέτυχαν` : ""}`, idle: !up && !rm && !fail };
}
