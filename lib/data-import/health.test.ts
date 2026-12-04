import test from "node:test";
import assert from "node:assert/strict";
import { fileHealth } from "./health";

test("barcode «5,21302E+12» → ean-scientific με σωστούς μετρητές", () => {
  const rows = [["A1", "5,21302E+12"], ["A2", "5,21302E+12"], ["A3", "4006381333931"], ["A4", ""], []];
  const w = fileHealth(["SKU", "barcode"], rows, { 1: "field:barcode" });
  assert.equal(w.length, 1);
  assert.deepEqual({ ...w[0], message: undefined }, { column: "barcode", kind: "ean-scientific", rows: 2, total: 4, message: undefined });
  assert.equal(w[0].message, "Το barcode χάλασε από το Excel σε 2 από 4 γραμμές (επιστημονική μορφή). Στα είδη που υπάρχουν μένει το barcode του SoftOne. Στα νέα μπαίνει από το Icecat μόνο όταν ταιριάζει με τα ψηφία που έμειναν στο αρχείο· τα υπόλοιπα μένουν χωρίς barcode. Καλύτερα: το αρχικό .xlsx ή η στήλη σωσμένη ως Κείμενο.");
});
test("χιλιάδες στο μήνυμα με τελεία", () => {
  const rows = Array.from({ length: 1200 }, () => ["5.21302E+12"]);
  assert.match(fileHealth(["barcode"], rows, { 0: "field:barcode" })[0].message, /σε 1\.200 από 1\.200 γραμμές/);
});
test("επιστημονική μορφή χωρίς χαμένα ψηφία δεν είναι πρόβλημα", () => {
  assert.deepEqual(fileHealth(["ean"], [["4.006381333931E+12"]], { 0: "field:barcode" }), []);
});
test("mixed-decimal και mostly-empty", () => {
  const rows = [["111,22", ""], ["80,5", ""], ["3.10", ""], ["5", ""], ["7", "x"], ["1", ""]];
  const w = fileHealth(["timi", "Περιγραφή"], rows, { 0: "cost", 1: "field:descText" });
  assert.deepEqual(w.map((x) => [x.kind, x.rows, x.total]), [["mixed-decimal", 1, 6], ["mostly-empty", 5, 6]]);
});
test("φωτογραφίες και αγνοημένες στήλες δεν μετρούν ως κενές", () => {
  assert.deepEqual(fileHealth(["Image5Link", "x"], [["", "a"], ["", "b"]], { 0: "media:image", 1: "ignore" }), []);
});
test("αμφίσημα ποσά «1.299» μετρούν στο mixed-decimal ακόμη και χωρίς ανάμειξη", () => {
  const w = fileHealth(["timi"], [["12.50"], ["99.90"], ["1.299"]], { 0: "cost" });
  assert.deepEqual(w.map((x) => [x.kind, x.rows, x.total]), [["mixed-decimal", 1, 3]]);
  assert.deepEqual(fileHealth(["timi"], [["111,22"], ["80"]], { 0: "cost" }), []);
});

import { brokenBarcode } from "./health";
test("brokenBarcode: επιστημονική μορφή που έχασε ψηφία· σωστό EAN ή χωρίς χαμένα ψηφία όχι", () => {
  assert.equal(brokenBarcode("1,21E+12"), true);
  assert.equal(brokenBarcode(" 5.21302E+12 "), true);
  assert.equal(brokenBarcode("4006381333931"), false);
  assert.equal(brokenBarcode("4.006381333931E+12"), false);
  assert.equal(brokenBarcode(""), false);
});
