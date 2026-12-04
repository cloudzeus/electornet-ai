import { test } from "node:test";
import assert from "node:assert/strict";
import { UserError } from "./core";
import { inspectSheet, valuesAfter, countsAfter, encodeTarget, decodeTarget, parseConfig, configIds, autoMatch, nameKey, suggestBrands, categoryMapFor, MAX_VALUES } from "./ui-core";

test("inspectSheet: επικεφαλίδα, πλήθος γραμμών, τιμές στήλης με τελευταία γραμμή", () => {
  const m = [["Τιμοκατάλογος 2026"], [], ["Κωδικός", "Μάρκα", "Τιμή"], ["A1", "LG", "10"], ["A2", "Bosch", "12"], ["A3", "LG", "9"]];
  const s = inspectSheet(m);
  assert.equal(s.headerRow, 2);
  assert.equal(s.rowCount, 5);
  assert.equal(s.preview.length, 6);
  const brand = s.cols[1];
  assert.ok(!brand.many);
  assert.deepEqual(valuesAfter(brand, 2), ["Bosch", "LG"]);
  assert.deepEqual(countsAfter(brand, 2), [{ value: "Bosch", count: 1 }, { value: "LG", count: 2 }]);
  // ο τίτλος (γραμμή 0) δεν είναι τιμή κάτω από την επικεφαλίδα
  assert.deepEqual(valuesAfter(s.cols[0], 2), ["A1", "A2", "A3"]);
});

test("inspectSheet: πάνω από MAX_VALUES διαφορετικές τιμές → many (καμία λίστα)", () => {
  const m = [["Κωδικός"], ...Array.from({ length: MAX_VALUES + 5 }, (_, i) => [`K${i}`])];
  const s = inspectSheet(m);
  assert.deepEqual(s.cols[0], { many: true });
  assert.equal(valuesAfter(s.cols[0], 0), null);
});

test("encodeTarget / decodeTarget: αμφίδρομα, άγνωστο → αγνόηση", () => {
  for (const t of [{ kind: "field", key: "name" }, { kind: "media", type: "banner" }, { kind: "brand" }, { kind: "cost" }, { kind: "ignore" }] as const) assert.deepEqual(decodeTarget(encodeTarget(t)), t);
  assert.deepEqual(decodeTarget("spec", "Χρώμα"), { kind: "spec", label: "Χρώμα" });
  assert.deepEqual(decodeTarget("field:hack"), { kind: "ignore" });
});

test("parseConfig: δέχεται έγκυρη αντιστοίχιση, πετά αγνοήσεις, απορρίπτει άγνωστους στόχους", () => {
  const c = parseConfig({ columns: { 0: { kind: "field", key: "code" }, 1: { kind: "ignore" }, 2: { kind: "spec", label: " Χρώμα " } }, brandMap: { LG: "b1", X: "" }, sheetCategoryId: "c1" });
  assert.deepEqual(c.columns, { 0: { kind: "field", key: "code" }, 2: { kind: "spec", label: "Χρώμα" } });
  assert.deepEqual(c.brandMap, { LG: "b1", X: null });
  assert.equal(c.sheetBrandId, null);
  assert.equal(c.sheetCategoryId, "c1");
  assert.throws(() => parseConfig({ columns: { 0: { kind: "field", key: "hack" } } }), /Μη έγκυρος στόχος/);
  assert.throws(() => parseConfig({ columns: { 0: { kind: "spec", label: "" } } }), /ετικέτα/);
  assert.throws(() => parseConfig({ columns: { "-1": { kind: "cost" } } }), /στήλη/);
  assert.throws(() => parseConfig(null), /Μη έγκυρη/);
  // σφάλματα για τον χρήστη: UserError (μόνο αυτά φτάνουν αυτούσια στον browser)
  assert.throws(() => parseConfig(null), UserError);
});

test("configIds: μοναδικά ids μάρκας/κατηγορίας/μονάδας/σήμανσης από χάρτες και φύλλο", () => {
  assert.deepEqual(configIds({ columns: {}, brandMap: { a: "b1", b: "b1", c: null }, categoryMap: {}, sheetBrandId: "b2", sheetCategoryId: "c1" }), { brands: ["b1", "b2"], categories: ["c1"], units: [], marks: [] });
  assert.deepEqual(configIds({ columns: {}, brandMap: {}, categoryMap: {}, unitMap: { ΤΕΜ: "u1", ΑΓΝΩΣΤΗ: null }, markMap: { QLED: "m1" }, sheetUnitId: "u2", sheetMarkId: null }),
    { brands: [], categories: [], units: ["u1", "u2"], marks: ["m1"] });
});

