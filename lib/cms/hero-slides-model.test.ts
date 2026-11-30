import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeCanvas } from "./hero-slides-model";

test("καμβάς: άκυρο kind/content πετιέται, έγκυρα στοιχεία περνούν χωρίς όριο πλήθους", () => {
  const many = Array.from({ length: 40 }, (_, i) => ({ kind: "text", content: `κείμενο ${i}` }));
  assert.equal(normalizeCanvas(many).length, 40);
  assert.deepEqual(normalizeCanvas([{ kind: "shape", content: "x" }, { kind: "text", content: "" }, "όχι αντικείμενο", null]), []);
});

test("καμβάς: εικόνα/βίντεο θέλουν σύνδεσμο που ξεκινά με / ή https://", () => {
  assert.equal(normalizeCanvas([{ kind: "image", content: "javascript:alert(1)" }]).length, 0);
  assert.equal(normalizeCanvas([{ kind: "image", content: "/img/a.webp" }]).length, 1);
  assert.equal(normalizeCanvas([{ kind: "video", content: "https://cdn.example/v.mp4" }]).length, 1);
});

test("καμβάς: θέση/κλίμακα/περιστροφή μέσα σε όρια, με λογικές προεπιλογές", () => {
  const [a] = normalizeCanvas([{ kind: "text", content: "γεια" }]);
  assert.equal(a.x, 50);
  assert.equal(a.y, 50);
  assert.equal(a.s, 1);
  assert.equal(a.rot, 0);
  const [b] = normalizeCanvas([{ kind: "text", content: "γεια", x: 9999, y: -9999, s: 50, rot: 999 }]);
  assert.equal(b.x, 250);
  assert.equal(b.y, -150);
  assert.equal(b.s, 3);
  assert.equal(b.rot, 180);
});

test("καμβάς: γραμματοσειρά/χρώμα/κίνηση μόνο από τις γνωστές λίστες", () => {
  const [a] = normalizeCanvas([{ kind: "text", content: "γεια", font: "comic-sans", color: "red", anim: "explode" }]);
  assert.equal(a.font, undefined);
  assert.equal(a.color, undefined);
  assert.equal(a.anim, undefined);
  const [b] = normalizeCanvas([{ kind: "text", content: "γεια", font: "serif", color: "#F1C400", anim: "float", weight: 400 }]);
  assert.equal(b.font, "serif");
  assert.equal(b.color, "#f1c400");
  assert.equal(b.anim, "float");
  assert.equal(b.weight, 400);
});

test("καμβάς: assetId μόνο για εικόνα, cutout μόνο boolean true", () => {
  const [a] = normalizeCanvas([{ kind: "image", content: "/img/a.webp", assetId: "abc123", cutout: true }]);
  assert.equal(a.assetId, "abc123");
  assert.equal(a.cutout, true);
  const [b] = normalizeCanvas([{ kind: "text", content: "γεια", assetId: "abc123" }]) as { assetId?: string }[];
  assert.equal(b.assetId, undefined);
});
