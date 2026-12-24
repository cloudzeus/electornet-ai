import "server-only";
import ExcelJS from "exceljs";
import { cellText, RESERVED } from "@/lib/catalog/supplier-sheet";
import { readWorkbook, findMapping } from "@/lib/catalog/foreign-import/read";
import { detectKind, type FileKind } from "@/lib/data-import/detect";
import { whoSent, type WhoDTO } from "@/lib/catalog/import-hub/who";

export type SavedMappingRef = { id: string; name: string };

/**
 * Αναγνωρίζει το ανεβασμένο αρχείο (template / λίστα κλειδιών / ξένο), βρίσκει την αποθηκευμένη αντιστοίχιση στηλών αν
 * είναι ξένο, και **ποιανού προμηθευτή είναι** (`who`, από τα προϊόντα του — όχι από το όνομα). Καμία εγγραφή.
 */
export async function inspectUpload(file: File): Promise<{ kind: FileKind; savedMapping: SavedMappingRef | null; who: WhoDTO | null }> {
  const buf = await file.arrayBuffer();
  // Ο προμηθευτής δεν εξαρτάται από το είδος του αρχείου: ίδια απάντηση για template και για ξένο Excel.
  // Η αναγνώριση προμηθευτή δεν μπλοκάρει ποτέ το ανέβασμα — αλλά σιωπηλή αποτυχία έκρυβε σφάλμα, οπότε γράφεται.
  const who = await whoSent(buf, file.name).catch((e) => { console.error("[import-hub/who]", e); return null; });
  if (/\.xlsx$/i.test(file.name)) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ExcelJS.Buffer).catch(() => null);
    const raw = cellText(wb.getWorksheet("_meta")?.getCell("A1").value ?? null);
    const data = wb.worksheets.filter((w) => !RESERVED.has(w.name) && w.state === "visible");
    if (raw && data.length) {
      const rowsOf = (w: ExcelJS.Worksheet) => Math.max(0, w.actualRowCount - 1);
      const first: string[][] = [];
      data[0].eachRow({ includeEmpty: false }, (row, n) => { const cells: string[] = []; row.eachCell({ includeEmpty: true }, (c, col) => { cells[col - 1] = cellText(c.value); }); first[n - 1] = cells; });
      const kind = detectKind({ sheetNames: wb.worksheets.map((w) => w.name), meta: raw, firstSheet: Array.from(first, (r) => r ?? []), totalRows: data.reduce((s, w) => s + rowsOf(w), 0) });
      if (kind.kind === "template") return { kind, savedMapping: null, who };
    }
  }
  const { sheets } = await readWorkbook(buf, file.name);
  const first = sheets[0]?.matrix ?? [];
  const kind = detectKind({ sheetNames: sheets.map((s) => s.name), meta: null, firstSheet: first, vertical: sheets[0]?.vertical });
  if (kind.kind !== "foreign") return { kind, savedMapping: null, who };
  const m = await findMapping(first[kind.headerRow] ?? []);
  return { kind, savedMapping: m ? { id: m.id, name: m.name } : null, who };
}
