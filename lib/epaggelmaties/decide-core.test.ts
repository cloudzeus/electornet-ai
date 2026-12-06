import { test } from "node:test";
import assert from "node:assert/strict";
import { canApprove, needsInvite } from "./decide-core";

test("πελάτης με κωδικό δεν παίρνει σύνδεσμο", () => {
  assert.equal(needsInvite({ passwordHash: "$2a$" }), false);
});

test("πελάτης χωρίς κωδικό παίρνει σύνδεσμο", () => {
  assert.equal(needsInvite({ passwordHash: null }), true);
});

test("μπλοκαρισμένος ή ανωνυμοποιημένος δεν εγκρίνεται", () => {
  assert.equal(canApprove({ status: "blocked", b2bStatus: "pending" }), false);
  assert.equal(canApprove({ status: "anonymised", b2bStatus: "pending" }), false);
  assert.equal(canApprove({ status: "active", b2bStatus: "pending" }), true);
});

test("εγκρίνεται μόνο αίτηση που εκκρεμεί", () => {
  assert.equal(canApprove({ status: "active", b2bStatus: "approved" }), false);
  assert.equal(canApprove({ status: "active", b2bStatus: null }), false);
  assert.equal(canApprove({ status: "active", b2bStatus: "rejected" }), true);
});
