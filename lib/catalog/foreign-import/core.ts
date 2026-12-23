import type { FieldKey } from "@/lib/catalog/supplier-sheet";
import { parseSpecCell, labelNorm, matchLabels, guessFromValues, guessStatus, detectNumFormat, parseNumber, parseMeasure, ambiguousAmount, parseDims, detectComposite, decodeComposite, brokenBarcode, type TargetDef, type ValueGuess, type CompositeDecode } from "@/lib/data-import";
import { norm, txt, headKey, detectHeaderRow, barcodeKey, normEan, labelKey, numCell } from "@/lib/data-import/values";
import { applyTransform } from "@/lib/catalog/xml-import/transform-core";
import { groupOfField, type UpdatePolicy } from "@/lib/catalog/xml-import/policy-core";
import { presenceFeature, presenceName, plainText } from "@/lib/data-import/value-canon";
import { isYesNoTarget } from "@/lib/data-import/value-uniform";
import { isWordValue, type Existing } from "@/lib/data-import/value-evidence";
import { valueNorm } from "@/lib/data-import/value-match";
import { fold } from "@/lib/data-import/fold";
export { gs1Valid, normEan, gtin14, eanVariants, barcodeKey, sameEan, numCell, labelKey, detectDelimiter, parseCsv, detectHeaderRow, headerSignature, PREVIEW_CELL } from "@/lib/data-import/values";

/**
 * Εισαγωγή προϊόντων από ξένο Excel — καθαρή λογική (χωρίς βάση, δίκτυο ή server-only): από έναν τυχαίο πίνακα κελιών
 * βγάζει γραμμές εισαγωγής και τις αντιστοιχίζει σε είδη του SoftOne. Τον διακομιστή (σχέδιο/εκτέλεση) και το UI τα
 * χτίζουν πάνω σε αυτές ακριβώς τις υπογραφές.
 */
export type Target =
  | { kind: "field"; key: FieldKey }
  /** `site`: «Μόνο στο site» — γράφεται μόνο στη βάση μας (Spec, source "import"), ποτέ στο SoftOne */
  | { kind: "spec"; label: string; site?: true }
  | { kind: "media"; type: "image" | "banner" | "video" }
  | { kind: "brand" }
  | { kind: "category" }
  | { kind: "unit" }
  | { kind: "mark" }
  | { kind: "cost" }
  | { kind: "rrp" }
  /** τελική τιμή web (MTREXTRA.NUM04) από το αρχείο: μπαίνει αυτούσια, χωρίς κανόνα τιμολόγησης και χωρίς πλαφόν */
  | { kind: "webPrice" }
  /** «Αρχική Τιμή Web» (MTREXTRA.NUM03): η διαγραμμένη τιμή δίπλα στην τιμή web */
  | { kind: "initialPrice" }
  /** διαθεσιμότητα του προμηθευτή — οι τιμές του αρχείου αντιστοιχίζονται σε κατάσταση (`availMap`) */
  | { kind: "availability" }
  /** κελί με πολλά χαρακτηριστικά μαζί («Χρώμα: Λευκό; Βάρος: 9 kg») — σπάει σε τιμές ανά χαρακτηριστικό μέσω του `specCellMap` */
  | { kind: "specCell" }
  /** κατάσταση του προμηθευτή (Active / Obsolete): τα καταργημένα δεν δημιουργούνται, τα υπάρχοντα προτείνονται για απενεργοποίηση (`statusMap`) */
  | { kind: "supplierStatus" }
  /** κελί με πολλές τιμές μαζί («10.6 x 9.4 x 15.8», «1200W/230V»): χωρίς `decode` από τον χρήστη δεν γράφει τίποτα */
  | { kind: "composite"; decode?: CompositeDecode }
  | { kind: "ignore" };

/** Σφάλμα με μήνυμα για τον χρήστη (ελληνικά, ασφαλές να φανεί)· κάθε άλλο σφάλμα δείχνεται ως γενικό μήνυμα. */
export class UserError extends Error {
  constructor(message: string) { super(message); this.name = "UserError"; }
}

export type ForeignRow = {
  rowNo: number; // αριθμός γραμμής στο Excel (1-based)
  fields: Partial<Record<FieldKey, string>>;
  specs: Record<string, string>;
  /** «Μόνο στο site»: χαρακτηριστικά που γράφονται μόνο στη βάση μας (Spec), ποτέ στο SoftOne */
  siteSpecs?: Record<string, string>;
  media: { image: string[]; banner: string[]; video: string[] };
  brandId: string | null;
  /** το κείμενο της στήλης μάρκας όπως ήταν στο αρχείο — για αναζήτηση Icecat/EPREL όταν η μάρκα δεν έχει (ακόμη) αντιστοίχιση */
  brandRaw?: string;
  categoryId: string | null;
  /** η τιμή της στήλης κατηγορίας όπως ήταν στο αρχείο (για τον καταρράκτη και τη μνήμη κατηγοριών) */
  categoryRaw?: string;
  /** από πού ήρθε η κατηγορία: στήλη του αρχείου ή κατηγορία του φύλλου (όχι πρόταση που δέχτηκε ο χρήστης) */
  /** από πού ήρθε η κατηγορία: στήλη/διαδρομή, φύλλο, ή επιλογή ανά είδος στην προεπισκόπηση (ξαναλλάζει) */
  categorySrc?: "column" | "sheet" | "row";
  /** Μονάδα μέτρησης (Unit) για νέα είδη· null = από αδελφό είδος της ομάδας */
  unitId: string | null;
  /** Εμπορική σήμανση (ItemMark / MTRMARK)· null = από αδελφό είδος της ίδιας μάρκας */
  markId: string | null;
  cost: string | null; // ακατέργαστο κείμενο — η μετατροπή σε αριθμό γίνεται στο επόμενο στάδιο
  rrp: string | null;
  /** τιμή web του αρχείου (τελική, με ΦΠΑ) και αρχική/διαγραμμένη τιμή web — ακατέργαστο κείμενο, όπως cost/rrp */
  webPrice?: string | null;
  initialPrice?: string | null;
  /** κατάσταση διαθεσιμότητας του προμηθευτή (in-stock | low | order | unavailable) μετά την αντιστοίχιση */
  supplierAvail?: string | null;
  /** κατάσταση του προμηθευτή μετά την αντιστοίχιση (`statusMap`, αλλιώς αυτόματη αναγνώριση) */
  supplierStatus?: "active" | "obsolete" | null;
  /** barcode που χάλασε από το Excel («5,21302E+12»): δεν είναι barcode, μόνο τα ψηφία που έμειναν (`sciCompatible`) για το Icecat στα νέα */
  barcodeHint?: string;
  /** προειδοποιήσεις της ανάγνωσης (αμφίσημο ποσό, διαστάσεις με υποθετική σειρά/μονάδα) — περνούν στη γραμμή του σχεδίου */
  warnings?: string[];
  /** γραμμή χωρίς κατηγορία: τα κελιά χαρακτηριστικών (και «Ετικέτα: τιμή» της περιγραφής, `desc`) περιμένουν την κατηγορία του καταρράκτη (`applyCellsLater`) */
  cellsLater?: { cells: string[]; desc?: true };
};

/** Γραμμή του σχεδίου για ποσό «1.299» / «1,299»: διαβάζεται όπως πάντα (parseMoney), αλλά δεν αποφασίζεται σιωπηλά. */
export const ambiguousPriceNote = (v: string) => `Η τιμή “${v}” είναι αμφίσημη (${v} ή ${v.replace(/[.,]/g, "")}) — έλεγξέ την`;
/** Στήλη ή ετικέτα με πολλές τιμές που δεν αποκωδικοποιήθηκε (σειρά/μονάδα άγνωστη): δεν γράφεται τίποτα, η γραμμή το λέει. */
export const decodeNote = (name: string, what: "στήλη" | "ετικέτα" = "στήλη") => `Η ${what} «${name}» θέλει αποκωδικοποίηση (ποια τιμή είναι τι, σε ποια μονάδα) — δεν γράφτηκε`;
/** Η μονάδα κάθε στόχου-πεδίου του σύνθετου κελιού (τα χαρακτηριστικά παίρνουν το κομμάτι όπως είναι). */
export const COMPOSITE_UNITS: Record<string, string> = { "field:widthCm": "cm", "field:heightCm": "cm", "field:lengthCm": "cm", "field:weightKg": "kg", "field:grossWeightKg": "kg" };
const warn = (row: ForeignRow, w: string) => { if (!row.warnings?.includes(w)) (row.warnings ??= []).push(w); };

// ---------- Αποθηκευμένες αντιστοιχίσεις ----------

/** sheetBrandId / sheetCategoryId / sheetUnitId / sheetMarkId: μάρκα, κατηγορία, μονάδα και εμπορική σήμανση για ΟΛΟ το φύλλο, όταν η γραμμή δεν έχει τιμή στη στήλη (ή δεν υπάρχει στήλη — π.χ. τιμοκατάλογος μίας μάρκας, feed όπου όλα είναι τεμάχια). */
type SheetDefaults = { sheetBrandId?: string | null; sheetCategoryId?: string | null; sheetUnitId?: string | null; sheetMarkId?: string | null };
/** Αντιστοιχίσεις τιμή-προς-τιμή: η τιμή του αρχείου → δικό μας id (null = ο χρήστης την άφησε χωρίς αντιστοίχιση). */
type ValueMaps = { brandMap: Record<string, string | null>; categoryMap: Record<string, string | null>; unitMap?: Record<string, string | null>; markMap?: Record<string, string | null>; availMap?: Record<string, string | null>; statusMap?: Record<string, "active" | "obsolete" | null> };
/** Ένα κομμάτι σύνθετου πεδίου: στήλη του αρχείου, η μάρκα της γραμμής ή σταθερό κείμενο. */
export type ComposePart = { kind: "col"; col: number } | { kind: "brand" } | { kind: "text"; text: string };
/** Σύνθετο πεδίο: τα κομμάτια ενώνονται με κενό (τα κενά παραλείπονται) και γράφονται στον στόχο — υπερισχύει της απλής στήλης. */
export type ComposeField = { target: { kind: "field"; key: "name" | "shortDesc" | "descText" } | { kind: "spec"; label: string }; parts: ComposePart[] };
/**
 * Χαρακτηριστικά ανά κατηγορία: για τις γραμμές της κατηγορίας `categoryId`, η στήλη → όνομα χαρακτηριστικού της ομάδας της.
 * Η ίδια στήλη μπορεί να είναι άλλο χαρακτηριστικό σε άλλη κατηγορία (π.χ. «Χωρητικότητα σε lt» / «Χωρητικότητα»).
 */
export type CatSpecs = Record<string, Record<number, string>>;
export type MappingConfig = {
  columns: Record<number, Target>; compose?: ComposeField[]; catSpecs?: CatSpecs;
  /** κατηγορία ανά γραμμή (αριθμός γραμμής Excel → id), από τις προτάσεις AI που δέχτηκε ο χρήστης — μόνο γι' αυτό το αρχείο, δεν αποθηκεύεται */
  rowCats?: Record<number, string>;
  specCellMap?: SpecCellMap;
  /** γραμμές «Ετικέτα: τιμή» της περιγραφής → χαρακτηριστικά, με την ίδια αντιστοίχιση ετικετών (`specCellMap`) */
  specsFromDesc?: boolean;
  /** κατηγορία από πολλές στήλες (π.χ. Group / Category / SubCategory1 / SubCategory2), με τη σειρά τους → «A > B > C» */
  pathColumns?: number[];
  /** ετικέτα του κελιού (labelNorm) με σύνθετη τιμή («Διαστάσεις: 10 x 20 x 30») → η αποκωδικοποίηση που επιβεβαίωσε ο χρήστης */
  specCellDecode?: Record<string, CompositeDecode>;
  /** ομάδα → χαρακτηριστικό → valueNorm τιμής του αρχείου → η δική μας τιμή («Σε υπάρχουσα…» του πίνακα «Τιμές») — μόνο γι' αυτό το αρχείο */
  specValueMap?: SpecValueMap;
  /** ομάδα → labelNorm ετικέτας του ICECAT → χαρακτηριστικό | "ignore": οι βέβαιες και όσες δέχτηκε ο χρήστης στο βήμα «Χαρακτηριστικά»
   *  (οι προτάσεις χωρίς έγκριση δεν γεμίζουν) — μόνο γι' αυτό το αρχείο */
  icecatMap?: SpecCellMap;
  /** τιμές της στήλης κατηγορίας / διαδρομές («A > B») που ο χρήστης εξαίρεσε: οι γραμμές τους δεν μπαίνουν καθόλου — μόνο γι' αυτό το αρχείο */
  excludeCats?: string[];
  /** ομάδα → ψευδο-ετικέτα «Λέξη του ονόματος: X» (labelNorm) → οι δικές μας τιμές που βρέθηκαν στα ονόματα/περιγραφές· γράφουν μόνο
   *  αν η ψευδο-ετικέτα έχει στόχο στο `specCellMap` (ο χρήστης πάτησε «Δέξου» ή τη θυμάται η μνήμη) — μόνο γι' αυτό το αρχείο */
  specNameWords?: Record<string, Record<string, string[]>>;
} & ValueMaps & SheetDefaults;
export type SpecValueMap = Record<string, Record<string, Record<string, string>>>;
/** Ομάδα (groupS1Id) → labelNorm ετικέτας → όνομα χαρακτηριστικού | "ignore" (παράλειψη) | "desc" (γραμμή «Ετικέτα: τιμή» στην περιγραφή)
 *  | "site" (μόνο στη βάση μας με το όνομα της ετικέτας, ποτέ στο SoftOne). */
