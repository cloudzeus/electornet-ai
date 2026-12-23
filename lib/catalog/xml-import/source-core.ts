import { parseKeyvotoUrl } from "@/lib/keyvoto/rows";

/**
 * **Από πού έρχεται ένα feed.** Ο ίδιος οδηγός εξυπηρετεί τρεις πηγές: το XML ενός προμηθευτή, το Keyvoto PIM και ένα
 * αρχείο (xlsx/csv) που ανέβασε ο χειριστής. Η πηγή φαίνεται από τη «διεύθυνση» και αποθηκεύεται στο
 * `SupplierFeed.format`, ώστε ένας προμηθευτής να μπορεί να έχει **και τα τρία** χωρίς το ένα να πατάει το άλλο.
 *
 * Το ανεβασμένο αρχείο δεν έχει πραγματική διεύθυνση, οπότε παίρνει μία δική μας: `file://<προμηθευτής>/<sha256>/<όνομα>`.
 * Έτσι η υπάρχουσα αποθήκευση (`FeedSnapshot`, με κλειδί το sha της διεύθυνσης) και όλη η μηχανή του feed δουλεύουν
 * αυτούσιες — ίδιο αρχείο δεύτερη φορά δίνει την ίδια διεύθυνση, άρα την ίδια παράδοση.
 */

export const FEED_FORMATS = ["xml", "keyvoto", "file"] as const;
export type FeedFormat = (typeof FEED_FORMATS)[number];

const DELIVERY = "file://";

/** Η διεύθυνση μιας παράδοσης αρχείου. Ντετερμινιστική: ίδιος προμηθευτής + ίδια bytes + ίδιο όνομα → ίδια διεύθυνση. */
export const deliveryUrl = (supplierId: string, sha256: string, fileName: string) =>
  `${DELIVERY}${supplierId}/${sha256}/${encodeURIComponent(fileName.replace(/^.*[\\/]/, ""))}`;

export const isDelivery = (url: string) => url.startsWith(DELIVERY);

/** Τα κομμάτια της διεύθυνσης πίσω — το όνομα χρειάζεται για να ξέρει ο αναγνώστης αν είναι .xlsx ή .csv. */
export function deliveryInfo(url: string): { supplierId: string; sha256: string; fileName: string } | null {
  if (!isDelivery(url)) return null;
  const [supplierId, sha256, ...rest] = url.slice(DELIVERY.length).split("/");
  if (!supplierId || !sha256 || !rest.length) return null;
  try { return { supplierId, sha256, fileName: decodeURIComponent(rest.join("/")) }; } catch { return null; }
}

export const feedFormat = (url: string): FeedFormat => (isDelivery(url) ? "file" : parseKeyvotoUrl(url) ? "keyvoto" : "xml");

export const feedSourceLabel = (f: FeedFormat) => (f === "keyvoto" ? "Keyvoto PIM" : f === "file" ? "Αρχείο προμηθευτή" : "XML feed");
