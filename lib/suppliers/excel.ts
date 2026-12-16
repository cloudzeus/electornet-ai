import "server-only";
import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import type { NeedKind } from "./core";

/**
 * Τα προϊόντα ενός προμηθευτή σε Excel: ό,τι ξέρουμε είναι γραμμένο, ό,τι λείπει είναι κίτρινο κελί. Οι επικεφαλίδες
 * είναι ίδιες με του lib/catalog/supplier-sheet, ώστε το Κέντρο εισαγωγής να τις αναγνωρίζει. Δικές μας τιμές δεν
 * μπαίνουν ποτέ: ούτε χονδρική ούτε λιανική.
 */
export async function supplierExcel(trdr: number, kinds: NeedKind[]): Promise<Uint8Array> {
  const items = await db.s1Item.findMany({ where: { supplierTrdr: trdr }, select: { mtrl: true, code: true, barcode: true, factoryCode: true, guaranteeMonths: true, widthCm: true, heightCm: true, lengthCm: true, weightKg: true } });
  const byCode = new Map(items.map((i) => [String(i.mtrl), i]));
  const rows = await db.product.findMany({
    where: { active: true, erpCode: { in: [...byCode.keys()] } }, orderBy: [{ brand: { name: "asc" } }, { title: "asc" }],
    select: { erpCode: true, title: true, description: true, brand: { select: { name: true } }, _count: { select: { specs: true, media: { where: { kind: "image", hidden: false } } } } },
  });
  type Row = { i: (typeof items)[number]; p: (typeof rows)[number] };
  const num = (n: number | null) => n || null;
  const cols: { header: string; width: number; value?: (r: Row) => string | number | null; ask?: (r: Row) => boolean }[] = [
    { header: "Κωδικός είδους", width: 18, value: (r) => r.i.code },
    { header: "Barcode (EAN)", width: 17, value: (r) => r.i.barcode, ask: () => true },
    { header: "Κωδικός κατασκευαστή", width: 22, value: (r) => r.i.factoryCode, ask: () => true },
    { header: "Μάρκα", width: 16, value: (r) => r.p.brand?.name ?? null },
    { header: "Όνομα", width: 48, value: (r) => r.p.title },
    ...(kinds.includes("prices") ? [{ header: "Χονδρική χωρίς ΦΠΑ (€)", width: 16, ask: () => true }, { header: "Λιανική με ΦΠΑ (€)", width: 16, ask: () => true }, { header: "Διαθέσιμα τεμάχια", width: 14, ask: () => true }] : []),
    ...(kinds.includes("content") ? [
      { header: "Περιγραφή", width: 60, value: (r: Row) => (r.p.description ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 2000) || null, ask: () => true },
      { header: "Χαρακτηριστικά (π.χ. Χωρητικότητα: 9 kg, Στροφές: 1400)", width: 46, value: (r: Row) => (r.p._count.specs >= 5 ? `Έχουμε ${r.p._count.specs}` : null), ask: () => true },
      { header: "Εγγύηση (μήνες)", width: 12, value: (r: Row) => num(r.i.guaranteeMonths), ask: () => true },
      { header: "Πλάτος (εκ.)", width: 11, value: (r: Row) => num(r.i.widthCm), ask: () => true },
      { header: "Ύψος (εκ.)", width: 11, value: (r: Row) => num(r.i.heightCm), ask: () => true },
      { header: "Βάθος (εκ.)", width: 11, value: (r: Row) => num(r.i.lengthCm), ask: () => true },
      { header: "Βάρος (kg)", width: 11, value: (r: Row) => num(r.i.weightKg), ask: () => true },
    ] : []),
    ...(kinds.includes("photos") ? [{ header: "Φωτογραφίες που έχουμε", width: 14, value: (r: Row) => r.p._count.media }, ...[1, 2, 3].map((n) => ({ header: `Φωτογραφία ${n} (σύνδεσμος)`, width: 34, ask: (r: Row) => r.p._count.media < 3 }))] : []),
  ];
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Προϊόντα", { views: [{ state: "frozen", xSplit: 1, ySplit: 1 }] });
  ws.columns = cols.map((c) => ({ width: c.width }));
  const head = ws.addRow(cols.map((c) => c.header));
  head.height = 34;
  head.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF122A58" } }; c.alignment = { vertical: "middle", wrapText: true }; });
  for (const p of rows) {
    const r: Row = { i: byCode.get(p.erpCode)!, p };
    const line = ws.addRow(cols.map((c) => c.value?.(r) ?? null));
    cols.forEach((c, k) => {
      const cell = line.getCell(k + 1);
      if (typeof cell.value === "string") cell.numFmt = "@"; // το Excel δεν πειράζει barcode με μηδενικά μπροστά
      if (cell.value == null && c.ask?.(r)) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF2B8" } };
    });
  }
  ws.getColumn(2).numFmt = "@"; ws.getColumn(3).numFmt = "@";
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
