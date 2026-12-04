/**
 * Ποια προϊόντα μπορούν να φύγουν με courier, με μεταφορική ή σε θυρίδα — καθαρές συναρτήσεις, ίδιες σε server και tests.
 * Σειρά απόφασης:
 *  1. ρητή επιλογή του διαχειριστή στην κατηγορία (ή στην πιο κοντινή γονική): «courier», «freight» (μεταφορική —
 *     εσωτερική διαδικασία, χωρίς voucher) ή «store» (μόνο από κατάστημα)
 *  2. η επίσημη λίστα κατηγοριών της Euronics (courier-eligibility.json — αρχείο Euronics_Courier_Κατηγορίες.xlsx,
 *     PMS task «Ερώτημα κου Γκόγκολου - sos | Πρόβλημα χρεώσεων | Λάθος κατηγοριοποίηση», 27/11/2026): 206 κατηγορίες,
 *     π.χ. τηλεοράσεις/λευκές συσκευές = όχι courier, ανεξάρτητα από βάρος/διαστάσεις
 *  3. παλιά, μικρότερη προεπιλογή (DEFAULT_STORE_ONLY) — μόνο για κατηγορίες εκτός της λίστας Euronics
 *  4. βάρος συσκευασίας / μέγεθος πάνω από τα όρια → μόνο από κατάστημα (παράδοση με ραντεβού ή παραλαβή)
 * Θυρίδα BOX NOW (όρια BOX NOW): ≤ 20 κιλά, να χωράει στο μεγάλο ντουλάπι 36 × 45 × 62 εκ. και αξία δέματος ≤ 400 €
 * (LOCKER_MAX_VALUE, ελέγχεται στο καλάθι — lib/cart/server.ts).
 */
import COURIER_ELIGIBILITY from "./courier-eligibility.json";

export type ShipChoice = "courier" | "freight" | "store";
export const isShipChoice = (v: unknown): v is ShipChoice => v === "courier" || v === "freight" || v === "store";
export interface BulkyRules { categories: Record<string, ShipChoice>; maxKg: number; maxSideCm: number; lockerMaxKg: number; lockerBox: [number, number, number] }

/** Η επίσημη λίστα κατηγοριών Euronics (βλ. πάνω) — slug → courier/store. */
const EURONICS_CATEGORIES: Record<string, ShipChoice> = Object.fromEntries(
  Object.entries(COURIER_ELIGIBILITY as Record<string, boolean>).map(([slug, courierOk]) => [slug, courierOk ? "courier" : "store"]),
);
/** Παλιά, μικρότερη προεπιλογή — ισχύει μόνο για κατηγορίες που δεν καλύπτει η λίστα Euronics (slug → υποδέντρο). */
export const DEFAULT_STORE_ONLY: Record<string, ShipChoice> = {
  psygeia: "store",
  "plyntiria-stegnotiria": "store", koyzines: "store",
  "klimatistika-inverter": "store", imiepaggelmatika: "store",
  "iliakoi-thermosifones": "store",
  "psygeia-entoichizomena": "store", "set-entoichismoy-entoichizomena": "store",
};
export const DEFAULT_RULES: BulkyRules = { categories: {}, maxKg: 30, maxSideCm: 150, lockerMaxKg: 20, lockerBox: [36, 45, 62] };
/** Μέγιστη αξία δέματος σε θυρίδα BOX NOW, σε λεπτά. */
export const LOCKER_MAX_VALUE = 40000;

export interface ShipFacts { categoryPath: string[]; weightKg: number | null; dimsCm: [number, number, number] | null }
/** freight = μπορεί να φύγει με μεταφορική (οι κατηγορίες «μεταφορική» και ό,τι φεύγει με courier, για μικτά καλάθια) */
export interface ShipVerdict { courier: boolean; freight: boolean; locker: boolean; reason: string | null }

/** Κιλά από ελεύθερο κείμενο («65 kg», «65,5 κιλά», «850 g», «12.3»). */
export function parseKg(v: string | null | undefined): number | null {
  const m = String(v ?? "").replace(",", ".").match(/(\d+(?:\.\d+)?)\s*(kg|κιλ|κgr|gr|g\b|γρ)?/i);
  if (!m) return null;
  const n = Number(m[1]);
  const kg = /^(gr|g|γρ)$/i.test(m[2] ?? "") ? n / 1000 : n;
  return kg > 0 && kg < 1000 ? Math.round(kg * 10) / 10 : null;
}

