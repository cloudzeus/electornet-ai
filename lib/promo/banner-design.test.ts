import { withStickerText, DEFAULT_STICKER } from "../stickers/model";
import { test } from "node:test";
import assert from "node:assert/strict";
import { BANNER_TEMPLATES, DEFAULT_BANNER_DESIGN, applyLook, bannerDesignIssue, lookOf, normalizeBannerDesign, bannerFree, bannerHeight, bannerExtraCss, textType, textTypeCss } from "./banner-design";

test("έγκυρο σχέδιο μένει όπως είναι· ό,τι δεν είναι σχέδιο → null", () => {
  assert.deepEqual(normalizeBannerDesign(DEFAULT_BANNER_DESIGN), DEFAULT_BANNER_DESIGN);
  assert.equal(normalizeBannerDesign(null), null);
  assert.equal(normalizeBannerDesign("x"), null);
});

test("πετά επικίνδυνες διευθύνσεις, λάθος χρώματα, άγνωστη κίνηση και παραπανίσια προϊόντα", () => {
  const d = normalizeBannerDesign({ bg: { color: "red", image: "javascript:alert(1)", video: "//evil.example/v.mp4", anim: "explode" }, logo: "http://insecure/logo.png", accent: "#ABCDEF", title: "x".repeat(200), products: { source: "manual", ids: ["a", "a", "b", "c", "d", 5], max: 99, perRow: 40, bullets: ["1", "", "2", "3", "4", "5", "6"] } })!;
  assert.deepEqual(d.bg, { color: DEFAULT_BANNER_DESIGN.bg.color, image: null, video: null, anim: "none" });
  assert.equal(d.logo, null);
  assert.equal(d.accent, "#abcdef");
  assert.equal(d.title.length, 80);
  assert.deepEqual(d.products.ids, ["a", "b", "c", "d"]);
  assert.equal(d.products.max, 12);
  assert.equal(d.products.perRow, 6);
  assert.equal(normalizeBannerDesign({ postStyle: "weird", priceShape: "blob", tileAnim: "spin" })!.postStyle, "visual");
  assert.equal(normalizeBannerDesign({ postStyle: "band", priceShape: "burst", tileAnim: "float" })!.priceShape, "burst");
  assert.equal(d.layout, "strip");
  assert.equal(normalizeBannerDesign({ stickerKey: "Bad Key!" })!.stickerKey, null);
  assert.equal(normalizeBannerDesign({ stickerKey: "black-friday" })!.stickerKey, "black-friday");
  assert.equal(d.products.bullets.length, 5);
});

test("λέει τι λείπει πριν ενεργοποιηθεί", () => {
  const base = normalizeBannerDesign(DEFAULT_BANNER_DESIGN)!;
  assert.equal(bannerDesignIssue(base, null), null);
  assert.match(bannerDesignIssue({ ...base, title: "" }, null)!, /τίτλο/);
  assert.match(bannerDesignIssue({ ...base, products: { ...base.products, source: "promotion" } }, null)!, /προσφορά/);
  assert.match(bannerDesignIssue({ ...base, products: { ...base.products, source: "manual" } }, null)!, /προϊόν/);
  assert.match(bannerDesignIssue({ ...base, bg: { ...base.bg, anim: "zoom" } }, null)!, /zoom/);
  assert.match(bannerDesignIssue({ ...base, layout: "posts" }, null)!, /post/);
});

test("πρότυπο: αλλάζει την εμφάνιση, κρατά κείμενα και προϊόντα· τα έτοιμα πρότυπα είναι έγκυρα σχέδια", () => {
  const mine = normalizeBannerDesign({ ...DEFAULT_BANNER_DESIGN, title: "Ο τίτλος μου", logo: "/logo.png", products: { ...DEFAULT_BANNER_DESIGN.products, source: "manual", ids: ["p1", "p2"] } })!;
  for (const t of BANNER_TEMPLATES) {
    const out = applyLook(mine, t.look);
    assert.equal(out.title, "Ο τίτλος μου"); assert.equal(out.logo, "/logo.png"); assert.deepEqual(out.products.ids, ["p1", "p2"]);
    assert.deepEqual(lookOf(out), t.look, t.key);
  }
  assert.equal(normalizeBannerDesign({ slider: "yes" })!.slider, false);
});

