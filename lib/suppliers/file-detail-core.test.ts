import { test } from "node:test";
import assert from "node:assert/strict";
import { NO_WEB_CATEGORY, SECTION_TITLE } from "@/lib/catalog/foreign-import/plan-core";
import { autoOf, draftStops, missingCols, needsOf, prodOf, rowFix, stopsOf, type Plan, type Row } from "./file-detail-core";

const row = (rowNo: number, x: Partial<Row> & { name?: string; desc?: string } = {}): Row => ({
  rowNo, fields: { ...(x.name === undefined ? { name: `Είδος ${rowNo}` } : x.name ? { name: x.name } : {}), ...(x.desc ? { descText: x.desc } : {}) }, specs: {}, media: { image: [], banner: [], video: [] },
  brandId: null, categoryId: null, rrp: null, cost: null, ...x,
});
const plan = (rowNo: number, x: Partial<Plan> = {}): Plan => ({ rowNo, title: `Είδος ${rowNo}`, warnings: [], ...x });
const need = (l: ReturnType<typeof needsOf>, k: string) => l.needs.find((n) => n.key === k)!;

test("τι δίνει το αρχείο: με προεπισκόπηση μετρούν τα νέα είδη, χωρίς τους τίτλους ενοτήτων", () => {
  const rows = [row(2, { desc: "<p>Κείμενο</p>", categoryId: "c1", cost: "100", specs: { Χρώμα: "Λευκό" }, media: { image: ["https://x.example.test/a.jpg"], banner: [], video: [] } }), row(3), row(4), row(5, { name: "" })];
  const r = needsOf(rows, [plan(2), plan(3), plan(4, { mtrl: 77 }), plan(5, { problem: SECTION_TITLE })]);
  assert.equal(r.total, 2);
  assert.match(r.scope, /^2 νέα είδη · άλλα 1 υπάρχουν ήδη/);
  assert.deepEqual(r.needs.map((n) => [n.key, n.have, n.must]), [["name", 2, true], ["desc", 1, true], ["category", 1, true], ["price", 1, true], ["specs", 1, true], ["photos", 1, false]]);
});

test("όλα υπάρχουν ήδη στο SoftOne: τίποτα δεν είναι υποχρεωτικό, κατηγορία και όνομα τα έχει το είδος", () => {
  const r = needsOf([row(2, { name: "", cost: "50" }), row(3, { name: "" })], [plan(2, { mtrl: 1 }), plan(3, { mtrl: 2, problem: `Το είδος ${NO_WEB_CATEGORY}` })]);
  assert.equal(r.needs.some((n) => n.must), false);
  assert.equal(need(r, "name").have, 2);
  assert.equal(need(r, "category").have, 1);
  assert.equal(need(r, "price").have, 1);
});

test("μισή δουλειά χωρίς προεπισκόπηση: μετρά ότι το αρχείο λέει κατηγορία, ακόμη κι αν δεν αντιστοιχίστηκε", () => {
  const r = needsOf([row(2, { categoryRaw: "Πλυντήρια" }), row(3)]);
  assert.equal(need(r, "category").have, 1);
  assert.equal(need(r, "category").must, true);
});

test("τι σταματά μια προεπισκόπηση: τίτλοι και επαναλήψεις προτείνονται για αγνόηση, η πρώτη γραμμή κάθε είδους μένει", () => {
  const same = "Το ίδιο είδος (MTRL 9) βρέθηκε σε περισσότερες γραμμές: 4, 7, 9";
  const stops = stopsOf([
    plan(2), plan(3, { problem: SECTION_TITLE }), plan(4, { problem: same }), plan(7, { problem: same }), plan(9, { problem: same }),
    plan(10, { problem: "Ο κωδικός «AB1» υπάρχει σε περισσότερες νέες γραμμές: 10, 11" }), plan(11, { problem: "Ο κωδικός «AB1» υπάρχει σε περισσότερες νέες γραμμές: 10, 11" }),
    plan(12, { problem: `Το είδος ${NO_WEB_CATEGORY} — αντιστοίχισε την κατηγορία` }), plan(13, { problem: "Το MTRL 5 δεν υπάρχει στο SoftOne" }), plan(14, { problem: "Σφάλμα στη γραμμή." }),
  ]);
  assert.deepEqual(stops.map((s) => [s.id, s.rows, s.pre]), [["titles", [3], true], ["dup", [7, 9, 11], true], ["cat", [12], false], ["match", [13], false], ["other", [14], false]]);
  assert.ok(stops.every((s) => s.ignore));
  assert.match(stops[0].title, /^1 γραμμή είναι τίτλος ενότητας/);
  assert.deepEqual(stopsOf([plan(2), plan(3)]), []);
});

