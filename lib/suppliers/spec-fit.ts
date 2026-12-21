import { db } from "@/lib/db";
import { labelKey } from "@/lib/data-import/values";

/**
 * Ποια από τα χαρακτηριστικά που προτείνονται χωράνε στην ομάδα χαρακτηριστικών του είδους στο SoftOne
 * (CCCWEBGRSPECS) και ποια θα μείνουν μόνο στο site. Χωρίς αυτό ο χρήστης πατάει «Εισαγωγή στο SoftOne»
 * και παίρνει «κανένα δεν γράφτηκε (δεν υπάρχουν στην ομάδα: …)» — πάει μπρος πίσω χωρίς να καταλαβαίνει.
 * Ίδια σύγκριση ετικετών (labelKey) με την εισαγωγή από αρχείο.
 */
export async function specFit(productId: string, keys: string[]): Promise<{ group: string | null; fits: string[]; siteOnly: string[] }> {
  const p = await db.product.findUnique({ where: { id: productId }, select: { erpCode: true } });
  const mtrl = Number(p?.erpCode);
  const item = Number.isInteger(mtrl) ? await db.s1Item.findUnique({ where: { mtrl }, select: { specGroupS1Id: true } }) : null;
  if (!item?.specGroupS1Id) return { group: null, fits: [], siteOnly: keys };
  const g = await db.s1SpecGroup.findUnique({ where: { s1Id: item.specGroupS1Id }, select: { name: true, specs: { where: { active: true }, select: { name: true } } } });
  const have = new Set((g?.specs ?? []).map((s) => labelKey(s.name)));
  return { group: g?.name ?? null, fits: keys.filter((k) => have.has(labelKey(k))), siteOnly: keys.filter((k) => !have.has(labelKey(k))) };
}