export type SpecCellMap = Record<string, Record<string, string | "ignore" | "desc" | "site">>;
/** Ό,τι αποθηκεύεται: οι στήλες με κλειδί την κανονικοποιημένη επικεφαλίδα (όχι θέση), ώστε να ισχύουν και όταν αλλάζει η σειρά. */
/** Οι επιλογές τιμής του βήματος 3 (από ποια στήλη, αν έχει ΦΠΑ, markup) — αποθηκεύονται μαζί με την αντιστοίχιση. */
export type SavedPrice = { priceMode: "cost" | "retail"; vatIncluded: boolean; markupPercent: number | null };
/** Στο αποθηκευμένο σύνθετο πεδίο η στήλη είναι κλειδί επικεφαλίδας (όχι θέση), όπως στο `columns`. */
type SavedPart = { kind: "col"; col: string } | { kind: "brand" } | { kind: "text"; text: string };
export type SavedConfig = { columns: Record<string, Target>; compose?: { target: ComposeField["target"]; parts: SavedPart[] }[]; catSpecs?: Record<string, Record<string, string>>; specCellMap?: SpecCellMap; specCellDecode?: Record<string, CompositeDecode>; specsFromDesc?: boolean; pathColumns?: string[]; /** εξαιρεμένες διαδρομές (τα είδη τους δεν εισάγονται) */ excludeCats?: string[] } & ValueMaps & SheetDefaults & { price?: SavedPrice };
const sheetDefaults = (c: SheetDefaults): SheetDefaults => ({ ...(c.sheetBrandId ? { sheetBrandId: c.sheetBrandId } : {}), ...(c.sheetCategoryId ? { sheetCategoryId: c.sheetCategoryId } : {}), ...(c.sheetUnitId ? { sheetUnitId: c.sheetUnitId } : {}), ...(c.sheetMarkId ? { sheetMarkId: c.sheetMarkId } : {}) });
/** Οι χάρτες τιμών όπως ταξιδεύουν μαζί (αποθήκευση ↔ χρήση)· μόνο όσοι έχουν περιεχόμενο αποθηκεύονται. */
const valueMaps = (c: ValueMaps): ValueMaps => ({ brandMap: c.brandMap ?? {}, categoryMap: c.categoryMap ?? {}, ...(c.unitMap && Object.keys(c.unitMap).length ? { unitMap: c.unitMap } : {}), ...(c.markMap && Object.keys(c.markMap).length ? { markMap: c.markMap } : {}), ...(c.availMap && Object.keys(c.availMap).length ? { availMap: c.availMap } : {}), ...(c.statusMap && Object.keys(c.statusMap).length ? { statusMap: c.statusMap } : {}) });

/** Κλειδί ανά στήλη: κανονικοποιημένη επικεφαλίδα (όπως στο headerSignature)· η 2η, 3η… ίδια επικεφαλίδα παίρνει «#2», «#3»· κενή → null. */
function headerKeys(headers: string[]): (string | null)[] {
  const seen = new Map<string, number>();
  return headers.map((h) => {
    const k = headKey(h);
    if (!k) return null;
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    return n === 1 ? k : `${k}#${n}`;
  });
}

/** Στήλες με δείκτη → στήλες με κλειδί επικεφαλίδας (για αποθήκευση). */
export function configToSaved(config: MappingConfig, headers: string[]): SavedConfig {
  const keys = headerKeys(headers);
  const columns: Record<string, Target> = {};
  for (const [i, t] of Object.entries(config.columns)) { const k = keys[Number(i)]; if (k) columns[k] = t; }
  const compose = (config.compose ?? []).map((f) => ({ target: f.target, parts: f.parts.flatMap((p): SavedPart[] => (p.kind !== "col" ? [p] : keys[p.col] ? [{ kind: "col", col: keys[p.col]! }] : [])) }));
  const catSpecs = Object.entries(config.catSpecs ?? {}).map(([cat, m]) => [cat, Object.fromEntries(Object.entries(m).flatMap(([i, l]) => (keys[Number(i)] ? [[keys[Number(i)]!, l]] : [])))] as const).filter(([, m]) => Object.keys(m).length);
  const path = (config.pathColumns ?? []).flatMap((i) => (keys[i] ? [keys[i]!] : []));
  return { columns, ...(compose.length ? { compose } : {}), ...(catSpecs.length ? { catSpecs: Object.fromEntries(catSpecs) } : {}), ...(config.specCellMap && Object.keys(config.specCellMap).length ? { specCellMap: config.specCellMap } : {}), ...(config.specCellDecode && Object.keys(config.specCellDecode).length ? { specCellDecode: config.specCellDecode } : {}), ...(config.specsFromDesc ? { specsFromDesc: true } : {}), ...(path.length ? { pathColumns: path } : {}), ...(config.excludeCats?.length ? { excludeCats: config.excludeCats } : {}), ...valueMaps(config), ...sheetDefaults(config) };
}

/** Αποθηκευμένη αντιστοίχιση → δείκτες στηλών για τις επικεφαλίδες ΑΥΤΟΥ του αρχείου· άγνωστες επικεφαλίδες μένουν χωρίς στόχο. */
export function configForHeaders(saved: SavedConfig, headers: string[]): MappingConfig {
  const columns: Record<number, Target> = {};
  const keys = headerKeys(headers);
  keys.forEach((k, i) => { const t = k ? saved.columns[k] : undefined; if (t) columns[i] = t; });
  // Κομμάτι-στήλη που δεν υπάρχει σε αυτό το αρχείο απλώς φεύγει· σύνθετο πεδίο χωρίς κομμάτια δεν κρατιέται
  const compose = (saved.compose ?? []).map((f) => ({ target: f.target, parts: f.parts.flatMap((p): ComposePart[] => (p.kind !== "col" ? [p] : keys.includes(p.col) ? [{ kind: "col", col: keys.indexOf(p.col) }] : [])) })).filter((f) => f.parts.length);
  const catSpecs = Object.entries(saved.catSpecs ?? {}).map(([cat, m]) => [cat, Object.fromEntries(Object.entries(m).flatMap(([k, l]) => (keys.includes(k) ? [[keys.indexOf(k), l]] : [])))] as const).filter(([, m]) => Object.keys(m).length);
  // διαδρομή κατηγορίας: κρατιέται μόνο αν υπάρχουν ΟΛΕΣ οι στήλες της (μισή διαδρομή θα έδινε άλλα κλειδιά στο categoryMap)
  const path = (saved.pathColumns ?? []).map((k) => keys.indexOf(k));
  return { columns, ...(compose.length ? { compose } : {}), ...(catSpecs.length ? { catSpecs: Object.fromEntries(catSpecs) } : {}), ...(saved.specCellMap && Object.keys(saved.specCellMap).length ? { specCellMap: saved.specCellMap } : {}), ...(saved.specCellDecode && Object.keys(saved.specCellDecode).length ? { specCellDecode: saved.specCellDecode } : {}), ...(saved.specsFromDesc ? { specsFromDesc: true } : {}), ...(path.length && !path.includes(-1) ? { pathColumns: path } : {}), ...(saved.excludeCats?.length ? { excludeCats: saved.excludeCats } : {}), ...valueMaps(saved), ...sheetDefaults(saved) };
}

/** Μοτίβα ανά στόχο, με σειρά: τα πιο ειδικά πρώτα. `w` = ολόκληρη λέξη (λατινικά/σύντομα), `s` = υπο-συμβολοσειρά. */
const RULES: { target: Target; w?: string[]; s?: string[] }[] = [
  { target: { kind: "field", key: "weightKg" }, w: ["weight"], s: ["βαρος"] }, // πριν το «net» (Net weight ≠ κόστος)
  { target: { kind: "media", type: "banner" }, w: ["banner"], s: ["μπανερ"] },
  { target: { kind: "media", type: "video" }, w: ["video"], s: ["βιντεο"] },
  { target: { kind: "media", type: "image" }, w: ["image", "img", "photo", "picture", "pic"], s: ["φωτογραφι", "εικονα", "εικονες", "εικονας"] },
  { target: { kind: "field", key: "factoryCode" }, w: ["mpn", "model", "part"], s: ["κωδικος κατασκευαστη", "κωδ κατασκευαστη", "manufacturer code", "manufacturer part", "partnumber", "mfr", "μοντελο"] },
  { target: { kind: "field", key: "barcode" }, w: ["ean", "barcode", "gtin", "upc"], s: ["μπαρκοντ"] },
  { target: { kind: "brand" }, w: ["brand", "manufacturer"], s: ["μαρκα", "κατασκευαστη", "εταιρεια", "εταιρια"] },
  { target: { kind: "category" }, w: ["category"], s: ["κατηγορια", "category"] }, // «MainCategory», «SubCategory» → επίπεδα διαδρομής
  { target: { kind: "cost" }, w: ["cost", "net", "dealer", "χονδρικη"], s: ["κοστος", "τιμη αγορας", "τιμη κτησης", "τιμη χονδρικης", "τιμη μοναδος", "unit price"] },
  { target: { kind: "initialPrice" }, s: ["αρχικη τιμη web", "διαγραμμενη τιμη", "τιμη προ εκπτωσης"] }, // ΠΡΙΝ από την τιμή web: «τιμη web» πιάνει και αυτήν
  { target: { kind: "webPrice" }, s: ["τιμη web", "τιμη eshop", "τιμη e-shop", "web price", "τελικη τιμη"] }, // ΠΡΙΝ από τη λιανική: είναι η τιμή μας, όχι του προμηθευτή
  { target: { kind: "rrp" }, w: ["rrp", "msrp", "pvp"], s: ["λιανικη", "τιμη πωλησης"] },
  // ΜΕΤΑ τις τιμές: «Unit price» / «Τιμή μονάδος» είναι κόστος, όχι μονάδα μέτρησης
  { target: { kind: "unit" }, w: ["uom", "μοναδα"], s: ["μοναδα μετρησης", "μον μετρησης", "unit of measure"] },
  { target: { kind: "field", key: "extWarranty" }, s: ["επεκταση εγγυησης", "extended warranty"] }, // ΠΡΙΝ από την εγγύηση: «εγγυηση» πιάνει και αυτή την επικεφαλίδα
  { target: { kind: "field", key: "guaranteeMonths" }, w: ["warranty", "guarantee"], s: ["εγγυηση"] },
  { target: { kind: "field", key: "availText" }, s: ["κειμενο διαθεσιμοτητας", "availability text"] }, // ΠΡΙΝ τη «διαθεσιμότητα»: είναι το κείμενο του site, όχι κατάσταση αποθέματος
  { target: { kind: "availability" }, w: ["availability", "stockstatus"], s: ["διαθεσιμοτητα", "stock status", "κατασταση αποθεματος"] },
  { target: { kind: "field", key: "webName" }, s: ["περιγραφη για web", "webname", "web name", "τιτλος eshop", "τιτλος e-shop"] }, // ΠΡΙΝ από όνομα/περιγραφή: «Περιγραφή για Web» είναι ο τίτλος του site
  { target: { kind: "field", key: "shortDesc" }, s: ["συντομη περιγραφη", "short description"] },
  { target: { kind: "field", key: "name" }, w: ["name", "title"], s: ["περιγραφη ειδους", "ονομα", "τιτλος", "ονομασια", "product description"] },
  { target: { kind: "field", key: "descText" }, w: ["description"], s: ["περιγραφη"] },
];
// Ο «κωδικός» είναι κλειδί αντιστοίχισης: μόνο ακριβώς αυτές οι επικεφαλίδες τον δίνουν — «Κωδικός χρώματος» ή του προμηθευτή ΟΧΙ.
const CODE_HEADERS = new Set(["κωδικος", "κωδ", "code", "sku", "κωδικος ειδους", "κωδ ειδους", "item code", "product code", "κωδικος προιοντος"]);

