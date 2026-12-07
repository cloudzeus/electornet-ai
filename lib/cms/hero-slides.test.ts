import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_HERO_DOC, athensDay, dealFor, emptySlide, endOfAthensDay, normalizeDoc, ownSlides, pickSlides, slideStatus, titleLines, validateDoc, validateSlide, withArticle, type HeroDoc, type HeroSlideDoc } from "./hero-slides-model";

const slide = (o: Partial<HeroSlideDoc> = {}): HeroSlideDoc => ({ ...emptySlide(), id: o.id ?? "s", title: ["Τίτλος"], primary: { label: "Δες", href: "/k" }, image: { url: "/img/a.jpg", alt: "Περιγραφή" }, ...o });
const doc = (...slides: HeroSlideDoc[]): HeroDoc => ({ slides });
const at = (iso: string) => new Date(iso);

test("athensDay: μεσάνυχτα Ελλάδας, όχι UTC", () => {
  assert.equal(athensDay(at("2026-10-09T21:30:00Z")), "2026-10-10"); // 00:30 ώρα Ελλάδας (UTC+3)
  assert.equal(athensDay(at("2026-12-31T21:59:00Z")), "2026-12-31"); // 23:59 ώρα Ελλάδας (UTC+2)
});

test("pickSlides: εντός ημερομηνιών, inclusive άκρα", () => {
  const d = doc(slide({ id: "a", from: "2026-10-01", to: "2026-10-31" }), slide({ id: "b", from: "2026-11-01" }), slide({ id: "c", to: "2026-09-30" }));
  assert.deepEqual(pickSlides(d, at("2026-10-01T08:00:00Z")).map((s) => s.id), ["a"]);
  assert.deepEqual(pickSlides(d, at("2026-10-31T20:00:00Z")).map((s) => s.id), ["a"]); // 23:00 Ελλάδας της 31/10
  assert.deepEqual(pickSlides(d, at("2026-11-01T08:00:00Z")).map((s) => s.id), ["b"]);
});

test("pickSlides: τα ανενεργά δεν βγαίνουν", () => {
  assert.deepEqual(pickSlides(doc(slide({ id: "a", active: false }), slide({ id: "b" })), at("2026-10-09T10:00:00Z")).map((s) => s.id), ["b"]);
});

test("pickSlides: τα μόνιμα μόνο όταν δεν υπάρχει άλλο", () => {
  const d = doc(slide({ id: "camp", to: "2026-10-15" }), slide({ id: "perm", permanent: true }));
  assert.deepEqual(pickSlides(d, at("2026-10-09T10:00:00Z")).map((s) => s.id), ["camp"]);
  assert.deepEqual(pickSlides(d, at("2026-10-20T10:00:00Z")).map((s) => s.id), ["perm"]);
});

test("pickSlides: χωρίς τίποτα ενεργό → τα αρχικά (DEFAULT), χωρίς τα ληγμένα", () => {
  const ids = pickSlides(doc(slide({ id: "old", to: "2026-01-01" })), at("2026-10-09T10:00:00Z")).map((s) => s.id);
  assert.deepEqual(ids, ["renew"]);
  assert.deepEqual(pickSlides(null, at("2026-10-09T10:00:00Z")).map((s) => s.id), ["renew"]);
  assert.ok(DEFAULT_HERO_DOC.slides.length === 3);
});

test("slideStatus: ετικέτες κατάστασης", () => {
  const now = at("2026-10-09T10:00:00Z");
  assert.deepEqual(slideStatus(slide({ active: false }), now), { tone: "off", label: "Ανενεργό" });
  assert.deepEqual(slideStatus(slide({ from: "2026-10-15" }), now), { tone: "soon", label: "Από 15/10" });
  assert.deepEqual(slideStatus(slide({ to: "2026-09-30" }), now), { tone: "ended", label: "Έληξε 30/9" });
  assert.deepEqual(slideStatus(slide({ permanent: true }), now), { tone: "permanent", label: "Μόνιμο" });
  assert.deepEqual(slideStatus(slide({ to: "2026-10-31" }), now), { tone: "live", label: "Ενεργό έως 31/10" });
  assert.deepEqual(slideStatus(slide(), now), { tone: "live", label: "Ενεργό τώρα" });
});

