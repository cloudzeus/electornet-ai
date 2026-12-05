import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanStyle, typo } from "./style";

test("cleanStyle: μέγεθος 10–56, πάχος μόνο 400/600/700/800, περιθώρια ανά 4 έως 64", () => {
  assert.deepEqual(cleanStyle({ titleSize: 99, textSize: 3, priceSize: 17.4, btnWeight: 600, titleWeight: 900, padX: 0, mTop: 15, mX: 200, junk: 1 }), { titleSize: 56, textSize: 10, priceSize: 17, btnWeight: 600, padX: 0, mTop: 16, mX: 64 });
  assert.equal(cleanStyle({ titleSize: "20" }), undefined);
  assert.deepEqual(cleanStyle({ btnRadius: 4 }), { btnRadius: 4 });
  assert.equal(cleanStyle({ btnRadius: 999 }), undefined);
  assert.equal(cleanStyle({ btnRadius: 7 }), undefined);
});

test("typo: τιμή χρήστη αλλιώς προεπιλογή της ζώνης", () => {
  assert.deepEqual(typo("products", undefined, "price"), { size: 17, weight: 800, line: 1.35, spacing: 0 });
  assert.deepEqual(typo("hero", { size: "M" }, "title"), { size: 22, weight: 800, line: 1.2, spacing: 0 });
  assert.deepEqual(typo("text", { textSize: 18, textWeight: 600, textSpacing: 1 }, "text"), { size: 18, weight: 600, line: 1.55, spacing: 1 });
  assert.deepEqual(cleanStyle({ textSpacing: 1.3, titleSpacing: -9, mBg: "#ffffff", textLine: 1.62, titleLine: 9 }), { textLine: 1.6, titleLine: 2.5, textSpacing: 1.5, titleSpacing: -2, mBg: "#FFFFFF" });
});
