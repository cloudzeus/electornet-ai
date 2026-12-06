import test from "node:test";
import assert from "node:assert/strict";
import { eur, parseLines, quoteTotals, MAX_OPTIONS, quoteBlocker } from "./quote";

const line = (over: object = {}) => ({ id: "l1", label: "Κλιματιστικό", qty: 10, chosen: null, options: [
  { tier: "value", title: "Α", listPrice: 500, offerPrice: 400, note: null, variantId: null },
  { tier: "best", title: "Β", listPrice: 700, offerPrice: 600, note: null, variantId: null },
], ...over });

test("σύνολο με την πρώτη επιλογή όπου δεν έχει διαλέξει ο πελάτης", () => {
  const t = quoteTotals([line()]);
  assert.equal(t.net, 4000);
  assert.equal(t.pending, 1);
  assert.equal(t.vat, 960);
  assert.equal(t.gross, 4960);
});

test("η επιλογή του πελάτη μετράει", () => {
  const t = quoteTotals([line({ chosen: 1 })]);
  assert.equal(t.net, 6000);
  assert.equal(t.pending, 0);
});

test("γραμμή χωρίς επιλογές δεν σπάει το σύνολο", () => {
  assert.deepEqual(quoteTotals([line({ options: [] })]), { net: 0, vat: 0, gross: 0, pending: 0, list: 0 });
});

test("έκπτωση από τη λιανική", () => {
  assert.equal(quoteTotals([line()]).list, 5000);
});

test("χαλασμένη επιλογή αγνοείται αντί να ρίξει", () => {
  const t = quoteTotals([line({ chosen: 7 })]);
  assert.equal(t.net, 4000);
});

test("parseLines καθαρίζει τιμές και ποσότητες", () => {
  const [l] = parseLines([{ id: "", label: "", qty: -3, chosen: "2", options: [{ title: "Α", listPrice: "100,5", offerPrice: null }] }]);
  assert.equal(l.qty, 1);
  assert.equal(l.label, "Γραμμή");
  assert.equal(l.options[0].listPrice, 100.5);
  assert.equal(l.options[0].offerPrice, 100.5);
  assert.equal(l.chosen, 2);
  assert.ok(l.id.length > 0);
});

test("eur γράφει ευρώ με δύο δεκαδικά", () => {
  assert.match(eur(4000), /4\.000,00/);
});

const opt = (title: string, offerPrice: number) => ({ tier: "best", variantId: null, title, listPrice: offerPrice, offerPrice, note: null });

test("parseLines: ποτέ πάνω από 3 επιλογές ανά γραμμή", () => {
  const [l] = parseLines([{ id: "l1", label: "Κλιματιστικό", qty: 1, options: [opt("Α", 1), opt("Β", 2), opt("Γ", 3), opt("Δ", 4)] }]);
  assert.equal(l.options.length, MAX_OPTIONS);
});

test("quoteBlocker: δεν φεύγει προσφορά με μηδενική τιμή ή χωρίς τίτλο", () => {
  const ok = parseLines([{ id: "l1", label: "Κλιματιστικό", qty: 2, options: [opt("Daikin", 420)] }]);
  assert.equal(quoteBlocker(ok), null);
  assert.equal(quoteBlocker([]), "Η προσφορά δεν έχει καμία γραμμή.");
  assert.match(quoteBlocker(parseLines([{ id: "l1", label: "Κλιματιστικό", qty: 1, options: [] }]))!, /επιλογή/);
  assert.match(quoteBlocker(parseLines([{ id: "l1", label: "Κλιματιστικό", qty: 1, options: [opt("Daikin", 0)] }]))!, /τιμή/);
  assert.match(quoteBlocker(parseLines([{ id: "l1", label: "Κλιματιστικό", qty: 1, options: [opt("   ", 10)] }]))!, /περιγραφή|τίτλο/);
});
