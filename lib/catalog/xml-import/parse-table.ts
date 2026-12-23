import { detectHeaderRow } from "@/lib/data-import/values";
import type { ParsedFeed } from "@/lib/catalog/xml-import/parse-core";

/**
 * **Αρχείο προμηθευτή (xlsx/csv) → ο ίδιος εικονικός πίνακας με ένα XML feed.** Καθαρή λογική: τα φύλλα τα διαβάζει
 * ο υπάρχων `readWorkbook` (server-only), εδώ μπαίνουν μόνο οι αποφάσεις — ποια γραμμή είναι οι επικεφαλίδες και πώς
 * ενώνονται πολλά φύλλα. Ό,τι βγαίνει από εδώ περνά αυτούσιο στη μηχανή του feed (`runFeed`), οπότε μια παράδοση
 * αρχείου ακολουθεί την ίδια διαδρομή με το XML: diff → λίστα που επιβιώνει → ουρά εισαγωγής.
 */

/** Φύλλα που δεν έχουν προϊόντα (δικά μας templates). Ίδια λίστα με το `detectKind`. */
const RESERVED = new Set(["Οδηγίες", "_meta", "_lists"]);

const IMAGE_HEADER = /image|img|photo|picture|φωτογραφ|εικόν/i;
const txt = (s: unknown) => String(s ?? "").trim();

/**
 * Πολλά φύλλα = ένας πίνακας: ένωση επικεφαλίδων με τη σειρά που πρωτοεμφανίζονται, κάθε γραμμή στη θέση της δικής
 * της επικεφαλίδας. Έτσι ένα αρχείο με «Κινητά», «Τηλεοράσεις», «Tablets» δίνει μία λίστα προϊόντων, όπως το περιμένει
 * ο φάκελος του προμηθευτή — και φύλλα με διαφορετικές στήλες δεν μπερδεύονται μεταξύ τους.
 */
export function sheetsToFeed(sheets: { name: string; matrix: string[][] }[]): ParsedFeed {
  const headers: string[] = [];
  const at = new Map<string, number>();
  const rows: string[][] = [];

  for (const sheet of sheets) {
    if (RESERVED.has(sheet.name)) continue;
    const hr = detectHeaderRow(sheet.matrix);
    const head = (sheet.matrix[hr] ?? []).map(txt);
    if (!head.some(Boolean)) continue;
    // Στήλη χωρίς επικεφαλίδα: παίρνει όνομα από τη θέση της, ώστε να μη χαθεί και να μην πέσει πάνω σε άλλη.
    const cols = head.map((h, i) => h || `Στήλη ${i + 1}`);
    const idx = cols.map((h) => {
      let n = at.get(h);
      if (n === undefined) { n = headers.length; headers.push(h); at.set(h, n); }
      return n;
    });
    for (const line of sheet.matrix.slice(hr + 1)) {
      if (!line?.some((c) => txt(c))) continue;
      const row: string[] = [];
      idx.forEach((n, i) => { const v = txt(line[i]); if (v) row[n] = v; });
      if (row.some(Boolean)) rows.push(row);
    }
  }

  const matrix = [headers, ...rows.map((r) => Array.from({ length: headers.length }, (_, i) => r[i] ?? ""))];
  return {
    headers,
    matrix,
    counts: {
      products: rows.length,
      tags: headers.length,
      categories: 0,
      specLabels: 0,
      images: headers.filter((h) => IMAGE_HEADER.test(h)).length,
    },
  };
}