test("autoMatch: ίδιο όνομα χωρίς τόνους/σύμβολα, μόνο μοναδικό", () => {
  assert.equal(nameKey("Hewlett-Packard"), nameKey("hewlett packard"));
  const m = autoMatch(["LG", "Ψυγεία", "Άγνωστο", "Διπλό"], [{ id: "1", name: "lg" }, { id: "2", name: "ΨΥΓΕΙΑ" }, { id: "3", name: "Διπλό" }, { id: "4", name: "διπλο" }]);
  assert.deepEqual(m, { LG: "1", "Ψυγεία": "2", "Άγνωστο": null, "Διπλό": null });
});

test("parseConfig: σύνθετα πεδία — έγκυρα περνούν, άκυρος προορισμός/κομμάτι απορρίπτεται, χωρίς κομμάτια παραλείπεται", () => {
  const c = parseConfig({ columns: {}, compose: [{ target: { kind: "field", key: "name" }, parts: [{ kind: "col", col: 2 }, { kind: "brand" }, { kind: "text", text: "-" }] }, { target: { kind: "spec", label: "Χρώμα" }, parts: [] }] });
  assert.deepEqual(c.compose, [{ target: { kind: "field", key: "name" }, parts: [{ kind: "col", col: 2 }, { kind: "brand" }, { kind: "text", text: "-" }] }]);
  assert.throws(() => parseConfig({ columns: {}, compose: [{ target: { kind: "field", key: "code" }, parts: [{ kind: "brand" }] }] }), UserError);
  assert.throws(() => parseConfig({ columns: {}, compose: [{ target: { kind: "spec", label: "" }, parts: [{ kind: "brand" }] }] }), UserError);
  assert.throws(() => parseConfig({ columns: {}, compose: [{ target: { kind: "field", key: "name" }, parts: [{ kind: "col", col: -1 }] }] }), UserError);
  assert.equal(parseConfig({ columns: {} }).compose, undefined);
});

test("parseConfig: χαρακτηριστικά ανά κατηγορία και κατηγορίες ανά γραμμή — έγκυρα περνούν, κενά πετιούνται, άκυρα απορρίπτονται", () => {
  const c = parseConfig({ columns: {}, catSpecs: { cS: { 2: " Χωρητικότητα ", 3: "" } }, rowCats: { 5: "cS" } });
  assert.deepEqual(c.catSpecs, { cS: { 2: "Χωρητικότητα" } });
  assert.deepEqual(c.rowCats, { 5: "cS" });
  assert.throws(() => parseConfig({ columns: {}, catSpecs: { cS: { "-1": "x" } } }), /χαρακτηριστικά ανά κατηγορία/);
  assert.throws(() => parseConfig({ columns: {}, rowCats: { 0: "cS" } }), /κατηγορίες ανά γραμμή/);
  assert.deepEqual(configIds({ columns: {}, brandMap: {}, categoryMap: {}, rowCats: { 2: "cS", 3: "cS" } }).categories, ["cS"]);
});
test("suggestBrands: πρόθεμα λέξεων ως πρόταση με σήμανση· ίδιο όνομα το κάνει το autoMatch", () => {
  const opts = [{ id: "c", name: "Corsair" }, { id: "q", name: "be quiet!" }, { id: "w", name: "Western Digital" }, { id: "w2", name: "Western" }];
  assert.deepEqual(autoMatch(["BEQUIET"], opts), { BEQUIET: "q" });
  const s = suggestBrands(["CORSAIR MEMORY", "BEQUIET", "WESTERN DIGITAL HDD", "ACME"], opts);
  assert.deepEqual(Object.keys(s), ["CORSAIR MEMORY", "WESTERN DIGITAL HDD"]);
  assert.deepEqual(s["CORSAIR MEMORY"], { id: "c", why: "Η τιμή «CORSAIR MEMORY» αρχίζει με «Corsair».", suggested: true });
  assert.equal(s["WESTERN DIGITAL HDD"].id, "w"); // το μακρύτερο πρόθεμα κερδίζει
});
test("parseConfig: supplierStatus, statusMap, pathColumns", () => {
  const c = parseConfig({ columns: { 0: { kind: "supplierStatus" } }, statusMap: { Obsolete: "obsolete", X: "zzz" }, pathColumns: [2, 3], brandMap: {}, categoryMap: {} });
  assert.deepEqual(c.columns[0], { kind: "supplierStatus" });
  assert.deepEqual(c.statusMap, { Obsolete: "obsolete", X: null });
  assert.deepEqual(c.pathColumns, [2, 3]);
  assert.throws(() => parseConfig({ columns: {}, pathColumns: [1, 1] }), /διαδρομής/);
});

