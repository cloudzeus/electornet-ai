import { test } from "node:test";
import assert from "node:assert/strict";
import { FEED_FORMATS, deliveryInfo, deliveryUrl, feedFormat, feedSourceLabel, isDelivery } from "./source-core";

test("feedFormat: η διεύθυνση λέει τι είδους feed είναι", () => {
  assert.equal(feedFormat("https://estia.gr/feed.xml"), "xml");
  assert.equal(feedFormat("keyvoto:acme/cat-7"), "keyvoto");
  assert.equal(feedFormat("KEYVOTO:acme"), "keyvoto");
  assert.equal(feedFormat(""), "xml");
  assert.equal(feedFormat("file://sup_1/abc123/ESKIMO.xlsx"), "file");
});

test("feedSourceLabel: πώς το λέμε στον χρήστη", () => {
  assert.equal(feedSourceLabel("xml"), "XML feed");
  assert.equal(feedSourceLabel("keyvoto"), "Keyvoto PIM");
  assert.equal(feedSourceLabel("file"), "Αρχείο προμηθευτή");
});

test("FEED_FORMATS: οι δύο πηγές, για τα φίλτρα της βάσης", () => {
  assert.deepEqual([...FEED_FORMATS], ["xml", "keyvoto", "file"]);
});

test("deliveryUrl: ίδιο αρχείο → ίδια διεύθυνση, άλλο αρχείο → άλλη", () => {
  const a = deliveryUrl("sup_1", "abc123", "ESKIMO τιμές.xlsx");
  assert.equal(a, deliveryUrl("sup_1", "abc123", "/Users/x/ESKIMO τιμές.xlsx"), "η διαδρομή του δίσκου δεν μετράει");
  assert.notEqual(a, deliveryUrl("sup_1", "def456", "ESKIMO τιμές.xlsx"));
  assert.notEqual(a, deliveryUrl("sup_2", "abc123", "ESKIMO τιμές.xlsx"));
  assert.equal(isDelivery(a), true);
  assert.equal(isDelivery("https://estia.gr/feed.xml"), false);
  assert.equal(isDelivery("keyvoto:acme"), false);
  assert.deepEqual(deliveryInfo(a), { supplierId: "sup_1", sha256: "abc123", fileName: "ESKIMO τιμές.xlsx" });
  assert.equal(deliveryInfo("https://estia.gr/feed.xml"), null);
  assert.equal(deliveryInfo("file://μισή"), null);
});
