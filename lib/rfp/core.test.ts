import { test } from "node:test";
import assert from "node:assert/strict";
import { canMoveRfp, guardSubmit, isOpenRfp, isStale, nextRfpNumber, STATUS_LABEL } from "./core";
import type { RfpSpaceDoc } from "./types";

const some: RfpSpaceDoc[] = [{ id: "s", name: "Δωμάτιο", qty: 2, facts: {}, items: [{ id: "i", categoryId: null, title: "AC", qty: 1, answers: {}, derived: null }] }];

test("αρίθμηση ανά έτος: ο μεγαλύτερος + 1", () => {
  assert.equal(nextRfpNumber([], 2026), "ΠΡ-2026-001");
  assert.equal(nextRfpNumber(["ΠΡ-2026-009"], 2026), "ΠΡ-2026-010");
  assert.equal(nextRfpNumber(["ΠΡ-2026-002", "ΠΡ-2026-014", "σκουπίδι"], 2026), "ΠΡ-2026-015");
  assert.equal(nextRfpNumber(["ΠΡ-2026-999"], 2026), "ΠΡ-2026-1000");
});

test("αρίθμηση: το περσινό δεν μετράει", () => {
  assert.equal(nextRfpNumber(["ΠΡ-2025-120"], 2026), "ΠΡ-2026-001");
});

test("μεταβάσεις: μπροστά ναι, από κλειστό όχι", () => {
  assert.equal(canMoveRfp("submitted", "pricing"), true);
  assert.equal(canMoveRfp("needs-info", "pricing"), true);
  assert.equal(canMoveRfp("pricing", "waiting-suppliers"), true);
  assert.equal(canMoveRfp("won", "pricing"), false);
  assert.equal(canMoveRfp("draft", "quoted"), false);
  assert.equal(canMoveRfp("pricing", "άγνωστο"), false);
});

test("ανοιχτά είναι όσα θέλουν δουλειά", () => {
  assert.equal(isOpenRfp("submitted"), true);
  assert.equal(isOpenRfp("quoted"), true);
  assert.equal(isOpenRfp("draft"), false);
  assert.equal(isOpenRfp("won"), false);
});

test("δεν υποβάλλεται άδειο αίτημα", () => {
  assert.match(guardSubmit([], "draft")!, /τουλάχιστον ένα είδος/);
  assert.match(guardSubmit([{ id: "s", name: "Δωμάτιο", qty: 1, facts: {}, items: [] }], "draft")!, /τουλάχιστον ένα είδος/);
});

test("δεν υποβάλλεται δεύτερη φορά", () => {
  assert.match(guardSubmit(some, "submitted")!, /έχει ήδη σταλεί/);
  assert.equal(guardSubmit(some, "draft"), null);
  assert.equal(guardSubmit(some, "needs-info"), null);
});

test("isStale πιάνει τη δεύτερη καρτέλα", () => {
  assert.equal(isStale(new Date(2000), new Date(1000)), true);
  assert.equal(isStale(new Date(1000), new Date(1000)), false);
  assert.equal(isStale(new Date(1000), null), false);
});

test("κάθε κατάσταση έχει ελληνική ετικέτα", () => {
  for (const s of ["draft", "submitted", "needs-info", "pricing", "waiting-suppliers", "quoted", "won", "lost", "cancelled"]) assert.ok(STATUS_LABEL[s]?.length);
});