import { parseWebExcluded } from "./ui-core";
test("parseWebExcluded: άγνωστο → keep, rowNo μόνο θετικοί ακέραιοι", () => {
  assert.deepEqual(parseWebExcluded(null), { file: "keep" });
  assert.deepEqual(parseWebExcluded("x"), { file: "keep" });
  assert.deepEqual(parseWebExcluded({ file: "foo" }), { file: "keep" });
  assert.deepEqual(parseWebExcluded({ file: "hide", rows: { "3": "show", "0": "hide", "-2": "hide", "1.5": "hide", "x": "hide", "4": "bogus" } }), { file: "hide", rows: { 3: "show" } });
});

import { codeQuestion, answerCodes } from "./ui-core";
test("δύο στήλες «Κωδικός είδους»: ερώτηση· η απάντηση κρατά μία, οι άλλες → αγνόηση· «Καμία» → όλες αγνόηση", () => {
  const cols = { 0: "field:code", 1: "field:factoryCode", 2: "field:code", 3: "field:name" };
  assert.deepEqual(codeQuestion(cols), [0, 2]);
  assert.deepEqual(codeQuestion({ 0: "field:code", 1: "field:name" }), []);
  assert.deepEqual(answerCodes(cols, 2), { 0: "ignore", 1: "field:factoryCode", 2: "field:code", 3: "field:name" });
  assert.deepEqual(answerCodes(cols, null), { 0: "ignore", 1: "field:factoryCode", 2: "ignore", 3: "field:name" });
});

test("parseConfig: σύνθετη στήλη — αποκωδικοποίηση με έγκυρους στόχους· άκυρη → σφάλμα· χωρίς → σκέτο composite", () => {
  const decode = { separator: "x", parts: [{ target: "field:widthCm", unit: "mm" }, { target: "spec:Ύψος συσκευασίας" }, { target: "ignore" }] };
  assert.deepEqual(parseConfig({ columns: { 1: { kind: "composite", decode } } }).columns, { 1: { kind: "composite", decode } });
  assert.deepEqual(parseConfig({ columns: { 1: { kind: "composite" } } }).columns, { 1: { kind: "composite" } });
  assert.throws(() => parseConfig({ columns: { 1: { kind: "composite", decode: { separator: "x", parts: [{ target: "field:name" }] } } } }), UserError);
  assert.throws(() => parseConfig({ columns: { 1: { kind: "composite", decode: { separator: "?", parts: [{ target: "ignore" }] } } } }), UserError);
  assert.equal(encodeTarget({ kind: "composite", decode }), "composite");
  assert.deepEqual(decodeTarget("composite"), { kind: "composite" });
});

test("parseConfig: specCellDecode ελέγχεται όπως η αποκωδικοποίηση στήλης", () => {
  const d = { separator: "x", parts: [{ target: "field:widthCm", unit: "mm" }, { target: "ignore" }] };
  assert.deepEqual(parseConfig({ columns: {}, specCellDecode: { "διαστασεις": d } }).specCellDecode, { "διαστασεις": d });
  assert.throws(() => parseConfig({ columns: {}, specCellDecode: { "διαστασεις": { separator: "?", parts: [] } } }));
});

