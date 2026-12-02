import { test } from "node:test";
import assert from "node:assert/strict";
import { eanVariants, normEan, numCell, parseCsv, detectDelimiter, detectHeaderRow, headerSignature, gtin14, labelKey } from "./values";

test("eanVariants: επιστημονική μορφή = ίδιο με το απλό (έγκυρο EAN, μη κενό)", () => {
  const v = eanVariants("5201230000005");
  assert.ok(v.length > 0);
  assert.deepEqual(eanVariants("5.201230000005E+12"), v);
  assert.deepEqual(eanVariants("5.901234123457E+12"), eanVariants("5901234123457"));
  assert.ok(eanVariants("5.901234123457E+12").includes("5901234123457"));
});
test("eanVariants: χαμένα ψηφία → [] (δεν μαντεύονται)", () => {
  assert.deepEqual(eanVariants("5.20123E+12"), []);
});
test("eanVariants: αριστερά μηδενικά", () => {
  assert.ok(eanVariants("0123456789012").includes("123456789012"));
  assert.ok(eanVariants("5901234123457").includes("05901234123457"));
});
test("normEan: χαμένα ψηφία δεν μαντεύονται", () => {
  assert.equal(normEan("5.90123E+12"), null);
});
test("numCell: αριθμητικό κελί, όχι κείμενο", () => {
  assert.equal(numCell(1234.5), "1234.5");
  assert.equal(numCell(1.5), "1.5");
  assert.equal(numCell(1.234), "1.2340"); // να μη διαβαστεί ως 1234
  assert.equal(numCell("1.234,50"), null); // κείμενο → το χειρίζεται το cellText
});
test("κείμενο: csv, επικεφαλίδες, labelKey", () => {
  assert.equal(detectDelimiter("a;b;c\n1;2;3"), ";");
  assert.deepEqual(parseCsv('a;"b;c"\n1;2'), [["a", "b;c"], ["1", "2"]]);
  assert.equal(detectHeaderRow([["Τίτλος"], ["Κωδικός", "Όνομα"], ["1", "x"]]), 1);
  assert.equal(headerSignature(["Β", "α "]), headerSignature(["Α", "β"]));
  assert.equal(gtin14("5901234123457"), "05901234123457");
  assert.equal(labelKey("Χρώμας *"), "χρωμασ");
});
