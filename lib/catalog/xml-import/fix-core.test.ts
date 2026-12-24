import { test } from "node:test";
import assert from "node:assert/strict";
import { aiAsks, cleanPicks, groupStuck, type StuckRow } from "./fix-core";

const r = (id: string, value: string, name: string): StuckRow => ({ id, sku: id, value, name });

test("groupStuck: ομαδοποιεί ανά κατηγορία προμηθευτή, πολυπληθέστερη πρώτη", () => {
  const { groups, noValue } = groupStuck([
    r("1", "Κουζίνα › Ψωμιέρες", "ΨΩΜΙΕΡΑ BAMBOO"),
    r("2", "Μπάνιο › Πιγκάλ", "ΠΙΓΚΑΛ INOX"),
    r("3", "Κουζίνα › Ψωμιέρες", "ΨΩΜΙΕΡΑ ΜΕΤΑΛΛΙΚΗ"),
    r("4", "Κουζίνα › Ψωμιέρες", "ΨΩΜΙΕΡΑ ΛΕΥΚΗ"),
  ]);
  assert.equal(noValue, 0);
  assert.deepEqual(groups.map((g) => [g.value, g.rows]), [["Κουζίνα › Ψωμιέρες", 3], ["Μπάνιο › Πιγκάλ", 1]]);
  assert.deepEqual(groups[0].ids, ["1", "3", "4"], "κρατά τα id για να ξαναμπούν στην ουρά");
  assert.deepEqual(groups[0].trail, ["Κουζίνα", "Ψωμιέρες"], "η διαδρομή σπάει στα σκέλη της");
});

test("groupStuck: γραμμές χωρίς κατηγορία μετριούνται χωριστά — δεν διορθώνονται ανά κατηγορία", () => {
  const { groups, noValue } = groupStuck([r("1", "", "Χωρίς"), r("2", "   ", "Κενό"), r("3", "Μπάνιο", "Με")]);
  assert.equal(noValue, 2);
  assert.deepEqual(groups.map((g) => g.value), ["Μπάνιο"]);
});

test("groupStuck: έως 3 παραδείγματα ονομάτων, χωρίς κενά και χωρίς διπλά", () => {
  const { groups } = groupStuck([r("1", "Χ", "Α"), r("2", "Χ", ""), r("3", "Χ", "Α"), r("4", "Χ", "Β"), r("5", "Χ", "Γ"), r("6", "Χ", "Δ")]);
  assert.deepEqual(groups[0].names, ["Α", "Β", "Γ"]);
  assert.equal(groups[0].rows, 6, "το πλήθος μετρά ΟΛΕΣ τις γραμμές, όχι μόνο τα δείγματα");
});

test("groupStuck: υποστηρίζει και το «>» των προμηθευτών στη διαδρομή", () => {
  assert.deepEqual(groupStuck([r("1", "Home > Bath > Mats", "Mat")]).groups[0].trail, ["Home", "Bath", "Mats"]);
});

const g3 = groupStuck([r("1", "Κουζίνα › Ψωμιέρες", "ΨΩΜΙΕΡΑ"), r("2", "Μπάνιο › Πιγκάλ", "ΠΙΓΚΑΛ"), r("3", "Κενά", "")]).groups;

test("aiAsks: ρωτά μόνο για όσες δεν έχουν απόφαση και έχουν όνομα", () => {
  const asks = aiAsks(g3, { "Μπάνιο › Πιγκάλ": "cat1" });
  assert.deepEqual(asks.map((a) => a.key), ["Κουζίνα › Ψωμιέρες"], "η αποφασισμένη και η ανώνυμη μένουν εκτός");
  assert.match(asks[0].extra, /Κουζίνα › Ψωμιέρες/, "η κατηγορία του προμηθευτή πάει ως τεκμήριο");
});

test("aiAsks: ρητό «χωρίς κατηγορία» είναι απόφαση — δεν ξαναρωτιέται", () => {
  assert.deepEqual(aiAsks(g3, { "Κουζίνα › Ψωμιέρες": null, "Μπάνιο › Πιγκάλ": null }).map((a) => a.key), []);
});

test("aiAsks: μία ερώτηση ανά κατηγορία, όχι ανά προϊόν", () => {
  const many = groupStuck(Array.from({ length: 40 }, (_, i) => r(String(i), "Χ", `Προϊόν ${i}`))).groups;
  assert.equal(aiAsks(many, {}).length, 1);
});

test("cleanPicks: κρατά μόνο γνωστές κατηγορίες προμηθευτή και επιτρεπτές δικές μας", () => {
  const { picks, dropped } = cleanPicks(
    { "Κουζίνα › Ψωμιέρες": "ok1", "Μπάνιο › Πιγκάλ": "χωρίς-ομάδα", "Άγνωστη": "ok1" },
    g3, new Set(["ok1"]),
  );
  assert.deepEqual(picks, { "Κουζίνα › Ψωμιέρες": "ok1" });
  assert.deepEqual(dropped.sort(), ["Άγνωστη", "Μπάνιο › Πιγκάλ"]);
});

test("cleanPicks: τίποτα έγκυρο → άδειο, χωρίς εξαίρεση", () => {
  assert.deepEqual(cleanPicks({}, g3, new Set(["ok1"])), { picks: {}, dropped: [] });
});