/** Πρόταση στόχου για μια επικεφαλίδα (ο χρήστης μπορεί πάντα να την αλλάξει). Τελικοί αριθμοί π.χ. «Φωτογραφία 2» αγνοούνται. */
export const suggestTarget = (header: string, /** δείγματα κελιών της στήλης — για να αναγνωριστεί κελί με πολλά χαρακτηριστικά ή το περιεχόμενο */ samples?: string[]): Target => specCellHeader(header, samples) ?? byContent(suggest(header), samples) ?? { kind: "ignore" };

/** Περιεχόμενο που λέει με σιγουριά τι είναι η στήλη → στόχος, και οι προτάσεις επικεφαλίδας που μπορεί να διαψεύσει. */
const CONTENT: Partial<Record<ValueGuess, { target: Target; over: string[] }>> = {
  barcode: { target: { kind: "field", key: "barcode" }, over: ["field:code", "field:factoryCode"] }, // «PartNumber» με EAN
  "url-image": { target: { kind: "media", type: "image" }, over: [] },
  // σελίδες προϊόντων αντί για φωτογραφίες: στην προεπισκόπηση ανοίγουμε τη σελίδα και παίρνουμε τις φωτογραφίες της (`page-photos`)
  "url-page": { target: { kind: "media", type: "image" }, over: [] },
  "spec-cell": { target: { kind: "specCell" }, over: [] }, // όχι πάνω από «Περιγραφή»: το κείμενο εκτός ζευγών θα χανόταν
  status: { target: { kind: "supplierStatus" }, over: ["availability"] },
  // «a x b x c»: ποια διάσταση είναι ποια (και σε ποια μονάδα) το λέει ο χρήστης — ένα αριθμητικό πεδίο δεν χωρά τρεις τιμές
  dims: { target: { kind: "composite" }, over: ["field:widthCm", "field:heightCm", "field:lengthCm", "field:weightKg"] },
};
const COMPOSITE = { target: { kind: "composite" } as Target, over: ["field:widthCm", "field:heightCm", "field:lengthCm", "field:weightKg", "field:guaranteeMonths"] };
const targetKey = (t: Target) => (t.kind === "field" ? `field:${t.key}` : t.kind);
/** Η επικεφαλίδα δεν αναγνωρίστηκε (ή αγνοείται) ή το περιεχόμενο τη διαψεύδει → στόχος από το `guessFromValues`. */
function byContent(fromHeader: Target | null, samples?: string[]): Target | null {
  if (!samples?.length) return fromHeader;
  const c = CONTENT[guessFromValues(samples).guess] ?? (detectComposite(samples) ? COMPOSITE : undefined);
  if (!c) return fromHeader;
  return !fromHeader || fromHeader.kind === "ignore" || c.over.includes(targetKey(fromHeader)) ? c.target : fromHeader;
}
const SPEC_CELL_HEADERS = new Set(["χαρακτηριστικα", "specifications", "specification", "specs", "τεχνικα χαρακτηριστικα", "features", "περιγραφη τεχνικη"]);
/** «Χαρακτηριστικά» κ.ά. → specCell, μόνο όταν τα δείγματα δίνουν ≥ 2 ζεύγη ετικέτα: τιμή· χωρίς δείγματα δεν μαντεύεται. */
function specCellHeader(header: string, samples?: string[]): Target | null {
  if (!samples || !SPEC_CELL_HEADERS.has(norm(txt(header)))) return null;
  return samples.some((c) => parseSpecCell(c).pairs.length >= 2) ? { kind: "specCell" } : null;
}
/** Επικεφαλίδα που δεν αναγνωρίστηκε καθόλου (όχι όσες αγνοούνται εν γνώσει μας, π.χ. ΦΠΑ) — ο οδηγός ρωτά τον χρήστη τι είναι. */
export const unknownHeader = (header: string): boolean => suggest(header) === null;

function suggest(header: string): Target | null {
  const h = norm(txt(header).replace(/[.,/\\\-_()]+/g, " ")).replace(/ ?\d+$/, "").replace(/(?<=[a-zα-ω])\d+(?=\W|$)/g, "");
  if (!h) return { kind: "ignore" };
  const words = h.split(/[^a-zα-ω0-9]+/).filter(Boolean);
  const has = (...ws: string[]) => ws.some((w) => words.includes(w));
  // Προτεινόμενη λιανική ΠΡΙΝ από τον κανόνα του ΦΠΑ: «Λιανική με ΦΠΑ», «ΤΛΤ», «Retail price» είναι ΤΛΤ, όχι στήλη για αγνόηση
  if (has("rrp", "msrp", "pvp", "retail", "τλτ") || h.includes("λιανικ")) return { kind: "rrp" };
  if (has("vat", "φπα")) return { kind: "ignore" }; // «Κατηγορία ΦΠΑ» δεν είναι κατηγορία προϊόντος
  if ((has("supplier", "vendor") || h.includes("προμηθευτ")) && (has("code", "sku", "κωδ", "κωδικος") || h.includes("κωδικ"))) return { kind: "ignore" }; // ο κωδικός του προμηθευτή δεν είναι δικός μας
  if (has("model") && has("name", "title")) return { kind: "field", key: "name" };
  if (h === "mtrl") return { kind: "field", key: "mtrl" }; // τα δικά μας templates (και το αρχείο πολυμέσων) το έχουν πρώτη στήλη
  if (h === "εχει ηδη") return { kind: "ignore" }; // ενημερωτική στήλη του δικού μας αρχείου πολυμέσων
  // Διαστάσεις: τα πεδία μας είναι σε εκατοστά — επικεφαλίδα με άλλη μονάδα (mm, m, ίντσες) δεν μαντεύεται, ρωτιέται
  const dim = h.includes("πλατος") || has("width") ? "widthCm" : h.includes("υψος") || has("height") ? "heightCm" : h.includes("βαθος") || h.includes("μηκος") || has("depth", "length") ? "lengthCm" : null;
  if (dim) return has("mm", "m", "χιλ", "χιλιοστα", "inch", "in", "ιντσες") ? null : { kind: "field", key: dim };
  // μικτό βάρος / βάρος συσκευασίας ΠΡΙΝ το γενικό «βάρος» (που είναι το καθαρό): «Gross weight», «Μικτό βάρος», «Βάρος συσκευασίας»
  if (/gross|μικτ|packag|συσκευασ|shipping/.test(h) && /weight|βαρο/.test(h)) return { kind: "field", key: "grossWeightKg" };
  for (const r of RULES) {
    if (r.w?.some((w) => words.includes(w))) return r.target;
    if (r.s?.some((s) => h.includes(norm(s)))) return r.target;
  }
  return CODE_HEADERS.has(h) ? { kind: "field", key: "code" } : null;
}

// ---------- Διαθεσιμότητα προμηθευτή ----------

/**
 * Πρόταση κατάστασης για μια τιμή διαθεσιμότητας του feed («Διαθέσιμο», «Μη Διαθέσιμο», «Μικρό Απόθεμα», «Κατόπιν
 * παραγγελίας», «In stock»…). null = δεν αναγνωρίζεται — ο χρήστης τη διαλέγει στο βήμα «Διαθεσιμότητα».
 */
export function guessAvail(v: string): "in-stock" | "low" | "order" | "unavailable" | null {
  const t = norm(v);
  if (!t) return null;
  // αριθμός = απόθεμα / σημαία 1-0 («availability: 1»): 0 = χωρίς απόθεμα, θετικός = διαθέσιμο
  if (/^\d+([.,]0+)?$/.test(t)) return Number(t.replace(",", ".")) > 0 ? "in-stock" : "unavailable";
  if (/(^| )(μη|δεν|χωρις|out)( |$)|εξαντλ|unavailable|not available|sold ?out|discontinu/.test(t)) return "unavailable";
  if (/μικρο|χαμηλ|περιορισμεν|λιγα|low|limited|few/.test(t)) return "low";
  if (/παραγγελ|αναμεν|ερχεται|order|backorder|preorder|ημερ|days|εβδομαδ/.test(t)) return "order";
  if (/διαθεσιμ|αμεσα|σε αποθεμα|in stock|available|yes|ναι/.test(t)) return "in-stock";
  return null;
}

// ---------- Γραμμές ----------

const URL_SPLIT = /[\s,;|]+/;
const urls = (cell: string) => cell.split(URL_SPLIT).filter((u) => /^https?:\/\/\S+$/i.test(u));

/**
 * Μετατρέπει τον πίνακα (μετά την επικεφαλίδα) σε γραμμές εισαγωγής. Κενές γραμμές (όλες οι αντιστοιχισμένες στήλες κενές) παραλείπονται.
 * Κενό κελί μάρκας/κατηγορίας (ή καμία τέτοια στήλη) → μάρκα/κατηγορία του φύλλου· τιμή που ο χρήστης άφησε χωρίς αντιστοίχιση μένει null.
 */
/**
 * Κωδικοί για Icecat / EPREL από γραμμή του αρχείου: MPN = κωδικός κατασκευαστή, μάρκα = η δική μας, αλλιώς το κείμενο της στήλης.
 * Χωρίς μάρκα το Icecat δεν ψάχνει με MPN — και στο βήμα 2 οι μάρκες δεν έχουν ακόμη αντιστοίχιση (γίνεται στο βήμα 3).
 */
export const enrichIdsOf = (r: ForeignRow, ourBrand?: string | null) => ({
  code: (r.fields.code ?? "").trim() || (r.fields.factoryCode ?? "").trim(), model: (r.fields.factoryCode ?? "").trim() || null, brand: ourBrand || r.brandRaw || "",
});

