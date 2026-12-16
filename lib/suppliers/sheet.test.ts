import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateRawSync } from "node:zlib";
import ExcelJS from "exceljs";
import { zipFits } from "../catalog/foreign-import/zip-size";
import type { Columns } from "./check";
import { correctedExcel, freshExcel, LOG_SHEET, type Change } from "./sheet";

const open = async (b: Uint8Array) => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(b.slice().buffer as unknown as ExcelJS.Buffer); return wb; };
const columns: Columns = { 0: { kind: "field", key: "barcode" }, 1: { kind: "field", key: "name" }, 2: { kind: "rrp" } };
const cells = [["Barcode", "Όνομα", "Λιανική"], ["5,20123E+12", "Πλυντήριο", "400"], ["5201234560011", "Ψυγείο", "500"]];
const changes: Change[] = [{ r: 1, c: 0, v: "5201234560028", before: "5,20123E+12", from: "tool" }, { r: 1, c: 2, v: "499,5", before: "400", from: "Νίκος" }];
const patched = [cells[0], ["5201234560028", "Πλυντήριο", "499,5"], cells[2]];

test("το δικό του αρχείο: μένουν όλα, αλλάζουν μόνο τα κελιά των διορθώσεων, οι τύποι γίνονται τιμές", async () => {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet("Τιμές"), other = wb.addWorksheet("Όροι");
  ws.addRows([["Barcode", "Όνομα", "Λιανική", "Με έκπτωση"], [5.20123e12, "Πλυντήριο", 400, { formula: "C2*0.9", result: 360 }], ["5201234560011", "Ψυγείο", 500, null]]);
  ws.getColumn(2).width = 44; other.addRow(["Παράδοση σε 5 ημέρες"]);
  const out = await open(await correctedExcel({ original: new Uint8Array(await wb.xlsx.writeBuffer()), sheet: "Τιμές", cells: patched, headerRow: 0, columns, changes }));
  const s = out.getWorksheet("Τιμές")!;
  assert.deepEqual([s.getCell("A2").value, s.getCell("C2").value, s.getCell("D2").value, s.getCell("A3").value], ["5201234560028", 499.5, 360, "5201234560011"]);
  assert.equal(s.getColumn(2).width, 44); assert.equal(out.getWorksheet("Όροι")!.getCell("A1").value, "Παράδοση σε 5 ημέρες");
  assert.equal((s.getCell("A2").fill as ExcelJS.FillPattern).fgColor?.argb, "FFD8F0E0"); assert.notEqual((s.getCell("A3").fill as ExcelJS.FillPattern | undefined)?.pattern, "solid");
  const log = out.getWorksheet(LOG_SHEET)!; assert.equal(log.rowCount, 3); assert.deepEqual((log.getRow(3).values as unknown[]).slice(1), ["C2", "Λιανική", "400", "499,5", "Νίκος"]);
});

test("CSV ή αρχείο που δεν ξαναγράφεται: νέο βιβλίο με τα ίδια κελιά", async () => {
  const bad = await open(await correctedExcel({ original: new TextEncoder().encode("a;b"), sheet: "x", cells: patched, headerRow: 0, columns, changes }));
  assert.equal(bad.worksheets[0].getCell("A2").value, "5201234560028");
});

test("υποβολή: μόνο οι γραμμές που φεύγουν, στην ίδια θέση, και οι αλλαγές μόνο αυτών", async () => {
  const wb = await open(await freshExcel({ sheet: "Τιμές/2026", cells: patched, headerRow: 0, columns, changes, rows: [2] })), s = wb.worksheets[0];
  assert.equal(s.getCell("A2").value, null); assert.equal(s.getCell("A3").value, "5201234560011"); assert.equal(s.getCell("A1").value, "Barcode"); assert.equal(wb.getWorksheet(LOG_SHEET)!.rowCount, 1);
});

/** zip με ένα αρχείο· `claim`: τι μέγεθος δηλώνει για τον εαυτό του */
function zip(data: Uint8Array, claim: number) {
  const z = deflateRawSync(data), name = Buffer.from("a.xml"), local = Buffer.alloc(30), cd = Buffer.alloc(46), end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt16LE(name.length, 26);
  cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(8, 10); cd.writeUInt32LE(z.length, 20); cd.writeUInt32LE(claim, 24); cd.writeUInt16LE(name.length, 28);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + name.length + z.length, 16);
  return Buffer.concat([local, name, z, cd, name, end]);
}
test("συμπιεσμένη «βόμβα»: κόβεται από το πραγματικό μέγεθος, όχι από αυτό που δηλώνει", async () => {
  const big = zip(new Uint8Array(5_000_000), 10);
  assert.ok(big.length < 20_000); assert.equal(await zipFits(big, 1_000_000), false); assert.equal(await zipFits(big, 6_000_000), true);
  const wb = new ExcelJS.Workbook(); wb.addWorksheet("a").addRow(["x"]); assert.equal(await zipFits(new Uint8Array(await wb.xlsx.writeBuffer()), 1_000_000), true);
  assert.equal(await zipFits(new TextEncoder().encode("όχι zip"), 10), true);
});
