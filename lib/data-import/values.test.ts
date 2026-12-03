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

// ---------- barcode από Excel/CSV: μορφές που κρατούν όλα τα ψηφία (συνθετικά EAN, έγκυρο ψηφίο ελέγχου) ----------
import { sciHint, sciCompatible, sciMatches } from "./values";
const E13 = "5213020000003", E13B = "5213016000000";

test("normEan: όλες οι μορφές που κρατούν όλα τα ψηφία", () => {
  for (const v of [
    E13, ` ${E13} `, `'${E13}`, `="${E13}"`, `${E13},00`, `${E13}.00`, `${E13}.0`,
    "5.213.020.000.003", "5,213,020,000,003", "5.213.020.000.003,00", "5,213,020,000,003.00", "5 213 020 000 003", "5 213 020 000 003",
    "5-213020-000003", "5,213020000003E+12", "5.213020000003E+12", "5,213020000003e12",
    `${E13} / ${E13B}`, `${E13};${E13B}`, `${E13}, ${E13B}`, `${E13}|${E13B}`, `${E13}  ${E13B}`, `${E13} - ${E13B}`,
  ]) assert.equal(normEan(v), E13, v);
  assert.equal(normEan(`abc / ${E13}`), E13); // ο πρώτος ΕΓΚΥΡΟΣ
  assert.equal(normEan("012345678905"), "012345678905"); // UPC-A 12 ψηφία μένει
  assert.equal(normEan("12345678905"), "0012345678905"); // 9–11 → 13
  assert.equal(normEan("40063812"), "40063812"); // EAN-8
  assert.equal(normEan("4006-3812"), "40063812");
});

test("normEan: απορρίψεις — χαμένα ψηφία, λάθος ψηφίο ελέγχου, μηδενικά, δεκαδικά που δεν είναι μηδέν", () => {
  for (const v of ["5,21302E+12", "8,8061E+12", "5,205E+11", "5.21302E+12", "5213020000004", "5213020000003,5", "0000000000000", "00000000", "5,213,020,000,004", "5-213020-000004", `'5213020000004`])
    assert.equal(normEan(v), null, v);
});

test("sciHint: σημαντικά ψηφία και μήκος — μόνο για χαλασμένο κελί", () => {
  assert.deepEqual(sciHint("5,21302E+12"), { digits: "521302", length: 13 });
  assert.deepEqual(sciHint("5.205E+11"), { digits: "5205", length: 12 });
  assert.equal(sciHint("5,213020000003E+12"), null); // δεν χάθηκε τίποτα
  assert.equal(sciHint(E13), null);
  assert.equal(sciHint("abc"), null);
});

test("sciCompatible: ίδιο μήκος + στρογγύλευση Excel στα ίδια σημαντικά ψηφία, και έγκυρο EAN", () => {
  assert.equal(sciCompatible("5,21302E+12", E13), true);
  assert.equal(sciCompatible("5,21302E+12", E13B), true); // 521301|6… στρογγυλεύει σε 521302
  assert.equal(sciCompatible("5,21302E+12", "5213024999990"), true); // 521302|4… μένει
  assert.equal(sciCompatible("5,21302E+12", "5213025000008"), false); // 521302|5… → 521303
  assert.equal(sciCompatible("5,21302E+12", "5213020000004"), false); // λάθος ψηφίο ελέγχου
  assert.equal(sciCompatible("5,21302E+11", E13), false); // άλλο μήκος
  assert.equal(sciCompatible("5,205E+11", "520500000008"), true); // UPC-A 12
  assert.equal(sciCompatible("5,205E+11", "0520500000008"), true); // ίδιο GTIN με αριστερό μηδέν
  assert.equal(sciCompatible("5,205E+11", "520512345678"), true);
  assert.equal(sciCompatible(E13, E13), false); // το κελί δεν είναι χαλασμένο
});

test("sciMatches: ένα ανά GTIN, μόνο όσα ταιριάζουν", () => {
  assert.deepEqual(sciMatches("5,205E+11", ["520500000008", "0520500000008", "5213025000008"]), ["520500000008"]);
  assert.deepEqual(sciMatches("5,21302E+12", [E13, E13B]), [E13, E13B]);
  assert.deepEqual(sciMatches("5,21302E+12", ["5213025000008"]), []);
});
