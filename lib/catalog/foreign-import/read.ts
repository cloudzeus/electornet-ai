import "server-only";
import ExcelJS from "exceljs";
import iconv from "iconv-lite";
import { db } from "@/lib/db";
import { cellText, RESERVED } from "@/lib/catalog/supplier-sheet";
import { zipFits } from "@/lib/catalog/foreign-import/zip-size";
import { foldVertical, type VerticalFold } from "@/lib/data-import/vertical";
import { blockLayout, BLOCK_SHEET, type BlockSummary } from "@/lib/data-import/block-layout";
import { configToSaved, headerSignature, parseCsv, numCell, UserError, type MappingConfig, type SavedConfig, type SavedPrice } from "@/lib/catalog/foreign-import/core";

export { UserError };

/**
 * **Τα φύλλα όπως τα μετρά ο οδηγός.** Στα δικά μας template τα «Οδηγίες», «_lists» και «_meta» δεν εμφανίζονται ποτέ
 * προς επιλογή, άρα το αποθηκευμένο `sheetIdx` μετρά χωρίς αυτά. Όποιος ξαναδιαβάζει ένα πρόχειρο περνά από εδώ,
 * αλλιώς δείχνει το φύλλο βοηθητικών λιστών αντί για τα προϊόντα.
 */
export const dataSheets = <T extends { name: string }>(sheets: T[]): T[] => { const x = sheets.filter((s) => !RESERVED.has(s.name)); return x.length ? x : sheets; };

/**
 * Ανάγνωση ξένου αρχείου (xlsx / csv) σε πίνακα κειμένων και αποθηκευμένες αντιστοιχίσεις στηλών ανά υπογραφή επικεφαλίδων.
 * Ο πίνακας κρατά τους αριθμούς γραμμών του Excel (index 0 = γραμμή 1): οι κενές γραμμές είναι [].
 */
/** `vertical`: το φύλλο ήταν κάθετος κατάλογος και γύρισε σε οριζόντιο — τότε ο `matrix` ΔΕΝ κρατά τους αριθμούς γραμμών του Excel (γραμμή 1 = επικεφαλίδες, μετά ένα προϊόν ανά γραμμή). */
export type Sheet = { name: string; matrix: string[][]; vertical?: Omit<VerticalFold, "matrix"> };

const MAX_BYTES = 15 * 1024 * 1024;
const MAX_ROWS = 10000;
const MAX_UNZIPPED = 300 * 1024 * 1024;
const BAD_TYPE = "Το αρχείο πρέπει να είναι .xlsx ή .csv — άνοιξέ το στο Excel και αποθήκευσέ το ως .xlsx.";

const nonEmpty = (r: string[]) => r.some((c) => c);

/** Όριο γραμμών: μη κενές γραμμές μείον μία (επικεφαλίδα) — απλό και συντηρητικό. */
function checkRows(sheets: Sheet[]) {
  for (const s of sheets) if (s.matrix.filter(nonEmpty).length - 1 > MAX_ROWS) throw new UserError("Το αρχείο έχει πάνω από 10.000 γραμμές.");
}

async function readXlsx(buf: ArrayBuffer): Promise<{ sheets: Sheet[]; meta: string | null }> {
  if (!(await zipFits(new Uint8Array(buf), MAX_UNZIPPED))) throw new UserError("Το αρχείο είναι πολύ μεγάλο όταν ανοίγει. Κράτα μόνο το φύλλο με τα προϊόντα και ξαναδοκίμασε.");
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf as unknown as ExcelJS.Buffer); } catch { throw new UserError("Το αρχείο δεν διαβάζεται ως .xlsx — ίσως είναι κατεστραμμένο ή προστατευμένο με κωδικό."); }
  const sheets: Sheet[] = [];
  let meta: string | null = null;
  for (const ws of wb.worksheets) {
    if (ws.name === "_meta") { meta = cellText(ws.getCell("A1").value) || null; continue; }
    const matrix: string[][] = [];
    ws.eachRow({ includeEmpty: false }, (row, rowNo) => {
      const cells: string[] = [];
      // Αριθμητικά κελιά μέσω numCell: ο αριθμός 1.234 δεν πρέπει να διαβαστεί ως «χίλια διακόσια…» από το parseMoney
      row.eachCell({ includeEmpty: false }, (cell, col) => { const t = numCell(cell.value) ?? cellText(cell.value); if (t) { while (cells.length < col - 1) cells.push(""); cells[col - 1] = t; } });
      if (!cells.length) return;
      while (matrix.length < rowNo - 1) matrix.push([]); // κενές γραμμές ανάμεσα → [] ώστε index = γραμμή Excel − 1
      matrix[rowNo - 1] = cells;
    });
    if (matrix.some(nonEmpty)) sheets.push({ name: ws.name, matrix });
  }
  return { sheets, meta };
}

function readCsv(buf: ArrayBuffer, fileName: string): Sheet[] {
  let text = new TextDecoder("utf-8").decode(buf);
  if (text.includes("�")) text = iconv.decode(Buffer.from(buf), "win1253"); // όχι έγκυρο UTF-8 → ελληνικό Excel (ANSI)
  const matrix = parseCsv(text);
  while (matrix.length && !nonEmpty(matrix[matrix.length - 1])) matrix.pop();
  if (!matrix.length) return [];
  return [{ name: fileName.replace(/^.*[\\/]/, "").replace(/\.csv$/i, "") || "csv", matrix }];
}

