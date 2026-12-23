import { barcodeKey, txt } from "@/lib/data-import/values";

/**
 * **Με ποιο κλειδί μπαίνει μια γραμμή στη λίστα του προμηθευτή.**
 *
 * Ο ίδιος προμηθευτής στέλνει τιμές σε ένα αρχείο, φωτογραφίες σε άλλο και χαρακτηριστικά σε τρίτο — και δεν γράφει
 * παντού τον ίδιο κωδικό. Για να πέσουν όλα στην ΙΔΙΑ γραμμή, το κλειδί δεν είναι «η στήλη SKU» αλλά το πρώτο από
 * κωδικός → barcode → MTRL που έχει τιμή. Όταν δεν είναι ο κωδικός μας, η γραμμή κρατά προσωρινό κλειδί (`b:` / `m:`)
 * και ζητά μετάφραση από τον καθρέφτη του SoftOne — αν το είδος υπάρχει, το κλειδί γίνεται ο κωδικός μας και οι δύο
 * παραδόσεις ενώνονται· αν δεν υπάρχει (νέο είδος του προμηθευτή), το προσωρινό κλειδί είναι σταθερό και η επόμενη
 * παράδοση του ίδιου αρχείου ξαναβρίσκει τη γραμμή.
 */

export interface KeyCols { code: number; barcode: number; mtrl: number }

export interface RowKey {
  /** το κλειδί της γραμμής στη λίστα (`SupplierFeedItem.sku`) */
  sku: string;
  /** χρειάζεται μετάφραση σε δικό μας κωδικό, από τον καθρέφτη */
  lookup?: { kind: "barcode" | "mtrl"; value: string };
}

const cell = (row: string[], i: number) => (i >= 0 ? txt(row[i]) : "");

export function rowKeyOf(row: string[], cols: KeyCols): RowKey {
  const code = cell(row, cols.code);
  if (code) return { sku: code };
  const bc = barcodeKey(cell(row, cols.barcode));
  if (bc) return { sku: `b:${bc}`, lookup: { kind: "barcode", value: bc } };
  const mtrl = cell(row, cols.mtrl).replace(/\D+/g, "");
  if (mtrl && Number(mtrl) > 0) return { sku: `m:${mtrl}`, lookup: { kind: "mtrl", value: mtrl } };
  return { sku: "" };
}

/** Τα προσωρινά κλειδιά γίνονται ο κωδικός μας, όπου ο καθρέφτης τον ξέρει. `found`: προσωρινό κλειδί → κωδικός. */
export const resolveKey = (k: RowKey, found: Map<string, string>) => (k.lookup ? found.get(k.sku) ?? k.sku : k.sku);
