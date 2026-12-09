import assert from "node:assert/strict";
import { test } from "node:test";
import { diffAvailability, stateOf } from "./availability-diff";

test("stateOf: out / low / in", () => {
  assert.equal(stateOf(0), "out");
  assert.equal(stateOf(2), "low");
  assert.equal(stateOf(3), "in");
});

test("diffAvailability: νέα, αλλαγή, αμετάβλητα, αφαίρεση, dedup", () => {
  const existing = [
    { variantId: "v1", storeId: "s1", qty: 5, state: "in" }, // θα μείνει ίδιο
    { variantId: "v2", storeId: "s1", qty: 1, state: "low" }, // θα αλλάξει ποσότητα
    { variantId: "v3", storeId: "s1", qty: 4, state: "in" }, // θα φύγει (δεν υπάρχει πια)
  ];
  const desired = [
    { variantId: "v1", storeId: "s1", qty: 5, externalSku: "A" }, // ίδιο → όχι upsert
    { variantId: "v2", storeId: "s1", qty: 0, externalSku: "B" }, // low→out → upsert
    { variantId: "v4", storeId: "s2", qty: 9, externalSku: "C" }, // νέο → upsert
    { variantId: "v4", storeId: "s2", qty: 3, externalSku: "D" }, // διπλό ίδιο κλειδί → κρατά 9
  ];
  const { upserts, removals } = diffAvailability(desired, existing);
  const up = Object.fromEntries(upserts.map((u) => [`${u.variantId}/${u.storeId}`, u.qty]));
  assert.equal(upserts.length, 2);
  assert.equal(up["v2/s1"], 0);
  assert.equal(up["v4/s2"], 9); // dedup κράτησε τη μεγαλύτερη
  assert.deepEqual(removals, [{ variantId: "v3", storeId: "s1" }]);
});
