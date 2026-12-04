import { test } from "node:test";
import assert from "node:assert/strict";
import { decisionText, parseDecisions, pickHint, labelText, parseLabelDecisions, pickLabelHint, type LabelMeta } from "./decision-memory-core";

test("decisionText: διαδρομή + έως 3 ονόματα", () => {
  assert.equal(decisionText(" Mobile › SIM ", ["a", " ", "b", "c", "d"]), "Mobile › SIM · a · b · c");
});

test("parseDecisions: κρατά μόνο έγκυρες", () => {
  const got = parseDecisions([
    { path: "A › B", names: ["x"], decision: "exclude" },
    { path: "C", decision: "category", categoryId: "cat1" },
    { path: "D", decision: "category" }, // χωρίς κατηγορία
    { path: "", decision: "none" },
    { path: "E", decision: "κάτι" },
    "σκουπίδι",
  ]);
  assert.deepEqual(got, [{ path: "A › B", names: ["x"], decision: "exclude" }, { path: "C", names: [], decision: "category", categoryId: "cat1" }]);
  assert.deepEqual(parseDecisions(null), []);
});

test("pickHint: η καλύτερη πάνω από το όριο, όχι η ίδια διαδρομή, μετρά τις συμφωνούσες", () => {
  const m = (decision: string, categoryId: string | null, path: string) => ({ decision, categoryId, label: categoryId, path, file: "f.xlsx", at: "2026-12-04" });
  const hits = [
    { refId: "own", score: 0.99, meta: m("category", "c1", "ίδια") },
    { refId: "r1", score: 0.91, meta: m("exclude", null, "SIM Cards") },
    { refId: "r2", score: 0.85, meta: m("exclude", null, "Κάρτες SIM") },
    { refId: "r3", score: 0.83, meta: m("category", "c2", "SIM") },
    { refId: "r4", score: 0.5, meta: m("exclude", null, "μακριά") },
  ];
  const h = pickHint(hits, "own")!;
  assert.equal(h.decision, "exclude"); assert.equal(h.path, "SIM Cards"); assert.equal(h.score, 0.91); assert.equal(h.more, 1);
  assert.equal(pickHint(hits.slice(4), "own"), null);
});

test("labelText / parseLabelDecisions: ετικέτα + έως 3 δείγματα, μόνο έγκυρες", () => {
  assert.equal(labelText(" Colour ", ["Black", "", "White", "Red", "Blue"]), "Colour · Black · White · Red");
  assert.deepEqual(parseLabelDecisions([{ label: "Colour", samples: ["Black"], target: "Χρώμα", targetName: "Χρώμα", groupId: 12, group: "Θήκες" }, { label: "x", target: "y", targetName: "y", groupId: "όχι" }, null]),
    [{ label: "Colour", samples: ["Black"], target: "Χρώμα", targetName: "Χρώμα", groupId: 12, group: "Θήκες" }]);
});

test("pickLabelHint: μόνο στόχος που υπάρχει στην ομάδα (ή αγνόηση), όχι η ίδια ετικέτα", () => {
  const m = (label: string, target: string, groupId = 1): LabelMeta => ({ label, target, targetName: target, groupId, group: "g", file: null, at: "" });
  const here = new Set(["Χρώμα", "ignore"]), local = (x: LabelMeta) => (here.has(x.target) ? x.target : null);
  const hits = [
    { refId: "own", score: 0.95, meta: m("Χρώμα", "Χρώμα") },
    { refId: "a", score: 0.9, meta: m("Colour", "Υλικό") }, // στόχος που δεν υπάρχει εδώ
    { refId: "b", score: 0.74, meta: m("Colour", "Χρώμα", 7) },
    { refId: "c", score: 0.7, meta: m("Color", "Χρώμα", 8) },
    { refId: "d", score: 0.5, meta: m("μακριά", "ignore") },
  ];
  const h = pickLabelHint(hits, "own", local)!;
  assert.equal(h.key, "Χρώμα"); assert.equal(h.score, 0.74); assert.equal(h.more, 1);
  assert.equal(pickLabelHint(hits.slice(4), "own", local), null);
});