export function toRows(matrix: string[][], headerRow: number, config: MappingConfig, /** όνομα δικής μας μάρκας — για το κομμάτι «Μάρκα» των σύνθετων πεδίων */ brandName?: (id: string) => string | undefined, /** ομάδα χαρακτηριστικών (groupS1Id) μιας κατηγορίας — για τη στήλη `specCell`· χωρίς αυτήν το κελί αγνοείται */ groupOf?: (categoryId: string) => number | null | undefined): ForeignRow[] {
  const cols = Object.entries(config.columns).map(([i, t]) => [Number(i), t] as const).filter(([, t]) => t.kind !== "ignore").sort((a, b) => a[0] - b[0]);
  const out: ForeignRow[] = [];
  const excluded = new Set(config.excludeCats ?? []);
  const head = (i: number) => txt(matrix[headerRow]?.[i]) || `Στήλη ${i + 1}`;
  // Μορφή αριθμών ανά στήλη τιμής (1.234,50 ή 1,234.50), από όλες τις γραμμές. Τα αμφίσημα «1.299» / «1,299» ΔΕΝ τα
  // αποφασίζει η μορφή: μένουν όπως ήταν (το parseMoney τα διαβάζει όπως πάντα) και η γραμμή παίρνει προειδοποίηση.
  const fmt = new Map(cols.filter(([, t]) => t.kind === "cost" || t.kind === "rrp" || t.kind === "webPrice" || t.kind === "initialPrice").map(([i]) => [i, detectNumFormat(matrix.slice(headerRow + 1).map((l) => txt(l?.[i])))]));
  const money = (row: ForeignRow, c: string, i: number) => {
    if (ambiguousAmount(c)) { warn(row, ambiguousPriceNote(c.trim())); return c; }
    const n = parseNumber(c, fmt.get(i) ?? "el");
    return n != null && n > 0 ? numCell(n) ?? c : c;
  };
  for (let r = headerRow + 1; r < matrix.length; r++) {
    const line = matrix[r] ?? [];
    const cells = cols.map(([i, t]) => [t, txt(line[i]), i] as const);
    if (cells.every(([, c]) => !c) && !config.compose?.some((f) => f.parts.some((p) => p.kind === "col" && txt(line[p.col])))) continue;
    const row: ForeignRow = { rowNo: r + 1, fields: {}, specs: {}, media: { image: [], banner: [], video: [] }, brandId: config.sheetBrandId ?? null, categoryId: config.sheetCategoryId ?? null, ...(config.sheetCategoryId ? { categorySrc: "sheet" as const } : {}), unitId: config.sheetUnitId ?? null, markId: config.sheetMarkId ?? null, cost: null, rrp: null };
    const specCells: string[] = [];
    let fromCol = false;
    for (const [t, c, i] of cells) {
      if (!c) continue;
      switch (t.kind) {
        // barcode που το Excel χάλασε («1,21E+12»): ούτε εύρεση ούτε εγγραφή (το οδηγός το λέει για όλη τη στήλη)· μένει το ίχνος για το Icecat
        case "field":
          if (t.key === "barcode" && brokenBarcode(c)) row.barcodeHint ??= c;
          else if (!row.fields[t.key]) row.fields[t.key] = c;
          break;
        case "composite": {
          if (!t.decode) { warn(row, decodeNote(head(i))); break; }
          writeDecoded(row, head(i), c, t.decode);
          break;
        }
        case "spec": if (t.site) (row.siteSpecs ??= {})[t.label] = c; else row.specs[t.label] = c; break;
        case "media": row.media[t.type].push(...urls(c)); break;
        // Object.hasOwn: τιμή «constructor» / «toString» δεν είναι ιδιότητα του prototype
        case "brand": row.brandId = Object.hasOwn(config.brandMap, c) ? config.brandMap[c] ?? null : null; row.brandRaw = c; break;
        case "category": row.categoryId = Object.hasOwn(config.categoryMap, c) ? config.categoryMap[c] ?? null : null; row.categoryRaw = c; row.categorySrc = row.categoryId ? "column" : undefined; fromCol = true; break;
        // Μονάδα / σήμανση: τιμή χωρίς αντιστοίχιση ΔΕΝ ακυρώνει την επιλογή του φύλλου — είναι συμπλήρωμα, όχι κλειδί
        case "unit": row.unitId = (config.unitMap && Object.hasOwn(config.unitMap, c) ? config.unitMap[c] : null) ?? row.unitId; break;
        case "mark": row.markId = (config.markMap && Object.hasOwn(config.markMap, c) ? config.markMap[c] : null) ?? row.markId; break;
        case "specCell": specCells.push(c); break;
        case "cost": row.cost = money(row, c, i); break;
        case "rrp": row.rrp = money(row, c, i); break;
        case "webPrice": row.webPrice = money(row, c, i); break;
        case "initialPrice": row.initialPrice = money(row, c, i); break;
        case "supplierStatus": row.supplierStatus = (config.statusMap && Object.hasOwn(config.statusMap, c) ? config.statusMap[c] : guessStatus(c)) ?? null; break;
        // τιμή χωρίς αντιστοίχιση: η αυτόματη πρόταση (Διαθέσιμο / Μικρό απόθεμα / …), αλλιώς τίποτα
        case "availability": row.supplierAvail = (config.availMap && Object.hasOwn(config.availMap, c) ? config.availMap[c] : guessAvail(c)) ?? null; break;
      }
    }
    if (config.compose?.length) {
      // Μάρκα: η δική μας (μετά την αντιστοίχιση ή του φύλλου), αλλιώς το κείμενο της στήλης μάρκας του αρχείου
      const rawBrand = cells.find(([t, c]) => t.kind === "brand" && c)?.[1] ?? "";
      const brand = (row.brandId && brandName?.(row.brandId)) || rawBrand;
      for (const f of config.compose) {
        const v = composeValue(f.parts, line, brand, f.target.kind === "field" && f.target.key === "name");
        if (!v) continue;
        if (f.target.kind === "spec") row.specs[f.target.label] = v; else row.fields[f.target.key] = v;
      }
    }
    if (config.pathColumns?.length) {
      const raw = config.pathColumns.map((i) => txt(line[i])).filter(Boolean).join(" > ");
      if (raw) { row.categoryId = Object.hasOwn(config.categoryMap, raw) ? config.categoryMap[raw] ?? null : null; row.categoryRaw = raw; row.categorySrc = row.categoryId ? "column" : undefined; fromCol = true; }
    }
    if (row.categoryRaw && excluded.has(row.categoryRaw)) continue; // «Εξαίρεση» της διαδρομής: ούτε νέο ούτε ενημέρωση
    // Κατηγορία ανά είδος (βήμα 2, AI): μόνο για γραμμές χωρίς στήλη/διαδρομή κατηγορίας — η ρητή επιλογή διαδρομής δεν σκεπάζεται από
    // παλιότερη πρόταση AI. Η αλλαγή «μόνο για αυτό το είδος» της προεπισκόπησης γράφεται κατευθείαν στις γραμμές (setRowCategories).
    if (!fromCol && config.rowCats?.[row.rowNo]) { row.categoryId = config.rowCats[row.rowNo]; row.categorySrc = undefined; }
    for (const [i, label] of Object.entries((row.categoryId && config.catSpecs?.[row.categoryId]) || {})) { const v = txt(line[Number(i)]); if (v && label) row.specs[label] = v; }
    if (specCells.length) {
      // <li> χωρίς ετικέτα («Ιδανικό για gaming») → γραμμές της περιγραφής
      const text = specCells.flatMap((c) => parseSpecCell(c).text);
      if (text.length) row.fields.descText = [row.fields.descText, ...text].filter(Boolean).join("\n");
      applySpecCells(row, specCells, config.specCellMap, groupOf, false, config.specCellDecode);
    }
    // Τελευταία προτεραιότητα: δική της στήλη > κελί χαρακτηριστικών > περιγραφή
    if (config.specsFromDesc && row.fields.descText) applySpecCells(row, [row.fields.descText], config.specCellMap, groupOf, true, config.specCellDecode);
    // ακόμη πιο χαμηλά: λέξη του ονόματος / της περιγραφής που είναι δική μας τιμή («… Μαύρο» → Χρώμα)
    const ng = row.categoryId ? groupOf?.(row.categoryId) : null;
    if (ng != null) applyNameWords(row, config.specCellMap?.[String(ng)], config.specNameWords?.[String(ng)]);
    // Χωρίς κατηγορία δεν υπάρχει ομάδα: τα κελιά περνούν όταν τη βρει ο καταρράκτης (και δίνουν τις ετικέτες του αποτυπώματος)
    if (!row.categoryId && (specCells.length || (config.specsFromDesc && row.fields.descText))) row.cellsLater = { cells: specCells, ...(config.specsFromDesc ? { desc: true as const } : {}) };
    out.push(row);
  }
  return out;
}

/** Κελιά πολλών χαρακτηριστικών → `specs` (μόνο όπου δεν υπάρχει τιμή από δική της στήλη) ή γραμμές στην περιγραφή. */
/** Σύνθετη τιμή με την αποκωδικοποίηση του χρήστη → πεδία (μόνο κενά) και χαρακτηριστικά· οι προειδοποιήσεις με το όνομα της πηγής. */
function writeDecoded(row: ForeignRow, name: string, cell: string, decode: CompositeDecode) {
  const d = decodeComposite(cell, decode, COMPOSITE_UNITS);
  for (const w of d.warnings) warn(row, `${name}: ${w}`);
  for (const [k, v] of Object.entries(d.values)) {
    if (k.startsWith("spec:")) { if (!row.specs[k.slice(5)]) row.specs[k.slice(5)] = v; }
    else if (k.startsWith("field:") && !row.fields[k.slice(6) as FieldKey]) row.fields[k.slice(6) as FieldKey] = v;
  }
}

function applySpecCells(row: ForeignRow, cells: string[], map: SpecCellMap | undefined, groupOf: ((categoryId: string) => number | null | undefined) | undefined, fromDesc = false, decodes?: Record<string, CompositeDecode>) {
  const g = row.categoryId ? groupOf?.(row.categoryId) : null;
  const m = g != null ? map?.[String(g)] : undefined;
  if (!m) return;
  // «Διαστάσεις» (και οι τρεις άξονες) ΜΕΤΑ τις ετικέτες ενός άξονα: ο άξονας με δική του ετικέτα μετρά πρώτος, οι «Διαστάσεις» γεμίζουν ό,τι λείπει
  const pairs = cells.flatMap((cell) => parseSpecCell(cell).pairs), dimsLast = (p: { label: string }) => Number(m[labelNorm(p.label)] === "field:dims");
  for (const { label, value } of [...pairs].sort((a, b) => dimsLast(a) - dimsLast(b))) {
    const to = m[labelNorm(label)], v = txt(value);
    if (!to || to === "ignore" || !v || !Object.hasOwn(m, labelNorm(label))) continue;
    if (to === "site") { const k = label.trim().replace(/\s*:\s*$/, ""); if (!row.siteSpecs?.[k]) (row.siteSpecs ??= {})[k] = v; continue; }
    const dec = to !== "desc" ? decodes?.[labelNorm(label)] : undefined;
    if (dec) writeDecoded(row, label.trim(), v, dec);
    else if (to === "desc") { if (!fromDesc) row.fields.descText = [row.fields.descText, `${label.trim()}: ${v}`].filter(Boolean).join("\n"); }
    else if (to.startsWith("field:")) labelField(row, to.slice(6), label, v);
    else if (!row.specs[to]) row.specs[to] = v;
  }
}

/**
 * Κατηγορία «μόνο για αυτό το είδος» από την προεπισκόπηση: σε γραμμές χωρίς κατηγορία ή με κατηγορία από στήλη / διαδρομή / φύλλο /
 * προηγούμενη τέτοια επιλογή («row», ώστε να ξαναλλάζει)· όχι πάνω σε πρόταση AI του βήματος 2. `valid` = υπαρκτές κατηγορίες.
 */
export const pickRowCategories = (rows: ForeignRow[], picks: Record<number, string>, valid: Set<string>): ForeignRow[] =>
  rows.map((r) => (picks[r.rowNo] && valid.has(picks[r.rowNo]) && (!r.categoryId || r.categorySrc) ? { ...r, categoryId: picks[r.rowNo], categorySrc: "row" as const } : r));

/**
 * Ποιες επιλογές της προεπισκόπησης γίνονται μνήμη (τιμή στήλης → κατηγορία): μόνο σε γραμμές που ΔΕΝ είχαν κατηγορία (`hadCategory`:
 * όσες είχαν ήδη στην προεπισκόπηση, από οπουδήποτε). Αλλαγή σε είδος που είχε κατηγορία ισχύει μόνο για αυτό το είδος: ένα
 * πλυντήριο-στεγνωτήριο μέσα στα «Πλυντήρια ρούχων» δεν πρέπει να στείλει όλα τα επόμενα «Πλυντήρια ρούχων» αλλού.
 */
export const picksToRemember = (rows: Pick<ForeignRow, "rowNo" | "categoryId" | "categoryRaw">[], picks: Record<number, string>, valid: Set<string>, hadCategory: Set<number>): { value?: string; categoryId: string }[] =>
  rows.filter((r) => picks[r.rowNo] && valid.has(picks[r.rowNo]) && !r.categoryId && !hadCategory.has(r.rowNo)).map((r) => ({ value: r.categoryRaw, categoryId: picks[r.rowNo] }));

/** Τα κλειδιά με τα οποία μια γραμμή βρίσκει το είδος της: διορθώνονται επί τόπου στην προεπισκόπηση, χωρίς νέο ανέβασμα. */
export const FIX_KEYS = ["mtrl", "code", "barcode", "factoryCode"] as const;
export type FixKey = (typeof FIX_KEYS)[number];
/** Τα κλειδιά μιας γραμμής όπως ήρθαν από το αρχείο (όσα έχει). */
export const rowKeys = (r: Pick<ForeignRow, "fields">): Partial<Record<FixKey, string>> =>
  Object.fromEntries(FIX_KEYS.map((k) => [k, r.fields[k]?.trim()] as const).filter(([, v]) => v)) as Partial<Record<FixKey, string>>;
/** Διόρθωση κλειδιών ΜΙΑΣ γραμμής: κενή τιμή = το κλειδί αγνοείται (π.χ. MTRL που δεν υπάρχει). Τίποτα άλλο της γραμμής δεν αλλάζει. */
export const editRowKeys = (rows: ForeignRow[], rowNo: number, patch: Partial<Record<FixKey, string>>): ForeignRow[] =>
  rows.map((r) => {
    if (r.rowNo !== rowNo) return r;
    const fields = { ...r.fields };
    for (const k of FIX_KEYS) if (k in patch) { const v = String(patch[k] ?? "").trim().slice(0, 120); if (v) fields[k] = v; else delete fields[k]; }
    return { ...r, fields };
  });

