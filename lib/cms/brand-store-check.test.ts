import { test } from "node:test";
import assert from "node:assert/strict";
import { checkBlocks } from "./brand-store-check";
import type { BrandBlock } from "./brand-store";

const auto = (x: Partial<Extract<BrandBlock, { type: "products-auto" }>>) => [{ id: "b-1", type: "products-auto", source: "newest", limit: 8, ...x } as BrandBlock];

test("προϊόντα «Διαλέγω εγώ»: θέλει τουλάχιστον ένα προϊόν, το πλήθος δεν ελέγχεται", () => {
  assert.equal(checkBlocks(auto({ source: "manual" })).errors.length, 1);
  assert.equal(checkBlocks(auto({ source: "manual", productIds: [] })).errors.length, 1);
  assert.equal(checkBlocks(auto({ source: "manual", productIds: ["p1"], limit: 0 })).errors.length, 0);
});

test("προϊόντα αυτόματα: το πλήθος μένει 2–12, τα διαλεγμένα αγνοούνται", () => {
  assert.equal(checkBlocks(auto({ limit: 8 })).errors.length, 0);
  assert.equal(checkBlocks(auto({ limit: 20, productIds: ["p1"] })).errors.length, 1);
});
