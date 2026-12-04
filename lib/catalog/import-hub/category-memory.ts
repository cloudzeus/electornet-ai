import "server-only";
import { db } from "@/lib/db";
import { categoryMemoryKey, labelNorm, tallyVotes, type CatContext } from "@/lib/data-import";
import { isTableMissing } from "./spec-memory-core";
import { loadLabelMemory } from "./spec-memory";

let warned = false;
/** Λείπει ο πίνακας → null (και μία προειδοποίηση)· κάθε άλλο σφάλμα ξαναπετιέται. */
function swallowMissing(e: unknown): null {
  if (!isTableMissing(e)) throw e;
  if (!warned) { warned = true; console.warn("[category-memory] ο πίνακας CategoryAlias δεν υπάρχει ακόμη — η μνήμη κατηγοριών είναι ανενεργή (prisma/sql/2026-12-02-import-hub.sql)"); }
  return null;
}

/**
 * Ό,τι χρειάζεται η κατηγορία από τεκμήρια: κόμβοι (διαδρομή ρίζα → φύλλο, ομάδα από το erpCode «s1:g:N»), μνήμη, τα είδη μας των
 * ίδιων μαρκών (μάρκα + κωδικός κατασκευαστή/SKU + όνομα + κατηγορία), οι ετικέτες κάθε ομάδας χαρακτηριστικών (καθρέφτης SoftOne +
 * μνήμη ετικετών) και ομάδα EPREL → κατηγορία από τα προϊόντα μας που είναι δεμένα με καταχώριση EPREL. Μόνο ανάγνωση· χωρίς
 * πίνακα μνήμης: memory {}.
 */
export async function loadCategoryContext(brandIds: string[]): Promise<CatContext> {
  const ids = [...new Set(brandIds.filter(Boolean))];
  const [cats, aliases, prods, energy] = await Promise.all([
    db.category.findMany({ select: { id: true, name: true, parentId: true, erpCode: true } }),
    db.categoryAlias.findMany({ select: { value: true, categoryId: true } }).catch((e) => (swallowMissing(e), [])),
    ids.length ? db.product.findMany({ where: { brandId: { in: ids } }, select: { modelCode: true, sku: true, title: true, categoryId: true, brand: { select: { name: true } } } }) : [],
    db.energyLabel.findMany({ where: { eprel: { isNot: null } }, select: { eprel: { select: { groupUrlCode: true } }, product: { select: { categoryId: true } } } }),
  ]);
  const by = new Map(cats.map((c) => [c.id, c]));
  const nodes = cats.map((c) => {
    const path: string[] = [];
    for (let x: typeof c | undefined = c, n = 0; x && n < 8; x = x.parentId ? by.get(x.parentId) : undefined, n++) path.unshift(x.name);
    const g = /^s1:g:(\d+)$/.exec(c.erpCode ?? "");
    return { id: c.id, path, groupS1Id: g ? Number(g[1]) : null };
  });
  const groupIds = [...new Set(nodes.map((n) => n.groupS1Id).filter((g): g is number => g != null))];
  const [defs, labelMem, groups] = await Promise.all([
    db.s1SpecDef.findMany({ where: { groupS1Id: { in: groupIds }, missing: false, active: true }, select: { groupS1Id: true, name: true } }),
    loadLabelMemory(groupIds),
    db.s1SpecGroup.findMany({ where: { s1Id: { in: groupIds } }, select: { s1Id: true, name: true } }),
  ]);
  // το όνομα της ομάδας χαρακτηριστικών είναι κι αυτό όνομα της κατηγορίας (τεκμήριο διαδρομής)
  const gName = new Map(groups.map((g) => [g.s1Id, g.name]));
  for (const n of nodes as { groupS1Id: number | null; group?: string }[]) { const g = n.groupS1Id != null ? gName.get(n.groupS1Id) : undefined; if (g) n.group = g; }
  const groupLabels: Record<number, string[]> = {};
  for (const d of defs) (groupLabels[d.groupS1Id] ??= []).push(d.name);
  // ετικέτες του προμηθευτή που ο χρήστης έχει ήδη αντιστοιχίσει σε χαρακτηριστικό της ομάδας
  for (const [g, m] of Object.entries(labelMem)) for (const [label, to] of Object.entries(m)) if (to !== "ignore") (groupLabels[Number(g)] ??= []).push(label);
  return {
    nodes,
    memory: Object.fromEntries(aliases.map((a) => [a.value, a.categoryId])),
    siblings: prods.flatMap((p) => { const model = (p.modelCode || p.sku || "").trim(); return model ? [{ brand: p.brand.name, model, title: p.title, categoryId: p.categoryId }] : []; }),
    groupLabels,
    eprelVotes: tallyVotes(energy.map((e) => ({ key: e.eprel?.groupUrlCode, categoryId: e.product.categoryId }))),
  };
}

/**
 * Ομάδα EPREL ανά (μάρκα, μοντέλο) από τον καθρέφτη EPREL της βάσης (καμία κλήση στο EPREL): ίδιο μοντέλο και ίδια μάρκα/εμπορικό
 * σήμα. Μοντέλο με καταχωρίσεις σε 2+ ομάδες δεν δίνει τίποτα.
 */
export async function eprelGroupOfModels(items: { brand: string; model: string }[]): Promise<(brand: string, model: string) => string | undefined> {
  const models = [...new Set(items.flatMap((i) => { const m = i.model.trim(); return m.length >= 4 ? [m, m.toUpperCase()] : []; }))];
  if (!models.length) return () => undefined;
  const rows = await db.eprelProduct.findMany({ where: { modelIdentifier: { in: models } }, select: { modelIdentifier: true, supplierOrTrademark: true, trademarkOwner: true, groupUrlCode: true } });
  const sameBrand = (a: string, b: string) => { const x = labelNorm(a), y = labelNorm(b); return !!x && !!y && (x.includes(y) || y.includes(x)); };
  return (brand, model) => {
    const m = model.trim().toUpperCase();
    const gs = new Set(rows.filter((r) => r.modelIdentifier.toUpperCase() === m && (sameBrand(r.supplierOrTrademark, brand) || (!!r.trademarkOwner && sameBrand(r.trademarkOwner, brand)))).map((r) => r.groupUrlCode));
    return gs.size === 1 ? [...gs][0] : undefined;
  };
}

/** Υπάρχει ο πίνακας της μνήμης κατηγοριών; (το SQL του Κέντρου εισαγωγής μπορεί να μην έχει τρέξει ακόμη) */
export async function categoryMemoryOn(): Promise<boolean> {
  return db.categoryAlias.findFirst({ select: { value: true } }).then(() => true, (e) => swallowMissing(e) ?? false);
}

/** Θυμάται τιμή/διαδρομή → κατηγορία (upsert, uses++)· null = ρητά χωρίς κατηγορία. Χωρίς πίνακα: no-op και false. */
export async function rememberCategories(map: Record<string, string | null>): Promise<boolean> {
  try {
    for (const [raw, categoryId] of Object.entries(map).slice(0, 2000)) {
      const value = categoryMemoryKey(raw);
      if (!value) continue;
      await db.categoryAlias.upsert({ where: { value }, create: { value, categoryId }, update: { categoryId, uses: { increment: 1 } } });
    }
  } catch (e) { if (isTableMissing(e)) return swallowMissing(e) ?? false; console.warn("[category-memory] η εγγραφή της μνήμης απέτυχε — η εισαγωγή συνεχίζει:", e); }
  return true;
}
