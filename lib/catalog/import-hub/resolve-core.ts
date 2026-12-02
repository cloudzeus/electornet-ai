import { barcodeKey } from "@/lib/data-import";

/** Ένα είδος του SoftOne όπως το βρήκε ο κοινός εντοπισμός: από τον καθρέφτη μας, ζωντανά (ενεργό εκτός web) ή ανενεργό. */
export interface FoundItem {
  mtrl: number; code: string; name: string; barcode: string | null; factoryCode: string | null;
  brandId: string | null; active: boolean; onWeb: boolean; webExcluded: boolean; specGroupS1Id: number | null;
  webCat1: number | null; webCat2: number | null; source: "mirror" | "live" | "inactive";
  /** απόθεμα κεντρικής και τιμή web από τον καθρέφτη (ζωντανά/ανενεργά: 0 και null) */
  stock?: number; price?: number | null;
  /** όσα χρειάζεται η εισαγωγή από ξένο Excel για να ταιριάξει μάρκα, ΦΠΑ και να συγκρίνει περιγραφές */
  manufacturerS1Id?: number | null; vatS1Id?: number | null; shortDesc?: string | null; longDesc?: string | null;
}

export interface ResolveKeys { mtrls: number[]; codes: string[]; barcodes: string[] }

/** Ένα είδος ανά mtrl, με προτεραιότητα mirror > live > inactive· ταξινομημένα κατά mtrl. */
export function mergeFound(mirror: FoundItem[], live: FoundItem[], inactive: FoundItem[]): FoundItem[] {
  const by = new Map<number, FoundItem>();
  for (const i of [...inactive, ...live, ...mirror]) by.set(i.mtrl, i);
  return [...by.values()].sort((a, b) => a.mtrl - b.mtrl);
}

/** Ό,τι κλειδί δεν έχει βρεθεί ακόμη. Κωδικός: ίδιος με κωδικό ή κωδικό κατασκευαστή (χωρίς πεζά/κεφαλαία)· EAN: ίδιο GTIN-14. */
export function missingKeys(keys: ResolveKeys, found: FoundItem[]): ResolveKeys {
  const mtrls = new Set(found.map((i) => i.mtrl));
  const codes = new Set(found.flatMap((i) => [i.code, i.factoryCode].filter((x): x is string => !!x).map((x) => x.trim().toLowerCase())));
  const bars = new Set(found.map((i) => barcodeKey(i.barcode)).filter((x): x is string => !!x));
  return {
    mtrls: keys.mtrls.filter((m) => !mtrls.has(m)),
    codes: keys.codes.filter((c) => !codes.has(c.trim().toLowerCase())),
    barcodes: keys.barcodes.filter((b) => { const k = barcodeKey(b); return !k || !bars.has(k); }),
  };
}
