import { test } from "node:test";
import assert from "node:assert/strict";
import { detectComposite, splitComposite, decodeComposite, suggestDecode, type CompositeDecode } from "./composite";

test("detectComposite: διαστάσεις «a x b x c», με ή χωρίς μονάδα στο τέλος", () => {
  const g = detectComposite(["10.6 x 9.4 x 15.8", "26x20x40 cm", "16.1 x 17.9 x 6.7", ""]);
  assert.ok(g);
  assert.equal(g.separator, "x");
  assert.equal(g.parts, 3);
  assert.deepEqual(g.unitsSeen, ["cm"]);
  assert.equal(g.matching, 3);
  assert.equal(g.total, 3);
});

test("detectComposite: «1200W/230V» και «3.10 kg / 4 kg» με /", () => {
  const p = detectComposite(["1200W/230V", "800W / 230V"]);
  assert.equal(p?.separator, "/");
  assert.equal(p?.parts, 2);
  assert.deepEqual(p?.unitsSeen, ["w", "v"]);
  assert.equal(detectComposite(["3.10 kg / 4 kg", "2,5 kg / 3 kg"])?.parts, 2);
});

test("detectComposite: < 80% με ίδιο πλήθος κομματιών → null· σκέτοι αριθμοί, κείμενο, λίστες λέξεων → null", () => {
  assert.equal(detectComposite(["10 x 20 x 30", "10 x 20", "1 x 2 x 3", "5 x 6"]), null);
  assert.equal(detectComposite(["12", "3.5", "80"]), null);
  assert.equal(detectComposite(["Κόκκινο, Μπλε", "Λευκό, Μαύρο"]), null);
  assert.equal(detectComposite(["AX-410-B", "AX-200-C"]), null);
  assert.equal(detectComposite([]), null);
});

test("detectComposite: υποδιαστολή με κόμμα δεν είναι διαχωριστικό· «;» και «|» ναι", () => {
  assert.equal(detectComposite(["10,5", "3,2"]), null);
  assert.equal(detectComposite(["10,5 x 3,2 x 1", "2 x 4 x 6"])?.separator, "x");
  assert.equal(detectComposite(["5 kg; 7 kg", "1 kg; 2 kg"])?.separator, ";");
  assert.equal(detectComposite(["5 | 7", "1 | 2"])?.separator, "|");
});

test("splitComposite: κομμάτια με αριθμό και μονάδα του κομματιού (ή του τέλους)", () => {
  assert.deepEqual(splitComposite("26x20x40 cm", "x"), [{ text: "26", num: 26, unit: "cm" }, { text: "20", num: 20, unit: "cm" }, { text: "40 cm", num: 40, unit: "cm" }]);
  assert.deepEqual(splitComposite("1200W / 230V", "/"), [{ text: "1200W", num: 1200, unit: "w" }, { text: "230V", num: 230, unit: "v" }]);
  assert.equal(splitComposite("κάτι άλλο", "x"), null);
});

const DIMS: CompositeDecode = { separator: "x", parts: [{ target: "field:widthCm", unit: "mm" }, { target: "field:lengthCm", unit: "mm" }, { target: "field:heightCm", unit: "mm" }] };
const UNITS = { "field:widthCm": "cm", "field:lengthCm": "cm", "field:heightCm": "cm", "field:weightKg": "kg" };

test("decodeComposite: mm → εκ. με τη σειρά του χρήστη", () => {
  assert.deepEqual(decodeComposite("106 x 94 x 158", DIMS, UNITS), { values: { "field:widthCm": "10.6", "field:lengthCm": "9.4", "field:heightCm": "15.8" }, warnings: [] });
});

test("decodeComposite: μονάδα του κελιού υπερισχύει της επιλογής· g → kg· ignore παραλείπεται", () => {
  const d: CompositeDecode = { separator: "/", parts: [{ target: "field:weightKg", unit: "kg" }, { target: "ignore" }] };
  assert.deepEqual(decodeComposite("670 g / 900 g", d, UNITS).values, { "field:weightKg": "0.67" });
  assert.deepEqual(decodeComposite("3.10 kg / 4 kg", d, UNITS).values, { "field:weightKg": "3.1" });
});