/** Βάρος για αποστολή από τα χαρακτηριστικά: πρώτα της συσκευασίας, μετά του προϊόντος (το μεγαλύτερο αν έχει πολλά). */
export function shippingWeight(specs: { key: string; value: string }[]): number | null {
  const pick = (re: RegExp) => { const v = specs.filter((s) => re.test(s.key)).map((s) => parseKg(s.value)).filter((x): x is number => x != null); return v.length ? Math.max(...v) : null; };
  return pick(/βάρος πακέτου|μεικτό βάρος|μικτό βάρος|βάρος χαρτοκιβωτ|βάρος συσκευασ/i) ?? pick(/^βάρος|καθαρό βάρος/i);
}

export function decideShipping(f: ShipFacts, rules: BulkyRules): ShipVerdict {
  const own = f.categoryPath.map((s) => rules.categories[s]).find(Boolean)
    ?? f.categoryPath.map((s) => EURONICS_CATEGORIES[s]).find(Boolean)
    ?? f.categoryPath.map((s) => DEFAULT_STORE_ONLY[s]).find(Boolean);
  const longest = f.dimsCm ? Math.max(...f.dimsCm) : null;
  let courier = true, reason: string | null = null;
  if (own === "store") { courier = false; reason = "Μεγάλη συσκευή: παράδοση με ραντεβού από το κατάστημα ή παραλαβή"; }
  else if (own === "freight") return { courier: false, freight: true, locker: false, reason: "Αποστολή με μεταφορική ή παραλαβή από κατάστημα" };
  else if (own !== "courier" && f.weightKg != null && f.weightKg > rules.maxKg) { courier = false; reason = `Βάρος ${f.weightKg.toLocaleString("el-GR")} κιλά: παράδοση από το κατάστημα`; }
  else if (own !== "courier" && longest != null && longest > rules.maxSideCm) { courier = false; reason = `Διάσταση ${Math.round(longest)} εκ.: παράδοση από το κατάστημα`; }
  const box = [...rules.lockerBox].sort((a, b) => a - b), dims = f.dimsCm ? [...f.dimsCm].sort((a, b) => a - b) : null;
  const fits = dims ? dims.every((d, i) => d <= box[i]) : false;
  // θυρίδα μόνο όταν ξέρουμε ότι χωράει (διαστάσεις) και δεν είναι βαρύ
  const locker = courier && fits && (f.weightKg == null || f.weightKg <= rules.lockerMaxKg);
  return { courier, freight: courier, locker, reason };
}

export function normalizeBulkyRules(raw: unknown): BulkyRules {
  const o = (raw ?? {}) as Partial<Record<keyof BulkyRules, unknown>>;
  const num = (v: unknown, d: number, min: number, max: number) => { const n = Number(v); return Number.isFinite(n) && n >= min && n <= max ? n : d; };
  const categories: Record<string, ShipChoice> = {};
  for (const [k, v] of Object.entries((o.categories as Record<string, unknown>) ?? {})) if (isShipChoice(v) && k) categories[k.slice(0, 160)] = v;
  return {
    categories,
    maxKg: num(o.maxKg, DEFAULT_RULES.maxKg, 1, 200), maxSideCm: num(o.maxSideCm, DEFAULT_RULES.maxSideCm, 20, 400),
    lockerMaxKg: num(o.lockerMaxKg, DEFAULT_RULES.lockerMaxKg, 1, 50),
    // προδιαγραφή του BOX NOW, όχι ρύθμιση: μια παλιά αποθηκευμένη τιμή (36 × 45 × 60) δεν υπερισχύει
    lockerBox: DEFAULT_RULES.lockerBox,
  };
}

/** Βάρος για courier από το είδος του ERP: μικτό (GWEIGHT, με τη συσκευασία) → CCCWEIGHT· null όταν κανένα δεν είναι >0. */
export function courierKg(it: { grossWeightKg?: number | null; weightKg?: number | null } | null | undefined): number | null {
  return it?.grossWeightKg && it.grossWeightKg > 0 ? it.grossWeightKg : it?.weightKg && it.weightKg > 0 ? it.weightKg : null;
}
