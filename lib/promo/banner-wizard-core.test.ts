import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_BANNER_DESIGN, type BannerDesign } from "./banner-design";
import { SITE_PAGES, bannerCopy, bannerTodo, countTexts, matchPages, replaceTexts, sharedVisuals, staleYears, swapList, swapVisuals } from "./banner-wizard-core";

const D = (p: Partial<BannerDesign> = {}, bg: Partial<BannerDesign["bg"]> = {}): BannerDesign => ({ ...DEFAULT_BANNER_DESIGN, ...p, bg: { ...DEFAULT_BANNER_DESIGN.bg, ...bg } });

test("κοινά εικαστικά: μία γραμμή ανά τιμή με το πλήθος, stickers πρώτα", () => {
  const v = sharedVisuals([D({ stickerKey: "bf26" }, { image: "/bg.jpg" }), D({ stickerKey: "bf26", logo: "/logo.png" }), null, D({}, { image: "/bg.jpg", color: "#000000" })]);
  assert.deepEqual(v[0], { kind: "sticker", value: "bf26", count: 2 });
  assert.deepEqual(v.find((x) => x.kind === "bgImage"), { kind: "bgImage", value: "/bg.jpg", count: 2 });
  assert.equal(v.find((x) => x.kind === "logo")?.count, 1);
  assert.equal(v.filter((x) => x.kind === "bgColor").length, 2);
});

test("αλλαγή εικαστικών: μόνο όπου ταιριάζει η παλιά τιμή, χωρίς αλυσίδα", () => {
  const d = D({ stickerKey: "a", logo: "/old.png" }, { image: "/bg.jpg" });
  const r = swapVisuals(d, [{ kind: "sticker", from: "a", to: "b" }, { kind: "sticker", from: "b", to: "c" }, { kind: "bgImage", from: "/bg.jpg", to: null }, { kind: "logo", from: "/other.png", to: "/x.png" }, { kind: "bgColor", from: d.bg.color, to: null }]);
  assert.equal(r.stickerKey, "b");
  assert.equal(r.bg.image, null);
  assert.equal(r.logo, "/old.png");
  assert.equal(r.bg.color, d.bg.color);
  assert.equal(d.stickerKey, "a");
});

test("επιλογές του βήματος «Εικαστικά» → αλλαγές· null = αφαίρεση (σήμα, εικόνα φόντου, sticker)", () => {
  const list = swapList({ "logo|/old.png": null, "bgImage|https://x.test/a|b.jpg": "/new.jpg", "sticker|a": "a" });
  assert.deepEqual(list, [{ kind: "logo", from: "/old.png", to: null }, { kind: "bgImage", from: "https://x.test/a|b.jpg", to: "/new.jpg" }]);
  const r = swapVisuals(D({ stickerKey: "a", logo: "/old.png" }, { image: "https://x.test/a|b.jpg" }), list);
  assert.equal(r.logo, null);
  assert.equal(r.bg.image, "/new.jpg");
  assert.equal(r.stickerKey, "a");
});

test("λεκτικά: μέτρημα και αντικατάσταση φράσης παντού, χωρίς διάκριση πεζών / κεφαλαίων", () => {
  const b = { design: D({ kicker: "Black Friday", title: "Οι προσφορές του BLACK FRIDAY (έως −20 %)", body: "", cta: "Δες το Black Friday" }), alt: "Banner Black Friday", title: "BF26 · Αρχική" };
  assert.equal(countTexts(b, "black friday"), 4);
  assert.equal(countTexts(b, "  "), 0);
  assert.equal(countTexts(b, "(έως"), 1);
  const r = replaceTexts(b, "Black Friday", "Cyber Week");
  assert.equal(r.design!.kicker, "Cyber Week");
  assert.equal(r.design!.title, "Οι προσφορές του Cyber Week (έως −20 %)");
  assert.equal(r.design!.cta, "Δες το Cyber Week");
  assert.equal(r.alt, "Banner Cyber Week");
  assert.equal(r.title, "BF26 · Αρχική");
  assert.equal(replaceTexts(r, "BF26", "CW26").title, "CW26 · Αρχική");
  assert.equal(replaceTexts(b, "Black Friday", "$1 $& Εβδομάδα με πολύ μεγάλες προσφορές").design!.kicker.length, 40);
  assert.equal(replaceTexts(b, "δεν υπάρχει", "x"), b);
  assert.equal(replaceTexts({ design: null, alt: "Black Friday", title: "Black Friday" }, "Black Friday", "").title, "Black Friday");
});

