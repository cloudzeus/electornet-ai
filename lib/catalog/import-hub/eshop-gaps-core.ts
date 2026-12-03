import type { ItemChanges, ItemField, ItemValue } from "@/lib/softone/item-write";

/**
 * Συμπλήρωση ΜΟΝΟ ό,τι λείπει για το eshop σε είδος που υπάρχει ήδη στο SoftOne — καθαρή λογική (χωρίς SoftOne/βάση).
 * Τρία επίπεδα: (1) πεδία MTRL (`eshopGaps`), (2) τιμή web στο MTREXTRA και (3) γραμμές χαρακτηριστικών
 * (`eshopTableGaps`). Ποτέ δεν αλλάζει μη κενή τιμή.
 */
export interface GapInput {
  /** τρέχουσες (ζωντανές) τιμές του είδους στο SoftOne */
  current: Partial<Record<ItemField, string | number | null>>;
  /** όνομα του είδους (για το «Περιγραφή για Web») */
  name: string;
  sheetGroupS1Id: number | null; webCat1: number | null; webCat2: number | null;
  /** βάρος/διαστάσεις όπως θα είναι μετά τις αλλαγές του αρχείου (CCC: kg, εκ.) */
  dims: { weightKg?: number; lengthCm?: number; widthCm?: number; heightCm?: number };
}

const blank = (v: unknown) => { if (v == null || v === "") return true; const n = Number(String(v).replace(",", ".")); return Number.isFinite(n) ? n === 0 : false; };
const pos = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;

/** Έως `max` χαρακτήρες, κομμένο σε όριο λέξης (αν δεν υπάρχει κενό μέσα στο όριο, σκληρό κόψιμο). */
export function cutWords(s: string, max: number): string {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1), i = cut.lastIndexOf(" ");
  return (i > 0 ? cut.slice(0, i) : t.slice(0, max)).trim();
}

export function eshopGaps(i: GapInput): ItemChanges {
  const out: ItemChanges = {};
  const put = (k: ItemField, to: ItemValue) => { out[k] = { from: i.current[k] ?? null, to }; };
  if (blank(i.current.webGroup) && pos(i.sheetGroupS1Id)) put("webGroup", i.sheetGroupS1Id);
  // οι web κατηγορίες ανήκουν στην ομάδα: δεν μπαίνουν σε είδος που έχει ΑΛΛΗ ομάδα από το φύλλο
  const sameGroup = blank(i.current.webGroup) || Number(i.current.webGroup) === i.sheetGroupS1Id;
  if (sameGroup && blank(i.current.webCat1) && pos(i.webCat1)) put("webCat1", i.webCat1);
  if (sameGroup && blank(i.current.webCat2) && pos(i.webCat2)) put("webCat2", i.webCat2);
  const webName = cutWords(i.name, 64);
  if (blank(i.current.webName) && webName) put("webName", webName);
  // σύμβαση 17/11/2026: τυπικά πεδία ακολουθούν τα CCC — μάζα = βάρος, διάσταση 1 = μήκος, 2 = πλάτος, 3 = ύψος
  const std: [ItemField, number | undefined][] = [["mass", i.dims.weightKg], ["dim1", i.dims.lengthCm], ["dim2", i.dims.widthCm], ["dim3", i.dims.heightCm]];
  for (const [k, v] of std) if (blank(i.current[k]) && pos(v)) put(k, v);
  return out;
}

/** Τι υπάρχει ήδη στους ειδικούς πίνακες eshop του SoftOne για ένα είδος. */
export interface EshopPresence {
  /** υπάρχει γραμμή MTREXTRA για την εταιρεία της συνεδρίας */
  extraRow: boolean;
  /** MTREXTRA.NUM04 (null = κενό) */
  webPrice: number | null;
  /** ΜΟΝΟ γραμμές με τιμή: το SoftOne κρατά γραμμή για ΚΑΘΕ χαρακτηριστικό της ομάδας, και τα κενά, άρα «0 γραμμές» σημαίνει «καμία γεμάτη» */
  specLines: number;
  webGroup: number | null;
  /** MTREXTRA.BOOL04 «Εξαίρεση Web»: μόνο σημείωση, δεν γράφεται ποτέ */
  webExcluded?: boolean;
}
/**
 * Μία σύσταση για πίνακα eshop. `pending`: δεν γράφεται (αδοκίμαστο)· `skip`: δεν υπάρχει τίποτα να γραφτεί, ο λόγος
 * εξηγεί γιατί. Γράφονται μόνο όσα δεν έχουν ούτε `pending` ούτε `skip`.
 */
export type EshopFill = { field: "webPrice" | "specTable"; reason: string; pending?: true; skip?: true };
export const writable = (f: EshopFill) => !f.pending && !f.skip;

export const WEB_PRICE_PENDING = "αναμένει δοκιμή — η εγγραφή τιμής web σε είδος χωρίς γραμμή MTREXTRA δεν έχει δοκιμαστεί ακόμη";
export const NO_SPEC_GROUP = "λείπει η ομάδα χαρακτηριστικών";

export function eshopTableGaps(p: EshopPresence, file: { price: number | null; hasSpecs: boolean }): EshopFill[] {
  const out: EshopFill[] = [];
  if (pos(file.price)) {
    if (!p.extraRow) out.push({ field: "webPrice", reason: WEB_PRICE_PENDING, pending: true });
    else if (!pos(p.webPrice)) out.push({ field: "webPrice", reason: "το είδος δεν έχει τιμή web" });
  }
  if (file.hasSpecs) {
    if (!pos(p.webGroup)) out.push({ field: "specTable", reason: NO_SPEC_GROUP, skip: true });
    else if (p.specLines === 0) out.push({ field: "specTable", reason: "η ομάδα χαρακτηριστικών δεν έχει καμία γραμμή τιμής" });
  }
  return out;
}

/** Γραμμές του CCCITEMWEBSPECSLNS [SOVAL, STRSOVALUE] που έχουν πραγματικά τιμή. */
export function countFilledSpecLines(rows: string[][]): number {
  return rows.filter(([so, str]) => (str ?? "").trim() !== "" || (Number(String(so ?? "").replace(",", ".")) || 0) !== 0).length;
}

/** Οι ετικέτες της προεπισκόπησης: ένα επίπεδο ανά ετικέτα. */
export interface EshopTag { level: "fields" | "webPrice" | "specTable"; label: string; pending?: boolean; note?: string }
export const LEVEL_LABEL = { fields: "Πεδία eshop", webPrice: "Τιμή web", specTable: "Χαρακτηριστικά" } as const;
export const EXCLUDED_NOTE = "Το είδος έχει Εξαίρεση Web — δεν θα φανεί στο eshop";
export const PRICE_SWITCH_OFF_NOTE = "Θα συμπληρωνόταν η τιμή web — η εγγραφή τιμής είναι κλειστή";

export function eshopTags(a: { fields: boolean; fills: EshopFill[]; priceOn: boolean }): EshopTag[] {
  const tags: EshopTag[] = [];
  if (a.fields) tags.push({ level: "fields", label: LEVEL_LABEL.fields });
  for (const f of a.fills) {
    if (f.skip) continue;
    const label = LEVEL_LABEL[f.field];
    if (f.pending) tags.push({ level: f.field, label, pending: true, note: f.reason });
    else if (f.field === "webPrice" && !a.priceOn) tags.push({ level: f.field, label, pending: true, note: PRICE_SWITCH_OFF_NOTE });
    else tags.push({ level: f.field, label });
  }
  return tags;
}
