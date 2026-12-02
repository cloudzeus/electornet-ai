import "server-only";
import { db } from "@/lib/db";
import { categoryMemoryKey, type CatNode, type Sibling } from "@/lib/data-import";
import { isTableMissing } from "./spec-memory-core";

let warned = false;
/** Λείπει ο πίνακας → null (και μία προειδοποίηση)· κάθε άλλο σφάλμα ξαναπετιέται. */
function swallowMissing(e: unknown): null {
  if (!isTableMissing(e)) throw e;
  if (!warned) { warned = true; console.warn("[category-memory] ο πίνακας CategoryAlias δεν υπάρχει ακόμη — η μνήμη κατηγοριών είναι ανενεργή (prisma/sql/2026-12-02-import-hub.sql)"); }
  return null;
}

/**
 * Ό,τι χρειάζεται ο καταρράκτης κατηγορίας: κόμβοι (διαδρομή ρίζα → φύλλο, ομάδα από το erpCode «s1:g:N»), μνήμη και τα είδη
 * μας των ίδιων μαρκών (μάρκα + κωδικός κατασκευαστή/SKU + κατηγορία). Μόνο ανάγνωση· χωρίς πίνακα μνήμης: memory {}.
 */
export async function loadCategoryContext(brandIds: string[]): Promise<{ nodes: CatNode[]; memory: Record<string, string | null>; siblings: Sibling[] }> {
  const ids = [...new Set(brandIds.filter(Boolean))];
  const [cats, aliases, prods] = await Promise.all([
    db.category.findMany({ select: { id: true, name: true, parentId: true, erpCode: true } }),
    db.categoryAlias.findMany({ select: { value: true, categoryId: true } }).catch((e) => (swallowMissing(e), [])),
    ids.length ? db.product.findMany({ where: { brandId: { in: ids } }, select: { modelCode: true, sku: true, categoryId: true, brand: { select: { name: true } } } }) : [],
  ]);
  const by = new Map(cats.map((c) => [c.id, c]));
  const nodes = cats.map((c) => {
    const path: string[] = [];
    for (let x: typeof c | undefined = c, n = 0; x && n < 8; x = x.parentId ? by.get(x.parentId) : undefined, n++) path.unshift(x.name);
    const g = /^s1:g:(\d+)$/.exec(c.erpCode ?? "");
    return { id: c.id, path, groupS1Id: g ? Number(g[1]) : null };
  });
  return {
    nodes,
    memory: Object.fromEntries(aliases.map((a) => [a.value, a.categoryId])),
    siblings: prods.flatMap((p) => { const model = (p.modelCode || p.sku || "").trim(); return model ? [{ brand: p.brand.name, model, categoryId: p.categoryId }] : []; }),
  };
}

/** Θυμάται τιμή/διαδρομή → κατηγορία (upsert, uses++)· null = ρητά χωρίς κατηγορία. Χωρίς πίνακα: no-op. */
export async function rememberCategories(map: Record<string, string | null>): Promise<void> {
  try {
    for (const [raw, categoryId] of Object.entries(map).slice(0, 2000)) {
      const value = categoryMemoryKey(raw);
      if (!value) continue;
      await db.categoryAlias.upsert({ where: { value }, create: { value, categoryId }, update: { categoryId, uses: { increment: 1 } } });
    }
  } catch (e) { if (isTableMissing(e)) swallowMissing(e); else console.warn("[category-memory] η εγγραφή της μνήμης απέτυχε — η εισαγωγή συνεχίζει:", e); }
}