/** Η κατηγορία βγήκε μετά το toRows (καταρράκτης): τα κελιά της γραμμής περνούν τώρα στην ομάδα της — σε αντίγραφο της γραμμής. */
export function applyCellsLater(row: ForeignRow, groupS1Id: number, map: Record<string, string>, decodes?: Record<string, CompositeDecode>, words?: Record<string, string[]>): ForeignRow {
  if ((!row.cellsLater && !words) || !row.categoryId) return row;
  const r: ForeignRow = { ...row, fields: { ...row.fields }, specs: { ...row.specs } }, m = { [String(groupS1Id)]: map }, g = () => groupS1Id;
  if (row.cellsLater?.cells.length) applySpecCells(r, row.cellsLater.cells, m, g, false, decodes);
  if (row.cellsLater?.desc && r.fields.descText) applySpecCells(r, [r.fields.descText], m, g, true, decodes);
  applyNameWords(r, map, words);
  return r;
}

/** Οι ετικέτες της γραμμής χωρίς κατηγορία (κελιά χαρακτηριστικών + «Ετικέτα: τιμή» της περιγραφής) — για το αποτύπωμα κατηγορίας. */
export const cellLabels = (row: ForeignRow): string[] => [...(row.cellsLater?.cells ?? []), row.fields.descText ?? ""].flatMap((c) => parseSpecCell(c).pairs.map((p) => p.label.trim())).filter(Boolean);

/**
 * Αντιστοίχιση ετικετών για ομάδα που ο χρήστης δεν είδε στο βήμα 3 (η κατηγορία βγήκε στον καταρράκτη): μόνο οι βέβαιες —
 * μνήμη, ίδιο όνομα, συνώνυμο — όχι οι «παρόμοιες», που θέλουν έγκριση.
 */
export function autoCellMap(labels: string[], specNames: string[], memory: Record<string, string | "ignore">): Record<string, string> {
  const specs: TargetDef[] = specNames.map((n) => ({ key: n, name: n }));
  const ms = matchLabels(labels.map((label) => ({ label, count: 1, samples: [] })), [...specs, ...fieldLabelDefs(specs)], memory);
  return Object.fromEntries(ms.flatMap((m, i) => (m.how === "memory" || m.how === "exact" || m.how === "alias") ? [[labelNorm(labels[i]), m.key ?? "ignore"]] : []));
}

/**
 * Ετικέτες του κελιού που γίνονται πεδία του είδους (στόχοι `field:…` του specCellMap). Η μάρκα δεν είναι εδώ: η ετικέτα
 * «Brand» αντιστοιχίζεται σε «ignore» (τη δίνει η στήλη μάρκας). Ονόματα ομάδας που ταιριάζουν ήδη με χαρακτηριστικό τα
 * αφαιρεί το `fieldLabelDefs`.
 */
export const FIELD_LABEL_DEFS: TargetDef[] = [
  { key: "field:guaranteeMonths", name: "Εγγύηση", kind: "field" },
  { key: "field:weightKg", name: "Βάρος", kind: "field" },
  { key: "field:dims", name: "Διαστάσεις", kind: "field" },
  // ένας άξονας ανά ετικέτα (Icecat: «Πλάτος (χωρίς βάση)» «956 mm»)
  { key: "field:widthCm", name: "Πλάτος", aliases: ["Width"], kind: "field" },
  { key: "field:heightCm", name: "Ύψος", aliases: ["Height"], kind: "field" },
  { key: "field:lengthCm", name: "Βάθος", aliases: ["Depth"], kind: "field" },
  { key: "ignore", name: "Μάρκα", aliases: ["Brand", "Κατασκευαστής", "Manufacturer"], kind: "field" },
];
/** Τα πεδία-στόχοι για μια ομάδα: όσα δεν ταιριάζουν ήδη με δικό της χαρακτηριστικό (αλλιώς η ετικέτα θα ήταν αμφίσημη). */
export function fieldLabelDefs(specDefs: TargetDef[]): TargetDef[] {
  const taken = matchLabels(FIELD_LABEL_DEFS.flatMap((d) => [d.name, ...(d.aliases ?? [])]).map((label) => ({ label, count: 1, samples: [] })), specDefs, {});
  // μόνο ίδιο όνομα / συνώνυμο: «Height» δεν συγκρούεται με «Weight» επειδή μοιάζουν γράμματα
  const hit = new Set(taken.filter((m) => m.key && m.how !== "similar").map((m) => labelNorm(m.label)));
  return FIELD_LABEL_DEFS.filter((d) => ![d.name, ...(d.aliases ?? [])].some((x) => hit.has(labelNorm(x))));
}

/** Ποιο πεδίο λέει ένα όνομα ετικέτας (για πρόταση «θέλει ματιά»· η τιμή πρέπει και να διαβάζεται). Συσκευασία: κανένα. */
const FIELD_NAME: [RegExp, string][] = [
  [/^(καθαρο )?βαρο[σς]|weight/, "field:weightKg"], [/εγγυηση|warranty|guarantee/, "field:guaranteeMonths"], [/^διαστασει[σς]|dimensions/, "field:dims"],
  [/^πλατο[σς]|^width/, "field:widthCm"], [/^υψο[σς]|^height/, "field:heightCm"], [/^(βαθο[σς]|μηκο[σς])|^depth|^length/, "field:lengthCm"],
];
/** Πεδία που αφορούν το ΣΩΜΑ του προϊόντος (βάρος, διαστάσεις): όχι από μέρος / εξάρτημα. */
const BODY = new Set(["field:weightKg", "field:dims", "field:widthCm", "field:heightCm", "field:lengthCm"]);
type BodyQuality = "net" | "plain" | "mixed" | "part";
/** Τι μετρά μια ετικέτα βάρους / διαστάσεων: η συσκευή χωρίς βάση (net), σκέτο (plain), μαζί με βάση (mixed), μόνο ένα μέρος της (part). */
export function bodyQuality(label: string): BodyQuality {
  const l = norm(label);
  return NET.test(l) ? "net" : MIXED.test(l) ? "mixed" : PART.test(l) ? "part" : "plain";
}
const Q_SCORE: Record<BodyQuality, number> = { net: 0.7, plain: 0.6, mixed: 0.5, part: 0 };
const Q_REASON: Record<BodyQuality, string> = { net: "η συσκευή χωρίς βάση", plain: "όνομα πεδίου και η τιμή διαβάζεται", mixed: "μαζί με τη βάση — το SoftOne θέλει τη συσκευή χωρίς βάση", part: "" };
type Suggested = { label: string; samples: string[]; key: string | null; how: string; sure?: boolean; evidence?: { score: number; reason: string; transform?: string } };
/**
 * Μετά το όνομα + τις τιμές (`matchLabels` + `decideMatches`), ΙΔΙΟ για ετικέτες αρχείου και Icecat:
 * (α) συσκευασία / παλέτα / χαρτοκιβώτιο δεν πάει ποτέ σε πεδίο του είδους· (β) ετικέτα χωρίς πρόταση με όνομα πεδίου και τιμή
 * που διαβάζεται (ίδιοι μετατροπείς με την εκτέλεση) → πρόταση· (γ) ετικέτα χωρίς πρόταση που ονομάζει ένα χαρακτηριστικό
 * «υπάρχει» («Wi-Fi πρότυπα») → πρόταση στον στόχο με το ίδιο όνομα («WiFi»): Ναι/Όχι → «υπάρχει τιμή → Ναι», αλλιώς η τιμή όπως είναι. Ποτέ βέβαιες.
 */
export function moreSuggestions<T extends Suggested>(labels: T[], defs: (TargetDef & { existing?: Existing })[]): (T & Pick<Suggested, "sure" | "evidence">)[] {
  const has = new Set(defs.map((d) => d.key));
  // στόχοι με όνομα «υπάρχει» (WiFi, Bluetooth…), Ναι/Όχι ή όχι: η ετικέτα που ονομάζει το ίδιο πράγμα προτείνεται και στους δύο
  const yn = defs.filter((d) => d.kind !== "field" && presenceName(d.name));
  return labels.map((l) => {
    const pack = PACKAGING.test(norm(l.label)), q = bodyQuality(l.label);
    // συσκευασία ή μέρος / εξάρτημα (βάση, ηχείο, τηλεχειριστήριο…): ποτέ πεδίο του είδους (βάρος, διαστάσεις)
    if (l.key?.startsWith("field:") && (pack || (BODY.has(l.key) && q === "part"))) return { ...l, key: null, how: "none", sure: false, evidence: undefined };
    // «με τη βάση» / «χωρίς βάση» / «καθαρό»: πρόταση, όχι βέβαιο — η συσκευή χωρίς βάση πρώτα, η «με βάση» τελευταία
    if (l.key && BODY.has(l.key) && l.how !== "memory" && (q === "net" || q === "mixed")) {
      const ex = l.samples.map((x) => labelExample(l.key!, l.label, x)).find(Boolean);
      return { ...l, how: "similar", sure: false, evidence: { score: Q_SCORE[q], reason: Q_REASON[q], ...(ex ? { transform: ex } : {}) } };
    }
    if (l.key || l.how === "memory") return l;
    const fk = pack ? undefined : FIELD_NAME.find(([re]) => re.test(norm(l.label)))?.[1];
    const ex = fk && has.has(fk) && !(BODY.has(fk) && q === "part") ? l.samples.map((x) => labelExample(fk, l.label, x)).find(Boolean) : null;
    if (fk && ex) return { ...l, key: fk, how: "similar", sure: false, evidence: { score: Q_SCORE[q], reason: q === "plain" ? "όνομα πεδίου και η τιμή διαβάζεται" : Q_REASON[q], transform: ex } };
    const f = presenceFeature(l.label), t = f ? yn.find((d) => presenceFeature(d.name) === f) : undefined;
    // Ναι/Όχι: «υπάρχει τιμή → Ναι»· στόχος με ελεύθερες τιμές: η τιμή γράφεται όπως είναι (ίδια specWrite σε οθόνη και εγγραφή)
    if (t) return { ...l, key: t.key, how: "similar", sure: false, evidence: { score: 0.6, reason: `η ετικέτα ονομάζει «${t.name}»`, ...(isYesNoTarget(t.name, t.existing ?? []) ? { transform: "υπάρχει τιμή → Ναι" } : {}) } };
    return l;
  });
}

/** «Εταιρία» / «Εύρος τιμής»: στο eshop είναι τα φίλτρα μάρκας και τιμής (lib/softone/project.ts), από τη μάρκα και την τιμή του είδους — δεν θέλουν στήλη. */
export const autoSpecSource = (name: string) => { const p = plainText(name); return /^(εταιρε?ια|κατασκευαστησ|μαρκα|brand)$/.test(p) ? "από τη στήλη μάρκας" : /^(ευροσ τιμησ|τιμη)$/.test(p) ? "από την τιμή πώλησης" : undefined; };
/** Υπόδειξη τιμής από τον έλεγχο νοήματος: τιμή του αρχείου (valueNorm) → δική μας τιμή, με την εξήγηση. */
export type MeaningHint = { to: string; why: string };
const NEGATIVE = /^(οχι|no|n\/?a|none|-+|—|0)$/;
/**
 * Έλεγχος νοήματος, για ετικέτες που μένουν χωρίς πρόταση μετά το όνομα + τις τιμές (`decideMatches` / `moreSuggestions`), μόνο με
 * χαρακτηριστικά της ΙΔΙΑΣ ομάδας (άρα της κατηγορίας) που δεν τα έχει ήδη πάρει άλλη ετικέτα. Ποτέ βέβαιες:
 * (α) οι τιμές-λέξεις της ετικέτας είναι κυρίως δικές μας τιμές ΕΝΟΣ χαρακτηριστικού — «Συμβατότητα: Bluetooth» → «Σύνδεση»
 *     (μία κοινή τιμή αρκεί εδώ, γιατί είναι λέξη και όχι σταθερός αριθμός σαν το «50 Hz»)·
 * (β) το ΟΝΟΜΑ της ετικέτας είναι δική μας τιμή ενός χαρακτηριστικού — «Bluetooth: 5.3» → «Σύνδεση» = «Bluetooth»: οι τιμές της
 *     (εκτός Όχι / N/A) παίρνουν υπόδειξη προς «Bluetooth» στις «Τιμές», με «Χρησιμοποίησέ τη».
 * Η απόφαση του χρήστη γράφεται στη μνήμη RAG ετικετών και στη μνήμη τιμών, άρα προτείνεται και σε επόμενα αρχεία.
 */
