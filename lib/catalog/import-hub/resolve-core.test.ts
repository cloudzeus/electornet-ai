import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeFound, missingKeys, type FoundItem } from "./resolve-core";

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
  assert.deepEqual(r, { mtrls: [], codes: [], barcodes: [] });
});

test("missingKeys: mtrl, κωδικός (και κωδικός κατασκευαστή, χωρίς πεζά/κεφαλαία) και barcode που λείπουν μένουν", () => {
  const found = [item(1, "mirror", { code: "AbC", factoryCode: "FX-1" })];
  const r = missingKeys({ mtrls: [1, 9], codes: ["abc", "fx-1", "zzz"], barcodes: ["not-an-ean"] }, found);
  assert.deepEqual(r, { mtrls: [9], codes: ["zzz"], barcodes: ["not-an-ean"] });
});
