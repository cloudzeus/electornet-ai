import test from "node:test";
import assert from "node:assert/strict";
import { collectLabels, matchLabels, labelNorm, type LabelStat, type TargetDef } from "./label-match";

const L = (...labels: string[]): LabelStat[] => labels.map((label) => ({ label, count: 1, samples: [] }));
const defs: TargetDef[] = [
  { key: "energy", name: "Ενεργειακή κλάση" }, { key: "weight", name: "Βάρος" },
  { key: "cap", name: "Χωρητικότητα" }, { key: "color", name: "Χρώμα", aliases: ["Απόχρωση"] },
];

test("labelNorm: παρένθεση και «:» στο τέλος", () => {
  assert.equal(labelNorm("Βάρος (kg):"), "βαροσ");
  assert.equal(labelNorm("Μέγεθος (EU)"), "μεγεθοσ");
});
test("exact με μονάδα και χωρίς τόνους", () => {
  const r = matchLabels(L("Ενεργειακή Κλάση (EU)", "Βάρος (kg)", "Χωρητικοτητα"), defs, {});
  assert.deepEqual(r.map((x) => [x.key, x.how, x.score]), [["energy", "exact", 1], ["weight", "exact", 1], ["cap", "exact", 1]]);
});
test("memory νικά το exact, ignore → null, κλειδί με άλλη γραφή", () => {
  assert.deepEqual(matchLabels(L("Βάρος"), defs, { "βάρος": "cap" })[0], { label: "Βάρος", key: "cap", how: "memory", score: 1 });
  assert.equal(matchLabels(L("Χρώμα"), defs, { Χρώμα: "ignore" })[0].key, null);
  assert.equal(matchLabels(L("ΒΑΡΟΣ (kg)"), defs, { Βάρος: "cap" })[0].how, "memory");
});
test("alias", () => assert.equal(matchLabels(L("Απόχρωση"), defs, {})[0].how, "alias"));
test("δίγλωσσες ετικέτες", () => {
  assert.deepEqual(matchLabels(L("Weight / Βάρος", "Colour / Χρώμα"), defs, {}).map((x) => [x.key, x.how]), [["weight", "exact"], ["color", "exact"]]);
});
test("similar με σκορ· ισοπαλία και πολύ μικρή ετικέτα → none", () => {
  const r = matchLabels(L("Ενεργειακή κλάση A+++"), defs, {})[0];
  assert.equal(r.how, "similar"); assert.ok(r.score > 0 && r.score < 1);
  const tie: TargetDef[] = [{ key: "a", name: "Πλάτος συσκευής" }, { key: "b", name: "Πλάτος πόρτας" }];
  assert.equal(matchLabels(L("Πλάτος"), tie, {})[0].how, "none");
  assert.equal(matchLabels(L("Βα"), defs, {})[0].how, "none");
});
test("collectLabels: πλήθος, 3 δείγματα, ταξινόμηση", () => {
  const cells = ["Βάρος: 5\nΧρώμα: Λευκό", "Βάρος: 6\nΧρώμα: Μαύρο", "Βάρος: 7", "Βάρος: 5", "Βάρος: 8"];
  const r = collectLabels(cells);
  assert.equal(r[0].label, "Βάρος"); assert.equal(r[0].count, 5); assert.equal(r[0].samples.length, 3);
  assert.equal(r[1].label, "Χρώμα");
});
test("κοντές ετικέτες δεν ταιριάζουν άσχετα· μακριά με ένα τυπογραφικό ναι", () => {
  const d: TargetDef[] = [{ key: "weight", name: "Βάρος" }, { key: "width", name: "Πλάτος" }, { key: "cap", name: "Χωρητικότητα" }];
  for (const l of ["Βάθος", "Πλάτη", "Βάρη"]) assert.equal(matchLabels(L(l), d, {})[0].how, "none", l);
  const r = matchLabels(L("Χωριτικότητα"), d, {})[0];
  assert.deepEqual([r.key, r.how], ["cap", "similar"]);
});
const fieldDefs: TargetDef[] = [
  { key: "field:guaranteeMonths", name: "Εγγύηση", kind: "field" }, { key: "field:weightKg", name: "Βάρος", kind: "field" },
  { key: "field:dims", name: "Διαστάσεις", kind: "field" }, { key: "ignore", name: "Μάρκα", aliases: ["Brand"], kind: "field" },
  { key: "color", name: "Χρώμα" },
];
test("πεδία: Warranty → εγγύηση, «Βάρος (gr)» → βάρος, Brand → ignore (λεξικό συνωνύμων)", () => {
  const r = matchLabels(L("Warranty", "Διάρκεια Εγγύησης", "Βάρος (gr)", "Dimensions", "Brand", "Colour"), fieldDefs, {});
  assert.deepEqual(r.map((x) => [x.key, x.how]), [["field:guaranteeMonths", "alias"], ["field:guaranteeMonths", "alias"], ["field:weightKg", "exact"], ["field:dims", "alias"], ["ignore", "alias"], ["color", "alias"]]);
});

test("συνώνυμο λεξικού: «Μέγιστη ισχύς σε WATT» → «Ισχύς» ως how synonym (πρόταση, κάτω από ίδιο όνομα/συνώνυμο βέβαιο)", () => {
  const [m] = matchLabels([{ label: "Μέγιστη ισχύς σε WATT", count: 3, samples: [] }], [{ key: "Ισχύς", name: "Ισχύς" }, { key: "Τάση", name: "Τάση" }], {});
  assert.deepEqual([m.key, m.how], ["Ισχύς", "synonym"]);
  const [e] = matchLabels([{ label: "Ισχύς", count: 1, samples: [] }], [{ key: "Ισχύς", name: "Ισχύς" }], {});
  assert.equal(e.how, "exact");
});

test("14f-2 labelNorm: προσδιορισμός με ή χωρίς παρένθεση = ίδιο κλειδί· μονάδα φεύγει", () => {
  assert.equal(labelNorm("Βάρος χωρίς βάση"), labelNorm("Βάρος (χωρίς βάση)"));
  assert.notEqual(labelNorm("Ύψος (με τη βάση)"), labelNorm("Ύψος (χωρίς βάση)"));
  assert.notEqual(labelNorm("Ύψος (με τη βάση)"), labelNorm("Ύψος"));
  assert.equal(labelNorm("Βάρος (kg)"), labelNorm("Βάρος"));
});
