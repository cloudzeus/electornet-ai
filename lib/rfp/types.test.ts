import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_ITEMS, MAX_SPACES, parseMoney, parseSpaces } from "./types";

test("parseSpaces κόβει υπερβολικά μεγάλο αίτημα", () => {
  const items = Array.from({ length: 200 }, (_, i) => ({ id: `i${i}`, title: `Είδος ${i}`, qty: 1 }));
  const spaces = Array.from({ length: 200 }, (_, i) => ({ id: `s${i}`, name: `Χώρος ${i}`, qty: 1, items }));
  const out = parseSpaces(spaces);
  assert.equal(out.length, MAX_SPACES);
  assert.equal(out[0].items.length, MAX_ITEMS);
});

test("parseMoney: οι τελείες των χιλιάδων δεν γίνονται δεκαδικά", () => {
  assert.equal(parseMoney("5.000"), 5000);
  assert.equal(parseMoney("30.000 €"), 30000);
  assert.equal(parseMoney("1.234,50"), 1234.5);
  assert.equal(parseMoney("450,5"), 450.5);
  assert.equal(parseMoney("450.5"), 450.5);
  assert.equal(parseMoney("Δεν ξέρω"), null);
  assert.equal(parseMoney(""), null);
});
