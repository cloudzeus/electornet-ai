import test from "node:test";
import assert from "node:assert/strict";
import { detectNumFormat, parseNumber, parseDims, parseMeasure, ambiguousAmount } from "./numbers";

test("parseNumber: ελληνικό κόμμα, αγγλική τελεία", () => {
  assert.equal(parseNumber("111,22", "el"), 111.22);
  assert.equal(parseNumber("3.10", "en"), 3.1);
  assert.equal(parseNumber("3.10", "el"), 3.1); // δεν μπορεί να είναι χιλιάδες
  assert.equal(parseNumber("1.234,50 €", "en"), 1234.5); // δύο διαχωριστές: ο τελευταίος είναι υποδιαστολή
  assert.equal(parseNumber("1,234.50", "el"), 1234.5);
});
test("parseNumber: αμφίσημα «1.250» / «1,250» κατά τη μορφή", () => {
  assert.equal(parseNumber("1.250", "el"), 1250);
  assert.equal(parseNumber("1.250", "en"), 1.25);
  assert.equal(parseNumber("1,250", "en"), 1250);
  assert.equal(parseNumber("1,250", "el"), 1.25);
  assert.equal(parseNumber("80", "el"), 80);
  assert.equal(parseNumber("κατόπιν", "el"), null);
  assert.equal(parseNumber("1.2.3", "en"), null);
});
test("detectNumFormat", () => {
  assert.equal(detectNumFormat(["111,22", "80"]), "el");
  assert.equal(detectNumFormat(["3.10", "12.5", "1.250"]), "en");
  assert.equal(detectNumFormat(["1.250", "80"]), "el"); // καμία σαφής ψήφος
});
test("parseDims: σειρά αξόνων από το κείμενο, μονάδα, δύο τριάδες → null", () => {
  assert.deepEqual(parseDims("10.6 x 9.4 x 15.8"), { dims: [10.6, 9.4, 15.8], order: null, unit: null });
  assert.deepEqual(parseDims("60×85×60 cm"), { dims: [60, 85, 60], order: null, unit: "cm" });
  assert.deepEqual(parseDims("120 x 80 x 30mm (ΠxΒxΥ)."), { dims: [120, 80, 30], order: ["w", "d", "h"], unit: "mm" });
  assert.deepEqual(parseDims("35,2(W)x20,1(D)x40,5(H) mm."), { dims: [35.2, 20.1, 40.5], order: ["w", "d", "h"], unit: "mm" });
  assert.deepEqual(parseDims("100 x 50 x 20 mm (L x W x H)")?.order, ["d", "w", "h"]);
  assert.equal(parseDims("90(Π)x60(Β)x70(Υ) mm (με τη βάση), 90(Π)x10(Β)x50(Υ) mm (χωρίς τη βάση)"), null);
  assert.equal(parseDims("60 x 85"), null);
  assert.deepEqual(parseDims("40 x 30 x 20", "Διαστάσεις (HxWxD, mm)"), { dims: [40, 30, 20], order: ["h", "w", "d"], unit: "mm" });
});
test("parseMeasure: ένας διαχωριστής = υποδιαστολή· ambiguousAmount μόνο για «d.ddd»", () => {
  assert.equal(parseMeasure("2,350"), 2.35);
  assert.equal(parseMeasure("1.009"), 1.009);
  assert.equal(parseMeasure("1.234,5"), 1234.5);
  assert.equal(parseMeasure("670"), 670);
  assert.equal(ambiguousAmount("1.299"), true);
  assert.equal(ambiguousAmount("1,299 €"), true);
  assert.equal(ambiguousAmount("12.50"), false);
  assert.equal(ambiguousAmount("1.299,00"), false);
});
