import { test } from "node:test";
import assert from "node:assert/strict";
import { foreignRowPreview, WAITING_NOTE, OBSOLETE_NEW, skipNewNote, PRICE_OFF_NOTE, type ForeignPlanRow, rowStatus, newDuplicates, rekeySpecs, ruleLabel, planPrice, mostCommon, matchChanged, sameItemRows, chunks, sectionTitle, namesDiffer, openDuplicates, priceApplies, guessCategory, mergeRowFlags } from "./plan-core";
import type { ForeignRow } from "./core";
import { NEW_HIDDEN_NOTE } from "../supplier-import-preview";
import { NO_CREATE_NOTE } from "../supplier-import-core";
import { WEB_FLAG_OFF } from "@/lib/softone/web-price-core";

const row = (rowNo: number, f: ForeignRow["fields"] = {}): ForeignRow => ({ rowNo, fields: f, specs: {}, media: { image: [], banner: [], video: [] }, brandId: null, categoryId: null, unitId: null, markId: null, cost: null, rrp: null });

test("rowStatus: problem > new > waiting > update > unchanged", () => {
  const base = { problem: false, mtrl: 5 as number | null, changes: 0, price: false, photos: 0, writeOn: true };
  assert.equal(rowStatus({ ...base, problem: true, mtrl: null }), "problem");
  assert.equal(rowStatus({ ...base, problem: true, changes: 3 }), "problem");
  assert.equal(rowStatus({ ...base, mtrl: null, changes: 2, writeOn: false }), "new");
  assert.equal(rowStatus({ ...base, changes: 1, writeOn: false }), "waiting");
  assert.equal(rowStatus({ ...base, price: true, writeOn: false }), "waiting");
  assert.equal(rowStatus({ ...base, changes: 1, photos: 2, writeOn: false }), "waiting");
  assert.equal(rowStatus({ ...base, changes: 1 }), "update");
  assert.equal(rowStatus({ ...base, price: true }), "update");
  assert.equal(rowStatus({ ...base, photos: 1 }), "update");
  assert.equal(rowStatus({ ...base, photos: 1, writeOn: false }), "update"); // φωτογραφίες μόνες τρέχουν και με το SoftOne σε αναμονή
  assert.equal(rowStatus(base), "unchanged");
  assert.equal(rowStatus({ ...base, writeOn: false }), "unchanged");
});

test("newDuplicates: ίδιο EAN ή ίδιος κωδικός/κωδικός κατασκευαστή σε 2+ νέες γραμμές → πρόβλημα σε όλες", () => {
  const rows = [
    row(2, { barcode: "5901234123457" }),
    row(3, { barcode: "5.901234123457E+12" }), // ίδιο EAN σε επιστημονική μορφή
    row(4, { code: "ABC-1" }),
    row(5, { factoryCode: " abc-1 " }),
    row(6, { code: "X", factoryCode: "X" }), // ίδιος κωδικός στην ίδια γραμμή δεν είναι διπλό
    row(7, { barcode: "5901234123457" }), // υπάρχον είδος — δεν μετρά
    row(8, { code: "solo" }),
  ];
  const mtrl = new Map<number, number | null>([[2, null], [3, null], [4, null], [5, null], [6, null], [7, 99], [8, null]]);
  const d = newDuplicates(rows, mtrl);
  assert.deepEqual([...d.keys()].sort(), [2, 3, 4, 5]);
  assert.match(d.get(2)!, /EAN 5901234123457.*2, 3/);
  assert.match(d.get(5)!, /κωδικός.*abc-1.*4, 5/i);
  assert.equal(d.has(6), false);
  assert.equal(d.has(7), false);
});