export function meaningSuggestions<T extends Suggested>(labels: T[], defs: (TargetDef & { existing?: Existing })[]): { labels: (T & Pick<Suggested, "sure" | "evidence">)[]; hints: Record<string, Record<string, MeaningHint>> } {
  const specs = defs.filter((d) => d.kind !== "field" && d.existing?.length);
  const ours = new Map(specs.map((d) => [d.key, new Map(d.existing!.filter((e) => isWordValue(e.value)).map((e) => [valueNorm(e.value), e.value]))]));
  const taken = new Set(labels.flatMap((l) => (l.key ? [l.key] : [])));
  const hints: Record<string, Record<string, MeaningHint>> = {};
  const q = (xs: string[]) => xs.slice(0, 3).map((x) => `«${x}»`).join(", ");
  // δύο περάσματα: πρώτα οι τιμές (α) σε ΟΛΕΣ τις ετικέτες, μετά το όνομα (β) — η σειρά των ετικετών στο αρχείο δεν μετρά
  const open = (l: T) => !l.key && l.how !== "memory";
  const first = labels.map((l): T & Pick<Suggested, "sure" | "evidence"> => {
    if (!open(l)) return l;
    const words = [...new Set(l.samples.map((x) => x.trim()).filter(isWordValue))];
    const byValue = specs.filter((d) => !taken.has(d.key)).map((d) => ({ d, hit: words.filter((w) => ours.get(d.key)!.has(valueNorm(w))) })).filter((x) => x.hit.length && x.hit.length * 2 >= words.length);
    if (byValue.length !== 1) return l;
    const { d, hit } = byValue[0];
    taken.add(d.key);
    return { ...l, key: d.key, how: "meaning", sure: false, evidence: { score: 0.6, reason: `οι τιμές της (${q(hit)}) είναι τιμές μας του «${d.name}»` } };
  });
  const out = first.map((l) => {
    if (!open(l)) return l;
    const named = isWordValue(l.label) ? specs.filter((d) => !taken.has(d.key) && ours.get(d.key)!.has(valueNorm(l.label))) : [];
    if (named.length !== 1) return l;
    const d = named[0], to = ours.get(d.key)!.get(valueNorm(l.label))!, why = `η ετικέτα «${l.label}» είναι τιμή μας του «${d.name}»`;
    taken.add(d.key);
    for (const x of l.samples) if (x.trim() && !NEGATIVE.test(fold(x.trim()))) (hints[d.key] ??= {})[valueNorm(x)] = { to, why };
    return { ...l, key: d.key, how: "meaning", sure: false, evidence: { score: 0.6, reason: why, transform: `όπου έχει τιμή γράφεται «${to}» (στις «Τιμές»)` } };
  });
  return { labels: out, hints };
}

// ---------- λέξεις του ονόματος / της περιγραφής ----------

/**
 * Ψευδο-ετικέτα ανά χαρακτηριστικό («Λέξη του ονόματος: Χρώμα»): περνά από την ίδια αντιστοίχιση ετικετών (`specCellMap`), το «Δέξου»,
 * τη μνήμη ετικετών και τη μνήμη RAG — καμία άλλη διαδρομή. Δεν πηγαίνει ποτέ «μόνο στο site» / περιγραφή.
 */
export const NAME_WORD = "Λέξη του ονόματος";
export const nameLabel = (target: string) => `${NAME_WORD}: ${target}`;
const NAME_KEY = labelNorm(NAME_WORD);
export const isNameLabel = (key: string) => key.startsWith(NAME_KEY);
/** Ο στόχος της ψευδο-ετικέτας, από το κείμενό της (όπως το έφτιαξε το `nameLabel`). */
export const nameLabelTarget = (label: string) => (isNameLabel(labelNorm(label)) ? label.slice(NAME_WORD.length + 2) : undefined);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
 * Η ΜΙΑ από τις `values` που υπάρχει στο κείμενο ως ολόκληρη λέξη/φράση (χωρίς τόνους, πεζά)· τιμή που περιέχεται σε άλλη που βρέθηκε
 * μετρά ως η μεγαλύτερη («Μαύρο Ματ» > «Μαύρο»). Καμία ή δύο διαφορετικές → null (το «Μαύρο / Λευκό» δεν διαλέγεται).
 */
export function wordInText(text: string, values: string[]): string | null {
  const t = fold(text);
  const hit = [...new Set(values)].filter((v) => v.trim().length >= 3 && new RegExp(`(^|[^\\p{L}\\p{N}])${esc(fold(v.trim()))}(?=[^\\p{L}\\p{N}]|$)`, "u").test(t));
  const top = hit.filter((v) => !hit.some((w) => w !== v && fold(w).includes(fold(v))));
  return new Set(top.map((v) => valueNorm(v))).size === 1 ? top[0] : null;
}
/** Πρώτα το όνομα, μετά η περιγραφή. */
export function nameWord(row: Pick<ForeignRow, "fields">, values: string[]): { value: string; from: "name" | "desc" } | null {
  const n = row.fields.name ? wordInText(row.fields.name, values) : null;
  if (n) return { value: n, from: "name" };
  const d = row.fields.descText ? wordInText(row.fields.descText, values) : null;
  return d ? { value: d, from: "desc" } : null;
}
/** Οι ψευδο-ετικέτες με στόχο χαρακτηριστικό → τιμή, ΜΟΝΟ όπου το είδος δεν έχει ήδη τιμή (στήλη / κελί / περιγραφή μετρούν πρώτα). */
function applyNameWords(row: ForeignRow, map: Record<string, string> | undefined, words: Record<string, string[]> | undefined) {
  if (!map || !words) return;
  for (const [key, values] of Object.entries(words)) {
    const to = map[key];
    if (!to || !Object.hasOwn(map, key) || ["ignore", "site", "desc"].includes(to) || to.startsWith("field:") || row.specs[to]) continue;
    const w = nameWord(row, values);
    if (w) row.specs[to] = w.value;
  }
}

/** Πρόταση ψευδο-ετικέτας: ίδιο σχήμα με τις ετικέτες του κελιού (LabelStat + πρόταση). */
export type NameWordLabel = { label: string; count: number; samples: string[]; key: string | null; how: "meaning" | "memory"; score: number; sure: boolean; evidence?: { score: number; reason: string } };
/**
 * Ανά χαρακτηριστικό της ομάδας (όχι πεδία, όχι «αυτόματα»): σε πόσα είδη το όνομα (ή η περιγραφή) έχει ΜΙΑ δική μας τιμή του. Λέξη που
 * είναι τιμή και άλλου χαρακτηριστικού της ομάδας δεν μετρά. Πρόταση μόνο για στόχο χωρίς ετικέτα (`taken`) και με τουλάχιστον 2 είδη ή
 * 20 % της ομάδας· ποτέ βέβαιη — εκτός αν τη θυμάται η μνήμη ετικετών της ομάδας. Απόρριψη στη μνήμη («Αγνόηση») = καμία πρόταση.
 * `elsewhere`: σε πόσες ΑΛΛΕΣ ομάδες ο χρήστης δέχτηκε λέξη ονόματος για χαρακτηριστικό ίδιου ονόματος (labelNorm).
 */
export function nameWordSuggestions(rows: { name?: string; descText?: string }[], defs: (TargetDef & { existing?: Existing; auto?: string })[], taken: Set<string>, memory: Record<string, string> = {}, elsewhere: Map<string, number> = new Map()): NameWordLabel[] {
  const specs = defs.filter((d) => d.kind !== "field" && !d.auto && d.existing?.length);
  const words = new Map(specs.map((d) => [d.key, d.existing!.map((e) => e.value).filter(isWordValue)]));
  const owners = new Map<string, number>();
  for (const vs of words.values()) for (const v of new Set(vs.map(valueNorm))) owners.set(v, (owners.get(v) ?? 0) + 1);
  const out: NameWordLabel[] = [];
  for (const d of specs) {
    const key = labelNorm(nameLabel(d.name)), mem = memory[key];
    if ((mem && mem !== d.key && mem !== "ignore") || (!mem && taken.has(d.key))) continue;
    const values = words.get(d.key)!.filter((v) => owners.get(valueNorm(v)) === 1);
    if (!values.length) continue;
    const freq = new Map<string, number>(), cut = (x: string) => (x.length > 60 ? `${x.slice(0, 60)}…` : x);
    let hits = 0, fromDesc = 0, example = "", descEx = "";
    for (const r of rows) {
      const w = nameWord({ fields: r }, values);
      if (!w) continue;
      hits++; freq.set(w.value, (freq.get(w.value) ?? 0) + 1);
      if (w.from === "desc") { fromDesc++; if (!descEx && r.name) descEx = `«${cut(r.name)}» → ${w.value}`; }
      else if (!example && r.name) example = cut(r.name);
    }
    if (!hits) continue;
    const samples = [...freq].sort((a, b) => b[1] - a[1]).map(([v]) => v).slice(0, 50), label = nameLabel(d.name);
    // μνήμη: βέβαιη αποδοχή, ή «αγνόηση» που μένει διαθέσιμη στις επιλογές του στόχου (για να αναιρεθεί)
    if (mem) { out.push({ label, count: hits, samples, key: mem === "ignore" ? null : d.key, how: "memory", score: 1, sure: true }); continue; }
    if (hits < 2 && hits < rows.length * 0.2) continue;
    const also = elsewhere.get(labelNorm(d.name)) ?? 0;
    // η περιγραφή είναι πιο αδύναμη από το όνομα (π.χ. μιλά για το λουράκι, όχι για τη συσκευή): λέγεται χωριστά, με παράδειγμα
    const where = fromDesc === hits ? `η περιγραφή έχει` : fromDesc ? `το όνομα (ή σε ${fromDesc} η περιγραφή) έχει` : `το όνομα έχει`;
    const reason = `${where} τιμή μας του «${d.name}» σε ${hits} από ${rows.length} είδη (${samples.slice(0, 3).map((x) => `«${x}»`).join(", ")}${example ? `· π.χ. «${example}»` : ""})${descEx ? ` · από περιγραφή π.χ. ${descEx}, έλεγξέ το` : ""}${also ? ` · το δέχτηκες και σε ${also === 1 ? "άλλη ομάδα" : `${also} άλλες ομάδες`}` : ""}`;
    out.push({ label, count: hits, samples, key: d.key, how: "meaning", score: 0.6, sure: false, evidence: { score: 0.6, reason } });
  }
  return out;
}

/**
 * Πεδία του είδους που γεμίζει ΣΤΗΛΗ του αρχείου (Στήλες): ο στόχος του κελιού γίνεται «αυτόματα · από τη στήλη «X»». Η στήλη
 * μετρά πρώτη ανά είδος (toRows: στήλες πριν από τα κελιά, `labelField` γράφει μόνο κενά). Διαστάσεις: μόνο αν και οι τρεις άξονες.
 */
export function columnFedFields(config: MappingConfig, head: (i: number) => string): Record<string, string> {
  const by = new Map<string, string>();
  for (const [i, t] of Object.entries(config.columns)) {
    const keys = t.kind === "field" ? [`field:${t.key}`] : t.kind === "composite" && "decode" in t && t.decode ? t.decode.parts.map((p) => p.target) : [];
    for (const k of keys) if (k.startsWith("field:") && !by.has(k)) by.set(k, head(Number(i)));
  }
  const out: Record<string, string> = {};
  for (const k of ["field:weightKg", "field:grossWeightKg", "field:guaranteeMonths", "field:widthCm", "field:heightCm", "field:lengthCm"]) if (by.has(k)) out[k] = by.get(k)!;
  const ax = ["field:widthCm", "field:heightCm", "field:lengthCm"].map((k) => by.get(k));
  if (ax.every(Boolean)) out["field:dims"] = [...new Set(ax)].join("», «");
  return out;
}

const isNum = (s: string) => /^\d+(\.\d+)?$/.test(s);
/** Γραμμάρια: «Βάρος (gr)» ή τιμή «670 gr» / «670g» (όχι kg). */
const grams = (label: string, v: string) => /\(\s*(g|gr|γρ)\.?\s*\)/i.test(label) || (/\d\s*(g|gr|γρ|γραμμ)/i.test(v) && !/kg|κιλ/i.test(v));
const kilos = (label: string, v: string) => /kg|κιλ/i.test(`${label} ${v}`);
const FIRST_NUM = /\d+(?:[.,]\d+)*/;
const DIM_FIELD = { w: "widthCm", h: "heightCm", d: "lengthCm" } as const, DIM_KEYS = Object.values(DIM_FIELD);
/**
 * Μία ετικέτα κελιού → πεδίο (μόνο αν δεν το έδωσε ήδη δική του στήλη): βάρος σε κιλά, εγγύηση σε μήνες, διαστάσεις σε εκ.
 * Βάρος μόνο με ρητή μονάδα: κιλά με έναν διαχωριστή = υποδιαστολή («2,350 kg» = 2,35, «1.009 kg» = 1,009 — χιλιάδες κιλών
 * δεν υπάρχουν)· γραμμάρια με «1.250 gr» = 1.250 γραμμάρια (χιλιάδες γραμμαρίων υπάρχουν)· σκέτο «670» δεν μαντεύεται.
 */
