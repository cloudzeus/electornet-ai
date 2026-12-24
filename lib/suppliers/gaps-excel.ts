import "server-only";
import ExcelJS from "exceljs";
import { fillPlan } from "./gaps-excel-core";
import type { LinkBad } from "./links-core";
import { ourSpecKeys, readSource, type RawRef } from "./raw";
import { rawView } from "./raw-core";

/**
 * **Οι εκκρεμότητες του αρχείου σε Excel.** Δεν είναι αναφορά για εμάς: είναι το ίδιο αρχείο γυρισμένο πίσω, με τον
 * κωδικό και το όνομα του προμηθευτή για να αναγνωρίσει τη γραμμή, κίτρινα τα κελιά που περιμένουμε, και μόνο τα
 * προϊόντα που λείπει κάτι. Το γεμίζει και μας το ξαναστέλνει. Δικές μας τιμές δεν μπαίνουν ποτέ.
 */
export type GapsFile = { bytes: Uint8Array; name: string; rows: number; fields: number } | { note: string };

const HEAD = "FF122A58", ASK = "FFFFF2B8";
const clean = (s: string) => s.replace(/[\\/:*?"<>|[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);

export async function gapsExcel(ref: RawRef, bad: LinkBad[] = []): Promise<GapsFile> {
  const s = await readSource(ref);
  if ("note" in s) return s;
  const v = rawView(s.src.via, s.src.heads, s.src.body, s.src.total, undefined, await ourSpecKeys());
  if (!v.gaps.length && !bad.length) return { note: "Σε αυτό το αρχείο δεν λείπει κάτι από όσα χρειαζόμαστε." };
  const plan = fillPlan(v.cols.map((c) => c.head), s.src.body, v.gaps);

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Τι λείπει", { views: [{ state: "frozen", xSplit: 1, ySplit: 2 }] });
  ws.columns = plan.cols.map((c) => ({ width: c.ask ? 30 : 22 }));
  const intro = ws.addRow([`Συμπληρώστε τα κίτρινα κελιά και στείλτε μας το αρχείο. ${plan.rows.length} από τα ${plan.of} προϊόντα χρειάζονται κάτι. Μην αλλάξετε τους κωδικούς.`]);
  intro.font = { italic: true, color: { argb: "FF5A6472" } };
  ws.mergeCells(1, 1, 1, Math.max(1, plan.cols.length));
  const head = ws.addRow(plan.cols.map((c) => (c.role && c.role !== c.head.toLowerCase() ? `${c.head} (${c.role})` : c.head)));
  head.height = 32;
  head.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEAD } }; c.alignment = { vertical: "middle", wrapText: true }; });
  for (const r of plan.rows) {
    const line = ws.addRow(r.cells);
    plan.cols.forEach((c, k) => { const cell = line.getCell(k + 1); cell.numFmt = "@"; if (c.ask && !r.cells[k]) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ASK } }; });
  }
  ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: plan.cols.length } };

  if (bad.length) {
    const w2 = wb.addWorksheet("Φωτογραφίες που δεν ανοίγουν");
    w2.columns = [{ width: 90 }, { width: 22 }];
    const h = w2.addRow(["Διεύθυνση", "Τι απαντά"]);
    h.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEAD } }; });
    for (const b of bad) w2.addRow([b.url, b.why]);
  }
  return { bytes: new Uint8Array(await wb.xlsx.writeBuffer()), name: `Τι λείπει - ${clean(ref.name.replace(/\.[a-z0-9]+$/i, ""))}.xlsx`, rows: plan.rows.length, fields: plan.cols.filter((c) => c.ask).length };
}