test("decodeComposite: διαφορετικό πλήθος κομματιών → προειδοποίηση, κανένα πεδίο", () => {
  const r = decodeComposite("10 x 20", DIMS, UNITS);
  assert.deepEqual(r.values, {});
  assert.equal(r.warnings.length, 1);
  assert.match(r.warnings[0], /3/);
});

test("decodeComposite: ασύμβατη μονάδα (W σε εκ.) → προειδοποίηση για το κομμάτι· στόχος χωρίς μονάδα κρατά το κομμάτι όπως είναι", () => {
  const d: CompositeDecode = { separator: "/", parts: [{ target: "field:widthCm" }, { target: "spec:Τάση" }] };
  const r = decodeComposite("1200W/230V", d, UNITS);
  assert.deepEqual(r.values, { "spec:Τάση": "230V" });
  assert.equal(r.warnings.length, 1);
});

test("decodeComposite: χωρίς μονάδα στο κελί → defaultUnit· χωρίς καμία μονάδα σε στόχο με μονάδα → προειδοποίηση, τίποτα (όχι σιωπηλή υπόθεση)", () => {
  const d: CompositeDecode = { separator: "x", parts: [{ target: "field:widthCm" }, { target: "field:heightCm" }, { target: "ignore" }], defaultUnit: "mm" };
  assert.deepEqual(decodeComposite("100 x 50 x 1", d, UNITS).values, { "field:widthCm": "10", "field:heightCm": "5" });
  const r = decodeComposite("10 x 5 x 1", { ...d, defaultUnit: undefined }, UNITS);
  assert.deepEqual(r.values, {});
  assert.equal(r.warnings.length, 2);
  assert.match(r.warnings[0], /μονάδα/);
});

test("suggestDecode: σειρά αξόνων και μονάδα από επικεφαλίδα/δείγματα· χωρίς ένδειξη → κενοί στόχοι", () => {
  const g = detectComposite(["60 x 85 x 60", "50 x 80 x 55"])!;
  const s = suggestDecode(g, "Διαστάσεις cm (ΠxΥxΒ)", { w: "field:widthCm", h: "field:heightCm", d: "field:lengthCm" });
  assert.deepEqual(s, { separator: "x", parts: [{ target: "field:widthCm", unit: "cm" }, { target: "field:heightCm", unit: "cm" }, { target: "field:lengthCm", unit: "cm" }] });
  const none = suggestDecode(g, "DimensionsPackage", { w: "field:widthCm", h: "field:heightCm", d: "field:lengthCm" });
  assert.deepEqual(none.parts.map((p) => p.target), ["", "", ""]);
  const w = suggestDecode(detectComposite(["1200W/230V"])!, "Spec", {});
  assert.deepEqual(w.parts, [{ target: "", unit: "w" }, { target: "", unit: "v" }]);
});

test("suggestDecode: κελιά με και χωρίς μονάδα → καμία μονάδα από το πρώτο κελί (όχι 17.1 mm αντί για εκ.)", () => {
  const g = detectComposite(["160 x 68 x 76.9 mm", "17.1 x 15 x 26", "35 x 20.3 x 18.5"])!;
  const s = suggestDecode(g, "Διαστάσεις", { w: "field:widthCm", h: "field:heightCm", d: "field:lengthCm" });
  assert.deepEqual(s.parts.map((p) => p.unit), [undefined, undefined, undefined]);
  const d: CompositeDecode = { ...s, parts: s.parts.map((p, i) => ({ ...p, target: ["field:widthCm", "field:heightCm", "field:lengthCm"][i] })) };
  const units = { "field:widthCm": "cm", "field:heightCm": "cm", "field:lengthCm": "cm" };
  assert.equal(decodeComposite("160 x 68 x 76.9 mm", d, units).values["field:widthCm"], "16");
  assert.deepEqual(decodeComposite("17.1 x 15 x 26", d, units).values, {}); // χωρίς μονάδα: δεν γράφεται
  assert.equal(decodeComposite("17.1 x 15 x 26", { ...d, defaultUnit: "cm" }, units).values["field:widthCm"], "17.1");
});
