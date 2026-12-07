import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_HERO_DOC, normalizeCanvas, patchSlideText } from "./hero-slides-model";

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

test("κείμενα ενός slide: αλλάζουν μόνο σε αυτό, με τα όρια του εγγράφου", () => {
  const out = patchSlideText(DEFAULT_HERO_DOC, "renew", { kicker: " Cyber Week ", title: ["Πρώτη", "", "Τρίτη", "Τέταρτη", "Πέμπτη"], body: "Κείμενο", primary: { label: "Δες εδώ", href: "/prosfores" } });
  const s = out.slides.find((x) => x.id === "renew")!, was = DEFAULT_HERO_DOC.slides.find((x) => x.id === "renew")!;
  assert.deepEqual([s.kicker, s.title, s.body, s.primary], ["Cyber Week", ["Πρώτη", "Τρίτη", "Τέταρτη"], "Κείμενο", { label: "Δες εδώ", href: "/prosfores" }]);
  assert.deepEqual([s.image, s.active, s.permanent, s.bullets], [was.image, was.active, was.permanent, was.bullets]);
  assert.deepEqual(out.slides.filter((x) => x.id !== "renew"), DEFAULT_HERO_DOC.slides.filter((x) => x.id !== "renew"));
});

test("καμβάς: λευκή κάρτα μόνο σε φωτογραφία προϊόντος με φόντο· χρώμα φόντου slide", async () => {
  const { canvasFramed, normalizeCanvas, normalizeDoc } = await import("./hero-slides-model");
  const base = { id: "a", kind: "image" as const, content: "https://x/y.webp", x: 50, y: 50, s: 1, rot: 0, z: 1 };
  assert.equal(canvasFramed(base), false); // εικόνα βιβλιοθήκης: η διαφάνειά της φαίνεται
  assert.equal(canvasFramed({ ...base, productId: "p" }), true);
  assert.equal(canvasFramed({ ...base, productId: "p", cutout: true }), false);
  assert.equal(canvasFramed({ ...base, frame: true }), true);
  assert.equal(normalizeCanvas([{ ...base, frame: false }])[0].frame, false);
  assert.equal(normalizeCanvas([{ ...base, frame: "yes" }])[0].frame, undefined);
  assert.equal(normalizeDoc({ slides: [{ bgColor: "#FFD400" }] }).slides[0].bgColor, "#ffd400");
  assert.equal(normalizeDoc({ slides: [{ bgColor: "red" }] }).slides[0].bgColor, undefined);
  // διαφάνεια / σκιά / καθρέφτισμα: όρια, και τίποτα περιττό στο αποθηκευμένο
  const look = normalizeCanvas([{ ...base, opacity: 0.4, shadow: 2, flip: true }, { ...base, id: "b", opacity: 1, shadow: 9, flip: "x" }, { ...base, id: "c", opacity: 0, kind: "text", flip: true }]);
  assert.deepEqual([look[0].opacity, look[0].shadow, look[0].flip], [0.4, 2, true]);
  assert.deepEqual([look[1].opacity, look[1].shadow, look[1].flip], [undefined, undefined, undefined]);
  assert.deepEqual([look[2].opacity, look[2].flip], [0.05, undefined]);
  // γωνίες / περίγραμμα / κλείδωμα
  const fx = normalizeCanvas([{ ...base, radius: 500, borderColor: "#FFFFFF", borderW: 99, locked: true }, { ...base, id: "b", borderColor: "red", borderW: 4, locked: "yes" }]);
  assert.deepEqual([fx[0].radius, fx[0].borderColor, fx[0].borderW, fx[0].locked], [120, "#ffffff", 20, true]);
  assert.deepEqual([fx[1].radius, fx[1].borderColor, fx[1].borderW, fx[1].locked], [undefined, undefined, undefined, undefined]);
});