test("σελίδες για τον σύνδεσμο: ταίριασμα με όνομα χωρίς τόνους ή με διεύθυνση", () => {
  const pages = [...SITE_PAGES, { href: "/k/leykes-syskeyes", label: "Λευκές Συσκευές", kind: "Κατηγορία" as const }];
  assert.deepEqual(matchPages(pages, "προσφορες").map((p) => p.href), ["/prosfores"]);
  assert.deepEqual(matchPages(pages, "ΛΕΥΚΈΣ").map((p) => p.href), ["/k/leykes-syskeyes"]);
  assert.deepEqual(matchPages(pages, "/k/").map((p) => p.href), ["/k/leykes-syskeyes"]);
  assert.deepEqual(matchPages(pages, "/λευκ").map((p) => p.href), ["/k/leykes-syskeyes"]);
  assert.equal(matchPages(pages, "/").length, pages.length);
  assert.equal(matchPages(pages, "  ").length, pages.length);
  assert.equal(matchPages(pages, "https://example.com").length, 0);
  assert.ok(SITE_PAGES.every((p) => /^\/[a-z-]*$/.test(p.href)));
});

test("παλιές χρονιές στα κείμενα", () => {
  assert.deepEqual(staleYears(["Black Friday 2026", null, "έως 30/11/2026", "Από το 2027"], 2027), ["2026"]);
  assert.deepEqual(staleYears(["Μοντέλο 2026X", "1400 στροφών"], 2027), []);
});

test("τι λείπει από ένα banner", () => {
  const none = { image: null, promotionId: null, alt: null, href: null, landingId: null };
  assert.deepEqual(bannerTodo({ ...none, design: null }, 2027), ["Διάλεξε εικόνα."]);
  assert.deepEqual(bannerTodo({ ...none, design: D({ title: "Προσφορές", cta: "" }) }, 2027), []);
  assert.deepEqual(bannerTodo({ ...none, href: "/prosfores", design: D({ title: "Προσφορές" }) }, 2027), []);
  assert.deepEqual(bannerTodo({ ...none, landingId: "l1", design: D({ title: "Προσφορές" }) }, 2027), []);
  assert.match(bannerTodo({ ...none, design: D({ title: "Προσφορές", cta: "Δες τες" }) }, 2027)[0], /«Δες τες» δεν οδηγεί πουθενά/);
  const t = bannerTodo({ ...none, href: "/x", design: D({ title: "BF 2026", products: { ...DEFAULT_BANNER_DESIGN.products, source: "promotion" } }) }, 2027);
  assert.equal(t.length, 2);
});

test("αντίγραφο banner: πρόχειρο, χωρίς ημερομηνίες, χωρίς την παλιά landing", () => {
  const src = { slot: "home-strip", title: "BF26", image: null, imageMobile: null, alt: "x", href: "/prosfores/bf26", landingId: "l1", priority: 20, design: { ...DEFAULT_BANNER_DESIGN, stickerKey: "bf26" } };
  const c = bannerCopy(src, "p9");
  assert.equal(c.status, "draft");
  assert.equal(c.startsAt, null);
  assert.equal(c.href, null);
  assert.equal(c.landingId, null);
  assert.equal(c.promotionId, "p9");
  assert.equal(c.slot, "home-strip");
  assert.equal(c.design?.stickerKey, "bf26");
  assert.equal(bannerCopy({ ...src, landingId: null }, null).href, "/prosfores/bf26");
});