test("categoryMapFor: με φορτωμένες διαδρομές κρατά τιμές στηλών + γραφές διαδρομών· χωρίς αυτές δεν πετά τις αποθηκευμένες αποφάσεις", () => {
  const map = { "TV": "c1", "Ήχος > Ηχεία": "c2", "Ήχος>Ηχεία": "c2", "Παλιό > Χ": null, "Άγνωστο": "c9" };
  // φορτωμένες: μόνο ό,τι υπάρχει στο φύλλο, και οι τιμές χωρίς επιλογή ως null
  assert.deepEqual(categoryMapFor(map, ["TV", "Νέο"], new Set(["Ήχος > Ηχεία", "Ήχος>Ηχεία"])), { "TV": "c1", "Νέο": null, "Ήχος > Ηχεία": "c2", "Ήχος>Ηχεία": "c2" });
  // δεν φορτώθηκαν (null): όλες οι αποθηκευμένες γραφές πάνε αφιλτράριστες, μαζί με τις τιμές των στηλών
  assert.deepEqual(categoryMapFor(map, ["TV", "Νέο"], null), { ...map, "Νέο": null });
});

test("Task 14c: «Μόνο στο site» ταξιδεύει ως siteSpec και περνά τον έλεγχο του parseConfig", () => {
  assert.equal(encodeTarget({ kind: "spec", label: "Υλικό", site: true }), "siteSpec");
  assert.deepEqual(decodeTarget("siteSpec", "Υλικό"), { kind: "spec", label: "Υλικό", site: true });
  assert.deepEqual(decodeTarget("spec", "Υλικό"), { kind: "spec", label: "Υλικό" });
  const c = parseConfig({ columns: { 0: { kind: "field", key: "code" }, 1: { kind: "spec", label: "Υλικό", site: true }, 2: { kind: "spec", label: "Χρώμα", site: "x" } }, brandMap: {}, categoryMap: {} });
  assert.deepEqual(c.columns[1], { kind: "spec", label: "Υλικό", site: true });
  assert.deepEqual(c.columns[2], { kind: "spec", label: "Χρώμα" });
});

// ---------- Task 14c: ιεραρχία και περιεχόμενο στηλών ----------
import { smartColumns } from "./ui-core";
import type { Target } from "./core";
const LONG_EL = "Προστατεύει από πτώσεις έως δύο μέτρα, με υποδοχή για κάρτες και μαγνητικό κλείσιμο που κρατά τη θήκη κλειστή. ".repeat(3);
const LONG_EN = "Drop protection up to two metres, with card slots and a magnetic closure that keeps the case shut at all times. ".repeat(3);
function smartSheet() {
  const head = ["Code", "Name", "Description", "Category", "SubCategory1", "SubCategory2", "NotesEL", "NotesEN", "GroupCode", "Χρώμα"];
  const subs: [string, string, string][] = [["Αξεσουάρ", "Θήκες", "Θήκες κινητών"], ["Αξεσουάρ", "Θήκες", "Θήκες tablet"], ["Αξεσουάρ", "Προστασία", "Τζάμια"], ["Ήχος", "Ακουστικά", "Ψείρες"], ["Ήχος", "Ηχεία", "Φορητά ηχεία"]];
  const rows = Array.from({ length: 40 }, (_, i) => {
    const [c, s1, s2] = subs[i % subs.length];
    return [`AX-${410 + i}-B`, `NOVA είδος ${i}`, `nova είδος ${i}`, c, s1, s2, LONG_EL, LONG_EN, ["ACC", "TEL"][i % 2], ["Μαύρο", "Λευκό", "Μπλε"][i % 3]];
  });
  return { sheet: inspectSheet([head, ...rows]), head };
}
test("smartColumns: Category → SubCategory1 → SubCategory2 γίνονται διαδρομή· η πρόταση χαρακτηριστικού της επικεφαλίδας χάνει", () => {
  const { sheet, head } = smartSheet();
  const base = head.map((h) => (h === "SubCategory2" ? { kind: "spec", label: h } : h === "Category" ? { kind: "category" } : h === "Code" ? { kind: "field", key: "code" } : h === "Name" ? { kind: "field", key: "name" } : { kind: "ignore" })) as Target[];
  const r = smartColumns(sheet, head, base);
  assert.deepEqual(r.pathOrder, [3, 4, 5]);
  assert.equal(r.targets[5], "pathPart");
  const w = r.why[5];
  assert.ok(w && w.kind === "hier" && w.link.parent === 4 && w.level === 3 && w.link.childValues === 5);
  // ρητός στόχος (κλειδωμένος) δεν γίνεται ποτέ μέρος διαδρομής
  const locked = smartColumns(sheet, head, base.map((t, i) => (i === 5 ? { kind: "field", key: "factoryCode" } : t)) as Target[]);
  assert.deepEqual(locked.pathOrder, [3, 4]);
});
test("smartColumns: περιεχόμενο — ίδια με το Όνομα → αγνόηση βέβαιη, ελληνικό κείμενο → περιγραφή, αγγλικό αντίγραφο / κωδικοί → πρόταση", () => {
  const { sheet, head } = smartSheet();
  const base = head.map((h) => (h === "Code" ? { kind: "field", key: "code" } : h === "Name" ? { kind: "field", key: "name" } : h === "Description" ? { kind: "field", key: "descText" } : h === "Χρώμα" ? { kind: "spec", label: "Χρώμα" } : { kind: "ignore" })) as Target[];
  const r = smartColumns(sheet, head, base);
  const f = (i: number) => { const w = r.why[i]; return w?.kind === "content" ? w.finding : null; };
  assert.deepEqual([f(2)?.rule, f(2)?.sure, r.targets[2]], ["same-name", true, { kind: "ignore" }]);
  assert.deepEqual([f(6)?.rule, f(6)?.sure, r.targets[6]], ["greek-text", true, { kind: "field", key: "descText" }]);
  assert.deepEqual([f(7)?.rule, f(7)?.sure], ["english-copy", false]);
  assert.deepEqual([f(8)?.rule, f(8)?.sure], ["codes", false]);
  assert.equal(r.why[9], undefined); // ρητό χαρακτηριστικό από την επικεφαλίδα: δεν πειράζεται
  assert.equal(r.why[1], undefined);
});