test("όσα αγνόησε ήδη μόνο του το σύστημα μετρούν ανά γραμμή που περνά", () => {
  const w = "«Εγγύηση (μήνες)»: «60-120» δεν είναι αριθμός — το πεδίο δεν θα περάσει.";
  assert.deepEqual(autoOf([plan(2, { warnings: [w] }), plan(3, { warnings: [w], problem: "x" }), plan(4)]).map((a) => a.n), [1]);
});

test("μισή δουλειά: άγνωστες στήλες προτείνονται για αγνόηση μόνο όταν τα απαραίτητα έχουν ήδη στήλη", () => {
  const full = { 0: "field:code", 1: "field:name", 2: "field:descText", 3: "category", 4: "cost", 5: "spec", 6: "ignore", 7: "composite" };
  const head = (i: number) => `H${i}`;
  assert.deepEqual(missingCols(full), []);
  const a = draftStops({ cols: full, unsure: [6], decoded: [] }, head);
  assert.deepEqual(a.map((s) => [s.id, s.cols, s.pre]), [["unknown", [6], true], ["packed", [7], false]]);
  assert.deepEqual(a[0].samples, ["«H6»"]);
  const b = draftStops({ cols: { 1: "field:name", 6: "ignore" }, unsure: [6], pathOrder: [] }, head);
  assert.deepEqual(b.map((s) => [s.id, s.pre, s.ignore === null]), [["key", false, true], ["unknown", false, false]]);
  assert.match(b[1].fix!, /Περιγραφή, Κατηγορία, Τιμή, Χαρακτηριστικά/);
  assert.deepEqual(missingCols({ 1: "field:name" }, { categoryId: "c1" }), ["desc", "price", "specs"]);
  // στήλη που έγινε μέρος της διαδρομής κατηγορίας δεν περιμένει πια απάντηση
  assert.deepEqual(draftStops({ cols: full, unsure: [6], pathOrder: [6], decoded: [7] }, head), []);
});

test("προϊόν από τη γραμμή: τιμή από τον κανόνα, αλλιώς αυτή που έχει, αλλιώς η λιανική του αρχείου· ποτέ το κόστος", () => {
  const name = { brand: (id: string) => (id === "b1" ? "Άλφα" : undefined), category: (id: string) => (id === "c1" ? "Πλυντήρια" : undefined) };
  const r = row(2, { desc: "<p>Ήσυχο&nbsp;μοτέρ</p>", brandId: "b1", categoryId: "c1", cost: "100", rrp: "199,90", specs: { Χρώμα: "Λευκό", Κενό: " " } });
  const a = prodOf(r, plan(2, { price: { cost: 100, price: 149, rule: "x", capped: false, margin: 0.3 } }), name);
  assert.deepEqual([a.price, a.priceFrom, a.brand, a.category, a.desc, a.fresh], [149, "από τον κανόνα τιμολόγησης", "Άλφα", "Πλυντήρια", "Ήσυχο μοτέρ", true]);
  assert.deepEqual(a.specs, [["Χρώμα", "Λευκό"]]);
  assert.deepEqual(a.missing, ["Φωτογραφίες"]);
  assert.equal(prodOf(r, plan(2, { mtrl: 5, card: { brand: "", images: [], category: null, current: 120 } }), name).price, 120);
  const c = prodOf(r, undefined, name);
  assert.deepEqual([c.price, c.priceFrom, c.fresh], [199.9, "προτεινόμενη λιανική του αρχείου", null]);
  assert.equal(prodOf(row(3, { cost: "80" }), undefined, name).price, null);
});

test("λύση επί τόπου ανά γραμμή: κατηγορία, «κράτα αυτή» για επαναλήψεις, «αγνόησε το MTRL»· αλλιώς μόνο «άφησέ τη έξω»", () => {
  assert.deepEqual(rowFix(`Το είδος ${NO_WEB_CATEGORY} — αντιστοίχισε την κατηγορία του feed στο βήμα «Κατηγορίες» για να την πάρει.`), { category: true, group: null, noMtrl: false });
  assert.deepEqual(rowFix("Ο κωδικός «INV-N6» υπάρχει σε περισσότερες νέες γραμμές: 8, 9"), { category: false, group: [8, 9], noMtrl: false });
  assert.deepEqual(rowFix("Το ίδιο είδος (MTRL 77) βρέθηκε σε περισσότερες γραμμές: 4, 12, 30"), { category: false, group: [4, 12, 30], noMtrl: false });
  assert.deepEqual(rowFix("Το MTRL 1 δεν υπάρχει στο SoftOne"), { category: false, group: null, noMtrl: true });
  assert.deepEqual(rowFix(SECTION_TITLE), { category: false, group: null, noMtrl: false });
  assert.deepEqual(rowFix("Τα κλειδιά δείχνουν σε διαφορετικά είδη: κωδικός A → 1, EAN 520 → 2"), { category: false, group: null, noMtrl: false });
});