function labelField(row: ForeignRow, key: string, label: string, v: string) {
  const set = (k: FieldKey, x: string | null | undefined) => { if (x && isNum(x) && !row.fields[k]) row.fields[k] = x; };
  // συσκευασία / παλέτα / χαρτοκιβώτιο, μέρος / εξάρτημα (βάση, ηχείο, τηλεχειριστήριο): ποτέ βάρος ή διαστάσεις του προϊόντος
  if (PACKAGING.test(norm(label)) || (key !== "guaranteeMonths" && bodyQuality(label) === "part")) return;
  let first = v.match(FIRST_NUM)?.[0] ?? "";
  // «A / B»: μόνο όταν λέει ποιο είναι ποιο — «καθαρό /μικτό» στην ετικέτα ή «(net)» στην τιμή → το καθαρό / χωρίς βάση
  const pair = /^\s*\d+(?:[.,]\d+)?[^\d/]*\/\s*\d/.exec(v);
  if (pair && key === "weightKg") {
    const pick = (parts: string[]) => parts.length === 2 ? parts.findIndex((p) => NET.test(norm(p))) : -1;
    const iv = pick(v.split("/")), il = pick(label.split("/")), i = iv >= 0 ? iv : il;
    if (i < 0) return;
    first = v.split("/")[i].match(FIRST_NUM)?.[0] ?? "";
  }
  if (key === "weightKg") {
    const g = grams(label, v);
    if (!g && !kilos(label, v)) return;
    const n = g ? parseNumber(first, "el") : parseMeasure(first);
    if (n != null && n > 0) set("weightKg", applyTransform(numCell(n) ?? "", g ? "g_kg" : "none"));
  } else if (key === "guaranteeMonths") {
    const n = parseNumber(first, "el");
    // «2 έτη» / «2 χρόνια» / «2 years» → 24· «24 μήνες» ή σκέτος αριθμός → μήνες
    if (n != null && n > 0) set("guaranteeMonths", String(Math.round(/χρον|ετ(ος|η|ων)|year|yr/i.test(norm(`${label} ${v}`)) ? n * 12 : n))); // και «Εγγύηση (έτη)»
  } else if (key === "dims") {
    const p = parseDims(v, label); // «Διαστάσεις (HxWxD, mm)»: σειρά και μονάδα από την ετικέτα
    if (!p || DIM_KEYS.every((k) => row.fields[k])) return;
    // Χωρίς ρητή σειρά αξόνων ΚΑΙ μονάδα δεν μαντεύουμε (Π×Υ×Β; mm;): τίποτα δεν γράφεται, η γραμμή λέει ότι θέλει αποκωδικοποίηση
    if (!p.order || !p.unit) { warn(row, decodeNote(label.trim(), "ετικέτα")); return; }
    const f = p.unit === "mm" ? 0.1 : 1;
    p.order.forEach((a, i) => set(DIM_FIELD[a], String(Math.round(p.dims[i] * f * 10000) / 10000)));
  } else if (key === "widthCm" || key === "heightCm" || key === "lengthCm") {
    // ένας άξονας: μόνο με ρητή μονάδα (τιμή ή ετικέτα) — σκέτο «95» δεν μαντεύεται
    const u = /(\d|\s|^)(mm|cm|εκ|m)\b\.?/i.exec(v)?.[2] ?? /\b(mm|cm|εκ)\b/i.exec(label)?.[1], n = parseNumber(first, "el");
    if (!u || n == null || n <= 0) return;
    const f = /^mm$/i.test(u) ? 0.1 : /^m$/i.test(u) ? 100 : 1;
    set(key, String(Math.round(n * f * 10000) / 10000));
  }
}

const PACKAGING = /συσκευασ|πακετ|παλετ|χαρτοκιβωτ|κιβωτ|package|packag|pallet|carton|shipping|μεταφορ/;
const NET = /καθαρ|\bnet\b|χωρι[σς] (την? )?βασ|without (the )?stand/;
const MIXED = /με (την? )?βασ|with (the )?stand|incl\w* (the )?stand|μικτ|gross/;
// σκέτο «βάση» σε γενική («Πλάτος/Βάθος βάσης») ή άλλο μέρος / εξάρτημα — όχι «χωρίς βάση» / «με βάση» (αυτά τα πιάνουν NET / MIXED)
const PART = /βαση[σς]|stand([^a-z]|$)|(^|[^a-z])base([^a-z]|$)|ηχει|subwoofer|τηλεχειρ|remote|μπαταρι|battery/;
/** Πεδία από μία ετικέτα (ίδιοι μετατροπείς με την εκτέλεση): «2 έτος(η)» → 24 μήνες, «285 g» → 0,285 κιλά, «956 mm» → 95,6 εκ. */
export function fieldsFromLabel(target: string, label: string, value: string): Partial<Record<FieldKey, string>> {
  if (!target.startsWith("field:") || !value.trim()) return {};
  const row: ForeignRow = { rowNo: 0, fields: {}, specs: {}, media: { image: [], banner: [], video: [] }, brandId: null, categoryId: null, unitId: null, markId: null, cost: null, rrp: null };
  labelField(row, target.slice(6), label, value);
  return row.fields;
}

/**
 * Πεδία από ετικέτες του Icecat (βάρος, εγγύηση, άξονες) σε μία γραμμή: μόνο όπου το αρχείο δεν έχει τιμή· «Διαστάσεις» μετά τους
 * άξονες (όπως στο αρχείο). Υπάρχον είδος: ανά πεδίο η πολιτική της ομάδας του (Τεχνικά / Περιγραφές) — «όχι» = τίποτα — και μόνο
 * στο πέρασμα «μόνο κενά» (`parsed`). Νέο: στη γραμμή. Επιστρέφει όσα γράφτηκαν στη γραμμή του νέου (για τις αλλαγές του πλάνου).
 */
export function icecatFieldsInto(fields: { key: string; label: string; value: string }[], row: ForeignRow, parsed: { fields: Partial<Record<FieldKey, string>> } | null | undefined, existing: boolean, policy: Pick<UpdatePolicy, "content" | "tech">): [FieldKey, string][] {
  const out: [FieldKey, string][] = [], dimsLast = (x: { key: string }) => Number(x.key === "field:dims");
  for (const x of [...fields].sort((a, b) => dimsLast(a) - dimsLast(b))) for (const [k, v] of Object.entries(fieldsFromLabel(x.key, x.label, x.value)) as [FieldKey, string][]) {
    if (txt(row.fields[k])) continue;
    const grp = groupOfField(k);
    if (existing && ((grp !== "tech" && grp !== "content") || policy[grp] === "off")) continue;
    if (!existing) { row.fields[k] = v; out.push([k, v]); }
    else if (parsed && !parsed.fields[k]) parsed.fields[k] = v;
  }
  return out;
}

/**
 * Παράδειγμα για την κοινή ετικέτα: πώς διαβάζεται ένα δείγμα με τον στόχο-πεδίο («1230x770x240» → Π 123 · Υ 77 · Β 24 εκ.).
 * Ίδιος κανόνας με την εκτέλεση (labelField): ό,τι δεν διαβάζεται από την ετικέτα (μονάδα/σειρά) → null, όχι μάντεμα.
 */
export function labelExample(target: string, label: string, sample: string): string | null {
  const f = fieldsFromLabel(target, label, sample), el = (x: string) => x.replace(".", ","), q = `«${sample.trim()}» → `;
  const axis = { "field:widthCm": f.widthCm, "field:heightCm": f.heightCm, "field:lengthCm": f.lengthCm }[target];
  if (axis) return `${q}${el(axis)} εκ.`;
  if (target === "field:dims") return f.widthCm && f.heightCm && f.lengthCm ? `${q}Π ${el(f.widthCm)} · Υ ${el(f.heightCm)} · Β ${el(f.lengthCm)} εκ.` : null;
  if (target === "field:weightKg") return f.weightKg ? `${q}${el(f.weightKg)} κιλά` : null;
  if (target === "field:guaranteeMonths") return f.guaranteeMonths ? `${q}${f.guaranteeMonths} μήνες` : null;
  return null;
}

/** Η τιμή ενός σύνθετου πεδίου για μία γραμμή: τα μη κενά κομμάτια με ένα κενό ανάμεσα. */
const plainOf = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/**
 * Το `text` γράφει ήδη το `part`: ως ολόκληρες λέξεις (το «LG» δεν είναι μέσα στο «Bulgaria») ή, για κωδικούς (4+ χαρακτήρες με
 * ψηφίο), και με άλλα διαχωριστικά («AX 410B» = «AX-410-B»).
 */
export function saysAlready(text: string, part: string): boolean {
  const words = (s: string) => ` ${plainOf(s).replace(/[^a-z0-9α-ω]+/g, " ").trim()} `, glued = (s: string) => plainOf(s).replace(/[^a-z0-9α-ω]+/g, "");
  const p = glued(part);
  return !!p && (words(text).includes(words(part)) || (p.length >= 4 && /\d/.test(p) && glued(text).includes(p)));
}
/**
 * `once` (σύνθετο όνομα): μάρκα ή στήλη που την γράφει ήδη άλλο κομμάτι της ίδιας γραμμής δεν ξαναγράφεται
 * («Acme Φούρνος AX-71» + Μάρκα + Μοντέλο → «Acme Φούρνος AX-71»). Το σταθερό κείμενο μένει πάντα.
 */
export function composeValue(parts: ComposePart[], line: string[], brand: string, once = false): string {
  const vals = parts.map((p) => (p.kind === "col" ? txt(line[p.col]) : p.kind === "brand" ? brand.trim() : p.text.trim()));
  const twice = (i: number) => once && parts[i].kind !== "text" && vals.some((o, j) => j !== i && parts[j].kind !== "text" && saysAlready(o, vals[i]) && (o.length > vals[i].length || j < i));
  return vals.filter((v, i) => v && !twice(i)).join(" ").replace(/\s+/g, " ");
}

/**
 * Δεύτερο αρχείο μόνο με πολυμέσα (φωτογραφίες / banners / βίντεο): από κάθε φύλλο που έχει στήλη-κλειδί ΚΑΙ στήλη πολυμέσων
 * (όπως τις αναγνωρίζει το `suggestTarget`) βγαίνουν γραμμές με τα κλειδιά και τα URL τους. Φύλλα οδηγιών κ.λπ. παραλείπονται.
 */
export function mediaRows(sheets: string[][][]): ForeignRow[] {
  const KEYS = new Set<FieldKey>(["mtrl", "code", "factoryCode", "barcode"]);
  return sheets.flatMap((matrix) => {
    const headerRow = detectHeaderRow(matrix), columns: Record<number, Target> = {};
    (matrix[headerRow] ?? []).forEach((h, i) => { const t = suggestTarget(h); if (t.kind === "media" || (t.kind === "field" && KEYS.has(t.key))) columns[i] = t; });
    const kinds = Object.values(columns).map((t) => t.kind);
    if (!kinds.includes("media") || !kinds.includes("field")) return [];
    return toRows(matrix, headerRow, { columns, brandMap: {}, categoryMap: {} }).filter((r) => r.media.image.length + r.media.banner.length + r.media.video.length > 0);
  });
}

/**
 * Αρχείο που απλώς ΑΠΑΡΙΘΜΕΙ είδη (π.χ. «αυτά να απενεργοποιηθούν»): από κάθε φύλλο με στήλη-κλειδί βγαίνουν γραμμές με τα
 * κλειδιά (MTRL, κωδικός, κωδικός κατασκευαστή, barcode) και το όνομα, αν υπάρχει — τίποτα άλλο δεν διαβάζεται. Φύλλα
 * χωρίς στήλη-κλειδί (οδηγίες κ.λπ.) παραλείπονται. Το `rowNo` είναι μοναδικό σε όλο το αρχείο (φύλλο × 100.000 + γραμμή).
 */