test("smartColumns: στήλη με άγνωστη επικεφαλίδα και τιμές = δικές μας μάρκες → Μάρκα (βέβαιη)", () => {
  const head = ["Code", "Name", "fItemFamilyCode", "GroupDescription"];
  const fam = ["TP-Link", "HUAWEI", "MARSHALL", "Huawei"];
  const rows = Array.from({ length: 40 }, (_, i) => [`C${i}`, `Είδος ${i}`, i === 39 ? "VIVID" : fam[i % 4], ["Αξεσουάρ Κινητής", "EV Charger"][i % 2]]);
  const sheet = inspectSheet([head, ...rows]);
  const base = head.map((h) => (h === "Code" ? { kind: "field", key: "code" } : h === "Name" ? { kind: "field", key: "name" } : { kind: "ignore" })) as Target[];
  const brands = ["TP-Link", "Huawei", "Marshall", "Samsung"];
  const r = smartColumns(sheet, head, base, brands);
  const w = r.why[2];
  assert.deepEqual(r.targets[2], { kind: "brand" });
  assert.ok(w?.kind === "content" && w.finding.rule === "brands" && w.finding.sure);
  assert.equal(r.why[3], undefined); // ομάδες, όχι μάρκες
  // υπάρχει ήδη στήλη μάρκας από την επικεφαλίδα: καμία δεύτερη
  assert.equal(smartColumns(sheet, head, base.map((t, i) => (i === 3 ? { kind: "brand" } : t)) as Target[], brands).targets[2], undefined);
  // χωρίς λίστα μαρκών: τίποτα
  const none = smartColumns(sheet, head, base).targets[2];
  assert.ok(none === undefined || (none !== "pathPart" && none.kind !== "brand"));
});

