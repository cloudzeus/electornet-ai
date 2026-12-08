import { test } from "node:test";
import assert from "node:assert/strict";
import { validateDoc, canvasElFor, patchCanvasEl, type HeroCanvasElement, DEFAULT_HERO_DOC, emptySlide, normalizeCanvas, patchSlideText, validateSlide, type HeroFixed } from "./hero-slides-model";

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
  assert.equal(b.s, 12); // από 7/12: έως 12, ώστε μια εικόνα να πιάνει όλο το πλάτος του slide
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

test("καμβάς: περικοπή στο σχέδιο μέσα σε τετράγωνο αρχείο με διάφανο κενό", async () => {
  const { cropToRect, normalizeCanvas } = await import("./hero-slides-model");
  // γιρλάντα 1800×300 στο πάνω μέρος αρχείου 1920×1920
  const c = cropToRect(1920, 1920, 60, 30, 1800, 300);
  assert.equal(c.ar, 6);
  assert.ok(Math.abs(c.zoom - 1920 / 1800) < 1e-9);
  // έλεγχος με τα μαθηματικά του rendering: πλαίσιο 600×100, cover = 600/1920, το αριστερό/πάνω άκρο του σχεδίου πέφτει στο 0
  const Bw = 600, Bh = 100, cover = Math.max(Bw / 1920, Bh / 1920), px = c.x / 100, py = c.y / 100;
  const X = (u: number) => px * Bw + cover * c.zoom * (u - 1920 * px), Y = (v: number) => py * Bh + cover * c.zoom * (v - 1920 * py);
  assert.ok(Math.abs(X(60)) < 1e-6 && Math.abs(X(1860) - Bw) < 1e-6 && Math.abs(Y(30)) < 1e-6 && Math.abs(Y(330) - Bh) < 1e-6);
  const [el] = normalizeCanvas([{ kind: "image", content: "/a.webp", crop: c }, { kind: "text", content: "x", crop: c }]);
  assert.equal(el.crop?.ar, 6);
  assert.equal(normalizeCanvas([{ kind: "text", content: "x", crop: c, ls: 0.1, upper: true }])[0].crop, undefined);
});

test("σταθερά μέρη: κρυμμένος τίτλος και κουμπιά δεν ζητούν κείμενο, άγνωστα κλειδιά πετιούνται", async () => {
  const { emptySlide, normalizeDoc, validateSlide } = await import("./hero-slides-model");
  const s = { ...emptySlide(), image: { url: "/a.webp", alt: "α" } };
  assert.ok(validateSlide(s).some((i) => i.field === "title") && validateSlide(s).some((i) => i.field === "primary"));
  assert.deepEqual(validateSlide({ ...s, hide: ["title", "buttons"] }), []);
  assert.deepEqual(normalizeDoc({ slides: [{ ...s, hide: ["buttons", "x", "title"] }] }).slides[0].hide, ["title", "buttons"]);
});

test("πρότυπο: ίδια στοιχεία στην ίδια θέση με νέα id· το templateId κρατιέται μόνο αν υπάρχει το slide", async () => {
  const { emptySlide, normalizeDoc, templateLayout } = await import("./hero-slides-model");
  const t = { ...emptySlide(), hide: ["buttons" as const], bgColor: "#05060f", canvas: [{ id: "c-1", kind: "text" as const, content: "α", x: 10, y: 20, s: 1, rot: 0, z: 1 }] };
  const l = templateLayout(t);
  assert.equal(l.canvas?.[0].x, 10);
  assert.notEqual(l.canvas?.[0].id, "c-1");
  assert.deepEqual([l.hide, l.bgColor], [["buttons"], "#05060f"]);
  assert.equal(normalizeDoc({ slides: [t], templateId: t.id }).templateId, t.id);
  assert.equal(normalizeDoc({ slides: [t], templateId: "x" }).templateId, undefined);
  assert.equal(normalizeDoc({ slides: [{ ...t, campaignId: "cmx1" }] }).slides[0].campaignId, "cmx1");
  assert.equal(normalizeDoc({ slides: [t] }).slides[0].campaignId, undefined);
  // σχεδιασμένα πλακίδια: κρατιούνται μόνο με στοιχεία, με έγκυρο χρώμα και σύνδεσμο
  const el = { id: "a", kind: "text", content: "Γεια", x: 50, y: 50, s: 1, rot: 0, z: 1 };
  const d2 = normalizeDoc({ slides: [], deals: [{ day: "2026-12-08", design: { canvas: [el], bgColor: "#FFAA00", href: "javascript:x" } }, { day: "2026-12-09", design: { canvas: [] } }], servicesDesign: { canvas: [el], href: "/prosfores" } });
  assert.deepEqual(d2.deals?.map((x) => x.day), ["2026-12-08"]);
  assert.equal(d2.deals?.[0].design?.bgColor, "#ffaa00");
  assert.equal(d2.deals?.[0].design?.href, undefined);
  assert.equal(d2.servicesDesign?.href, "/prosfores");
  assert.equal(normalizeDoc({ slides: [], servicesDesign: { canvas: [] } }).servicesDesign, undefined);
  // περιοχή φόντου: στέκει χωρίς εικόνα, κρατά επανάληψη/σχήμα, πετά άκυρη διεύθυνση εικόνας
  const [ar, ar2] = normalizeCanvas([{ kind: "area", content: "", bg: "#F1C400", w: 500, h: 40, shape: "circle", repeat: "zz" }, { kind: "area", content: "https://x.y/p.png", repeat: "xy" }, { kind: "area", content: "javascript:1" }]);
  assert.deepEqual([ar.w, ar.h, ar.shape, ar.repeat, ar.bg], [300, 40, "circle", undefined, "#f1c400"]);
  assert.deepEqual([ar2.repeat, ar2.tile], ["xy", 25]);
  assert.equal(normalizeCanvas([{ kind: "area", content: "javascript:1" }]).length, 0);
});

