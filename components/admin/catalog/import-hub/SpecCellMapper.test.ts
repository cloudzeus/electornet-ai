import { test } from "node:test";
import assert from "node:assert/strict";
import { prefillCells, dimsNotes, viewCounts, type Touched } from "./SpecCellMapper";
import type { TargetRow } from "@/lib/data-import/target-view";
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

test("14f-1 «Διαστάσεις» και άξονες (R2): οι γραμμές λένε ποια μετρά — ίδια σειρά με την εγγραφή", () => {
  const lab = (label: string, samples: string[]) => ({ key: label, label, count: 9, samples });
  const R = (key: string, status: TargetRow["status"], x: Partial<TargetRow> = {}): TargetRow => ({ target: { key, label: { "field:dims": "Διαστάσεις", "field:widthCm": "Πλάτος", "field:heightCm": "Ύψος", "field:lengthCm": "Βάθος" }[key]!, kind: "field" }, status, options: [], ...x });
  const rows = [R("field:dims", "ready", { label: lab("Διαστάσεις (ΠxΥxΒ) σε cm", ["100x60x10"]) }), R("field:widthCm", "ready", { label: lab("Πλάτος", ["956 mm"]) }),
    R("field:heightCm", "look", { source: "icecat", sourceLabel: lab("Ύψος (με τη βάση)", ["640 mm"]) }), R("field:lengthCm", "empty")];
  assert.deepEqual(rows.map((r) => dimsNotes(rows, r)), [
    ["Οι άξονες με δική τους ετικέτα (Πλάτος) μετρούν πρώτοι· οι «Διαστάσεις» γεμίζουν τους υπόλοιπους."],
    ["Μετρά πρώτα αυτή η ετικέτα· οι «Διαστάσεις (ΠxΥxΒ) σε cm» γεμίζουν τον άξονα μόνο όπου λείπει."],
    ["Μετρούν πρώτα οι «Διαστάσεις (ΠxΥxΒ) σε cm» του αρχείου· το Icecat μόνο στα είδη χωρίς τιμή."],
    ["Τον γεμίζουν οι «Διαστάσεις (ΠxΥxΒ) σε cm» του αρχείου."],
  ]);
  // ετικέτα άξονα που δεν διαβάζεται («71» χωρίς μονάδα): δεν γράφει, τον γεμίζουν οι «Διαστάσεις» — και μετρά στα «θέλουν ματιά»
  const h = [rows[0], R("field:heightCm", "ready", { label: lab("Ύψος", ["71"]) })];
  assert.deepEqual(dimsNotes(h, h[1]), ["Τον γεμίζουν οι «Διαστάσεις (ΠxΥxΒ) σε cm» του αρχείου."]);
  assert.deepEqual([viewCounts(h).ready, viewCounts(h).look], [1, 1]);
  // «Διαστάσεις» που δεν διαβάζονται (χωρίς σειρά/μονάδα): δεν γεμίζουν τίποτα, άρα καμία σημείωση
  const bad = [R("field:dims", "ready", { label: lab("Διαστάσεις", ["100x60x10"]) }), R("field:lengthCm", "empty")];
  assert.deepEqual(bad.map((r) => dimsNotes(bad, r)), [[], []]);
});
