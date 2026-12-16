import ExcelJS from "exceljs";
import { cellName, columnKey, type Columns, type Edit } from "./check";

/** Το φύλλο που προσθέτουμε στο διορθωμένο Excel. Αν το ξανανεβάσει, το αγνοούμε. */
export const LOG_SHEET = "Τι άλλαξε";
export type Change = Edit & { before: string; from: string };
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const XLSX_MIME = XLSX;

const GREEN: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD8F0E0" } };
const TEXT_KEYS = ["field:barcode", "field:factoryCode", "field:code", "field:name", "field:descText"];
/** Αριθμός όπου είναι αριθμός, ώστε να δουλεύουν οι τύποι του. Barcode και κωδικοί πάντα κείμενο: αλλιώς τους ξαναχαλά το Excel. */
const typed = (v: string, key: string): string | number | null => (!v ? null : !TEXT_KEYS.includes(key) && /^-?\d{1,9}(,\d+)?$/.test(v) ? Number(v.replace(",", ".")) : v);

function log(wb: ExcelJS.Workbook, changes: Change[], heads: string[]) {
  const old = wb.getWorksheet(LOG_SHEET); if (old) wb.removeWorksheet(old.id);
  const ws = wb.addWorksheet(LOG_SHEET);
  ws.columns = [{ width: 10 }, { width: 30 }, { width: 44 }, { width: 44 }, { width: 28 }];
  ws.addRow(["Κελί", "Στήλη", "Ήταν", "Έγινε", "Από πού"]).font = { bold: true };
  for (const c of changes) ws.addRow([cellName(c.r, c.c), heads[c.c] ?? "", c.before || "(κενό)", c.v || "(κενό)", c.from === "tool" ? "Πρόταση του ελέγχου" : c.from]).eachCell((x) => { x.numFmt = "@"; });
}

/** Νέο βιβλίο με τις ίδιες θέσεις κελιών. `rows`: μόνο αυτές οι γραμμές (και ό,τι υπάρχει έως τους τίτλους). */
export async function freshExcel(o: { sheet: string; cells: string[][]; headerRow: number; columns: Columns; changes: Change[]; rows?: number[] }): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet(o.sheet.replace(/[\\/*?:[\]]/g, " ").slice(0, 31) || "Προϊόντα"), only = o.rows && new Set(o.rows);
  const kept = (r: number) => r <= o.headerRow || !only || only.has(r), changes = o.changes.filter((c) => kept(c.r));
  // όλα ως κείμενο: ό,τι διάβασε ο έλεγχος, αυτό ακριβώς διαβάζει και το Κέντρο εισαγωγής
  o.cells.forEach((line, r) => { if (kept(r)) line?.forEach((v, c) => { if (v) { const x = ws.getCell(r + 1, c + 1); x.numFmt = "@"; x.value = v; } }); });
  for (const c of changes) ws.getCell(c.r + 1, c.c + 1).fill = GREEN;
  ws.getRow(o.headerRow + 1).font = { bold: true };
  ws.columns.forEach((c) => { c.width = 20; });
  log(wb, changes, o.cells[o.headerRow] ?? []);
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

/**
 * Το δικό του αρχείο με τις διορθώσεις πάνω του: χρωματισμένα κελιά και φύλλο «Τι άλλαξε». Οι τύποι γίνονται οι τιμές τους,
 * γιατί μια διόρθωση σε στήλη που τροφοδοτεί τύπο θα άλλαζε σιωπηλά κι άλλα κελιά. Αρχείο που δεν ξαναγράφεται (ή CSV) → νέο βιβλίο.
 */
export async function correctedExcel(o: { original: Uint8Array | null; sheet: string; cells: string[][]; headerRow: number; columns: Columns; changes: Change[] }): Promise<Uint8Array> {
  if (o.original) try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(o.original.slice().buffer as unknown as ExcelJS.Buffer);
    const ws = wb.getWorksheet(o.sheet);
    if (ws) {
      for (const s of wb.worksheets) s.eachRow((row) => row.eachCell((c) => { if (c.type === ExcelJS.ValueType.Formula) c.value = (c.result ?? null) as ExcelJS.CellValue; }));
      for (const e of o.changes) {
        const cell = ws.getCell(e.r + 1, e.c + 1), v = typed(e.v, e.r <= o.headerRow ? "field:name" : columnKey(o.columns[e.c]));
        if (typeof v === "string") cell.numFmt = "@"; else if (cell.numFmt === "@") cell.numFmt = "General";
        cell.value = v; cell.fill = GREEN;
      }
      log(wb, o.changes, o.cells[o.headerRow] ?? []);
      return new Uint8Array(await wb.xlsx.writeBuffer());
    }
  } catch (e) { console.error("[suppliers] διορθωμένο Excel από το δικό του αρχείο", e); }
  return freshExcel(o);
}