export function keyRows(sheets: { name: string; matrix: string[][] }[]): { rows: ForeignRow[]; sheetOf: Map<number, { sheet: string; line: number }> } {
  const KEYS = new Set<FieldKey>(["mtrl", "code", "factoryCode", "barcode"]);
  const rows: ForeignRow[] = [], sheetOf = new Map<number, { sheet: string; line: number }>();
  sheets.forEach((sh, si) => {
    const headerRow = detectHeaderRow(sh.matrix), columns: Record<number, Target> = {};
    (sh.matrix[headerRow] ?? []).forEach((h, i) => { const t = suggestTarget(h); if (t.kind === "field" && (KEYS.has(t.key) || t.key === "name")) columns[i] = t; });
    if (!Object.values(columns).some((t) => t.kind === "field" && KEYS.has(t.key))) return;
    for (const r of toRows(sh.matrix, headerRow, { columns, brandMap: {}, categoryMap: {} })) {
      if (!r.fields.mtrl && !r.fields.code && !r.fields.factoryCode && !r.fields.barcode) continue; // γραμμή μόνο με όνομα δεν δείχνει είδος
      const rowNo = (si + 1) * 100_000 + r.rowNo;
      rows.push({ ...r, rowNo }); sheetOf.set(rowNo, { sheet: sh.name, line: r.rowNo });
    }
  });
  return { rows, sheetOf };
}

/**
 * Τα πολυμέσα του δεύτερου αρχείου περνούν στη γραμμή του κύριου με το ίδιο κλειδί (MTRL → κωδικός / κωδικός κατασκευαστή →
 * barcode)· ίδιο URL δεν μπαίνει δύο φορές. `matched` από `total` γραμμές πολυμέσων βρήκαν γραμμή — οι υπόλοιπες δεν χρησιμοποιούνται.
 */
export function mergeMedia(rows: ForeignRow[], extra: ForeignRow[]): { matched: number; total: number } {
  const keys = (r: ForeignRow) => [txt(r.fields.mtrl) && `m:${txt(r.fields.mtrl)}`, ...[r.fields.code, r.fields.factoryCode].map((c) => txt(c) && `c:${txt(c).toLowerCase()}`), barcodeKey(r.fields.barcode) && `b:${barcodeKey(r.fields.barcode)}`].filter((k): k is string => !!k);
  const index = new Map<string, ForeignRow>();
  for (const r of rows) for (const k of keys(r)) if (!index.has(k)) index.set(k, r);
  let matched = 0;
  for (const e of extra) {
    const hit = keys(e).map((k) => index.get(k)).find(Boolean);
    if (!hit) continue;
    matched++;
    for (const kind of ["image", "banner", "video"] as const) for (const u of e.media[kind]) if (!hit.media[kind].includes(u)) hit.media[kind].push(u);
  }
  return { matched, total: extra.length };
}

// ---------- Αντιστοίχιση με το SoftOne ----------

export type MatchIndex = {
  byMtrl: Map<number, number>; byCode: Map<string, number>; byEan: Map<string, number>; byFactory: Map<string, number>;
  /** κλειδιά που ανήκουν σε 2+ είδη (με τα MTRL τους) — δεν υπάρχουν στους παραπάνω χάρτες· όποια γραμμή τα χτυπήσει έχει πρόβλημα */
  ambiguous?: { byCode: Map<string, number[]>; byEan: Map<string, number[]>; byFactory: Map<string, number[]> };
};

/** Ευρετήριο για το resolveMatches από είδη του SoftOne (brandId = η μάρκα του site του κατασκευαστή). EAN με κλειδί GTIN-14. Κλειδί σε 2+ είδη → μόνο στο `ambiguous`. */
export function buildMatchIndex(items: { mtrl: number; code: string; barcode: string | null; factoryCode: string | null; brandId: string | null }[]): MatchIndex {
  const all = { byCode: new Map<string, number[]>(), byEan: new Map<string, number[]>(), byFactory: new Map<string, number[]>() };
  const add = (m: Map<string, number[]>, k: string, mtrl: number) => { const l = m.get(k) ?? []; if (!l.includes(mtrl)) l.push(mtrl); m.set(k, l); };
  const byMtrl = new Map<number, number>();
  for (const it of items) {
    byMtrl.set(it.mtrl, it.mtrl);
    const code = txt(it.code).toLowerCase(); if (code) add(all.byCode, code, it.mtrl);
    const e = barcodeKey(it.barcode); if (e) add(all.byEan, e, it.mtrl);
    const fc = txt(it.factoryCode).toLowerCase(); if (fc && it.brandId) add(all.byFactory, `${it.brandId}|${fc}`, it.mtrl);
  }
  const split = (m: Map<string, number[]>) => {
    const one = new Map<string, number>(), many = new Map<string, number[]>();
    for (const [k, l] of m) if (l.length === 1) one.set(k, l[0]); else many.set(k, [...l].sort((a, b) => a - b));
    return [one, many] as const;
  };
  const [byCode, aCode] = split(all.byCode), [byEan, aEan] = split(all.byEan), [byFactory, aFactory] = split(all.byFactory);
  return { byMtrl, byCode, byEan, byFactory, ambiguous: { byCode: aCode, byEan: aEan, byFactory: aFactory } };
}

/**
 * Βρίσκει το είδος του SoftOne για κάθε γραμμή (MTRL → κωδικός → EAN → κωδικός κατασκευαστή + μάρκα). Αν τα κλειδιά
 * δείχνουν σε διαφορετικά είδη, ή το ίδιο είδος βγαίνει από 2+ γραμμές, επιστρέφεται πρόβλημα. Κανένα κλειδί = νέο είδος.
 * Τα κλειδιά των χαρτών είναι ήδη κανονικοποιημένα από τον καλούντα (κωδικός: πεζά/trim, EAN: GTIN-14, factory: `brandId|κωδικός`).
 * `matchedBy`: με ποιο κλειδί βρέθηκε το είδος (μόνο όταν βρέθηκε) — για να φαίνεται στην προεπισκόπηση.
 */
export type MatchKind = "mtrl" | "code" | "ean" | "factory";
export type Match = { rowNo: number; mtrl: number | null; problem: string | null; matchedBy?: MatchKind };
export function resolveMatches(rows: ForeignRow[], index: MatchIndex): Match[] {
  const res = rows.map((row): Match => {
    const hits: { key: string; mtrl: number; kind: MatchKind }[] = [];
    let problem: string | null = null;
    const rawMtrl = row.fields.mtrl?.trim();
    if (rawMtrl) {
      const n = Number(rawMtrl);
      const m = Number.isInteger(n) ? index.byMtrl.get(n) : undefined;
      if (m == null) problem = `Το MTRL ${rawMtrl} δεν υπάρχει στο SoftOne`;
      else hits.push({ key: `MTRL ${rawMtrl}`, mtrl: m, kind: "mtrl" });
    }
    const amb = (m: Map<string, number[]> | undefined, k: string, label: string) => {
      const l = m?.get(k); if (l) problem ??= `${label} ανήκει σε περισσότερα από ένα είδη (MTRL ${l.join(", ")})`;
      return !!l;
    };
    const code = row.fields.code?.trim();
    if (code && !amb(index.ambiguous?.byCode, code.toLowerCase(), `Ο κωδικός ${code}`)) { const m = index.byCode.get(code.toLowerCase()); if (m != null) hits.push({ key: `κωδικός ${code}`, mtrl: m, kind: "code" }); }
    const bc = row.fields.barcode?.trim();
    if (bc) {
      // Όχι έγκυρο EAN (δικός του κωδικός του προμηθευτή): δεν κόβει τη γραμμή — ταιριάζει ως κείμενο με το barcode του SoftOne
      const e = normEan(bc), what = e ? `EAN ${e}` : `barcode ${bc}`;
      if (!amb(index.ambiguous?.byEan, barcodeKey(bc)!, `Το ${what}`)) { const m = index.byEan.get(barcodeKey(bc)!); if (m != null) hits.push({ key: what, mtrl: m, kind: "ean" }); }
    }
    const fc = row.fields.factoryCode?.trim();
    if (fc && row.brandId && !amb(index.ambiguous?.byFactory, `${row.brandId}|${fc.toLowerCase()}`, `Ο κωδικός κατασκευαστή ${fc}`)) { const m = index.byFactory.get(`${row.brandId}|${fc.toLowerCase()}`); if (m != null) hits.push({ key: `κωδικός κατασκευαστή ${fc}`, mtrl: m, kind: "factory" }); }
    const distinct = new Set(hits.map((h) => h.mtrl));
    if (distinct.size > 1) {
      return { rowNo: row.rowNo, mtrl: null, problem: `Τα κλειδιά δείχνουν σε διαφορετικά είδη: ${hits.map((h) => `${h.key} → ${h.mtrl}`).join(", ")}` };
    }
    return hits.length ? { rowNo: row.rowNo, mtrl: hits[0].mtrl, problem, matchedBy: hits[0].kind } : { rowNo: row.rowNo, mtrl: null, problem };
  });
  const perMtrl = new Map<number, number[]>();
  for (const r of res) if (r.mtrl != null) perMtrl.set(r.mtrl, [...(perMtrl.get(r.mtrl) ?? []), r.rowNo]);
  for (const r of res) {
    const rowsOf = r.mtrl != null ? perMtrl.get(r.mtrl)! : [];
    if (rowsOf.length > 1) r.problem ??= `Το ίδιο είδος (MTRL ${r.mtrl}) βρέθηκε σε περισσότερες γραμμές: ${rowsOf.join(", ")}`;
  }
  return res;
}

// ---------- «Μόνο κενά» ----------

/** Από τα εισερχόμενα πεδία κρατά μόνο όσα έχουν τιμή και είναι ΚΕΝΑ στο τρέχον είδος (δεν αλλάζει ό,τι υπάρχει ήδη). */
export function blankOnly(current: Partial<Record<FieldKey, string | null>>, incoming: Partial<Record<FieldKey, string>>): Partial<Record<FieldKey, string>> {
  const out: Partial<Record<FieldKey, string>> = {};
  for (const k of Object.keys(incoming) as FieldKey[]) {
    const inc = incoming[k];
    if (inc != null && inc.trim() && !(current[k] ?? "").trim()) out[k] = inc;
  }
  return out;
}

// Ίδια γραμμή «Ετικέτα : τιμή» με το composeMemo του supplier-sheet (εκεί ζουν τα χαρακτηριστικά ενός είδους).
const SPEC_LINE = /^(?:[•\-–*·]\s*)?([^:\n]{2,60}?)\s*:\s*(\S.*)$/;

/** Χαρακτηριστικά που ΔΕΝ υπάρχουν ήδη στην αναλυτική περιγραφή (σύγκριση ετικέτας χωρίς πεζά/τόνους). */
export function newSpecs(currentMemo: string, incoming: Record<string, string>): Record<string, string> {
  const have = new Set<string>();
  for (const l of currentMemo.replace(/\r\n?/g, "\n").split("\n")) { const m = SPEC_LINE.exec(l.trim()); if (m) have.add(labelKey(m[1])); }
  const out: Record<string, string> = {};
  for (const [label, value] of Object.entries(incoming)) if (value.trim() && !have.has(labelKey(label))) out[label] = value;
  return out;
}

/**
 * Αναλυτική περιγραφή για «μόνο κενά»: ο τρέχων memo μένει ΑΥΤΟΥΣΙΟΣ (καμία γραμμή δεν αλλάζει, φεύγουν μόνο κενές
 * γραμμές στην αρχή/στο τέλος)· τα χαρακτηριστικά που λείπουν μπαίνουν στο τέλος ως «Ετικέτα : τιμή» και η περιγραφή μπαίνει
 * από πάνω μόνο αν ο memo δεν έχει ήδη ελεύθερο κείμενο. Όχι composeMemo: εκείνο με νέο κείμενο ξαναγράφει όλα τα χαρακτηριστικά.
 */
export function fillBlankMemo(current: string, specs: { label: string; value: string }[], newText?: string): string {
  const lines = current.replace(/\r\n?/g, "\n").split("\n");
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const missing = newSpecs(current, Object.fromEntries(specs.map((s) => [s.label, s.value])));
  const seen = new Set<string>(), add: string[] = [];
  for (const s of specs) {
    const k = labelKey(s.label), v = s.value.trim();
    if (!v || seen.has(k) || !Object.hasOwn(missing, s.label)) continue;
    seen.add(k); add.push(`${s.label.trim()} : ${v}`);
  }
  const hasText = lines.some((l) => l.trim() && !SPEC_LINE.exec(l.trim()));
  const text = hasText ? "" : (newText ?? "").replace(/\r\n?/g, "\n").trim();
  const body = [...lines, ...add];
  return (text && body.length ? [text, "", ...body] : text ? [text] : body).join("\n");
}