test("rekeySpecs: ετικέτες χρήστη → ονόματα της ομάδας (χωρίς πεζά/τόνους/ς/«*»)· άγνωστες αγνοούνται με προειδοποίηση", () => {
  const r = rekeySpecs({ "ΧΡΩΜΑ": "Λευκό", "Ενεργειακή κλάση": "A", "Θόρυβος ": "40", "Άγνωστο": "x", "Κενό": "  " }, ["Χρώμα", "Ενεργειακή Κλάση*", "Θόρυβος"]);
  assert.deepEqual(r.specs, { "Χρώμα": "Λευκό", "Ενεργειακή Κλάση*": "A", "Θόρυβος": "40" });
  assert.deepEqual(r.warnings, ["Το χαρακτηριστικό «Άγνωστο» δεν υπάρχει στην ομάδα — αγνοείται."]);
  // χωρίς ομάδα: τίποτα δεν αλλάζει (η ομάδα θα οριστεί στην έγκριση)
  assert.deepEqual(rekeySpecs({ a: "1", b: " " }, null), { specs: { a: "1" }, warnings: [] });
});

test("ruleLabel: σύντομη περιγραφή κανόνα", () => {
  assert.equal(ruleLabel({ percent: 30, brandId: null, categoryId: null }, {}), "Γενικός 30%");
  assert.equal(ruleLabel({ percent: 25, brandId: "b", categoryId: null }, { brand: "LG" }), "Μάρκα LG 25%");
  assert.equal(ruleLabel({ percent: 27.5, brandId: null, categoryId: "c" }, { category: "Ψυγεία" }), "Κατηγορία Ψυγεία 27,5%");
  assert.equal(ruleLabel({ percent: 20, brandId: "b", categoryId: "c" }, { brand: "LG", category: "Ψυγεία" }), "LG · Ψυγεία 20%");
  assert.equal(ruleLabel({ percent: 20, brandId: "b", categoryId: null }, {}), "Μάρκα — 20%");
});

test("planPrice: κόστος × markup με ΦΠΑ, πλαφόν ΤΛΤ, προειδοποιήσεις", () => {
  const rule = { percent: 30, rounding: "none" as const };
  assert.deepEqual(planPrice({ cost: "100,00", rrp: null, rule, label: "Γενικός 30%", vat: 24 }), { price: { cost: 100, price: 161.2, rule: "Γενικός 30%", capped: false, margin: 30 } });
  const capped = planPrice({ cost: "100", rrp: "150", rule, label: "Γενικός 30%", vat: 24 });
  assert.equal(capped.price?.price, 150);
  assert.equal(capped.price?.capped, true);
  assert.deepEqual(planPrice({ cost: "100", rrp: null, rule: null, label: "", vat: 24 }), { warning: "Δεν υπάρχει κανόνας τιμολόγησης." });
  assert.deepEqual(planPrice({ cost: null, rrp: null, rule, label: "x", vat: 24 }), {});
  assert.deepEqual(planPrice({ cost: "κατόπιν", rrp: null, rule, label: "x", vat: 24 }), { warning: "Το κόστος «κατόπιν» δεν είναι ποσό." });
});

test("mostCommon: η συχνότερη τιμή (χωρίς null)· ισοπαλία → η πρώτη που εμφανίστηκε", () => {
  assert.equal(mostCommon([3, null, 5, 5, 3, 5]), 5);
  assert.equal(mostCommon([7, 3, 3, 7]), 7);
  assert.equal(mostCommon([null, null]), null);
  assert.equal(mostCommon([]), null);
});

test("matchChanged: άλλο MTRL ή αλλαγή νέο↔υπάρχον από τον έλεγχο → true", () => {
  assert.equal(matchChanged({ mtrl: 5 }, { mtrl: 5 }), false);
  assert.equal(matchChanged({}, {}), false); // νέο και νέο
  assert.equal(matchChanged({ mtrl: 5 }, { mtrl: 6 }), true);
  assert.equal(matchChanged({}, { mtrl: 6 }), true); // ήταν νέο, τώρα βρέθηκε είδος
  assert.equal(matchChanged({ mtrl: 5 }, {}), true); // ήταν υπάρχον, τώρα νέο
  assert.equal(matchChanged(undefined, {}), true); // η γραμμή δεν υπήρχε στο σχέδιο
});

