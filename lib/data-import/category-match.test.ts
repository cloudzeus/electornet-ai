import test from "node:test";
import assert from "node:assert/strict";
import { matchCategory, splitCategoryPath, categoryMemoryKey, type CatNode, type CatContext } from "./category-match";

const nodes: CatNode[] = [
  { id: "wm", path: ["Οικιακές συσκευές", "Πλυντήρια ρούχων"], groupS1Id: 1 },
  { id: "dr", path: ["Οικιακές συσκευές", "Στεγνωτήρια"], groupS1Id: 2 },
  { id: "acc-home", path: ["Οικιακές συσκευές", "Αξεσουάρ"], groupS1Id: null },
  { id: "acc-tv", path: ["Τηλεοράσεις", "Αξεσουάρ"], groupS1Id: null },
];
const ctx = (o: Partial<CatContext> = {}): CatContext => ({ nodes, memory: {}, siblings: [], ...o });

test("splitCategoryPath: 5 διαχωριστικά", () => {
  const want = ["A", "B", "C"];
  for (const s of ["A > B > C", "A/B/C", "A | B | C", "A » B » C", "A\\B\\C"]) assert.deepEqual(splitCategoryPath(s), want, s);
});
test("memory νικά path", () => {
  const r = matchCategory({ value: "Οικιακές > Πλυντήρια Ρούχων", name: "x" }, ctx({ memory: { [categoryMemoryKey("Οικιακές > Πλυντήρια Ρούχων")]: "dr" } }));
  assert.equal(r?.categoryId, "dr"); assert.equal(r?.how, "memory"); assert.ok(r?.sure);
});
test("path: ενικός/πληθυντικός", () => {
  const r = matchCategory({ value: "Οικιακές > Πλυντήρια Ρούχων", name: "x" }, ctx());
  assert.equal(r?.categoryId, "wm"); assert.equal(r?.how, "path"); assert.ok(r?.sure);
});
test("path: δύο «Αξεσουάρ» → σωστός γονιός, όχι sure", () => {
  const r = matchCategory({ value: "Τηλεοράσεις > Αξεσουάρ", name: "x" }, ctx());
  assert.equal(r?.categoryId, "acc-tv"); assert.equal(r?.sure, false);
});
test("sibling: WW90T554DAW ~ WW80T554DAW (μάσκα ψηφίων), sure", () => {
  const r = matchCategory({ name: "x", brand: "Samsung", model: "WW90T554DAW" }, ctx({ siblings: [{ brand: "SAMSUNG", model: "WW80T554DAW", categoryId: "wm" }] }));
  assert.equal(r?.categoryId, "wm"); assert.equal(r?.how, "sibling"); assert.ok(r?.sure);
});
test("sibling: άλλο σχήμα μοντέλου της ίδιας μάρκας δεν ταιριάζει στο μήκος WW", () => {
  const sib = [{ brand: "Samsung", model: "WW80T554DAW", categoryId: "wm" }];
  assert.equal(matchCategory({ name: "x", brand: "Samsung", model: "WD90T654DBH" }, ctx({ siblings: sib })), null);
});
test("sibling: ισοπαλία σε 2 κατηγορίες → null", () => {
  const sib = [{ brand: "Samsung", model: "WW80T554DAW", categoryId: "wm" }, { brand: "Samsung", model: "WW70T554DAW", categoryId: "dr" }];
  assert.equal(matchCategory({ name: "x", brand: "Samsung", model: "WW90T554DAW" }, ctx({ siblings: sib })), null);
});
test("keywords: «Πλυντήριο Ρούχων Bosch 9kg» → Πλυντήρια ρούχων, sure:false", () => {
  const r = matchCategory({ name: "Πλυντήριο Ρούχων Bosch 9kg" }, ctx());
  assert.equal(r?.categoryId, "wm"); assert.equal(r?.how, "keywords"); assert.equal(r?.sure, false);
});
test("χωρίς τίποτα → null", () => {
  assert.equal(matchCategory({ name: "Κάτι άσχετο" }, ctx()), null);
});
