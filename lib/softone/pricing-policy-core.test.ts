import { test } from "node:test";
import assert from "node:assert/strict";
import { grid, indexRows, lineCalc, ring, lineNet, parseLines, ruleFromS1, trace, type DataRow, type Policy } from "./pricing-policy-core";

// Πραγματική συμφωνία 4000 και κανόνες όπως τους δίνει το getData (4/12/2026)
const POLICY: Policy = { id: 4000, sodtype: 13, name: "ΝΕΑ ΒΑΣΙΚΗ ΣΥΜΦΩΝΙΑ", active: true, lines: parseLines("4100,4110,1001\r4020,4000\r4040"), docRules: [301] };
const R = (id: number, dims: string[], fields: string[], extra: Record<string, string> = {}) =>
  ruleFromS1({ PRCRULE: String(id), NAME: `R${id}`, ISACTIVE: "1", ...Object.fromEntries(dims.map((d, i) => [`DIM${i + 1}`, d])), ...Object.fromEntries(fields.map((f, i) => [i ? `PRCRULEFLD${i + 1}` : "PRCRULEFLD", f])), ...extra }, 13);
const rules = new Map([
  R(4100, ["51|Είδος"], ["1|Τιμή μονάδος"]),
  R(4110, ["51|Είδος", "23|Εμπορική κατηγορία πελάτη"], ["1|Τιμή μονάδος"]),
  R(1001, ["51|Είδος", "62|Αποθηκευτικός χώρος γραμμής", "23|Εμπορική κατηγορία πελάτη"], ["1|Τιμή μονάδος"]),
  R(4020, ["26|Τιμολογιακή κατηγορία πελάτη", "61|Συνήθης προμ/τής είδους", "51|Είδος"], ["9|Εκπτωση γραμμής 1 (%)", "10|Εκπτωση γραμμής 2 (%)"], { ISCASCADE: "1", ISZEROVALUES: "1" }),
  R(4000, ["26|Τιμολογιακή κατηγορία πελάτη", "61|Συνήθης προμ/τής είδους", "58|Business Unit είδους"], ["9|Εκπτωση γραμμής 1 (%)"], { ISCASCADE: "1", ISZEROVALUES: "1" }),
  R(4040, ["26|Τιμολογιακή κατηγορία πελάτη", "51|Είδος"], ["67|Εκπτωση γραμμής 3 (Αξιακή)"]),
].map((r) => [r.key, r]));
const row = (rule: number, dims: number[], vals: number[], from: string | null = "2024-04-01", to: string | null = null): DataRow => ({ rule: `13:${rule}`, dims, vals, from, to });
const rows = [
  row(4020, [200, 321, 81479], [12.45, 12]),
  row(4000, [200, 321, 2], [12.45]),
  row(4000, [200, 819, 2], [13.37]),
  row(4000, [200, 819, 2], [9], "2020-01-01", "2020-01-31"), // έληξε
  row(4040, [200, 40192], [20]),
  row(4040, [200, 0], [50]), // επικεφαλίδα, όχι «όλα τα είδη»
];
const idx = indexRows(rules, rows, "2026-12-04");

test("parseLines: σειρές με \\r, κενά και μηδενικά αγνοούνται", () => {
  assert.deepEqual(parseLines("4100,4110\r\n4040\r\r"), [[4100, 4110], [4040]]);
  assert.deepEqual(parseLines(""), []);
});

test("trace: ειδική έκπτωση είδους κερδίζει τη γενική προμηθευτή+BU (επαληθευμένο με calculate)", () => {
  const t = trace(POLICY, rules, idx, { 26: 200, 23: 1, 51: 81479, 61: 321, 58: 2, 62: 1 });
  assert.equal(t[0].winner, null); // καμία ειδική τιμή → τιμή καρτέλας
  assert.equal(t[1].winner, "13:4020");
  assert.deepEqual(t[1].result.map((r) => r.value), [12.45, 12]);
  assert.equal(t[1].steps[1].status, "skipped");
  assert.equal(t[2].winner, null); // το 4040 με είδος 0 δεν πιάνει
  assert.equal(t[3].steps[0].status, "unknown"); // ο 301 δεν φορτώθηκε
});

