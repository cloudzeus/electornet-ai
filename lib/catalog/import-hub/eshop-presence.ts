import "server-only";
import { readExtra, readFields } from "@/lib/softone/item-write";
import { getTable } from "@/lib/softone/lookups";
import { countFilledSpecLines, type EshopPresence, type GapInput } from "./eshop-gaps-core";

/** Τρέχουσες (ζωντανές) τιμές των πεδίων MTRL που συμπληρώνει το `eshopGaps`. */
const GAP_KEYS = ["webGroup", "webCat1", "webCat2", "webName", "mass", "dim1", "dim2", "dim3"] as const;
export async function readGapCurrent(mtrl: number): Promise<GapInput["current"]> {
  const row = await readFields(mtrl, [...GAP_KEYS]);
  if (!row) throw new Error("Το είδος δεν βρέθηκε στο SoftOne.");
  return row;
}

/**
 * Τι υπάρχει ήδη για το είδος στους πίνακες eshop του SoftOne. Μόνο ανάγνωση.
 * - MTREXTRA μέσω `readExtra` (της εταιρείας της συνεδρίας): γραμμή, NUM04 (τιμή web), BOOL04 (Εξαίρεση Web).
 * - CCCITEMWEBSPECSLNS με GetTable ανά είδος (WEBMTRL=MTRL — επαληθευμένο 11/11/2026· στήλη που δεν υπάρχει δίνει «Ole
 *   exception»). Το SoftOne κρατά γραμμή για ΚΑΘΕ χαρακτηριστικό της ομάδας, και τα κενά, άρα `specLines` = μόνο οι γραμμές
 *   που έχουν τιμή (STRSOVALUE ή SOVAL), όχι το πλήθος των γραμμών.
 * Ποτέ το αντικείμενο `$CCCITEMWEBSPECSLNS` (το setData του ξαναγράφει ΟΛΟΝ τον πίνακα, 97k γραμμές).
 * `webGroup`: αν το έχει ήδη διαβάσει ο καλών (readGapCurrent), δεν ξαναδιαβάζεται.
 */
// shortcut: cache ανά διεργασία (Map στη μνήμη, TTL 10')· αν τρέξουν πολλές instances να γίνει κοινή cache (π.χ. Redis/βάση)
const TTL_MS = 10 * 60_000;
const cache = new Map<number, { at: number; p: EshopPresence }>();
/** Καλείται αμέσως μετά από κάθε εγγραφή στο είδος, ώστε η επόμενη ανάγνωση να είναι φρέσκια. */
export const invalidatePresence = (mtrl: number) => { cache.delete(mtrl); };

/** `fresh`: παρακάμπτει την cache (η εκτέλεση αποφασίζει πάντα με ζωντανά δεδομένα). */
export async function readEshopPresence(mtrl: number, webGroup?: string | number | null, o: { fresh?: boolean } = {}): Promise<EshopPresence> {
  const hit = cache.get(mtrl);
  if (!o.fresh && hit && Date.now() - hit.at < TTL_MS) {
    const g = webGroup === undefined ? hit.p.webGroup : Number(webGroup);
    return { ...hit.p, webGroup: Number.isInteger(g) && (g as number) > 0 ? (g as number) : null };
  }
  const p = await readLive(mtrl, webGroup);
  cache.set(mtrl, { at: Date.now(), p });
  return p;
}

async function readLive(mtrl: number, webGroup?: string | number | null): Promise<EshopPresence> {
  const [extra, lines, group] = await Promise.all([
    readExtra(mtrl),
    getTable("CCCITEMWEBSPECSLNS", ["SOVAL", "STRSOVALUE"], `WEBMTRL=${mtrl}`),
    webGroup !== undefined ? Promise.resolve({ webGroup }) : readFields(mtrl, ["webGroup"]),
  ]);
  if (extra.error) throw new Error(extra.error);
  const n04 = Number(String(extra.row?.NUM04 ?? "").replace(",", "."));
  const g = Number(group?.webGroup);
  return {
    extraRow: !!extra.row,
    webPrice: extra.row && Number.isFinite(n04) && n04 > 0 ? n04 : null,
    specLines: countFilledSpecLines(lines),
    webGroup: Number.isInteger(g) && g > 0 ? g : null,
    webExcluded: /^(1|true)$/i.test(String(extra.row?.BOOL04 ?? "").trim()),
  };
}
