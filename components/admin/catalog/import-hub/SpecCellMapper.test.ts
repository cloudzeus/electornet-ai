import { test } from "node:test";
import assert from "node:assert/strict";
import { prefillCells, type Touched } from "./SpecCellMapper";
import type { CellGroup } from "@/components/data-import/TargetGroup";

// Επινοημένη ομάδα (μάρκα AX): μία βέβαιη ετικέτα
const G: CellGroup[] = [{ key: "77", title: "Τηλεοράσεις", targets: [{ key: "Ανάλυση Οθόνης", label: "Ανάλυση Οθόνης" }],
  labels: [{ key: "αναλυση οθονης", label: "Ανάλυση οθόνης", count: 40, samples: ["4K"], suggestion: { key: "Ανάλυση Οθόνης", how: "exact", sure: true } }] }];

test("«Κανένα» αντέχει το ξαναστήσιμο της οθόνης (βήμα 3 → 2) με το ίδιο touched του γονέα", () => {
  const touched: Touched = {}; // ζει στον wizard
  const first = prefillCells(G, {}, touched);
  assert.equal(first["77"]["αναλυση οθονης"], "Ανάλυση Οθόνης");
  // ο χρήστης πατά «Κανένα»: η ετικέτα πάει στο υπόλοιπο και σημειώνεται
  const none = { "77": { "αναλυση οθονης": "site" } };
  (touched["77"] ??= new Set()).add("αναλυση οθονης");
  // νέα οθόνη, ίδιο touched: η προσυμπλήρωση δεν την ξαναβάζει
  assert.equal(prefillCells(G, none, touched)["77"]["αναλυση οθονης"], "site");
  // χωρίς touched (π.χ. νέο αρχείο) η βέβαιη ξαναμπαίνει
  assert.equal(prefillCells(G, none, {})["77"]["αναλυση οθονης"], "Ανάλυση Οθόνης");
});
