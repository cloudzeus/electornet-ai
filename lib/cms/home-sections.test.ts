import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultHomeDoc, HOME_SECTIONS, homeServiceSlugs, resolveFacts, orderedVisible, normalizeHomeDoc, patchSectionProps, sectionActive, sectionWidget, hideClass } from "./home-sections";

test("προεπιλογή = η σημερινή αρχική, με τη σειρά του σχεδίου", () => {
  const d = defaultHomeDoc();
  assert.deepEqual(d.sections.map((s) => s.id), HOME_SECTIONS.map((s) => s.id));
  assert.equal(d.blocks.length, 0);
});

test("καθαρό έγγραφο: διπλές/άγνωστες ενότητες φεύγουν, όσες λείπουν μπαίνουν στο τέλος, components σε υπαρκτή ζώνη", () => {
  const d = normalizeHomeDoc({ sections: [{ id: "news" }, { id: "hero" }, { id: "news" }, { id: "x" }], blocks: [{ id: "b1", type: "banner", zone: "after:news" }, { id: "b2", type: "text", zone: "after:nope" }, null] });
  assert.deepEqual(d.sections.slice(0, 2).map((s) => s.id), ["news", "hero"]);
  assert.equal(d.sections.length, HOME_SECTIONS.length);
  assert.deepEqual(d.blocks.map((b) => b.zone), ["after:news", "top"]);
});

test("ορατότητα: απόκρυψη, ημερομηνίες, κοινό· widget με τις αλλαγές του διαχειριστή", () => {
  const now = new Date("2026-10-10T12:00:00Z");
  assert.equal(sectionActive({ id: "ticker", enabled: false }, now, "guest"), false);
  assert.equal(sectionActive({ id: "ticker", schedule: { from: "2026-11-01T00:00:00Z" } }, now, "guest"), false);
  assert.equal(sectionActive({ id: "ticker", schedule: { to: "2026-10-01T00:00:00Z" } }, now, "guest"), false);
  assert.equal(sectionActive({ id: "ticker", audience: "customer" }, now, "guest"), false);
  assert.equal(sectionActive({ id: "ticker", audience: "customer" }, now, "customer"), true);
  const t = sectionWidget({ id: "ticker", props: { items: [" Α ", "", "Β"] } })!;
  assert.deepEqual(t.props.items, ["Α", "Β"]);
  assert.deepEqual(sectionWidget({ id: "ticker", props: { items: [{ text: "Α" }, { text: "Β", off: true }, "Γ"] } })!.props.items, ["Α", "Γ"]);
  assert.equal(sectionWidget({ id: "hero", props: { intervalMs: 8 } })!.props.intervalMs, 8000);
  assert.equal(sectionWidget({ id: "deals", props: { limit: 8, source: "promotion" } })!.props.limit, 8);
  assert.equal(sectionWidget({ id: "deals" })!.props.source, "auto");
  assert.equal(sectionWidget({ id: "ad-strip" }), null);
  assert.equal(hideClass(["mobile", "desktop"]), "max-md:hidden lg:hidden");
});

test("υπηρεσίες αρχικής: προεπιλογή οι πρώτες 6, αλλιώς σειρά και ορατότητα της επιλογής", () => {
  const cat = ["a", "b", "c", "d", "e", "f", "g"];
  assert.deepEqual(homeServiceSlugs(undefined, cat), ["a", "b", "c", "d", "e", "f"]);
  assert.deepEqual(homeServiceSlugs({ items: [{ slug: "g" }, { slug: "a", hidden: true }, { slug: "x" }, { slug: "c" }] }, cat), ["g", "c"]);
});

test("καμπάνιες: οι κρυφές δεν φαίνονται στο site", () => {
  const w = sectionWidget({ id: "campaigns", props: { campaigns: [{ id: "a" }, { id: "b", hidden: true }, { id: "c" }] } })!;
  assert.deepEqual((w.props.campaigns as { id: string }[]).map((c) => c.id), ["a", "c"]);
});

test("οδηγοί: σειρά και ορατότητα, προεπιλογές", () => {
  assert.deepEqual(orderedVisible(undefined, ["a", "b", "c"], ["c", "a", "z"]), ["c", "a"]);
  assert.deepEqual(orderedVisible([{ key: "b" }, { key: "a", hidden: true }, { key: "q" }, { key: "c" }], ["a", "b", "c"], []), ["b", "c"]);
});

test("αριθμοί υπηρεσιών: μετρούν μόνοι τους, χωρίς κείμενο δεν φαίνονται, έως 4", () => {
  const c = { services: 12, home: 6 };
  assert.deepEqual(resolveFacts(undefined, c).map((f) => f.value), [14, 12, 2, 24]);
  assert.deepEqual(resolveFacts([{ value: 9, suffix: "", label: "x", count: "home" }, { value: 5, suffix: "", label: " " }, { value: -3, suffix: "+", label: "y" }], c).map((f) => [f.value, f.suffix]), [[6, ""], [0, "+"]]);
  assert.equal(resolveFacts(Array.from({ length: 6 }, () => ({ value: 1, suffix: "", label: "z" })), c).length, 4);
  assert.deepEqual(resolveFacts([], c), []);
});

test("διαφημιστική λωρίδα: το παλιό «Φόντο της ζώνης» περνά στην «Εμφάνιση», χωρίς να πατά χρώμα που ορίστηκε εκεί", () => {
  const strip = (raw: object) => normalizeHomeDoc({ sections: [{ id: "ad-strip", ...raw }] }).sections[0];
  assert.deepEqual(strip({ props: { bg: "#000000" } }), { id: "ad-strip", look: { bg: "#000000" } });
  assert.deepEqual(strip({ props: { bg: "#000000" }, look: { bg: "#122a58", mt: 16 } }), { id: "ad-strip", look: { bg: "#122a58", mt: 16 } });
  assert.deepEqual(strip({ look: { titleColor: "#ffffff" } }), { id: "ad-strip", look: { titleColor: "#ffffff" } });
});

test("αλλαγή props μίας ενότητας: οι άλλες ενότητες και τα υπόλοιπα props της μένουν ίδια", () => {
  const doc = normalizeHomeDoc({ sections: [{ id: "ticker", props: { bg: "#000000", items: ["α"] } }, { id: "hero", props: { theme: "night" } }] });
  const out = patchSectionProps(doc, "ticker", { items: [{ text: "β" }] });
  assert.deepEqual(out.sections.find((s) => s.id === "ticker")!.props, { bg: "#000000", items: [{ text: "β" }] });
  assert.deepEqual(out.sections.filter((s) => s.id !== "ticker"), doc.sections.filter((s) => s.id !== "ticker"));
  assert.deepEqual(doc.sections.find((s) => s.id === "ticker")!.props, { bg: "#000000", items: ["α"] }); // το αρχικό δεν αλλάζει
});
