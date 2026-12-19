import { test } from "node:test";
import assert from "node:assert/strict";
import { categoryTree, searchTree } from "./category-tree";

const TREE = categoryTree([
  { key: "a", label: "Λευκές Συσκευές › Πλυντήρια, Στεγνωτήρια › Πλυντήρια Ρούχων" },
  { key: "b", label: "Λευκές Συσκευές › Πλυντήρια, Στεγνωτήρια › Στεγνωτήρια" },
  { key: "c", label: "Λευκές Συσκευές › Απορροφητήρες › Όλοι οι απορροφητήρες" },
  { key: "d", label: "Εικόνα και Ήχος › Τηλεοράσεις & Αξεσουάρ › Τηλεοράσεις" },
  { key: "e", label: "Προσφορές" },
]);

test("categoryTree: ανά ρίζα, με τον φάκελο κάθε κατηγορίας· κατηγορία-ρίζα έχει κενό φάκελο", () => {
  assert.deepEqual(TREE.map((r) => [r.name, r.leaves.length]), [["Λευκές Συσκευές", 3], ["Εικόνα και Ήχος", 1], ["Προσφορές", 1]]);
  assert.deepEqual(TREE[0].leaves[0], { key: "a", name: "Πλυντήρια Ρούχων", under: "Πλυντήρια, Στεγνωτήρια" });
  assert.deepEqual(TREE[2].leaves[0], { key: "e", name: "Προσφορές", under: "" });
});

test("searchTree: ενικός χωρίς τόνους βρίσκει τον πληθυντικό, όλες οι λέξεις πρέπει να υπάρχουν, κενό = όλο το δέντρο", () => {
  const keys = (q: string) => searchTree(TREE, q).flatMap((r) => r.leaves.map((l) => l.key));
  assert.deepEqual(keys("πλυντηριο"), ["a", "b"]); // το «Στεγνωτήρια» είναι κάτω από «Πλυντήρια, Στεγνωτήρια»
  assert.deepEqual(keys("Πλυντήριο ρούχων"), ["a"]);
  assert.deepEqual(keys("ΤΗΛΕΟΡΑΣΗ"), ["d"]);
  assert.deepEqual(keys("απορροφητήρας"), ["c"]);
  assert.deepEqual(keys("λευκές"), ["a", "b", "c"]);
  assert.deepEqual(keys("ψυγείο"), []);
  assert.equal(searchTree(TREE, "  "), TREE);
});
