import { test } from "node:test";
import assert from "node:assert/strict";
import { mapLimit, mergeFound, missingKeys, pickProbes, type FoundItem } from "./resolve-core";

const item = (mtrl: number, source: FoundItem["source"], over: Partial<FoundItem> = {}): FoundItem => ({
  mtrl, code: `C${mtrl}`, name: `N${mtrl}`, barcode: null, factoryCode: null, brandId: null, active: true, onWeb: source === "mirror",
  webExcluded: false, specGroupS1Id: null, webCat1: null, webCat2: null, source, ...over,
});

test("mergeFound: το ίδιο mtrl σε mirror και live κρατά το mirror", () => {
  const r = mergeFound([item(1, "mirror", { name: "M" })], [item(1, "live", { name: "L" })], []);
  assert.equal(r.length, 1);
  assert.equal(r[0].name, "M");
  assert.equal(r[0].source, "mirror");
});

test("mergeFound: inactive που υπάρχει και ως live κρατά το live", () => {
  const r = mergeFound([], [item(2, "live")], [item(2, "inactive", { active: false }), item(3, "inactive", { active: false })]);
  assert.deepEqual(r.map((i) => [i.mtrl, i.source]), [[2, "live"], [3, "inactive"]]);
});

test("missingKeys: EAN συγκρίνεται με eanVariants (13 ψηφία = 14 με μηδενικό)", () => {
  const r = missingKeys({ mtrls: [], codes: [], barcodes: ["4006381333931"] }, [item(1, "mirror", { barcode: "04006381333931" })]);
  assert.deepEqual(r, { mtrls: [], codes: [], factoryCodes: [], barcodes: [] });
});

test("missingKeys: mtrl, κωδικός και κωδικός κατασκευαστή (χωρίς πεζά/κεφαλαία) που λείπουν μένουν", () => {
  const found = [item(1, "mirror", { code: "AbC", factoryCode: "FX-1" })];
  const r = missingKeys({ mtrls: [1, 9], codes: ["abc", "zzz"], factoryCodes: ["fx-1", "fy"], barcodes: ["not-an-ean"] }, found);
  assert.deepEqual(r, { mtrls: [9], codes: ["zzz"], factoryCodes: ["fy"], barcodes: ["not-an-ean"] });
});

test("missingKeys: κωδικός που ταιριάζει μόνο με factoryCode άλλου είδους μένει ως κωδικός που λείπει (και αντίστροφα)", () => {
  const found = [item(1, "mirror", { code: "A1", factoryCode: "FX-1" })];
  const r = missingKeys({ mtrls: [], codes: ["fx-1"], factoryCodes: ["a1"], barcodes: [] }, found);
  assert.deepEqual(r.codes, ["fx-1"]);
  assert.deepEqual(r.factoryCodes, ["a1"]);
});

test("pickProbes: σειρά κωδικοί → barcode → mtrl, όριο και unchecked· οι κωδικοί κατασκευαστή δεν ελέγχονται ποτέ", () => {
  const r = pickProbes({ mtrls: [7], codes: ["a", "b"], factoryCodes: ["f"], barcodes: ["1"] }, 3);
  assert.deepEqual(r.probes, [{ kind: "code", v: "a" }, { kind: "code", v: "b" }, { kind: "barcode", v: "1" }]);
  assert.equal(r.unchecked, 1);
  const all = pickProbes({ mtrls: [7], codes: ["a"], factoryCodes: ["f"], barcodes: [] }, 40);
  assert.deepEqual(all.probes, [{ kind: "code", v: "a" }, { kind: "mtrl", v: "7" }]);
  assert.equal(all.unchecked, 0);
});

test("mapLimit: κρατά τη σειρά και δεν ξεπερνά την παραλληλία", async () => {
  let cur = 0, max = 0;
  const r = await mapLimit([1, 2, 3, 4, 5, 6, 7, 8, 9], 4, async (x) => { cur++; max = Math.max(max, cur); await new Promise((res) => setTimeout(res, 5)); cur--; return x * 2; });
  assert.deepEqual(r, [2, 4, 6, 8, 10, 12, 14, 16, 18]);
  assert.ok(max <= 4 && max > 1);
});
