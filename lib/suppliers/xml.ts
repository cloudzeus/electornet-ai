import { parseFeed, SPEC_PREFIX } from "@/lib/catalog/xml-import/parse-core";
import type { Columns } from "./check";

/**
 * XML του προμηθευτή → ένα «φύλλο» όπως του Excel: πρώτη γραμμή τα πεδία, μετά ένα προϊόν ανά γραμμή. Από εδώ και κάτω ο
 * έλεγχος δεν ξέρει ότι ήταν XML, εκτός από το πώς λέει τις θέσεις («price, προϊόν 6» αντί για «H7»).
 */
export const isFeedName = (name: string) => /\.xml$/i.test(name);
export const MAX_PRODUCTS = 10_000, MAX_FIELDS = 400, MAX_CELLS = 1_500_000;

/** Μήνυμα που το διαβάζει ο προμηθευτής. */
export class FeedError extends Error {}

/** Τι είναι αυτό που κατέβηκε, από τα πρώτα του bytes. Ο τύπος που δηλώνει ο server συχνά είναι λάθος. */
export function sniff(bytes: Uint8Array, mime = ""): "xml" | "xlsx" | "csv" | "html" | null {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return "xlsx";
  const head = Buffer.from(bytes.subarray(0, 600)).toString("latin1").replace(/\u0000/g, "").replace(/^[^<\w"]+/, "");
  if (/^<!doctype html|^<html/i.test(head) || (mime.includes("html") && !/^<\?xml/i.test(head))) return "html";
  return head.startsWith("<") ? "xml" : mime.includes("csv") ? "csv" : null;
}

/** Τα πεδία που χρησιμοποιούν τα feeds για Skroutz, BestPrice και Google. Σε κάθε ομάδα μετρά το πρώτο που υπάρχει. */
const FIRST: [string[], Columns[number]][] = [
  [["pricewithvat", "finalprice", "retailprice", "suggestedretailprice", "rrp", "msrp", "price", "pricewithoutvat", "pricenovat"], { kind: "rrp" }],
  [["wholesaleprice", "dealerprice", "costprice", "purchaseprice", "buyprice", "netprice"], { kind: "cost" }],
  [["title", "name", "productname"], { kind: "field", key: "name" }],
  [["description", "longdescription", "fulldescription"], { kind: "field", key: "descText" }],
  [["categorypath", "producttype", "categoryname", "category"], { kind: "category" }],
];
const SKIP = /^(id|uid|uniqueid|productid|itemgroupid|link|url|producturl|productlink|mobilelink|condition|shipping\w*|vat|vatrate|tax|currency|stock|instock|quantity|qty|saleprice\w*|created\w*|updated\w*|lastupdate\w*|modified\w*|identifierexists|adult|energylabel\w*|energyefficiency\w*url|categoryid|googleproductcategory)$/;
export function feedColumns(heads: string[]): Columns {
  const names = heads.map((h) => (/[^\x20-\x7e]/.test(h) ? "" : h.toLowerCase().replace(/[^a-z]/g, ""))), out: Columns = {};
  names.forEach((x, i) => { if (SKIP.test(x)) out[i] = { kind: "ignore" }; });
  for (const [keys, t] of FIRST) {
    const at = names.flatMap((x, i) => (keys.includes(x) ? [i] : [])), best = at.sort((a, b) => keys.indexOf(names[a]) - keys.indexOf(names[b]) || a - b)[0];
    for (const i of at) out[i] = i === best ? t : { kind: "ignore" };
  }
  return out;
}

export function feedSheet(bytes: Buffer): { name: string; matrix: string[][] } {
  // Οντότητες που ορίζει το ίδιο το αρχείο: καμία τροφοδοσία προϊόντων δεν τις χρειάζεται, και με αυτές ένα μικρό XML γίνεται τεράστιο
  if (/<!ENTITY/i.test(bytes.toString("latin1").replace(/\u0000/g, ""))) throw new FeedError("Το XML ορίζει δικές του οντότητες (ENTITY) και δεν το ανοίγουμε. Ζητήστε ένα απλό XML με τα προϊόντα.");
  let matrix: string[][];
  try { matrix = parseFeed(bytes, { deep: true }).matrix; }
  catch { throw new FeedError("Το XML έχει λάθος στη σύνταξή του και δεν ανοίγει. Ανοίξτε το σε έναν browser: θα σας δείξει τη γραμμή με το λάθος."); }
  if (matrix.length < 2) throw new FeedError("Δεν βρήκαμε προϊόντα μέσα στο XML. Χρειάζεται ένα <product> ή <item> για κάθε προϊόν.");
  if (matrix.length - 1 > MAX_PRODUCTS) throw new FeedError("Το XML έχει πάνω από 10.000 προϊόντα. Στείλτε μας μόνο τα προϊόντα που αφορούν την Euronics.");
  if (matrix[0].length > MAX_FIELDS || matrix.length * matrix[0].length > MAX_CELLS) throw new FeedError(`Το XML έχει πάρα πολλά διαφορετικά πεδία (${matrix[0].length.toLocaleString("el-GR")}). Γράψτε μας για να το δούμε μαζί.`);
  // «g:price» (Google), «spec:Χρώμα» → «price», «Χρώμα»
  matrix[0] = matrix[0].map((h) => (h.startsWith(SPEC_PREFIX) ? h.slice(SPEC_PREFIX.length) : h.replace(/(^|\s)[a-z]\w{0,9}:(?=\w)/gi, "$1")));
  return { name: "XML", matrix };
}
