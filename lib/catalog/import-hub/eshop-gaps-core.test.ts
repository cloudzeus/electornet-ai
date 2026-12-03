import { test } from "node:test";
import assert from "node:assert/strict";
import { eshopGaps, eshopTableGaps, cutWords, countFilledSpecLines, eshopTags, writable, NO_SPEC_GROUP, EXCLUDED_NOTE, type GapInput, type EshopPresence } from "./eshop-gaps-core";

const base: GapInput = { current: {}, name: "Πλυντήριο", sheetGroupS1Id: 1020, webCat1: 11, webCat2: 12, dims: {} };

test("κενό webGroup γεμίζει, μαζί με τις web κατηγορίες", () => {
  const c = eshopGaps(base);
  assert.deepEqual(c.webGroup, { from: null, to: 1020 });
  assert.deepEqual(c.webCat1, { from: null, to: 11 });
  assert.deepEqual(c.webCat2, { from: null, to: 12 });
});

test("υπάρχον webGroup / κατηγορίες / webName δεν αλλάζουν", () => {
  const c = eshopGaps({ ...base, current: { webGroup: 999, webCat1: "5", webCat2: 6, webName: "Ήδη" } });
  assert.equal(c.webGroup, undefined); assert.equal(c.webCat1, undefined); assert.equal(c.webCat2, undefined); assert.equal(c.webName, undefined);
});

test("webName 70 χαρακτήρων κόβεται ≤ 64 σε κενό", () => {
  const name = "Πλυντήριο ρούχων Μάρκα ΧΧΧ 9kg 1400 στροφές Α+++ με ατμό και wifi λειτουργία";
  const c = eshopGaps({ ...base, name });
  const to = String(c.webName!.to);
  assert.ok(to.length <= 64 && to.length > 40);
  assert.ok(name.startsWith(to) && name[to.length] === " ");
  assert.equal(cutWords("abc", 64), "abc");
  assert.equal(cutWords("x".repeat(70), 64).length, 64);
});

test("dim1=0 και lengthCm=45 → dim1 {from:0,to:45}· μη κενό δεν αλλάζει", () => {
  const c = eshopGaps({ ...base, current: { dim1: 0, dim2: 30, mass: "" }, dims: { lengthCm: 45, widthCm: 50, weightKg: 12 } });
  assert.deepEqual(c.dim1, { from: 0, to: 45 });
  assert.equal(c.dim2, undefined);
  assert.deepEqual(c.mass, { from: "", to: 12 });
  assert.equal(c.dim3, undefined);
});

test("το είδος με άλλη ομάδα από το φύλλο δεν παίρνει τις web κατηγορίες του φύλλου", () => {
  const c = eshopGaps({ ...base, current: { webGroup: 999 } });
  assert.equal(c.webCat1, undefined); assert.equal(c.webCat2, undefined);
  assert.deepEqual(eshopGaps({ ...base, current: { webGroup: 1020 } }).webCat1, { from: null, to: 11 });
});

test("widthCm → dim2 και heightCm → dim3", () => {
  const c = eshopGaps({ ...base, dims: { widthCm: 60, heightCm: 85 } });
  assert.deepEqual(c.dim2, { from: null, to: 60 }); assert.deepEqual(c.dim3, { from: null, to: 85 });
});

const p = (o: Partial<EshopPresence>): EshopPresence => ({ extraRow: true, webPrice: null, specLines: 0, webGroup: null, ...o });

test("χωρίς γραμμή MTREXTRA και με τιμή αρχείου → τιμή web, αλλά ΔΕΝ γράφεται (αναμένει δοκιμή)", () => {
  const f = eshopTableGaps(p({ extraRow: false }), { price: 499, hasSpecs: false });
  assert.equal(f.length, 1); assert.equal(f[0].field, "webPrice"); assert.equal(f[0].pending, true);
  assert.match(f[0].reason, /αναμένει δοκιμή/); assert.equal(writable(f[0]), false);
});

test("γραμμή MTREXTRA χωρίς τιμή → γράφεται· με NUM04=499 → καμία αλλαγή", () => {
  const f = eshopTableGaps(p({ webPrice: 0 }), { price: 499, hasSpecs: false });
  assert.equal(f.length, 1); assert.equal(writable(f[0]), true);
  assert.deepEqual(eshopTableGaps(p({ webPrice: 499 }), { price: 520, hasSpecs: false }), []);
  assert.deepEqual(eshopTableGaps(p({}), { price: null, hasSpecs: false }), []);
});

test("ομάδα 1020 και 0 γεμάτες γραμμές, με χαρακτηριστικά στο αρχείο → πίνακας χαρακτηριστικών", () => {
  const f = eshopTableGaps(p({ webGroup: 1020, specLines: 0 }), { price: null, hasSpecs: true });
  assert.equal(f.length, 1); assert.equal(f[0].field, "specTable"); assert.equal(writable(f[0]), true);
  assert.deepEqual(eshopTableGaps(p({ webGroup: 1020, specLines: 7 }), { price: null, hasSpecs: true }), []);
});

test("χωρίς ομάδα → καμία εγγραφή, με λόγο", () => {
  const f = eshopTableGaps(p({ webGroup: null }), { price: null, hasSpecs: true });
  assert.equal(f.length, 1); assert.equal(f[0].skip, true); assert.equal(f[0].reason, NO_SPEC_GROUP); assert.equal(writable(f[0]), false);
});

test("countFilledSpecLines: οι κενές γραμμές δεν μετρούν", () => {
  assert.equal(countFilledSpecLines([["0", ""], ["", "  "], ["", "Λευκό"], ["12", ""]]), 2);
  assert.equal(countFilledSpecLines([]), 0);
});

test("eshopTags: επίπεδα, αναμονή και κλειστός διακόπτης τιμής", () => {
  const fills = eshopTableGaps(p({ webPrice: null }), { price: 10, hasSpecs: false });
  assert.deepEqual(eshopTags({ fields: true, fills, priceOn: true }).map((t) => [t.label, !!t.pending]), [["Πεδία eshop", false], ["Τιμή web", false]]);
  assert.match(eshopTags({ fields: false, fills, priceOn: false })[0].note!, /κλειστή/);
  const pend = eshopTableGaps(p({ extraRow: false }), { price: 10, hasSpecs: false });
  assert.equal(eshopTags({ fields: false, fills: pend, priceOn: true })[0].pending, true);
  assert.deepEqual(eshopTags({ fields: false, fills: [{ field: "specTable", reason: "x", skip: true }], priceOn: true }), []);
  assert.ok(EXCLUDED_NOTE.includes("Εξαίρεση Web"));
});