test("inspectSheet: 10.000 γραμμές × 90 στήλες (30 κειμένου, με Όνομα) τελειώνει γρήγορα — ο έλεγχος γίνεται μέσα στο ανέβασμα", () => {
  const T = 30, L = 60, txt = "Προστατεύει από πτώσεις έως δύο μέτρα με υποδοχή για κάρτες ";
  const head = ["Name", ...Array.from({ length: T - 1 }, (_, i) => `Text${i}`), ...Array.from({ length: L }, (_, i) => `Low${i}`)];
  const rows = Array.from({ length: 10000 }, (_, r) => [`NOVA AX-${r}-B είδος`, ...Array.from({ length: T - 1 }, (_, i) => (i === 0 ? `nova ax ${r} b είδος` : `${txt}${r} ${i}`.repeat(2))), ...Array.from({ length: L }, (_, i) => `v${(r * (i + 3)) % (3 + i)}`)]);
  const t0 = performance.now();
  const s = inspectSheet([head, ...rows]);
  const ms = performance.now() - t0;
  assert.ok(ms < 6000, `inspectSheet ${Math.round(ms)} ms`); // ~0,7 δλ. εδώ· όριο με περιθώριο για αργό μηχάνημα (πριν: ~117 δλ.)
  assert.ok(s.same?.some(([a, b, sh]) => a === 1 && b === 0 && sh === 1)); // «ίδια με το Όνομα» βρίσκεται ακόμη
});

import { parseSpecValueMap } from "./ui-core";
test("parseSpecValueMap: ομάδα αριθμός, όρια, μόνο κείμενα, κενά πετιούνται", () => {
  assert.deepEqual(parseSpecValueMap(null), {});
  assert.deepEqual(parseSpecValueMap({ "814": { "Χρώμα": { fuchsia: " Ροζ ", empty: "", n: 3 } } }), { "814": { "Χρώμα": { fuchsia: "Ροζ" } } });
  assert.deepEqual(parseSpecValueMap({ "814": { "Χρώμα": { x: "" } } }), {});
  for (const bad of [[], "x", { abc: {} }, { "814": [] }, { "814": { "Χρώμα": "Ροζ" } }, { "814": { "": { a: "b" } } }, JSON.parse('{"814":{"__proto__":{"a":"b"}}}')])
    assert.throws(() => parseSpecValueMap(bad), UserError);
  assert.throws(() => parseSpecValueMap(Object.fromEntries(Array.from({ length: 201 }, (_, i) => [String(i), {}]))), UserError);
  assert.throws(() => parseSpecValueMap({ "814": { "Χρώμα": Object.fromEntries(Array.from({ length: 501 }, (_, i) => [`k${i}`, "v"])) } }), UserError);
  // πολύ μεγάλες τιμές δεν περνούν
  assert.deepEqual(parseSpecValueMap({ "814": { "Χρώμα": { a: "x".repeat(201) } } }), {});
});

test("parseConfig: icecatMap (ομάδα → ετικέτα Icecat → χαρακτηριστικό | ignore) περνά με τα όρια της αντιστοίχισης ετικετών", () => {
  assert.deepEqual(parseConfig({ columns: {}, icecatMap: { "814": { "smart tv": "Smart TV", wifi: "ignore", x: " " } } }).icecatMap, { "814": { "smart tv": "Smart TV", wifi: "ignore" } });
  assert.equal(parseConfig({ columns: {} }).icecatMap, undefined);
  assert.throws(() => parseConfig({ columns: {}, icecatMap: { abc: {} } }), UserError);
});
test("smartColumns: χωρίς στήλη ονόματος, «Description» με σύντομα διαφορετικά κείμενα → Όνομα (πρόταση)· μακρύ κείμενο όχι", () => {
  const names = Array.from({ length: 40 }, (_, i) => `CORSAIR RAM DIMM XMS4 ${8 + i}GB DDR4 2133MHz`);
  const head = ["code", "Description", "Notes"];
  const sheet = inspectSheet([head, ...names.map((n, i) => [`C${i}`, n, LONG_EL])]);
  const base = [{ kind: "field", key: "code" }, { kind: "field", key: "descText" }, { kind: "field", key: "descText" }] as Target[];
  const r = smartColumns(sheet, head, base);
  assert.deepEqual(r.targets[1], { kind: "field", key: "name" });
  assert.ok(r.why[1]?.kind === "content" && r.why[1].finding.rule === "short-desc" && !r.why[1].finding.sure);
  assert.notDeepEqual(r.targets[2], { kind: "field", key: "name" }, "η μακριά περιγραφή δεν γίνεται όνομα");
  // με στήλη ονόματος δεν αλλάζει τίποτα
  const withName = smartColumns(sheet, head, [{ kind: "field", key: "name" }, base[1], base[2]] as Target[]);
  assert.notDeepEqual(withName.targets[1], { kind: "field", key: "name" });
});
