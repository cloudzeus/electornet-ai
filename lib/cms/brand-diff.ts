import { BRAND_FIXED, withRegions, type BrandBlock, type BrandStore } from "./brand-store";
import { colsOf, zoneKey, type Region } from "./custom-pages-core";
import { diffLists, revertInList, type Body, type ListChange } from "./list-diff";

/*
 * Η σελίδα μάρκας ως μία λίστα (για τις διαφορές πρόχειρου ↔ δημοσιευμένης και την αναίρεσή τους):
 *   ρυθμίσεις σελίδας: Ταυτότητα & Google, Χρώματα
 *   σελίδα: κάθε ΠΕΡΙΟΧΗ με τη σειρά της και αμέσως μετά τα components της, στήλη προς στήλη· το Hero είναι το δικό του κομμάτι.
 */
export type BrandPart = "identity" | "theme" | "hero";
export type BrandItem =
  | { key: `part:${BrandPart}`; kind: "part"; part: BrandPart; data: Body }
  | { key: string; kind: "region"; r: Region }
  | { key: string; kind: "block"; b: BrandBlock; col: number };

export const blkKey = (id: string) => `blk:${id}`;
export const rgKey = (id: string) => `region:${id}`;
const IDENTITY = ["name", "wordmark", "tagline", "logo", "logoAspect", "seo"] as const;
const THEME = ["theme", "website"] as const;
const PART_KEYS: Record<BrandPart, readonly string[]> = { identity: IDENTITY, theme: THEME, hero: ["hero"] };
const pick = (s: BrandStore, keys: readonly string[]) => Object.fromEntries(keys.filter((k) => (s as unknown as Body)[k] !== undefined).map((k) => [k, (s as unknown as Body)[k]]));

export function flattenBrand(s0: BrandStore): BrandItem[] {
  const s = withRegions(s0);
  const out: BrandItem[] = [
    { key: "part:identity", kind: "part", part: "identity", data: pick(s, PART_KEYS.identity) },
    { key: "part:theme", kind: "part", part: "theme", data: pick(s, PART_KEYS.theme) },
  ];
  for (const r of s.regions!) {
    if (r.fixed === "hero") { out.push({ key: "part:hero", kind: "part", part: "hero", data: pick(s, PART_KEYS.hero) }); continue; }
    out.push({ key: rgKey(r.id), kind: "region", r });
    if (!r.fixed) colsOf(r).forEach((_, col) => s.blocks.forEach((b) => { if (b.zone === zoneKey(r.id, col)) out.push({ key: blkKey(b.id), kind: "block", b, col }); }));
  }
  return out;
}

/** Λίστα → σελίδα: τα πεδία των ρυθμίσεων από τα αντίστοιχα στοιχεία· κάθε component στην περιοχή που προηγείται, στη στήλη του. */
export function rebuildBrand(items: BrandItem[], base: BrandStore): BrandStore {
  let out: BrandStore = { ...base };
  const regions: Region[] = [], blocks: BrandBlock[] = [];
  let cur: Region | null = null;
  for (const it of items) {
    if (it.kind === "part") {
      // όλα τα πεδία της ρύθμισης από το στοιχείο (όσα λείπουν σβήνονται, π.χ. λογότυπο που αφαιρέθηκε)
      const o = { ...out } as unknown as Body;
      for (const k of PART_KEYS[it.part]) { if (it.data[k] === undefined) delete o[k]; else o[k] = it.data[k]; }
      out = o as unknown as BrandStore;
      if (it.part === "hero") regions.push({ id: "hero", name: BRAND_FIXED.hero, layout: "1", fixed: "hero" });
    }
    else if (it.kind === "region") { regions.push(it.r); if (!it.r.fixed) cur = it.r; }
    // component που γύρισε χωρίς την περιοχή του (αναίρεση διαγραφής) μπαίνει στην περιοχή που προηγείται, αλλιώς στην πρώτη ελεύθερη
    else blocks.push({ ...it.b, zone: cur ? zoneKey(cur.id, Math.min(it.col, colsOf(cur).length - 1)) : "" });
  }
  const first = regions.find((r) => !r.fixed);
  return withRegions({ ...out, regions, blocks: blocks.flatMap((b) => (b.zone ? [b] : first ? [{ ...b, zone: zoneKey(first.id, 0) }] : [])) });
}

const body = (x: BrandItem): Body => (x.kind === "part" ? x.data : x.kind === "block" ? { ...x.b, zone: undefined, col: x.col || undefined } : { ...x.r });
export type BrandChange = ListChange<BrandItem>;

export function diffBrand(doc: BrandStore, pub: BrandStore | null): BrandChange[] {
  return pub ? diffLists(flattenBrand(doc), flattenBrand(pub), body) : [];
}
export function revertBrandChange(doc: BrandStore, pub: BrandStore, c: BrandChange): BrandStore {
  return rebuildBrand(revertInList(flattenBrand(doc), flattenBrand(pub), c), doc);
}
