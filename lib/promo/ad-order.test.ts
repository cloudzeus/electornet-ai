import { test } from "node:test";
import assert from "node:assert/strict";
import { adTier, rotate, serveOrder, sharedTop, topTier } from "./ad-order";

const ad = (id: string, o: Partial<{ campaignId: string | null; promotionId: string | null; endsAt: string | null; priority: number }> = {}) => ({ id, campaignId: null, promotionId: null, endsAt: null, priority: 100, ...o });

test("adTier: χωρίς καμπάνια, προσφορά και λήξη = διαρκές", () => {
  assert.equal(adTier(ad("a")), "permanent");
  assert.equal(adTier(ad("a", { campaignId: "k" })), "campaign");
  assert.equal(adTier(ad("a", { promotionId: "p" })), "campaign");
  assert.equal(adTier(ad("a", { endsAt: "2026-12-31" })), "campaign");
});
test("topTier: η καμπάνια νικά το διαρκές ακόμη κι αν εκείνο έχει μικρότερη προτεραιότητα", () =>
  assert.deepEqual(topTier([ad("perm", { priority: 1 }), ad("camp", { campaignId: "k", priority: 100 })]).map((x) => x.id), ["camp"]));
test("topTier: χωρίς καμπάνια μένει το διαρκές", () => assert.deepEqual(topTier([ad("perm")]).map((x) => x.id), ["perm"]));
test("topTier: μέσα στη βαθμίδα, μικρότερη προτεραιότητα πρώτα", () =>
  assert.deepEqual(topTier([ad("b", { campaignId: "k", priority: 50 }), ad("a", { campaignId: "k", priority: 10 })]).map((x) => x.id), ["a", "b"]));
test("rotate: αλλάζει ο πρώτος κάθε 20 δευτερόλεπτα και δεν χάνεται κανένα", () => {
  assert.deepEqual(rotate(["a", "b"], 0), ["a", "b"]);
  assert.deepEqual(rotate(["a", "b"], 20_000), ["b", "a"]);
  assert.deepEqual(rotate(["a", "b"], 40_000), ["a", "b"]);
  assert.deepEqual(rotate([], 5), []);
});

test("serveOrder: εναλλάσσονται μόνο όσα μοιράζονται την πρώτη προτεραιότητα· τα υπόλοιπα μένουν πίσω με τη σειρά τους", () => {
  const rows = [ad("c", { priority: 50 }), ad("a", { priority: 10 }), ad("b", { priority: 10 })];
  assert.deepEqual(serveOrder(rows, 0).map((x) => x.id), ["a", "b", "c"]);
  assert.deepEqual(serveOrder(rows, 20_000).map((x) => x.id), ["b", "a", "c"]);
});
test("serveOrder: διαφορετικές προτεραιότητες δεν εναλλάσσονται (κερδίζει πάντα η μικρότερη)", () => {
  const rows = [ad("a", { priority: 10 }), ad("b", { priority: 50 })];
  assert.deepEqual(serveOrder(rows, 20_000).map((x) => x.id), ["a", "b"]);
  assert.deepEqual(sharedTop(rows).map((x) => x.id), ["a"]);
});