test("validateSlide: υποχρεωτικά και σύνδεσμοι", () => {
  assert.deepEqual(validateSlide(slide()), []);
  const bad = validateSlide(slide({ title: ["", " "], image: { url: "/i.jpg", alt: "" }, primary: { label: "Δες", href: "javascript:alert(1)" }, from: "2026-10-10", to: "2026-10-01" }));
  assert.deepEqual(bad.map((i) => i.field).sort(), ["dates", "image", "primary", "title"]);
  assert.deepEqual(validateSlide(slide({ secondary: { label: "Οδηγός", href: "" } })).map((i) => i.field), ["secondary"]);
  assert.deepEqual(validateSlide(slide({ primary: { label: "Δες", href: "https://euronics.gr/x" } })), []);
});

test("validateDoc: ελέγχει μόνο τα ενεργά", () => {
  const d = doc(slide({ id: "ok" }), slide({ id: "off", active: false, title: [] }), slide({ id: "bad", title: [] }));
  assert.deepEqual(Object.keys(validateDoc(d)), ["bad"]);
});

test("normalizeDoc: καθαρίζει είσοδο και αδειάζει ημερομηνίες στα μόνιμα", () => {
  const n = normalizeDoc({ slides: [{ id: "x", active: true, permanent: true, from: "2026-10-01", to: "κάτι", title: ["  Α ", "", "Β", "Γ"], primary: { label: " Δες ", href: "/k" }, secondary: { label: "", href: "" }, bullets: ["1", "", "2", "3", "4"], image: { url: "/i.jpg", alt: " alt " }, imageMobile: { url: "" }, video: null, productId: "" }] });
  const s = n.slides[0];
  assert.equal(s.from, null); assert.equal(s.to, null);
  assert.deepEqual(s.title, ["Α", "Β", "Γ"]);
  assert.deepEqual(s.primary, { label: "Δες", href: "/k" });
  assert.equal(s.secondary, null);
  assert.deepEqual(s.bullets, ["1", "2", "3"]);
  assert.equal(s.image.alt, "alt");
  assert.equal(s.imageMobile, null);
  assert.equal(s.productId, null);
  assert.deepEqual(normalizeDoc("σκουπίδια"), { slides: [], deals: [], services: [] });
});

test("dealFor: η επιλογή της ημέρας (ώρα Ελλάδας)", () => {
  const d: HeroDoc = { slides: [], deals: [{ day: "2026-10-09", productId: "p1" }, { day: "2026-10-10", productId: "p2" }] };
  assert.equal(dealFor(d, at("2026-10-09T20:59:00Z"))?.productId, "p1"); // 23:59 Ελλάδας
  assert.equal(dealFor(d, at("2026-10-09T21:01:00Z"))?.productId, "p2"); // 00:01 της 10/10
  assert.equal(dealFor(d, at("2026-10-11T10:00:00Z")), null);
  assert.equal(dealFor(null, at("2026-10-11T10:00:00Z")), null);
});

test("endOfAthensDay: τέλος ημέρας με θερινή/χειμερινή ώρα", () => {
  assert.equal(endOfAthensDay("2026-10-09"), "2026-10-09T20:59:59.000Z"); // UTC+3
  assert.equal(endOfAthensDay("2026-12-15"), "2026-12-15T21:59:59.000Z"); // UTC+2
});

test("normalizeDoc: προσφορές ημέρας και υπηρεσίες", () => {
  const n = normalizeDoc({ slides: [], deals: [{ day: "2026-10-09", productId: "a" }, { day: "2026-10-09", productId: "b" }, { day: "κακό", productId: "c" }, { day: "2026-10-10", productId: "" }], services: ["epektasi-eggyisis", "", "epektasi-eggyisis", "x"] });
  assert.deepEqual(n.deals, [{ day: "2026-10-09", productId: "b" }]);
  assert.deepEqual(n.services, ["epektasi-eggyisis", "x"]);
});