test("ελεύθερη θέση και μέγεθος: μόνο γνωστά στοιχεία, τιμές μέσα σε όρια", () => {
  assert.deepEqual(bannerFree({ title: { x: 33.333, y: 4000, s: 9 }, nope: { x: 1, y: 1, s: 1 }, price: { x: "a", y: 1 }, logo: { x: 10, y: 20 } }), { title: { x: 33.3, y: 1000, s: 3 }, logo: { x: 10, y: 20, s: 1 } });
  assert.deepEqual(bannerFree(null), {});
});

test("θέση εικόνας φόντου: μόνο γνωστές θέσεις, το κέντρο δεν αποθηκεύεται", () => {
  assert.deepEqual(bannerFree({ brand: { x: -20, y: 60, s: 1, t: 1 }, price: { x: 5, y: 5, s: 1, t: 1 } }), { brand: { x: -20, y: 60, s: 1, t: 1 }, price: { x: 5, y: 5, s: 1 } });
  assert.deepEqual(bannerFree({ price: { x: 5, y: 5, s: 1, r: 400 }, image: { x: 5, y: 5, s: 1, r: 0 } }), { price: { x: 5, y: 5, s: 1, r: 180 }, image: { x: 5, y: 5, s: 1 } });
  const nb = (b: object) => normalizeBannerDesign({ bg: b })!.bg;
  assert.deepEqual([nb({ fit: "fill" }).fit, nb({ fit: "cover" }).fit, nb({ fit: "x" }).fit, nb({ scope: "banner" }).scope, nb({ scope: "tile" }).scope], ["fill", undefined, undefined, "banner", undefined]);
  const pos = (p: unknown) => normalizeBannerDesign({ bg: { pos: p } })!.bg.pos;
  assert.equal(pos("top"), "top");
  assert.equal(pos("right-bottom"), "right-bottom");
  assert.equal(pos("center"), undefined);
  assert.equal(pos("50% 10%"), undefined);
});

test("textType: κρατά μόνο γνωστά κείμενα και τιμές μέσα στα όρια", () =>
  assert.deepEqual(textType({ title: { weight: 600, ls: 9, lh: 1.2, shadow: 2, upper: true, x: 1 }, foo: { weight: 800 }, body: { weight: 450 } }), { title: { weight: 600, ls: 0.4, lh: 1.2, shadow: 2, upper: true } }));
test("textType: μέγεθος σε px (προεπιλογή) ή rem, με όρια ανά μονάδα", () => {
  assert.deepEqual(textType({ title: { size: 40.4 }, cta: { size: 1.256, unit: "rem" }, body: { size: 999 }, kicker: { size: 99, unit: "rem" }, brand: { unit: "rem" } }), { title: { size: 40 }, cta: { size: 1.26, unit: "rem" }, body: { size: 200 }, kicker: { size: 12, unit: "rem" } });
  assert.equal(textType({}), undefined); assert.equal(textType(null), undefined);
});
test("textTypeCss: px και rem, διάκενο σε em, σκιά, κεφαλαία", () => {
  assert.equal(textTypeCss({ size: 40 }), "font-size:40px !important");
  assert.equal(textTypeCss({ size: 2.5, unit: "rem", weight: 700, ls: 0.05, lh: 1.1, upper: true }), "font-size:2.5rem !important;font-weight:700 !important;letter-spacing:0.05em;line-height:1.1 !important;text-transform:uppercase");
  assert.match(textTypeCss({ shadow: 2 }), /^text-shadow:0 \.08em/);
});
test("bannerHeight: px ανά συσκευή μέσα στα όρια· κενό = αυτόματο", () => {
  assert.deepEqual(bannerHeight({ desktop: 300.4, tablet: "", mobile: 5000, tv: 100 }), { desktop: 300, mobile: 1200 });
  assert.equal(bannerHeight({ desktop: null }), undefined);
});
test("normalizeBannerDesign: χωρίς type / height / hide το σχέδιο μένει ίδιο· με τιμές τα κρατά καθαρά", () => {
  const plain = normalizeBannerDesign(DEFAULT_BANNER_DESIGN)!;
  assert.ok(!("type" in plain) && !("height" in plain) && !("hide" in plain));
  const d = normalizeBannerDesign({ ...DEFAULT_BANNER_DESIGN, type: { title: { size: 48 } }, height: { mobile: 400 }, hide: ["products", "products", "nope", "logo"] })!;
  assert.deepEqual(d.type, { title: { size: 48 } }); assert.deepEqual(d.height, { mobile: 400 }); assert.deepEqual(d.hide, ["products", "logo"]);
});

