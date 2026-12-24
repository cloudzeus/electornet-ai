import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldRecheck } from "./check-core";

test("shouldRecheck: μόνο όταν ήρθαν γραμμές και ο έλεγχος έχει ήδη ρυθμιστεί", () => {
  const ok = { rows: 5, checkAt: new Date("2026-11-10"), checkStatus: "done", hasPolicy: true };
  assert.equal(shouldRecheck(ok), true);
  assert.equal(shouldRecheck({ ...ok, rows: 0 }), false, "τίποτα δεν ήρθε");
  assert.equal(shouldRecheck({ ...ok, checkAt: null }), false, "δεν έχει τρέξει ποτέ έλεγχος");
  assert.equal(shouldRecheck({ ...ok, hasPolicy: false }), false, "χωρίς πολιτική δεν αποφασίζουμε εμείς");
  assert.equal(shouldRecheck({ ...ok, checkStatus: "running" }), false, "τρέχει ήδη");
  assert.equal(shouldRecheck({ ...ok, checkStatus: "failed" }), true, "ξαναπροσπαθεί μετά από αποτυχία");
});
