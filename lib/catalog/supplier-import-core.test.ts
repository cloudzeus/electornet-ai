import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyRow, dupOfRows, lostEanWarning } from "./supplier-import-core";
import type { FoundItem } from "./import-hub/resolve-core";

const item = (source: FoundItem["source"], onWeb = true): FoundItem => ({
  mtrl: 7, code: "C7", name: "N", barcode: null, factoryCode: null, brandId: null, active: source !== "inactive", onWeb,
  webExcluded: false, specGroupS1Id: null, webCat1: null, webCat2: null, source,
});

test("διπλή γραμμή → σφάλμα με τον αριθμό της πρώτης", () => {
  const d = classifyRow("new", undefined, null, 4);
  assert.equal(d.action, "error"); assert.equal(d.error, "Το ίδιο είδος υπάρχει και στη γραμμή 4");
});
test("ανενεργό δεν είναι σφάλμα: existing → update, new → fill, με σημείωση και χωρίς eshop", () => {
  const u = classifyRow("existing", "7", item("inactive", false), null);
  assert.equal(u.action, "update"); assert.equal(u.entersEshop, false); assert.match(u.note!, /Ανενεργό στο SoftOne \(MTRL 7\)/);
  const f = classifyRow("new", undefined, item("inactive", false), null);
  assert.equal(f.action, "fill"); assert.equal(f.policy, "blanks"); assert.equal(f.entersEshop, false); assert.match(f.note!, /μένει ανενεργό/);
});
test("existing με match → update, policy changed", () => {
  const d = classifyRow("existing", "7", item("mirror"), null);
  assert.deepEqual([d.action, d.policy, d.mtrl, d.entersEshop], ["update", "changed", 7, false]);
});
test("existing χωρίς match → σφάλμα", () => {
  assert.equal(classifyRow("existing", "9", null, null).error, "Δεν βρέθηκε στο SoftOne ούτε με κωδικό/EAN");
});
test("new με match → fill, policy blanks, note", () => {
  const d = classifyRow("new", undefined, item("mirror"), null);
  assert.deepEqual([d.action, d.policy, d.note], ["fill", "blanks", "Υπάρχει ήδη στο SoftOne (MTRL 7): συμπληρώνονται μόνο τα κενά"]);
});
test("new χωρίς match → create", () => {
  const d = classifyRow("new", undefined, null, null);
  assert.deepEqual([d.action, d.entersEshop], ["create", false]);
});
test("entersEshop όταν το είδος υπάρχει αλλά δεν είναι στο web", () => {
  assert.equal(classifyRow("new", undefined, item("live", false), null).entersEshop, true);
});

test("#4 ίδιος κωδικός δύο φορές: η δεύτερη γραμμή είναι διπλή· είδος που υπάρχει ήδη γίνεται fill, όχι σφάλμα", () => {
  const dups = dupOfRows([
    { rowNo: 2, mtrl: null, code: "ABC-1" }, { rowNo: 3, mtrl: null, code: "abc-1" },
    { rowNo: 4, mtrl: 7 }, { rowNo: 5, mtrl: 7 }, { rowNo: 6, mtrl: null, barcode: "4006381333931" }, { rowNo: 7, mtrl: null, barcode: "04006381333931" },
  ]);
  assert.deepEqual(dups, [null, 2, null, 4, null, 6]);
  assert.equal(classifyRow("new", undefined, item("mirror"), dups[0]).action, "fill");
});
test("#5 ανενεργό (ISACTIVE=0) δεν αντιμετωπίζεται ως νέο", () => {
  assert.notEqual(classifyRow("new", undefined, item("inactive", false), null).action, "create");
});

test("EAN σε επιστημονική μορφή που έχασε ψηφία → προειδοποίηση· σωστό EAN ή σκέτο κείμενο → καμία", () => {
  assert.match(lostEanWarning("5.90123E+12")!, /χάλασε από το Excel/);
  assert.equal(lostEanWarning("5901234123457"), null);
  assert.equal(lostEanWarning("5.901234123457E+12"), null);
  assert.equal(lostEanWarning("ABC"), null);
});
