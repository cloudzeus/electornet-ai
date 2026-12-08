import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_BANNER_DESIGN, type BannerDesign } from "./banner-design";
import { commit, history, layersOf, redo, setHidden, undo } from "./editor-core";

const strip: BannerDesign = { ...DEFAULT_BANNER_DESIGN, layout: "strip" };

test("layersOf strip: sticker, κείμενα, προϊόντα, σήμα· posts: τα στοιχεία του τετραγώνου", () => {
  assert.deepEqual(layersOf(strip).map((l) => l.id), ["sticker", "text", "products", "logo"]);
  assert.deepEqual(layersOf({ ...strip, layout: "posts" }).map((l) => l.id), ["sticker", "logo", "price", "title", "brand", "image", "energy"]);
  assert.equal(layersOf({ ...strip, hide: ["products"] }).find((l) => l.id === "products")!.hidden, true);
});

test("setHidden: κρύβει χωρίς διπλά, επαναφέρει, άδεια λίστα = λείπει το πεδίο", () => {
  const a = setHidden(setHidden(strip, "products", true), "products", true);
  assert.deepEqual(a.hide, ["products"]);
  assert.equal("hide" in setHidden(a, "products", false), false);
  assert.equal(setHidden(strip, "άγνωστο", true), strip);
});

test("ιστορικό: commit, undo, redo· νέο commit μετά από undo σβήνει το redo· ίδια τιμή αγνοείται", () => {
  let h = commit(commit(history(1), 2), 3);
  assert.equal(commit(h, 3), h);
  h = undo(h); assert.equal(h.now, 2);
  h = redo(h); assert.equal(h.now, 3);
  h = commit(undo(undo(h)), 9);
  assert.deepEqual([h.past, h.now, h.future], [[1], 9, []]);
  assert.equal(undo(undo(h)).now, 1);
});

test("ιστορικό: merge αντικαθιστά το τωρινό χωρίς νέο βήμα (πληκτρολόγηση)· όριο 50 βημάτων", () => {
  const h = commit(commit(history("a"), "ab"), "abc", true);
  assert.deepEqual([h.past, h.now], [["a"], "abc"]);
  let big = history(0);
  for (let i = 1; i <= 80; i++) big = commit(big, i);
  assert.equal(big.past.length, 50);
});
