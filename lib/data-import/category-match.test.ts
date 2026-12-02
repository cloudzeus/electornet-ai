import test from "node:test";
import assert from "node:assert/strict";
import { matchCategory, splitCategoryPath, categoryMemoryKey, agreedCategories, type CatNode, type CatContext } from "./category-match";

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

test("path: ισοβαθμία κόμβων → null", () => {
  assert.equal(matchCategory({ value: "Αξεσουάρ", name: "x" }, ctx()), null);
});
test("λέξεις κάτω από 5 γράμματα πρέπει να είναι ίδιες", () => {
  const n: CatNode[] = [{ id: "a", path: ["Φουρνοι"], groupS1Id: null }, { id: "b", path: ["Σετ"], groupS1Id: null }];
  assert.equal(matchCategory({ name: "Σεθ Bosch" }, ctx({ nodes: n })), null);
  assert.equal(matchCategory({ name: "Σετ Bosch" }, ctx({ nodes: n }))?.categoryId, "b");
});
test("keywords: νικά το μακρύτερο όνομα", () => {
  const n: CatNode[] = [{ id: "tv", path: ["Τηλεοράσεις"], groupS1Id: null }, { id: "acc", path: ["Αξεσουάρ", "Βάσεις τηλεόρασης"], groupS1Id: null }, { id: "tv2", path: ["Τηλεόραση"], groupS1Id: null }];
  assert.equal(matchCategory({ name: "Βάσεις τηλεόρασης Vogels" }, ctx({ nodes: n }))?.categoryId, "acc");
});
test("keywords: μόνο φύλλα (ο γονιός δεν ταιριάζει)", () => {
  const n: CatNode[] = [{ id: "tv", path: ["Τηλεοράσεις"], groupS1Id: null }, { id: "acc", path: ["Τηλεοράσεις", "Αξεσουάρ"], groupS1Id: null }];
  assert.equal(matchCategory({ name: "Τηλεόραση Samsung 55" }, ctx({ nodes: n })), null);
});
test("sibling: κωδικός μόνο από ψηφία δεν ταιριάζει", () => {
  const sib = [{ brand: "Samsung", model: "12345678", categoryId: "wm" }];
  assert.equal(matchCategory({ name: "x", brand: "Samsung", model: "12345679" }, ctx({ siblings: sib })), null);
});
test("agreedCategories: μόνο όταν όλες οι γραμμές συμφωνούν", () => {
  assert.deepEqual(agreedCategories([{ value: "Οικιακές", categoryId: "a" }, { value: "Οικιακές", categoryId: "b" }, { value: "Άλλο", categoryId: "c" }, { value: "Άλλο", categoryId: "c" }, { categoryId: "z" }]), { "Άλλο": "c" });
});
test("διαδρομή «Κινητή Τηλεφωνία > Wearables1 > Smartwatch2» καθαρίζεται· PS5/Xbox360 μένουν", () => {
  assert.deepEqual(splitCategoryPath("Κινητή Τηλεφωνία > Wearables1 > Smartwatch2"), ["Κινητή Τηλεφωνία", "Wearables", "Smartwatch"]);
  assert.deepEqual(splitCategoryPath("Gaming > PS5 > Xbox360"), ["Gaming", "PS5", "Xbox360"]);
});
test("κομμένο όνομα («Τηλεόραση & Περ») ταιριάζει με πρόθεμα της τελευταίας λέξης", () => {
  const nodes: CatNode[] = [{ id: "tvp", path: ["Εικόνα", "Τηλεόραση & Περιφερειακά"], groupS1Id: 1 }, { id: "tv", path: ["Εικόνα", "Τηλεόραση"], groupS1Id: 2 }];
  assert.equal(matchCategory({ value: "Εικόνα > Τηλεόραση & Περ", name: "x" }, { nodes, memory: {}, siblings: [] })?.categoryId, "tvp");
  assert.equal(matchCategory({ value: "Εικόνα > Τηλεόραση & Περιφερι", name: "x" }, { nodes, memory: {}, siblings: [] })?.categoryId, "tvp");
});
test("ακριβές φύλλο πριν από πρόθεμα: «CPU» → «CPU» (όχι «CPUs»), σίγουρο", () => {
  const nodes: CatNode[] = [{ id: "cpu", path: ["Υπολογιστές", "CPU"], groupS1Id: 1 }, { id: "cpus", path: ["Υπολογιστές", "CPUs"], groupS1Id: 2 }];
  const r = matchCategory({ value: "Υπολογιστές > CPU", name: "x" }, { nodes, memory: {}, siblings: [] });
  assert.equal(r?.categoryId, "cpu"); assert.equal(r?.sure, true);
});
