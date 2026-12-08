import { test } from "node:test";
import assert from "node:assert/strict";
import { boxnowCheckpoints, boxnowState } from "./api";

test("boxnowState: κάθε κατάσταση του BOX NOW στη δική μας", () => {
  assert.equal(boxnowState("new"), "created");
  assert.equal(boxnowState("in-transit"), "in-transit");
  assert.equal(boxnowState("in-depot"), "in-transit");
  assert.equal(boxnowState("wait-for-load"), "in-transit");
  // στη θυρίδα = ώρα να ειδοποιηθεί ο πελάτης, όχι «παραδόθηκε»
  assert.equal(boxnowState("in-final-destination"), "out-for-delivery");
  assert.equal(boxnowState("delivered"), "delivered");
  assert.equal(boxnowState("expired-return"), "returning");
  assert.equal(boxnowState("returned"), "returned");
  assert.equal(boxnowState("cancelled"), "cancelled");
  assert.equal(boxnowState("lost"), "on-hold");
  assert.equal(boxnowState("missing"), "on-hold");
});

test("boxnowState: κεφαλαία, κενά και άγνωστα", () => {
  assert.equal(boxnowState(" Delivered "), "delivered");
  assert.equal(boxnowState("intransit"), "in-transit"); // το /parcels φίλτρο το γράφει χωρίς παύλα
  assert.equal(boxnowState("κάτι άλλο"), null);
  assert.equal(boxnowState(null), null);
  assert.equal(boxnowState(undefined), null);
});

test("boxnowCheckpoints: ελληνικό κείμενο, παλιότερο πρώτο", () => {
  const c = boxnowCheckpoints([
    { type: "delivered", createTime: "2026-12-09T10:00:00Z", locationDisplayName: "APM Αχαρνών" },
    { type: "new", createTime: "2026-12-08T09:00:00Z" },
  ]);
  assert.deepEqual(c.map((x) => x.code), ["new", "delivered"]);
  assert.equal(c[1].text, "Παραλήφθηκε από τη θυρίδα");
  assert.equal(c[1].shop, "APM Αχαρνών");
  assert.deepEqual(boxnowCheckpoints(undefined), []);
});
