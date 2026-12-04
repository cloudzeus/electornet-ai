import { test } from "node:test";
import assert from "node:assert/strict";
import { isTableMissing } from "./spec-memory-core";

test("isTableMissing: P2021 και P2010/42P01 = λείπει ο πίνακας· κάθε άλλο σφάλμα όχι", () => {
  assert.equal(isTableMissing({ code: "P2021" }), true);
  assert.equal(isTableMissing({ code: "P2010", meta: { code: "42P01" } }), true);
  assert.equal(isTableMissing({ code: "P2010", message: 'relation "SpecLabelAlias" does not exist' }), true);
  assert.equal(isTableMissing({ code: "P2010", meta: { code: "23505" } }), false);
  assert.equal(isTableMissing({ code: "P2002" }), false);
  assert.equal(isTableMissing(new Error("boom")), false);
  assert.equal(isTableMissing(null), false);
});