test("trace: χωρίς εγγραφή είδους πέφτει στο 4000· σειρές προστίθενται· ληγμένη αγνοείται", () => {
  const t = trace(POLICY, rules, idx, { 26: 200, 23: 1, 51: 40192, 61: 819, 58: 2, 62: 1 });
  assert.equal(t[1].winner, "13:4000");
  assert.deepEqual(t[1].result.map((r) => r.value), [13.37]);
  assert.equal(t[2].winner, "13:4040");
  assert.equal(t[2].result[0].value, 20);
});

test("trace: πελάτης χωρίς τιμολογιακή κατηγορία (λιανική 200) → οι κανόνες της λείπουν, τίποτα δεν εφαρμόζεται", () => {
  const t = trace(POLICY, rules, idx, { 26: null, 23: 6, 51: 81479, 61: 321, 58: 2, 62: 1 });
  assert.ok(t.every((l) => !l.winner));
  assert.equal(t[1].steps[0].status, "no-ctx");
  assert.equal(t[1].steps[0].missing?.[0].id, 26);
});

test("lineNet: διαδοχικές εκπτώσεις όπως το SoftOne (558,87 → 430,58)", () => {
  assert.deepEqual(lineNet(558.87, { d1: 12.45, d2: 12 }), { a1: 69.58, a2: 58.71, a3: 0, v3: 0, net: 430.58 });
  assert.equal(lineNet(110.35, { d1: 13.37, v3: 20 }).net, 75.6);
});

test("grid: κατηγορία × προμηθευτής, χωρίς επικεφαλίδες", () => {
  const g = grid(rules.get("13:4000")!, idx)!;
  assert.deepEqual(g.xs, [200]);
  assert.deepEqual(g.ys.sort(), [321, 819]);
  assert.equal(grid(rules.get("13:4100")!, idx), null);
});

test("lineCalc: τιμή από κανόνα + έκπτωση % + έκπτωση σε € από τρεις σειρές (MG23F301TAS/GC → 75,60)", () => {
  const f = (id: number) => ({ id, label: "" });
  const t = (winner: string | null, result: { field: { id: number; label: string }; value: number }[]) => ({ line: 0, steps: [], winner, result });
  const c = lineCalc([t("13:1001", [{ field: f(1), value: 110.35 }]), t("13:4000", [{ field: f(9), value: 13.37 }, { field: f(10), value: 0 }]), t("13:4040", [{ field: f(67), value: 20 }])], 999);
  assert.equal(c?.price, 110.35);
  assert.equal(c?.priceRule, "13:1001");
  assert.deepEqual(c?.parts.map((p) => [p.rule, p.amount]), [["13:4000", 14.75], ["13:4040", 20]]);
  assert.equal(c?.net, 75.6);
  assert.equal(lineCalc([t(null, [])], 50)?.net, 50); // καμία σειρά → τιμή καρτέλας
  assert.equal(lineCalc([t(null, [])], null), null);
});

test("ring: φέτα = τιμολ. κατηγορία, ομάδα = προμηθευτής, φύλλο = είδος· ίδιος πίνακας σε 2 κατηγορίες", () => {
  const r4020 = rules.get("13:4020")!;
  const i2 = indexRows(rules, [row(4020, [200, 321, 1], [10, 5]), row(4020, [200, 321, 2], [20, 0]), row(4020, [210, 321, 1], [10, 5]), row(4020, [210, 321, 2], [15, 0]), row(4020, [210, 0, 0], [50])], "2026-12-04");
  const g = ring(r4020, i2)!;
  assert.equal(g.sliceDim, 26); assert.equal(g.groupDim, 61); assert.equal(g.leafDim, 51);
  assert.equal(g.slices.length, 2);
  assert.deepEqual(g.slices.find((s) => s.id === 200)!.groups[0].leaves.map((l) => l.id), [2, 1]); // φθίνουσα έκπτωση
  assert.equal(g.same, 1); assert.equal(g.leaves, 2);
  assert.equal(ring(rules.get("13:4040")!, i2), null); // αξιακή, όχι %
});
