import "server-only";
import { db } from "@/lib/db";
import { MAX_QTY, type RestockLine } from "./restock-model";
import { upsertAutoRestock } from "./restock";
import { portalLog } from "./log";

/**
 * Αυτόματη αναπλήρωση από τη μαμά εταιρία (βήμα 7), εργασία scheduler 1×/ημέρα. Για κάθε συνεργάτη με autoRestock
 * (propose/auto) ΚΑΙ liveStock, για κάθε ενεργό κανόνα όπου το τρέχον απόθεμα (StoreAvailability, ΦΡΕΣΚΟ) ≤ minQty και
 * υπάρχει κεντρικό απόθεμα (Product.stock), προτείνει qty = targetQty − τρέχον. Ένα ανοιχτό αίτημα ανά κατάστημα.
 * Δικλείδες: ποτέ από μπαγιάτικη εικόνα, όχι χωρίς κεντρικό απόθεμα, όχι ό,τι απορρίφθηκε τις τελευταίες 14 μέρες.
 */
const FRESH_H = 48;
const REJECT_DAYS = 14;

export async function runAutoRestock(): Promise<{ ok: boolean; message: string; idle?: boolean }> {
  const partners = await db.partner.findMany({ where: { active: true, liveStock: true, autoRestock: { in: ["propose", "auto"] } }, select: { id: true, name: true, autoRestock: true } });
  if (!partners.length) return { ok: true, message: "Κανένας συνεργάτης με αυτόματη αναπλήρωση", idle: true };

  const fresh = new Date(Date.now() - FRESH_H * 3600_000);
  const rejectedSince = new Date(Date.now() - REJECT_DAYS * 864e5);
  let proposed = 0, auto = 0;

  for (const p of partners) {
    const mode = p.autoRestock as "propose" | "auto";
    const rules = await db.restockRule.findMany({
      where: { partnerId: p.id, active: true },
      select: { storeId: true, variantId: true, minQty: true, targetQty: true, variant: { select: { erpCode: true, product: { select: { title: true, stock: true } } } } },
    });
    if (!rules.length) continue;

    // τρέχον απόθεμα ανά (variant,store), μόνο φρέσκο
    const avail = await db.storeAvailability.findMany({ where: { partnerId: p.id, seenAt: { gte: fresh } }, select: { variantId: true, storeId: true, qty: true } });
    const curr = new Map(avail.map((a) => [`${a.variantId}\u0000${a.storeId}`, a.qty ?? 0]));

    // ό,τι απορρίφθηκε πρόσφατα δεν ξαναπροτείνεται
    const rejected = await db.partnerRestock.findMany({ where: { partnerId: p.id, status: "rejected", decidedAt: { gte: rejectedSince } }, select: { lines: true } });
    const blocked = new Set<string>();
    for (const r of rejected) for (const l of (Array.isArray(r.lines) ? (r.lines as RestockLine[]) : [])) if (l?.variantId) blocked.add(l.variantId);

    const byStore = new Map<string, RestockLine[]>();
    for (const rule of rules) {
      if (blocked.has(rule.variantId)) continue;
      const key = `${rule.variantId}\u0000${rule.storeId}`;
      if (!curr.has(key)) continue; // δεν υπάρχει φρέσκια εικόνα → δεν αναπληρώνουμε στα τυφλά
      const current = curr.get(key)!;
      if (current > rule.minQty) continue;
      const central = rule.variant.product.stock; // κεντρικό απόθεμα (κεντρική αποθήκη)
      if (central <= 0) continue; // «χωρίς κεντρικό απόθεμα» — δεν προτείνεται
      const qty = Math.min(rule.targetQty - current, central, MAX_QTY);
      if (qty <= 0) continue;
      const list = byStore.get(rule.storeId) ?? [];
      list.push({ variantId: rule.variantId, erpCode: rule.variant.erpCode, title: rule.variant.product.title, qty });
      byStore.set(rule.storeId, list);
    }

    for (const [storeId, lines] of byStore) {
      const r = await upsertAutoRestock({ partnerId: p.id, storeId, lines, mode });
      if (!r) continue;
      if (mode === "auto") auto++; else proposed++;
      await portalLog(p.id, "restock", true, `Αυτόματη αναπλήρωση ${r.number}: ${lines.length} προϊόντα (${mode === "auto" ? "στάλθηκε" : "πρόταση"})${r.merged ? " · συγχωνεύτηκε" : ""}`, { detail: { lines: lines.length, mode } });
    }
  }

  const total = proposed + auto;
  return { ok: true, message: total ? `${proposed} προτάσεις · ${auto} αυτόματα αιτήματα σε ${partners.length} συνεργάτες` : `${partners.length} συνεργάτες · καμία ανάγκη αναπλήρωσης`, idle: total === 0 };
}
