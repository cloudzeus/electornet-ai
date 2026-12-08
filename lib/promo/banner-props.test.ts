import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_BANNER_DESIGN as D, normalizeBannerDesign } from "./banner-design";
import { BANNER_PROPS, applyProps, baseProps, cleanProps, diffProps, encodeProps, getProp, parseProps, propOrigin, propsOf, rebase, zoneFromDesign } from "./banner-props";

test("props: διάβασμα και γράψιμο περνούν από τον έλεγχο του σχεδίου", () => {
  const d = applyProps(D, { "bg.color": "#FF0000", "products.perRow": 99, "products.perRowTablet": 3, ink: "dark", nope: 1, title: "x".repeat(200) });
  assert.equal(getProp(d, "bg.color"), "#ff0000");
  assert.equal(getProp(d, "products.perRow"), 6);
  assert.equal(getProp(d, "products.perRowTablet"), 3);
  assert.equal(getProp(applyProps(d, { "products.perRowTablet": null }), "products.perRowTablet"), null);
  assert.equal(String(getProp(d, "title")).length, 80);
  assert.equal(d.products.source, "none");
});

test("ο δεσμός με το σχέδιο κρατιέται στον έλεγχο, άκυρος πέφτει", () => {
  assert.equal(normalizeBannerDesign({ ...D, designKey: "d:cyber-τετραγωνα" })?.designKey, "d:cyber-τετραγωνα");
  assert.equal(normalizeBannerDesign({ ...D, designKey: "x:<script>" })?.designKey, undefined);
  assert.equal(applyProps({ ...D, designKey: "t:podium-4" }, { ink: "dark" }).designKey, "t:podium-4");
});

test("αλλαγή σχεδίου: η ζώνη παίρνει τα νέα, κρατά τα δικά της και της καμπάνιας", () => {
  const design = applyProps(D, { title: "Προσφορές", accent: "#111111", "bg.color": "#000000" });
  const look = { "bg.color": "#05060f", kicker: "Cyber Week" };
  const zone = { ...zoneFromDesign("d:x", design, look), title: "Μόνο εδώ" };
  const base = baseProps(design, look);
  assert.equal(propOrigin(zone, base, look, "title"), "here");
  assert.equal(propOrigin(zone, base, look, "bg.color"), "campaign");
  assert.equal(propOrigin(zone, base, look, "accent"), "design");
  const next = applyProps(design, { title: "Νέος τίτλος", accent: "#222222", "bg.color": "#ffffff" });
  const r = rebase(zone, base, baseProps(next, look), propsOf(next, ["bg.color"]));
  assert.equal(r.design.title, "Μόνο εδώ");
  assert.equal(r.design.accent, "#222222");
  assert.equal(r.design.bg.color, "#05060f");
  assert.equal(r.design.designKey, "d:x");
  assert.deepEqual(r.rows.map((x) => `${x.path}:${x.kind}`).sort(), ["accent:change", "bg.color:campaign", "title:own"]);
});

test("αντιγραφή και επικόλληση props", () => {
  const src = applyProps(D, { ink: "dark", "products.perRowMobile": 1, kicker: "Cyber Week" });
  const r = parseProps(encodeProps(propsOf(src, ["ink", "products.perRowMobile", "kicker"])));
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(diffProps(D, r.props).map((x) => x.path).sort(), ["ink", "kicker", "products.perRowMobile"]);
  assert.equal(parseProps("γεια").ok, false);
  assert.equal(parseProps('{"foo":1}').ok, false);
  assert.deepEqual(cleanProps({ ink: "purple", "bg.image": "javascript:alert(1)", zzz: 1 }), { ink: "light", "bg.image": null });
  // ολόκληρο σχέδιο banner γίνεται δεκτό
  assert.ok(parseProps(JSON.stringify(src)).ok);
});

test("props: ύψος ανά συσκευή και τυπογραφία περνούν από applyProps / getProp και σβήνουν με null", () => {
  const d = applyProps(D, { "height.desktop": 320, "type.title": { size: 3, unit: "rem", weight: 800 } });
  assert.equal(getProp(d, "height.desktop"), 320); assert.deepEqual(getProp(d, "type.title"), { size: 3, unit: "rem", weight: 800 });
  const back = applyProps(d, { "height.desktop": null, "type.title": null });
  assert.ok(!("height" in back) && !("type" in back));
});

test("hide: είναι prop του σχεδίου, άρα περνά στα banners που το ακολουθούν", () => {
  assert.ok(BANNER_PROPS.some((s) => s.path === "hide" && s.kind === "hidden"));
  assert.deepEqual(applyProps(D, { hide: ["products"] }).hide, ["products"]);
  assert.equal("hide" in applyProps({ ...D, hide: ["products"] }, { hide: null }), false);
});