/** Διαβάζει .xlsx (όλα τα φύλλα με περιεχόμενο) ή .csv (ένα φύλλο, διαχωριστής `;` `,` ή tab). Άλλος τύπος ή υπέρβαση ορίων → Error με ελληνικό μήνυμα. */
/** `meta`: το κρυφό φύλλο `_meta` των δικών μας templates (κείμενο JSON), όταν υπάρχει — έτσι ο οδηγός ξένου αρχείου αναγνωρίζει δικό μας αρχείο χωρίς δεύτερη ανάγνωση. */
/** `blocks`: περίληψη της μετατροπής, όταν το αρχείο ήταν κατάλογος «σε μπλοκ». */
export async function readWorkbook(buf: ArrayBuffer, fileName: string): Promise<{ sheets: Sheet[]; meta: string | null; blocks?: BlockSummary }> {
  const ext = /\.([^./\\]+)$/.exec(fileName)?.[1]?.toLowerCase();
  if (ext !== "xlsx" && ext !== "csv") throw new UserError(BAD_TYPE);
  if (buf.byteLength > MAX_BYTES) throw new UserError("Το αρχείο ξεπερνά τα 15 MB.");
  const read = ext === "xlsx" ? await readXlsx(buf) : { sheets: readCsv(buf, fileName), meta: null };
  let sheets = read.sheets;
  const meta = read.meta;
  // Κατάλογος «σε μπλοκ» (τίτλος + «χαρακτηριστικό | τιμή», συχνά ένα φύλλο ανά κατηγορία) → ένας πίνακας πρώτος· τα υπόλοιπα φύλλα μένουν.
  // Ντετερμινιστικό: κάθε επόμενη κλήση (κατηγορίες, προεπισκόπηση) ξαναδιαβάζει το αρχείο και βρίσκει το ίδιο φύλλο με το ίδιο όνομα.
  const b = blockLayout(sheets);
  if (b) sheets = [{ name: BLOCK_SHEET, matrix: b.matrix }, ...sheets.filter((s) => !b.converted.has(s.name))];
  checkRows(sheets);
  // Κάθετος κατάλογος → οριζόντιος εδώ, μία φορά: όλα τα βήματα (αναγνώριση, στήλες, προεπισκόπηση, εκτέλεση) περνούν από εδώ.
  // Το φύλλο που έφτιαξε η μετατροπή μπλοκ είναι ήδη οριζόντιο: δεν ξαναγυρίζεται.
  const fold = (s: Sheet, known?: Set<string>) => { const f = foldVertical(s.matrix, { known }); if (f) { s.matrix = f.matrix; s.vertical = { products: f.products, labels: f.labels }; } };
  for (const s of sheets) if (s.name !== BLOCK_SHEET) fold(s);
  // Δεύτερο πέρασμα με τις ετικέτες όσων αναγνωρίστηκαν: πιάνει και τα φύλλα που μόνα τους δεν ξεχώριζαν (ένα προϊόν, ή ανόμοια χαρακτηριστικά)
  const known = new Set(sheets.filter((s) => s.vertical).flatMap((s) => s.matrix[0]?.slice(1) ?? []));
  if (known.size) for (const s of sheets) if (!s.vertical && s.name !== BLOCK_SHEET) fold(s, known);
  return { sheets, meta, ...(b ? { blocks: b.summary } : {}) };
}

// ---------- Αποθηκευμένες αντιστοιχίσεις ----------

export type StoredMapping = { id: string; name: string; headerSignature: string; config: SavedConfig; createdById: string | null; createdAt: Date; updatedAt: Date };

/** Αποθηκεύει την αντιστοίχιση στηλών (με κλειδί επικεφαλίδας). Ίδια υπογραφή επικεφαλίδων (unique) → ενημέρωση ονόματος/ρυθμίσεων της υπάρχουσας. */
export async function saveMapping(name: string, headers: string[], config: MappingConfig, staffId: string | null, price?: SavedPrice): Promise<StoredMapping> {
  const signature = headerSignature(headers);
  if (!signature) throw new UserError("Δεν υπάρχουν επικεφαλίδες για να αποθηκευτεί η αντιστοίχιση.");
  const data = { name, config: { ...configToSaved(config, headers), ...(price ? { price } : {}) } as object };
  const row = await db.importMapping.upsert({ where: { headerSignature: signature }, update: data, create: { ...data, headerSignature: signature, createdById: staffId } });
  return row as unknown as StoredMapping;
}

/** Η αποθηκευμένη αντιστοίχιση για αυτές τις επικεφαλίδες (ίδια υπογραφή), ή null. Δείκτες στηλών: `configForHeaders(m.config, headers)`. */
export async function findMapping(headers: string[]): Promise<StoredMapping | null> {
  const signature = headerSignature(headers);
  if (!signature) return null;
  const row = await db.importMapping.findUnique({ where: { headerSignature: signature } });
  return row as unknown as StoredMapping | null;
}

/**
 * Αυτόματη αποθήκευση από τον οδηγό (σε κάθε αλλαγή και στην προεπισκόπηση): όνομα = αυτό που έγραψε ο χρήστης, αλλιώς
 * της υπάρχουσας, αλλιώς του αρχείου. Οι αντιστοιχίσεις μάρκας/κατηγορίας για τιμές που ΔΕΝ έχει αυτό το αρχείο μένουν.
 */
export async function autosaveMapping(saveAs: string, fileName: string, headers: string[], config: MappingConfig, staffId: string | null, price: SavedPrice): Promise<StoredMapping> {
  const old = await findMapping(headers);
  const name = saveAs || old?.name || fileName.replace(/\.[^./\\]+$/, "").trim().slice(0, 80) || "Αντιστοίχιση";
  const merged = { ...config, brandMap: { ...old?.config.brandMap, ...config.brandMap }, categoryMap: { ...old?.config.categoryMap, ...config.categoryMap } };
  return saveMapping(name, headers, merged, staffId, price);
}
