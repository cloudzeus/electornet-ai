import { test } from "node:test";
import assert from "node:assert/strict";
import { b2bBadge, b2bBlocksSignIn } from "./status-core";

test("εκκρεμής χωρίς κωδικό δεν μπαίνει", () => {
  assert.equal(b2bBlocksSignIn({ b2bStatus: "pending", passwordHash: null }), true);
});

test("εκκρεμής με κωδικό (ήταν ήδη πελάτης) μπαίνει κανονικά", () => {
  assert.equal(b2bBlocksSignIn({ b2bStatus: "pending", passwordHash: "$2a$..." }), false);
});

test("εγκεκριμένος και απλός πελάτης μπαίνουν", () => {
  assert.equal(b2bBlocksSignIn({ b2bStatus: "approved", passwordHash: null }), false);
  assert.equal(b2bBlocksSignIn({ b2bStatus: null, passwordHash: null }), false);
});

test("badge ανά κατάσταση", () => {
  assert.deepEqual(b2bBadge("approved"), { label: "B2B", tone: "b2b" });
  assert.deepEqual(b2bBadge("pending"), { label: "B2B · εκκρεμεί", tone: "pending" });
  assert.equal(b2bBadge(null), null);
});
