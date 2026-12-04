import { test } from "node:test";
import assert from "node:assert/strict";
import { sameLines, twinAction } from "./twin-core";

test("ίδια προϊόντα και ποσότητες, ανεξάρτητα από σειρά και σπάσιμο γραμμών", () => {
  assert.equal(sameLines([{ variantId: "a", qty: 1 }, { variantId: "b", qty: 2 }], [{ variantId: "b", qty: 1 }, { variantId: "a", qty: 1 }, { variantId: "b", qty: 1 }]), true);
  assert.equal(sameLines([{ variantId: "a", qty: 1 }], [{ variantId: "a", qty: 2 }]), false);
  assert.equal(sameLines([{ variantId: "a", qty: 1 }], [{ variantId: "a", qty: 1 }, { variantId: "c", qty: 1 }]), false);
  assert.equal(sameLines([], []), false);
});

test("τι γίνεται με την προηγούμενη απλήρωτη παραγγελία", () => {
  assert.equal(twinAction({ online: true, method: "iris", ageMin: 3 }, { online: true, method: "card" }), "reuse");
  assert.equal(twinAction({ online: true, method: "card", ageMin: 25 * 60 }, { online: true, method: "card" }), "new");
  assert.equal(twinAction({ online: false, method: "bank", ageMin: 4 }, { online: false, method: "bank" }), "same");
  assert.equal(twinAction({ online: false, method: "bank", ageMin: 200 }, { online: false, method: "bank" }), "new");
  assert.equal(twinAction({ online: false, method: "bank", ageMin: 4 }, { online: false, method: "cod" }), "new");
  assert.equal(twinAction({ online: true, method: "card", ageMin: 10 }, { online: false, method: "bank" }), "supersede");
  assert.equal(twinAction({ online: false, method: "bank", ageMin: 10 }, { online: true, method: "card" }), "new");
});
