import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSpaces, totalUnits, type RfpSpaceDoc } from "./types";
import { btuFor, sizingNote, sqmFrom } from "./sizing";

const item = (title: string, qty = 1) => ({ id: "i1", categoryId: null, title, qty, answers: {}, derived: null });
const space = (name: string, qty: number, items = [item("Κλιματιστικό")]): RfpSpaceDoc => ({ id: "s1", name, qty, facts: {}, items });

test("btuFor: ο πίνακας του Ερμή", () => {
  assert.equal(btuFor(12), 9000);
  assert.equal(btuFor(18), 12000);
  assert.equal(btuFor(30), 18000);
  assert.equal(btuFor(45), 24000);
  assert.equal(btuFor(80), 24000);
});

test("btuFor: ο ζεστός χώρος ανεβαίνει σκαλί", () => {
  assert.equal(btuFor(22, { hot: true }), 18000);
  assert.equal(btuFor(12, { hot: true }), 9000);
});

test("btuFor: παράλογα τετραγωνικά δεν σπάνε τίποτα", () => {
  assert.equal(btuFor(0), 9000);
  assert.equal(btuFor(-5), 9000);
  assert.equal(btuFor(Number.NaN), 9000);
});

test("sizingNote λέει την αιτία", () => {
  assert.match(sizingNote(18), /18 τ\.μ\./);
  assert.match(sizingNote(18), /12\.000 BTU/);
  assert.match(sizingNote(80), /δεύτερη μονάδα/);
});

test("totalUnits: χώροι επί είδη", () => {
  assert.equal(totalUnits([space("Δωμάτιο", 25)]), 25);
  assert.equal(totalUnits([space("Δωμάτιο", 25, [item("Κλιματιστικό"), item("Τηλεόραση", 2)])]), 75);
  assert.equal(totalUnits([]), 0);
});

test("totalUnits: ποτέ αρνητικό ή NaN", () => {
  assert.equal(totalUnits([space("x", -3)]), 0);
  assert.equal(totalUnits([space("x", Number.NaN)]), 0);
});

test("parseSpaces: δέχεται μόνο ό,τι καταλαβαίνει", () => {
  assert.deepEqual(parseSpaces(null), []);
  assert.deepEqual(parseSpaces("σκουπίδι"), []);
  assert.deepEqual(parseSpaces([{ name: "x" }, 5, null]).length, 1);
});

test("parseSpaces: διορθώνει τις ποσότητες", () => {
  const [s] = parseSpaces([{ id: "a", name: "Δωμάτιο", qty: "πολλά", items: [{ id: "i", title: "Κλιματιστικό", qty: 0 }] }]);
  assert.equal(s.qty, 1);
  assert.equal(s.items[0].qty, 1);
  assert.equal(parseSpaces([{ name: "x", qty: 99999 }])[0].qty, 9999);
});

test("parseSpaces: κρατά τα facts και τα answers ως κείμενα", () => {
  const [s] = parseSpaces([{ name: "Δωμάτιο", facts: { "τ.μ.": 18, κενό: null }, items: [{ title: "AC", answers: { χρήση: "ψύξη" }, derived: "9.000 BTU" }] }]);
  assert.deepEqual(s.facts, { "τ.μ.": "18" });
  assert.equal(s.items[0].answers.χρήση, "ψύξη");
  assert.equal(s.items[0].derived, "9.000 BTU");
});

test("parseSpaces: δίνει id σε ό,τι δεν έχει", () => {
  const [s] = parseSpaces([{ name: "Δωμάτιο", items: [{ title: "AC" }] }]);
  assert.ok(s.id.length > 0);
  assert.ok(s.items[0].id.length > 0);
  assert.notEqual(s.id, s.items[0].id);
});

test("sqmFrom: εύρος κουμπιού δίνει το άνω άκρο, όχι κολλημένους αριθμούς", () => {
  assert.equal(sqmFrom("15–25"), 25);
  assert.equal(sqmFrom("25–35"), 35);
  assert.equal(sqmFrom("35-50"), 50);
  assert.equal(sqmFrom("έως 15"), 15);
  assert.equal(sqmFrom("πάνω από 50"), 50);
  assert.equal(sqmFrom("18 τ.μ."), 18);
  assert.equal(sqmFrom("18,5"), 18.5);
  assert.equal(sqmFrom("Δεν ξέρω"), null);
  assert.equal(sqmFrom(""), null);
});