test("sameItemRows: ίδιο MTRL σε 2+ γραμμές (από όλο το αρχείο) → μήνυμα σε κάθε μία", () => {
  const d = sameItemRows(new Map<number, number | null>([[2, 7], [3, null], [9, 7], [4, 8]]));
  assert.deepEqual([...d.keys()].sort(), [2, 9]);
  assert.equal(d.get(2), "Το ίδιο είδος (MTRL 7) βρέθηκε σε περισσότερες γραμμές: 2, 9");
});

test("chunks: χωρίζει σε κομμάτια το πολύ n", () => {
  assert.deepEqual(chunks([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunks([], 3), []);
});

test("sectionTitle: νέα γραμμή χωρίς έγκυρο κόστος που είναι μόνο τίτλος → true", () => {
  const r = (f: ForeignRow["fields"], extra: Partial<ForeignRow> = {}): ForeignRow => ({ ...row(1, f), ...extra });
  // χωρίς κωδικό/EAN/κωδικό κατασκευαστή και χωρίς κόστος
  assert.equal(sectionTitle(r({ name: "IP VIDEO DOOR PHONES" })), true);
  assert.equal(sectionTitle(r({})), true);
  // ο τίτλος στη στήλη «Part Number» (κωδικός κατασκευαστή), τίποτε άλλο — όπως στο Allwan
  assert.equal(sectionTitle(r({ factoryCode: "IP VIDEO DOOR PHONES" })), true);
  // συγχωνευμένο κελί: ίδιο κείμενο σε όλες τις στήλες, και στο «κόστος» (δεν είναι ποσό)
  assert.equal(sectionTitle(r({ factoryCode: "Colour Screen Phones", descText: "Colour Screen Phones" }, { cost: "Colour Screen Phones" })), true);
});

test("sectionTitle: πραγματικά είδη → false", () => {
  const r = (f: ForeignRow["fields"], extra: Partial<ForeignRow> = {}): ForeignRow => ({ ...row(1, f), ...extra });
  assert.equal(sectionTitle(r({ factoryCode: "D140", descText: "Entry level phone" })), false); // κωδικός + περιγραφή, χωρίς κόστος
  assert.equal(sectionTitle(r({ name: "Τηλέφωνο" }, { cost: "45,00" })), false); // χωρίς κωδικό αλλά με κόστος
  assert.equal(sectionTitle(r({ factoryCode: "D140" }, { cost: "45" })), false);
  assert.equal(sectionTitle(r({ barcode: "5201234567890", name: "X" })), false);
  assert.equal(sectionTitle(r({ mtrl: "123" })), false); // ρητό MTRL = υπάρχον είδος, όχι τίτλος
});

// ---------- Διορθώσεις τελικής αναθεώρησης ----------

test("I-1 newDuplicates: ίδιο EAN με/χωρίς αριστερό μηδενικό σε 2 νέες γραμμές → διπλό", () => {
  const d = newDuplicates([row(2, { barcode: "012345678905" }), row(3, { barcode: "0012345678905" })], new Map([[2, null], [3, null]]));
  assert.equal(d.size, 2);
});

test("I-7 namesDiffer: κοινή λέξη ≥3 χαρακτήρων = μοιάζουν· καμία = διαφέρουν· κενό = δεν κρίνεται", () => {
  assert.equal(namesDiffer("Ψυγείο LG GBB72PZ", "Refrigerator LG GBB72PZ Inox"), false);
  assert.equal(namesDiffer("Πλυντήριο Ρούχων Bosch WAN28", "ΠΛΥΝΤΗΡΙΟ ΠΙΑΤΩΝ"), false); // τόνοι/πεζά
  assert.equal(namesDiffer("Ψυγείο LG GBB72", "Τηλεόραση Samsung QE55"), true);
  assert.equal(namesDiffer("LG", "TV"), false); // καμία λέξη ≥3 → δεν κρίνεται
  assert.equal(namesDiffer("Ψυγείο", ""), false);
});

test("I-8 openDuplicates: κωδικός (πεζά/κεφαλαία) ή EAN (GTIN-14) που είναι ήδη ανοιχτό στα «Νέα είδη» άλλης εισαγωγής", () => {
  const open = [
    { jobId: "j1", rowNo: 5, code: "ABC-1", fields: { barcode: "0012345678905" } },
    { jobId: "j2", rowNo: 9, code: "XYZ", fields: {} },
  ];
  const d = openDuplicates("j2", [
    { rowNo: 2, code: "abc-1", barcode: undefined },
    { rowNo: 3, code: "NEW", barcode: "012345678905" },
    { rowNo: 4, code: "NEW2", barcode: "5901234123457" },
    { rowNo: 9, code: "XYZ", barcode: undefined }, // ίδια εισαγωγή και γραμμή = η ίδια (ξανά-εκτέλεση) → όχι
  ], open);
  assert.deepEqual([...d.keys()], [2, 3]);
  assert.match(d.get(2)!, /ήδη στη λίστα «Νέα είδη»/);
});

test("priceApplies: η τιμή μπαίνει όπου λείπει και διορθώνεται μόνο προς τα πάνω· «Αντικατάσταση» και προς τα κάτω", () => {
  assert.equal(priceApplies("blank", null, 299), true);
  assert.equal(priceApplies("blank", 0, 299), true);
  assert.equal(priceApplies("blank", 279, 299), true);   // ακρίβυνε → διορθώνεται
  assert.equal(priceApplies("blank", 299, 299), false);  // ίδια → καμία αλλαγή
  assert.equal(priceApplies("blank", 319, 299), false);  // η εισαγωγή δεν ρίχνει τιμή μόνη της
  assert.equal(priceApplies("overwrite", 319, 299), true);
  assert.equal(priceApplies("overwrite", 299, 299), false);
  assert.equal(priceApplies("off", null, 299), false);
  assert.equal(priceApplies("blank", 100, 0), false);
});

test("guessCategory: προτείνει την κατηγορία που μοιάζει με το όνομα του προϊόντος, αλλιώς τίποτα", () => {
  const options = [{ id: "ac", path: "Κλιματισμός › Κλιματιστικά Τοίχου" }, { id: "fr", path: "Λευκές Συσκευές › Ψυγεία" }, { id: "dh", path: "Κλιματισμός › Αφυγραντήρες" }];
  assert.equal(guessCategory(["Inventor Emperor EMPVI-09WFI Κλιματιστικό 9.000 BTU/h"], options, "Κλιματισμός"), "ac");
  assert.equal(guessCategory(["Inventor PSD18155IN Ψυγειοκαταψύκτης Inox"], options), "fr");
  assert.equal(guessCategory(["Καλώδιο HDMI 2m"], options), null);
});
test("rowStatus: νέα γραμμή καταργημένη από τον προμηθευτή → unchanged (ακόμη και με πρόβλημα)· υπάρχουσα κανονικά", () => {
  const base = { problem: false, changes: 2, price: true, photos: 0, writeOn: true };
  assert.equal(rowStatus({ ...base, mtrl: null, obsolete: true }), "unchanged");
  assert.equal(rowStatus({ ...base, mtrl: null, obsolete: true, problem: true }), "problem"); // το πρόβλημα αντιστοίχισης μένει ορατό
  assert.equal(rowStatus({ ...base, mtrl: 5, obsolete: true }), "update");
  assert.equal(rowStatus({ ...base, mtrl: null }), "new");
});

import { wantedWebExcluded } from "./plan-core";
test("wantedWebExcluded: keep/ήδη ίδιο/άγνωστο → null, αλλιώς η νέα τιμή, το override υπερισχύει", () => {
  assert.equal(wantedWebExcluded(true, "keep"), null);
  assert.equal(wantedWebExcluded(true, "hide"), null);
  assert.equal(wantedWebExcluded(false, "hide"), true);
  assert.equal(wantedWebExcluded(true, "show"), false);
  assert.equal(wantedWebExcluded(false, "show"), null);
  assert.equal(wantedWebExcluded(false, "keep", "hide"), true);
  assert.equal(wantedWebExcluded(false, "hide", "keep"), null);
  assert.equal(wantedWebExcluded(null, "keep"), null);
  assert.equal(wantedWebExcluded(null, "hide"), null);
});

const ON = { priceOn: true, flagOn: true };

test("foreignRowPreview: υπάρχον — αλλαγές, τιμή, Εξαίρεση Web, φωτογραφίες, μόνο eshop, αναμονή", () => {
  const FIELD_LABELS = new Set(["Όνομα", "Σύντομη περιγραφή"]);
  const r: ForeignPlanRow = {
    rowNo: 7, title: "Δοκιμαστική τηλεόραση 55", status: "waiting", mtrl: 900002, code: "TV-55", fileName: "TEST TV 55 INCH", matchedBy: "code",
    changes: [{ label: "Σύντομη περιγραφή", from: "—", to: "Τηλεόραση 55″" }, { label: "Όνομα (αντικατάσταση)", from: "Παλιό", to: "Νέο" }, { label: "Διαγώνιος", from: "—", to: "55″", source: "eprel" }],
    shop: [{ label: "Διαθεσιμότητα προμηθευτή", from: "—", to: "Διαθέσιμο" }],
    media: 3, price: { cost: 300, price: 449, rule: "Γενικός 30%", capped: false, margin: 0.3, was: 429 },
    webFlag: { from: true, to: false }, warnings: ["Τιμή αμφίσημη"], notes: ["EPREL: βρέθηκε (μοντέλο X)"],
  };
  const p = foreignRowPreview(r, FIELD_LABELS, ON);
  assert.equal(p.key, "7"); assert.equal(p.status, "update");
  assert.deepEqual(p.ref, { label: "MTRL 900002" });
  assert.equal(p.matchedBy, "κωδικό"); assert.equal(p.subtitle, "Στο αρχείο: TEST TV 55 INCH");
  assert.deepEqual(p.groups.map((g) => g.title), ["Πεδία eshop", "Τιμή web", "Χαρακτηριστικά", "Εξαίρεση Web", "Φωτογραφίες", "Μόνο στο eshop"]);
  const [fields, price, specs, flag, photos, shop] = p.groups;
  assert.deepEqual(fields.diffs.map((d) => [d.label, d.reason, d.note]), [["Σύντομη περιγραφή", "blank", undefined], ["Όνομα", "changed", "αντικατάσταση"]]);
  // αναμονή: ό,τι γράφεται στο SoftOne είναι σε αναμονή
  assert.equal(fields.state, "pending"); assert.equal(photos.state, undefined);
  assert.deepEqual([price.diffs[0].before, price.diffs[0].after, price.diffs[0].reason, price.diffs[0].note], ["429 €", "449 €", "changed", "Γενικός 30% · κόστος 300 €"]);
  assert.deepEqual([specs.diffs[0].source], ["EPREL"]);
  assert.deepEqual([flag.diffs[0].before, flag.diffs[0].after, flag.diffs[0].targets], ["Ναι", "Όχι", ["SoftOne"]]);
  assert.deepEqual([photos.diffs[0].after, photos.diffs[0].targets], ["3 νέα", ["eshop"]]);
  assert.deepEqual(shop.diffs.map((d) => [d.label, d.targets]), [["Διαθεσιμότητα προμηθευτή", ["eshop"]]]);
  assert.equal(p.warnings[0], WAITING_NOTE); assert.ok(p.warnings.includes("Τιμή αμφίσημη"));
  assert.deepEqual(p.notes, ["EPREL: βρέθηκε (μοντέλο X)"]);
});

test("foreignRowPreview: νέο με κατηγορία από μνήμη και πρόβλημα / καταργημένο", () => {
  const n: ForeignPlanRow = { rowNo: 3, title: "Νέο", status: "new", code: "N-1", categoryHow: "memory", card: { brand: "Δοκιμή", images: [], category: "Ψυγεία" }, changes: [{ label: "Όνομα", from: "—", to: "Νέο" }], media: 0, price: { cost: 100, price: 159, rule: "Γενικός 30%", capped: true, margin: 0.3 }, warnings: [] };
  const p = foreignRowPreview(n, new Set(["Όνομα"]), ON);
  assert.equal(p.status, "create"); assert.deepEqual(p.category, { label: "Ψυγεία", source: "μνήμη" });
  assert.deepEqual(p.groups.flatMap((g) => g.diffs.map((d) => [d.label, d.reason])), [["Όνομα", "new"], ["Τιμή web", "new"]]);
  assert.match(p.groups[1].diffs[0].note!, /ΤΛΤ/);
  assert.ok(p.notes.includes(NEW_HIDDEN_NOTE));
  const bad = foreignRowPreview({ rowNo: 4, title: "Χ", status: "problem", problem: "Διπλό EAN", changes: [], media: 0, warnings: [] }, new Set(), ON);
  assert.equal(bad.status, "problem"); assert.deepEqual(bad.errors, ["Διπλό EAN"]);
  const obs = foreignRowPreview({ rowNo: 5, title: "Παλιό", status: "unchanged", changes: [], media: 0, warnings: [], notes: [OBSOLETE_NEW] }, new Set(), ON);
  assert.equal(obs.status, "unchanged"); assert.deepEqual(obs.notes, [OBSOLETE_NEW]);
});

test("foreignRowPreview: κλειστοί διακόπτες → Τιμή web / Εξαίρεση Web σε αναμονή με την εξήγηση", () => {
  const r: ForeignPlanRow = { rowNo: 9, title: "Χ", status: "update", mtrl: 900003, changes: [], media: 0, warnings: [], price: { cost: 10, price: 15, rule: "Γενικός 30%", capped: false, margin: 0.3 }, webFlag: { from: false, to: true } };
  const off = foreignRowPreview(r, new Set(), { priceOn: false, flagOn: false });
  const [price, flag] = off.groups;
  assert.deepEqual([price.title, price.state, price.stateNote], ["Τιμή web", "pending", PRICE_OFF_NOTE]);
  assert.deepEqual([flag.title, flag.state, flag.stateNote], ["Εξαίρεση Web", "pending", WEB_FLAG_OFF]);
  const on = foreignRowPreview(r, new Set(), ON);
  assert.deepEqual(on.groups.map((g) => g.state), [undefined, undefined]);
});

test("foreignRowPreview: κατηγορία από AI που εφαρμόστηκε ≠ «πρόταση»", () => {
  const p = foreignRowPreview({ rowNo: 2, title: "Ν", status: "new", categoryHow: "ai", card: { brand: "", images: [], category: "Ψυγεία" }, changes: [], media: 0, warnings: [] }, new Set(), ON);
  assert.deepEqual(p.category, { label: "Ψυγεία", source: "AI (το διάλεξες)" });
});

test("skipNewNote: νέα γραμμή που δεν γίνεται είδος — καταργημένη ή «Μόνο συμπλήρωση»", () => {
  assert.equal(skipNewNote(undefined, false), null);
  assert.equal(skipNewNote("obsolete", false), OBSOLETE_NEW);
  assert.equal(skipNewNote(undefined, true), NO_CREATE_NOTE);
  assert.equal(skipNewNote("obsolete", true), OBSOLETE_NEW);
});

import { NEW_INACTIVE_NOTE } from "../supplier-import-preview";
test("foreignRowPreview: αβέβαιη κατηγορία = σε αναμονή επιλογής με υποψήφιες· κλειστή Εξαίρεση Web → «ανενεργό»", () => {
  const r: ForeignPlanRow = { rowNo: 6, title: "Ν", status: "new", card: { brand: "", images: [], category: null }, changes: [], media: 0, warnings: [],
    categoryHint: { categoryId: "wm", how: "keywords", why: "λέξεις", candidates: [{ categoryId: "wm", path: "Οικιακές › Πλυντήρια", kinds: ["sibling", "keywords"] }, { categoryId: "dr", path: "Οικιακές › Στεγνωτήρια", kinds: ["specs"] }] } };
  const p = foreignRowPreview(r, new Set(), { priceOn: false, flagOn: false });
  assert.equal(p.category?.pending, true);
  assert.deepEqual(p.category?.candidates, [{ id: "wm", label: "Οικιακές › Πλυντήρια", evidence: ["παρόμοιο είδος", "λέξεις του ονόματος"] }, { id: "dr", label: "Οικιακές › Στεγνωτήρια", evidence: ["τα χαρακτηριστικά του"] }]);
  assert.ok(p.notes.includes(NEW_INACTIVE_NOTE) && !p.notes.includes(NEW_HIDDEN_NOTE));
  assert.ok(foreignRowPreview(r, new Set(), ON).notes.includes(NEW_HIDDEN_NOTE));
});

test("mergeRowFlags: «Καμία αλλαγή» ανά γραμμή μένει ρητή παράκαμψη και υπερισχύει του αρχείου", () => {
  const cur = { file: "hide" as const, rows: { 3: "show" as const } };
  const m = mergeRowFlags(cur, { 3: "keep", 5: "keep", 7: "hide" });
  // αρχείο «Κρύψ' τα» + γραμμή «Καμία αλλαγή» → δεν αλλάζει τίποτα
  assert.equal(wantedWebExcluded(false, m.file, m.rows![5]), null);
  assert.equal(wantedWebExcluded(false, m.file, m.rows![9]), true);
  assert.deepEqual(m, { file: "hide", rows: { 3: "keep", 5: "keep", 7: "hide" } }); // τελευταίο: το deepEqual στενεύει τον τύπο του m
  assert.deepEqual(mergeRowFlags(undefined, { 2: "show" }), { file: "keep", rows: { 2: "show" } });
});

test("foreignRowPreview: υπάρχον που μόνο συμπληρώνει κενά → «Συμπλήρωση», όχι «Αλλαγή»", () => {
  const base: ForeignPlanRow = { rowNo: 8, title: "Χ", status: "update", mtrl: 900004, changes: [{ label: "Σύντομη περιγραφή", from: "—", to: "Κάτι" }], media: 2, warnings: [] };
  assert.equal(foreignRowPreview(base, new Set(["Σύντομη περιγραφή"]), ON).status, "fill");
  assert.equal(foreignRowPreview({ ...base, status: "waiting" }, new Set(["Σύντομη περιγραφή"]), ON).status, "fill");
  assert.equal(foreignRowPreview({ ...base, changes: [{ label: "Όνομα", from: "Παλιό", to: "Νέο" }] }, new Set(["Όνομα"]), ON).status, "update");
});

// ---------- Task 14c: «Μόνο στο site» → τοπικές εγγραφές Spec ----------
import { siteSpecWrites, siteSkipNote, SITE_SPEC_GROUP } from "./plan-core";
test("siteSpecWrites: νέες → create (source import), ίδιο κλειδί import με άλλη τιμή → update, ίδια τιμή → τίποτα, κλειδί από άλλη πηγή → δεν αγγίζεται", () => {
  const existing = [
    { id: "s1", key: "Υλικό θήκης", value: "Δέρμα", source: "import" },
    { id: "s2", key: "Χρώμα", value: "Μαύρο", source: "s1-desc" },
    { id: "s3", key: "Συμβατό μοντέλο", value: "NOVA A55", source: "import" },
  ];
  const w = siteSpecWrites(existing, { "υλικό  θήκης": "Σιλικόνη", "Χρώμα": "Λευκό", "Συμβατό μοντέλο": "NOVA A55", "Αδιάβροχο": "IPX7" });
  assert.deepEqual(w.update, [{ id: "s1", key: "Υλικό θήκης", from: "Δέρμα", value: "Σιλικόνη" }]);
  assert.deepEqual(w.create, [{ key: "Αδιάβροχο", value: "IPX7", groupName: SITE_SPEC_GROUP, sortNo: 900, source: "import" }]);
  assert.deepEqual(w.skipped, [{ key: "Χρώμα", source: "s1-desc" }]);
  assert.equal(siteSkipNote(w.skipped[0]), "«Χρώμα» (μόνο στο site): δεν γράφεται — υπάρχει ήδη από το SoftOne.");
  assert.equal(siteSkipNote({ key: "Βάρος", source: "" }), "«Βάρος» (μόνο στο site): δεν γράφεται — υπάρχει ήδη από άλλη πηγή.");
  // ξανατρέξιμο με το αποτέλεσμα: καμία αλλαγή, κανένα διπλό
  const after = [...existing.map((e) => (e.id === "s1" ? { ...e, value: "Σιλικόνη" } : e)), { id: "s4", key: "Αδιάβροχο", value: "IPX7", source: "import" }];
  const again = siteSpecWrites(after, { "Υλικό θήκης": "Σιλικόνη", "Αδιάβροχο": "IPX7" });
  assert.deepEqual([again.create, again.update], [[], []]);
});

import { pickLostBarcodes, LOST_BARCODE } from "./plan-core";
test("pickLostBarcodes: μόνο ακριβώς ένα EAN, όχι ήδη σε είδος, όχι σε 2+ γραμμές", () => {
  const A = "5213020000003", B = "5213016000000", C = "520500000008";
  const r = pickLostBarcodes([[A], [], [A, B], [C], [B], ["0" + B]], new Set(["0" + "0" + C]));
  assert.deepEqual(r, [
    { ean: A, note: LOST_BARCODE.icecat },
    { ean: null, note: LOST_BARCODE.none },
    { ean: null, note: LOST_BARCODE.many },
    { ean: null, note: LOST_BARCODE.taken }, // υπάρχει ήδη στο SoftOne (GTIN-14)
    { ean: null, note: LOST_BARCODE.taken }, // ίδιο GTIN σε δύο γραμμές
    { ean: null, note: LOST_BARCODE.taken },
  ]);
});

test("foreignRowPreview: η «Αρχική τιμή web» φαίνεται στην ομάδα της τιμής — κενή = συμπλήρωση, υπάρχουσα = αλλαγή", () => {
  const row = (initialPrice: ForeignPlanRow["initialPrice"]): ForeignPlanRow =>
    ({ rowNo: 3, title: "Ψυγείο", status: "update", mtrl: 900003, changes: [], media: 0, warnings: [], initialPrice });
  const g = (r: ForeignPlanRow) => foreignRowPreview(r, new Set(), ON).groups.find((x) => x.key === "webPrice");
  const fill = g(row({ price: 499 }));
  assert.deepEqual(fill?.diffs.map((d) => [d.label, d.before, d.after, d.reason]), [["Αρχική τιμή web (διαγραμμένη)", "", "499 €", "blank"]]);
  assert.deepEqual(g(row({ price: 499, was: 459 }))?.diffs.map((d) => [d.before, d.after, d.reason]), [["459 €", "499 €", "changed"]]);
  // κλειστός διακόπτης τιμής web: σε αναμονή, όχι σαν να γράφεται
  assert.equal(foreignRowPreview(row({ price: 499 }), new Set(), { priceOn: false, flagOn: true }).groups.find((x) => x.key === "webPrice")?.state, "pending");
  // γραμμή μόνο με αρχική τιμή: μετρά ως ενημέρωση, όχι «καμία αλλαγή»
  assert.equal(rowStatus({ problem: false, mtrl: 900003, changes: 0, price: true, photos: 0, writeOn: true }), "update");
});
