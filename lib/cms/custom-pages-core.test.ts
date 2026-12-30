import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import type { BrandBlock } from "./brand-store";
import { cleanRegions, fitBlocks, RESERVED, slugProblem, zoneLabel, zonesOf, type Region } from "./custom-pages-core";

const R: Region[] = [{ id: "ra", name: "Κορυφή", layout: "1" }, { id: "rb", name: "Τι είναι", layout: "2-1" }];
const blk = (id: string, zone?: string) => ({ id, type: "text", body: "x", zone }) as BrandBlock;

test("zonesOf / zoneLabel: μία ζώνη ανά στήλη, με όνομα που καταλαβαίνει ο χρήστης", () => {
  assert.deepEqual(zonesOf(R), ["ra-0", "rb-0", "rb-1"]);
  assert.equal(zoneLabel(R, "ra-0"), "Κορυφή");
  assert.equal(zoneLabel(R, "rb-1"), "Τι είναι · στήλη 2");
});

test("fitBlocks: λιγότερες στήλες → τελευταία στήλη της περιοχής· σβησμένη περιοχή → φεύγουν τα components της", () => {
  const one: Region[] = [R[0], { ...R[1], layout: "1" }];
  assert.deepEqual(fitBlocks(one, [blk("a", "rb-1"), blk("b", "ra-0"), blk("c", "rz-0"), blk("d")]).map((b) => `${b.id}:${b.zone}`), ["a:rb-0", "b:ra-0"]);
});

test("cleanRegions: πετά διπλά/άκυρα id και διορθώνει άκυρη διάταξη", () => {
  assert.deepEqual(cleanRegions([{ id: "ra", name: "  Α  ", layout: "9" }, { id: "ra", name: "διπλό", layout: "1" }, { id: "r-b", name: "παύλα", layout: "1" }, null]), [{ id: "ra", name: "Α", layout: "1" }]);
});

test("σταθερά κομμάτια: δεν δέχονται components, μένουν μία φορά, δεν σβήνονται", () => {
  const F = { hero: "Hero", catalog: "Κατάλογος" };
  const rs = cleanRegions([{ id: "ra", name: "Α", layout: "1" }, { id: "zz", name: "ό,τι να 'ναι", layout: "1-1", fixed: "hero" }, { id: "hero", name: "κλέβει το όνομα", layout: "1" }, { id: "x1", name: "x", layout: "1", fixed: "hero" }, { id: "x2", name: "x", layout: "1", fixed: "άγνωστο" }], F);
  assert.deepEqual(rs, [{ id: "ra", name: "Α", layout: "1" }, { id: "hero", name: "Hero", layout: "1", fixed: "hero" }, { id: "catalog", name: "Κατάλογος", layout: "1", fixed: "catalog" }]);
  assert.deepEqual(zonesOf(rs), ["ra-0"]);
  assert.deepEqual(fitBlocks(rs, [blk("a", "hero-0"), blk("b", "ra-0")]).map((b) => b.id), ["b"]);
  // σελίδα χωρίς σταθερά κομμάτια: το πεδίο αγνοείται
  assert.deepEqual(cleanRegions([{ id: "ra", name: "Α", layout: "1", fixed: "hero" }]), []);
});

test("slugProblem: μορφή και διευθύνσεις που υπάρχουν ήδη", () => {
  assert.equal(slugProblem("starlink"), null);
  assert.equal(slugProblem("starlink-2027"), null);
  for (const bad of ["a", "Starlink", "star link", "-x", "x-", "σταρλινκ", "epikoinonia", "admin", "k"]) assert.ok(slugProblem(bad), bad);
});

test("RESERVED καλύπτει κάθε φάκελο της ρίζας του site (app, app/(shop), public)", () => {
  const dirs = (p: string) => readdirSync(p, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).filter((n) => !/^[([_.]/.test(n));
  const missing = [...dirs("app"), ...dirs("app/(shop)"), ...dirs("public")].filter((n) => !RESERVED.has(n));
  assert.deepEqual(missing, []);
});

test("starterPage: κάθε component της έτοιμης δομής πέφτει σε στήλη που υπάρχει", async () => {
  const { starterPage } = await import("./custom-pages-starter");
  const p = starterPage("landing", "Starlink");
  assert.equal(fitBlocks(cleanRegions(p.regions), p.blocks).length, p.blocks.length);
  assert.deepEqual(p.blocks.map((b) => b.type), ["banner", "text", "banner", "products-auto", "faq", "contact"]);
  assert.equal(starterPage("empty", "Χ").regions.length, 1);
});

test("zoneHead: ο τίτλος μιας στήλης λέει ποια είναι και, αν διαφέρουν, αν είναι η μεγάλη ή η μικρή", async () => {
  const { zoneHead } = await import("./custom-pages-core");
  assert.equal(zoneHead(R, "ra-0"), "Components");
  assert.equal(zoneHead(R, "rb-0"), "Στήλη 1 από 2 · μεγάλη");
  assert.equal(zoneHead(R, "rb-1"), "Στήλη 2 από 2 · μικρή");
  assert.equal(zoneHead([{ id: "rc", name: "Χ", layout: "1-1-1" }], "rc-2"), "Στήλη 3 από 3");
});

test("cleanRegions: κρατά μόνο έγκυρες επιλογές εμφάνισης που διαφέρουν από το συνηθισμένο", async () => {
  const { cleanRegions } = await import("./custom-pages-core");
  const [r] = cleanRegions([{ id: "ra", name: "Α", layout: "1-1-1-1", valign: "center", gap: "m", pad: "huge", bg: "blue", mobile: "reverse", evil: "x" }]);
  assert.deepEqual(r, { id: "ra", name: "Α", layout: "1-1-1-1", valign: "center", bg: "blue", mobile: "reverse" });
});

test("findText / setText: το κείμενο του καμβά βρίσκει το πεδίο του και γράφεται πίσω", async () => {
  const { findText, setText } = await import("./custom-pages-core");
  const b = { id: "b1", type: "text", zone: "ra-0", title: "Δορυφορικό internet", body: "Πρώτη παράγραφος.\n\nΔεύτερη\nμε αλλαγή γραμμής.", items: [{ q: "Πόσο κάνει;", a: "Ρώτα μας." }], href: "Ρώτα μας." };
  assert.deepEqual(findText(b, "  Δορυφορικό   internet "), { path: ["title"] });
  assert.deepEqual(findText(b, "Δεύτερη με αλλαγή γραμμής."), { path: ["body"], part: 1 });
  assert.deepEqual(findText(b, "Ρώτα μας."), { path: ["items", 0, "a"] }); // όχι το href
  assert.equal(findText(b, "text"), null); // το είδος δεν είναι κείμενο της σελίδας
  assert.equal(findText(b, "Δεν υπάρχει"), null);
  assert.equal(setText(b, { path: ["title"] }, "Starlink\nπαντού").title, "Starlink παντού");
  assert.equal(setText(b, { path: ["body"], part: 0 }, "Νέα πρώτη. ").body, "Νέα πρώτη.\n\nΔεύτερη\nμε αλλαγή γραμμής.");
  assert.equal(setText(b, { path: ["items", 0, "q"] }, "Τι είναι;").items[0].q, "Τι είναι;");
  assert.equal(b.items[0].q, "Πόσο κάνει;"); // το αρχικό δεν αλλάζει
});