test("slider προϊόντων: κρατά μοναδικά ids έως το όριο, και η τιμή λύνεται πάντα από τον κατάλογο", async () => {
  const { normalizeCanvas, sliderProducts, toHeroSlide, emptySlide, MAX_SLIDER_PRODUCTS } = await import("./hero-slides-model");
  const base = { id: "c-1", kind: "products" as const, content: "", x: 50, y: 50, s: 1, rot: 0, z: 1 };
  assert.equal(normalizeCanvas([base]).length, 0); // χωρίς προϊόντα δεν στέκει
  const [el] = normalizeCanvas([{ ...base, productIds: ["a", "a", "b", 7, ...Array.from({ length: 20 }, (_, i) => `x${i}`)], interval: 99, card: "white", products: [{ id: "a", price: 1 }] }]);
  assert.equal(el.card, "white");
  assert.equal(normalizeCanvas([{ ...base, productIds: ["a"], card: "neon" }])[0].card, undefined);
  assert.deepEqual(el.productIds?.slice(0, 2), ["a", "b"]);
  assert.equal(el.productIds?.length, MAX_SLIDER_PRODUCTS);
  assert.equal(el.interval, 15);
  assert.equal(el.products, undefined); // η παλιά τιμή δεν αποθηκεύεται ποτέ
  const infos = { a: { title: "A", slug: "a", cutout: "/a-cut.webp", photo: "/a.webp", price: 100, wasPrice: 150 }, b: { title: "B", slug: "b", cutout: "/b.webp", photo: "/b.webp", price: null } };
  assert.deepEqual(sliderProducts(["b", "gone", "a"], infos).map((p) => [p.id, p.cutout, p.price, p.href]), [["b", false, null, "/proion/b"], ["a", true, 100, "/proion/a"]]);
  const live = toHeroSlide({ ...emptySlide(), canvas: [{ ...base, productIds: ["a", "gone"] }] }, null, undefined, null, infos);
  assert.deepEqual(live.canvas?.[0].products?.map((p) => p.id), ["a"]);
});

test("validateSlide: σχεδιασμένο slide (στοιχεία καμβά) δεν ζητά φωτογραφία φόντου", () => {
  const bare = { ...emptySlide(), hide: ["title", "buttons"] as HeroFixed[] };
  assert.ok(validateSlide(bare).some((i) => i.field === "image"));
  const designed = { ...bare, canvas: normalizeCanvas([{ kind: "text", content: "x" }]) };
  assert.ok(!validateSlide(designed).some((i) => i.field === "image"));
});

test("normalizeCanvas: κείμενο δεμένο με προϊόν κρατά factOf + fact, μόνο σε κείμενο", () => {
  const [t, i] = normalizeCanvas([{ kind: "text", content: "AEG", factOf: "p1", fact: "brand" }, { kind: "image", content: "/a.webp", factOf: "p1", fact: "brand" }]);
  assert.equal(t.factOf, "p1"); assert.equal(t.fact, "brand");
  assert.equal(i.factOf, undefined);
  assert.equal(normalizeCanvas([{ kind: "text", content: "x", factOf: "p1", fact: "nope" }])[0].factOf, undefined);
});

test("μέγεθος γραμμάτων ανά συσκευή: το κινητό δεν αγγίζει τον υπολογιστή", () => {
  const base = { id: "t", kind: "text", content: "x", x: 50, y: 50, s: 1, rot: 0, size: 24 } as HeroCanvasElement;
  const next = patchCanvasEl(base, "mobile", { size: 13 });
  assert.equal(next.size, 24);
  assert.equal(canvasElFor(next, "mobile").size, 13);
  assert.equal(canvasElFor(next, "desktop").size, 24);
});

test("άδειο νέο slide δεν μπλοκάρει τη δημοσίευση", () => {
  assert.deepEqual(validateDoc({ ...DEFAULT_HERO_DOC, slides: [emptySlide()] }), {});
});
