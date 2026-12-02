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

/** `codes` = κωδικοί είδους (αυτοί και μόνο αυτοί ψάχνονται στο selector)· `factoryCodes` = κωδικοί κατασκευαστή, ξεχωριστά */
export interface ResolveKeys { mtrls: number[]; codes: string[]; barcodes: string[]; factoryCodes?: string[] }

/** Ένα είδος ανά mtrl, με προτεραιότητα mirror > live > inactive· ταξινομημένα κατά mtrl. */
export function mergeFound(mirror: FoundItem[], live: FoundItem[], inactive: FoundItem[]): FoundItem[] {
  const by = new Map<number, FoundItem>();
  for (const i of [...inactive, ...live, ...mirror]) by.set(i.mtrl, i);
  return [...by.values()].sort((a, b) => a.mtrl - b.mtrl);
}

/** Ό,τι κλειδί δεν έχει βρεθεί ακόμη. Κωδικός: μόνο ίδιος με κωδικό είδους· κωδικός κατασκευαστή: μόνο ίδιος με κωδικό κατασκευαστή (χωρίς πεζά/κεφαλαία)· EAN: ίδιο GTIN-14. */
export function missingKeys(keys: ResolveKeys, found: FoundItem[]): ResolveKeys {
  const norm = (x: string) => x.trim().toLowerCase();
  const mtrls = new Set(found.map((i) => i.mtrl));
  const codes = new Set(found.map((i) => norm(i.code)));
  const facs = new Set(found.map((i) => i.factoryCode).filter((x): x is string => !!x).map(norm));
  const bars = new Set(found.map((i) => barcodeKey(i.barcode)).filter((x): x is string => !!x));
  return {
    mtrls: keys.mtrls.filter((m) => !mtrls.has(m)),
    codes: keys.codes.filter((c) => !codes.has(norm(c))),
    factoryCodes: (keys.factoryCodes ?? []).filter((c) => !facs.has(norm(c))),
    barcodes: keys.barcodes.filter((b) => { const k = barcodeKey(b); return !k || !bars.has(k); }),
  };
}

export type Probe = { kind: "code" | "barcode" | "mtrl"; v: string };

/** Ποια κλειδιά θα ελεγχθούν ένα-ένα στο selector (πρώτα κωδικοί, μετά barcode, μετά MTRL) και πόσα μένουν απέξω από το όριο. */
export function pickProbes(miss: ResolveKeys, limit: number): { probes: Probe[]; unchecked: number } {
  const all: Probe[] = [
    ...miss.codes.map((v) => ({ kind: "code" as const, v })),
    ...miss.barcodes.map((v) => ({ kind: "barcode" as const, v })),
    ...miss.mtrls.map((m) => ({ kind: "mtrl" as const, v: String(m) })),
  ];
  return { probes: all.slice(0, limit), unchecked: Math.max(0, all.length - limit) };
}

/** map με ανώτατη παραλληλία `n`, αποτελέσματα με τη σειρά της εισόδου */
export async function mapLimit<T, R>(xs: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(xs.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, xs.length) }, async () => { while (next < xs.length) { const i = next++; out[i] = await fn(xs[i]); } }));
  return out;
}

/** Προειδοποιήσεις για γραμμές χωρίς αντιστοίχιση όταν ο έλεγχος ανενεργών δεν έγινε πλήρως (κοινό κείμενο για κάθε εισαγωγή). */
export const uncheckedWarning = (n: number) => `${n} κωδικοί δεν ελέγχθηκαν για ανενεργά είδη στο SoftOne (όριο ελέγχων) — μπορεί να υπάρχουν ήδη`;
export const probeFailedWarning = (n: number) => `Ο έλεγχος για ανενεργά είδη στο SoftOne απέτυχε για ${n} κλειδιά — μπορεί να υπάρχουν ήδη`;