test("bannerExtraCss: το height:100% μένει ακέραιο, λωρίδα = ύψος banner, τετράγωνα = ύψος τετραγώνου μόνο", () => {
  const strip = bannerExtraCss({ ...DEFAULT_BANNER_DESIGN, layout: "strip", height: { desktop: 320 } }, "desktop").replaceAll("§", ".c");
  assert.equal(strip, ".c{height:20rem}.c>[data-blocks]{min-height:0;height:100%}");
  const posts = bannerExtraCss({ ...DEFAULT_BANNER_DESIGN, layout: "posts", height: { desktop: 320 } }, "desktop").replaceAll("§", ".c");
  assert.equal(posts, ".c .eu-tile{aspect-ratio:auto;height:20rem}");
});
test("bannerExtraCss: στο site κάθε συσκευή έχει το δικό της εύρος, χωρίς κενό ανάμεσα", () => {
  const css = bannerExtraCss({ ...DEFAULT_BANNER_DESIGN, layout: "strip", height: { desktop: 320, tablet: 240, mobile: 160 } });
  assert.match(css, /@media \(width >= 64rem\)\{§\{height:20rem\}/);
  assert.match(css, /@media \(48rem <= width < 64rem\)\{§\{height:15rem\}/);
  assert.match(css, /@media \(width < 48rem\)\{§\{height:10rem\}/);
  assert.equal(bannerExtraCss(DEFAULT_BANNER_DESIGN), "");
});

test("κείμενο sticker ανά banner: κρατά το στυλ της γραμμής, κενό = το κείμενο του sticker", () => {
  const p = { ...DEFAULT_STICKER, lines: [{ text: "BLACK", size: 0, weight: 900 as const, upper: true, spacing: 1 }] };
  assert.equal(withStickerText(p, ["", " "]), p);
  assert.deepEqual(withStickerText(p, ["ΜΟΝΟ", "ΣΗΜΕΡΑ"]).lines.map((l) => [l.text, l.weight, l.upper]), [["ΜΟΝΟ", 900, true], ["ΣΗΜΕΡΑ", 900, true]]);
  assert.deepEqual(normalizeBannerDesign({ stickerText: ["a".repeat(60), 5, "", "x", "y"] })!.stickerText, ["a".repeat(40), "", ""]);
  assert.equal(normalizeBannerDesign({ stickerText: ["", " "] })!.stickerText, undefined);
  const st = withStickerText(p, null, { color: "#ff0000", scale: 0.5, weight: 700, upper: false });
  assert.deepEqual([st.color, st.lines[0].text, st.lines[0].scale, st.lines[0].weight, st.lines[0].upper], ["#ff0000", "BLACK", 0.5, 700, false]);
  assert.deepEqual(normalizeBannerDesign({ stickerStyle: { color: "red", scale: 5, weight: 400, upper: true } })!.stickerStyle, { upper: true });
  assert.equal(normalizeBannerDesign({ stickerStyle: { color: "x" } })!.stickerStyle, undefined);
});

test("γράμματα: γραμματοσειρά και χρώμα, και δικό του κλειδί για το όνομα προϊόντος", () => {
  assert.deepEqual(textType({ name: { font: "serif", color: "#FF0000", weight: 800 }, brand: { font: "comic", color: "red" } }), { name: { weight: 800, font: "serif", color: "#ff0000" } });
  assert.match(textTypeCss({ font: "narrow", color: "#112233" }), /font-family:Impact.*color:#112233 !important/);
});

test("στοιχεία σε κάθε κάρτα: η επιλογή κρατιέται μόνο όταν είναι true", () => {
  assert.equal(normalizeBannerDesign({ canvasTile: true })!.canvasTile, true);
  assert.equal(normalizeBannerDesign({ canvasTile: "yes" })!.canvasTile, undefined);
});

test("tileName: χωρίζει είδος και μοντέλο από τον τίτλο", async () => {
  const { tileName } = await import("./banner-design");
  assert.deepEqual(tileName("PHILIPS", "PHILIPS S7882/55 Ξυριστική Μηχανή"), { kind: "Ξυριστική Μηχανή", model: "S7882/55" });
  assert.deepEqual(tileName("TEFAL", "TEFAL EY5018 EASY FRY & GRILL Φριτέζα Αέρος"), { kind: "Φριτέζα Αέρος", model: "EY5018 EASY FRY & GRILL" });
  assert.deepEqual(tileName("LG", "Τηλεόραση OLED 55"), { kind: "Τηλεόραση OLED 55", model: "" });
});
