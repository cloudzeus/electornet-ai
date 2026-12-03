// Προειδοποιήσεις για όλο το αρχείο (όχι ανά γραμμή): barcode χαλασμένο από το Excel, ανάμικτη υποδιαστολή, στήλη σχεδόν κενή. Καθαρή TS.
import { ambiguousAmount, numVote } from "./numbers";
import { normEan } from "./values";

export interface FileWarning { column: string; kind: "ean-scientific" | "mixed-decimal" | "mostly-empty"; rows: number; total: number; message: string }

const n = (x: number) => new Intl.NumberFormat("el-GR").format(x);
/** «5,21302E+12» / «5.21302E+12»: επιστημονική μορφή του Excel. */
const SCIENTIFIC = /^\d+(?:[.,]\d+)?[eE]\+?\d+$/;
/** Barcode που το Excel έγραψε σε επιστημονική μορφή και έχασε ψηφία («1,21E+12»): δεν είναι barcode, δεν χρησιμοποιείται για εύρεση. */
export const brokenBarcode = (v: string): boolean => SCIENTIFIC.test(String(v ?? "").trim()) && normEan(String(v).trim()) == null;

/**
 * `targets`: στήλη → κωδικοποιημένος στόχος («field:barcode», «cost», «rrp», «ignore»…). Μετρά μόνο γραμμές με κάποια τιμή.
 * - ean-scientific: στήλη barcode με τιμές σε επιστημονική μορφή που έχασαν ψηφία (το normEan δεν τις δέχεται).
 * - mixed-decimal: στήλη τιμής με αριθμούς και με κόμμα και με τελεία ως υποδιαστολή (μετρά τη μειοψηφία) ή με αμφίσημα
 *   ποσά «1.299» / «1,299» (χιλιάδες ή υποδιαστολή — μετρούν όλα).
 * - mostly-empty: αντιστοιχισμένη στήλη (όχι φωτογραφίες) κενή σε ≥ 80% των γραμμών.
 */
export function fileHealth(headers: string[], rows: string[][], targets: Record<number, string>): FileWarning[] {
  const data = rows.filter((r) => r.some((c) => String(c ?? "").trim()));
  const total = data.length, out: FileWarning[] = [];
  if (!total) return out;
  for (const [k, t] of Object.entries(targets)) {
    const i = Number(k), column = String(headers[i] ?? "").trim() || `Στήλη ${i + 1}`;
    const vals = data.map((r) => String(r[i] ?? "").trim());
    if (t === "field:barcode") {
      const bad = vals.filter(brokenBarcode).length;
      if (bad) out.push({ column, kind: "ean-scientific", rows: bad, total, message: `Το barcode χάλασε από το Excel σε ${n(bad)} από ${n(total)} γραμμές (επιστημονική μορφή). Στα είδη που υπάρχουν μένει το barcode του SoftOne. Στα νέα μπαίνει από το Icecat μόνο όταν ταιριάζει με τα ψηφία που έμειναν στο αρχείο· τα υπόλοιπα μένουν χωρίς barcode. Καλύτερα: το αρχικό .xlsx ή η στήλη σωσμένη ως Κείμενο.` });
    }
    if (t === "cost" || t === "rrp") {
      let el = 0, en = 0;
      for (const v of vals) { const x = numVote(v); if (x === "el") el++; else if (x === "en") en++; }
      const few = Math.min(el, en), amb = vals.filter(ambiguousAmount).length;
      const parts = [few ? `ποσά με κόμμα (${n(el)}) και με τελεία (${n(en)}) ως υποδιαστολή` : "", amb ? `${n(amb)} αμφίσημα ποσά (π.χ. «1.299»: 1.299 ή 1299)` : ""].filter(Boolean);
      if (few || amb) out.push({ column, kind: "mixed-decimal", rows: few + amb, total, message: `Η στήλη «${column}» έχει ${parts.join(" και ")}. Τα αμφίσημα διαβάζονται όπως πάντα (τελεία = χιλιάδες) και σημειώνονται στη γραμμή τους — έλεγξέ τα.` });
    }
    if (t !== "ignore" && !t.startsWith("media:")) {
      const empty = vals.filter((v) => !v).length;
      if (empty / total >= 0.8) out.push({ column, kind: "mostly-empty", rows: empty, total, message: `Η στήλη «${column}» είναι κενή σε ${n(empty)} από ${n(total)} γραμμές — έλεγξε ότι είναι η σωστή στήλη.` });
    }
  }
  return out;
}