test("normalizeDoc: ημέρα με άρθρο ή εικόνα/βίντεο — ένα είδος ανά ημέρα, καθαρισμένο", () => {
  const n = normalizeDoc({ slides: [], deals: [
    { day: "2026-10-09", postSlug: " odigos-tv " },
    { day: "2026-10-10", media: { url: "/media/spot.mp4", kind: "video", title: "  Λαμπερά  ", href: "/prosfores" } },
    { day: "2026-10-11", media: { url: "javascript:alert(1)", kind: "image" } }, // κακό URL → πετιέται
    { day: "2026-10-12", media: { url: "/media/a.jpg", kind: "gif" } }, // άγνωστο είδος → πετιέται
    { day: "2026-10-13", productId: "p1", postSlug: "x", media: { url: "/m.jpg", kind: "image" } }, // προϊόν υπερισχύει
    { day: "2026-10-14", media: { url: "/media/b.jpg", kind: "image", href: "ftp://x" } }, // κακός σύνδεσμος → φεύγει μόνο ο σύνδεσμος
  ] });
  assert.deepEqual(n.deals, [
    { day: "2026-10-09", postSlug: "odigos-tv" },
    { day: "2026-10-10", media: { url: "/media/spot.mp4", kind: "video", title: "Λαμπερά", href: "/prosfores" } },
    { day: "2026-10-13", productId: "p1" },
    { day: "2026-10-14", media: { url: "/media/b.jpg", kind: "image" } },
  ]);
});

// ── slide «άρθρο του blog» και προεπιλεγμένη ζώνη ────────────────────────────
test("ownSlides: δεν πέφτει στα δοκιμαστικά slides του σχεδίου", () => {
  const d = doc(slide({ id: "camp", to: "2026-10-15" }));
  assert.deepEqual(ownSlides(d, new Date("2026-12-07T10:00:00Z")).map((s) => s.id), []);
  assert.ok(pickSlides(d, new Date("2026-12-07T10:00:00Z")).length > 0, "το pickSlides κρατά το δίχτυ ασφαλείας");
});

test("titleLines: ο τίτλος του άρθρου σε έως 3 γραμμές", () => {
  assert.deepEqual(titleLines("Πώς να επιλέξεις το σωστό κλιματιστικό"), ["Πώς να", "επιλέξεις το", "σωστό κλιματιστικό"]);
  assert.deepEqual(titleLines("Ένα"), ["Ένα"]);
});

test("withArticle: γεμίζει μόνο ό,τι λείπει — τα δικά σου κείμενα μένουν", () => {
  const a = { slug: "btu", title: "Πόσα BTU θέλει ο χώρος", excerpt: "Περίληψη", cover: "/c.jpg", minutes: 6, category: "Οδηγοί αγοράς" };
  const auto = withArticle({ ...slide({ id: "x" }), kicker: "", title: [], body: "", primary: { label: "", href: "" }, image: { url: "", alt: "" }, postSlug: "btu" }, a);
  assert.equal(auto.kicker, "Οδηγοί αγοράς · 6 λεπτά");
  assert.equal(auto.body, "Περίληψη");
  assert.deepEqual(auto.primary, { label: "Διάβασε το άρθρο", href: "/blog/btu" });
  assert.deepEqual([auto.image.url, auto.image.alt], ["/c.jpg", "Πόσα BTU θέλει ο χώρος"]);
  const mine = withArticle({ ...slide({ id: "y" }), kicker: "Δικό μου", postSlug: "btu" }, a);
  assert.equal(mine.kicker, "Δικό μου");
});

test("validateSlide: το slide άρθρου δεν ζητά τίτλο, φωτογραφία ή κουμπί", () => {
  const s = { ...slide({ id: "a" }), kicker: "", title: [], body: "", primary: { label: "", href: "" }, image: { url: "", alt: "" }, postSlug: "btu" };
  assert.deepEqual(validateSlide(s), []);
  assert.equal(validateSlide({ ...s, from: "2026-12-10", to: "2026-12-01", permanent: false }).length, 1);
});
