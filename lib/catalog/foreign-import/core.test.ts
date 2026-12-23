import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { labelNorm } from "@/lib/data-import";
import { parseMoney } from "@/lib/catalog/pricing/markup";
import { fieldLabelDefs, FIELD_LABEL_DEFS, detectHeaderRow, suggestTarget, unknownHeader, mediaRows, mergeMedia, headerSignature, normEan, gtin14, gs1Valid, eanVariants, sameEan, numCell, toRows, resolveMatches, blankOnly, newSpecs, fillBlankMemo, parseCsv, detectDelimiter, configForHeaders, configToSaved, buildMatchIndex, decodeNote, type ForeignRow, type Target, labelExample, enrichIdsOf, fieldsFromLabel, moreSuggestions, columnFedFields, icecatFieldsInto, bodyQuality, wordInText, nameWordSuggestions, nameLabel, isNameLabel, guessAvail } from "./core";

test("detectHeaderRow: η επικεφαλίδα είναι η πρώτη γραμμή με ≥2 κελιά που έχει δεδομένα από κάτω", () => {
  const m = [[""], ["", ""], ["EAN", "Τιμή", "Όνομα"], ["5901234123457", "10", "Χ"]];
  assert.equal(detectHeaderRow(m), 2);
  assert.equal(detectHeaderRow([["Τίτλος αναφοράς"], ["EAN", "Τιμή"], ["1", "2"]]), 1);
  assert.equal(detectHeaderRow([["a", "b"]]), 0); // καμία γραμμή δεδομένων → 0
  assert.equal(detectHeaderRow([]), 0);
  assert.equal(detectHeaderRow([[" ", ""], ["x", " "]]), 0);
});

test("suggestTarget: ονόματα στηλών → στόχος", () => {
  assert.deepEqual(suggestTarget("EAN13"), { kind: "field", key: "barcode" });
  assert.deepEqual(suggestTarget("Barcode"), { kind: "field", key: "barcode" });
  assert.deepEqual(suggestTarget("GTIN"), { kind: "field", key: "barcode" });
  assert.deepEqual(suggestTarget("SKU"), { kind: "field", key: "code" });
  assert.deepEqual(suggestTarget("Κωδικός"), { kind: "field", key: "code" });
  assert.deepEqual(suggestTarget("Κωδικός κατασκευαστή"), { kind: "field", key: "factoryCode" });
  assert.deepEqual(suggestTarget("Model"), { kind: "field", key: "factoryCode" });
  assert.deepEqual(suggestTarget("MPN"), { kind: "field", key: "factoryCode" });
  assert.deepEqual(suggestTarget("Part Number"), { kind: "field", key: "factoryCode" });
  assert.deepEqual(suggestTarget("Name"), { kind: "field", key: "name" });
  assert.deepEqual(suggestTarget("Περιγραφή είδους"), { kind: "field", key: "name" });
  assert.deepEqual(suggestTarget("Title"), { kind: "field", key: "name" });
  assert.deepEqual(suggestTarget("Φωτογραφία 2"), { kind: "media", type: "image" });
  assert.deepEqual(suggestTarget("URL εικόνας"), { kind: "media", type: "image" });
  assert.deepEqual(suggestTarget("Image"), { kind: "media", type: "image" });
  assert.deepEqual(suggestTarget("Brand"), { kind: "brand" });
  assert.deepEqual(suggestTarget("Μάρκα"), { kind: "brand" });
  assert.deepEqual(suggestTarget("Κατασκευαστής"), { kind: "brand" });
  assert.deepEqual(suggestTarget("Category"), { kind: "category" });
  assert.deepEqual(suggestTarget("Κατηγορία"), { kind: "category" });
  assert.deepEqual(suggestTarget("Cost"), { kind: "cost" });
  assert.deepEqual(suggestTarget("Τιμή αγοράς"), { kind: "cost" });
  assert.deepEqual(suggestTarget("Net"), { kind: "cost" });
  assert.deepEqual(suggestTarget("RRP"), { kind: "rrp" });
  assert.deepEqual(suggestTarget("Λιανική"), { kind: "rrp" });
  assert.deepEqual(suggestTarget("MSRP"), { kind: "rrp" });
  assert.deepEqual(suggestTarget("Χρώμα"), { kind: "ignore" });
  assert.deepEqual(suggestTarget(""), { kind: "ignore" });
});

test("headerSignature: ίδια για διαφορετική σειρά/πεζά/τόνους/κενά", () => {
  assert.equal(headerSignature(["EAN", "Τιμή"]), headerSignature(["τιμη ", "ean"]));
  assert.equal(headerSignature(["EAN", "Τιμή"]), headerSignature(["τιμη", " ean "]));
  assert.equal(headerSignature(["EAN", "", "Τιμή"]), headerSignature(["Τιμή", "EAN"]));
  assert.notEqual(headerSignature(["EAN", "Τιμή"]), headerSignature(["EAN", "Κόστος"]));
  assert.equal(headerSignature(["Τιμή", "EAN"]), "ean|τιμη");
  assert.equal(headerSignature(["Κωδικός  κατασκευαστή"]), "κωδικόςκατασκευαστή".normalize("NFD").replace(/[̀-ͯ]/g, ""));
});

test("normEan", () => {
  assert.equal(normEan("5901234123457"), "5901234123457");
  assert.equal(normEan(" 5901 2341 23457 "), "5901234123457");
  assert.equal(normEan("5901234123457.0"), "5901234123457");
  assert.equal(normEan("5.90123E+12"), null); // χάθηκαν ψηφία
  assert.equal(normEan("5.901234123457E+12"), "5901234123457");
  assert.equal(normEan("5.901234123457e12"), "5901234123457");
  assert.equal(normEan("123"), null);
  assert.equal(normEan("12345670"), "12345670"); // EAN-8
  assert.equal(normEan("012345678905"), "012345678905"); // UPC-A
  assert.equal(normEan("00012345678905"), "00012345678905"); // GTIN-14
  assert.equal(normEan("123456789012345"), null);
  assert.equal(normEan("abc"), null);
  assert.equal(normEan(""), null);
});

const matrix = [
  ["EAN", "Μάρκα", "Κατηγορία", "Φωτογραφία 1", "Φωτογραφία 2", "Χωρητικότητα", "Κόστος", "RRP", "MTRL", "Κωδικός"],
  ["5901234123457", "Samsung", "Πλυντήρια", "http://a/1.jpg, https://a/2.jpg", "ftp://x/3.jpg https://a/4.jpg", "9kg", "100,5", "199", "", "A1"],
  ["", "", "", "", "", "", "", "", "", ""],
  ["", "Άγνωστη", "Χ", "", "", "", "", "", "77", ""],
];
const cfg = {
  columns: {
    0: { kind: "field", key: "barcode" }, 1: { kind: "brand" }, 2: { kind: "category" },
    3: { kind: "media", type: "image" }, 4: { kind: "media", type: "image" }, 5: { kind: "spec", label: "Χωρητικότητα" },
    6: { kind: "cost" }, 7: { kind: "rrp" }, 8: { kind: "field", key: "mtrl" }, 9: { kind: "field", key: "code" },
  } as const,
  brandMap: { Samsung: "b1", "Άγνωστη": null },
  categoryMap: { "Πλυντήρια": "c1" },
};

test("toRows: χάρτες, πολλαπλά URL, κενές γραμμές, rowNo", () => {
  const rows = toRows(matrix, 0, { ...cfg, columns: { ...cfg.columns } });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].rowNo, 2);
  assert.deepEqual(rows[0].fields, { barcode: "5901234123457", code: "A1" });
  assert.equal(rows[0].brandId, "b1");
  assert.equal(rows[0].categoryId, "c1");
  assert.deepEqual(rows[0].media.image, ["http://a/1.jpg", "https://a/2.jpg", "https://a/4.jpg"]);
  assert.deepEqual(rows[0].media.banner, []);
  assert.deepEqual(rows[0].specs, { "Χωρητικότητα": "9kg" });
  assert.equal(rows[0].cost, "100.5"); // κανονική μορφή μέσω parseNumber (η στήλη είναι «el»)
  assert.equal(rows[0].rrp, "199");
  assert.equal(rows[1].rowNo, 4);
  assert.equal(rows[1].brandId, null);
  assert.equal(rows[1].categoryId, null); // λείπει από τον χάρτη
  assert.equal(rows[1].fields.mtrl, "77");
  assert.equal(rows[1].cost, null);
  assert.deepEqual(rows[1].specs, {});
});

test("toRows: ignore δεν μετράει για κενή γραμμή", () => {
  const rows = toRows([["EAN", "Χρώμα"], ["", "κόκκινο"]], 0, { columns: { 0: { kind: "field", key: "barcode" }, 1: { kind: "ignore" } }, brandMap: {}, categoryMap: {} });
  assert.equal(rows.length, 0);
});

const row = (rowNo: number, fields: ForeignRow["fields"], brandId: string | null = null): ForeignRow => ({ rowNo, fields, specs: {}, media: { image: [], banner: [], video: [] }, brandId, categoryId: null, unitId: null, markId: null, cost: null, rrp: null });
const idx = () => ({
  byMtrl: new Map([[1, 1], [2, 2], [3, 3]]),
  byCode: new Map([["abc", 1], ["xyz", 2]]),
  byEan: new Map([["05901234123457", 1], ["04006381333931", 2]]), // κλειδιά GTIN-14
  byFactory: new Map([["b1|wm100", 3]]),
});

test("resolveMatches: αντιστοίχιση με κάθε κλειδί", () => {
  const r = resolveMatches([
    row(2, { mtrl: "2" }), row(3, { code: " ABC " }), row(5, { factoryCode: "WM100" }, "b1"),
  ], idx());
  assert.deepEqual(r.map((x) => [x.rowNo, x.mtrl, x.problem, x.matchedBy]), [[2, 2, null, "mtrl"], [3, 1, null, "code"], [5, 3, null, "factory"]]);
  // EAN σε επιστημονική μορφή (Excel) βρίσκει το είδος
  assert.deepEqual(resolveMatches([row(2, { barcode: "5.901234123457E+12" })], idx()), [{ rowNo: 2, mtrl: 1, problem: null, matchedBy: "ean" }]);
});

test("resolveMatches: MTRL κερδίζει — κλειδιά που δεν βρέθηκαν δεν μετράνε", () => {
  const [r] = resolveMatches([row(2, { mtrl: "1", code: "ΔΕΝΥΠΑΡΧΕΙ", barcode: "9999999999994" })], idx());
  assert.deepEqual(r, { rowNo: 2, mtrl: 1, problem: null, matchedBy: "mtrl" });
});

test("resolveMatches: EAN και κωδικός σε διαφορετικά είδη → πρόβλημα", () => {
  const [r] = resolveMatches([row(2, { code: "abc", barcode: "4006381333931" })], idx());
  assert.equal(r.mtrl, null);
  assert.match(r.problem!, /κωδικ|EAN/i);
});

test("resolveMatches: mtrl που δεν υπάρχει, άκυρο EAN", () => {
  const [a, b] = resolveMatches([row(2, { mtrl: "99" }), row(3, { barcode: "123" })], idx());
  assert.ok(a.problem);
  assert.equal(b.problem, null); // όχι έγκυρο EAN: δεν κόβει τη γραμμή
});

test("barcode που δεν είναι EAN ταιριάζει ως κείμενο· άγνωστη επικεφαλίδα ≠ αγνοημένη", () => {
  const index = buildMatchIndex([{ mtrl: 7, code: "X", barcode: "0051202101002", factoryCode: null, brandId: null }]);
  const [a, b] = resolveMatches([row(2, { barcode: "0051202101002" }), row(3, { barcode: "01100200" })], index);
  assert.equal(a.mtrl, 7); assert.equal(a.matchedBy, "ean"); assert.equal(a.problem, null);
  assert.equal(b.mtrl, null); assert.equal(b.problem, null);
  assert.equal(unknownHeader("Τύπος Συλλέκτη"), true);
  assert.equal(unknownHeader("Κατηγορία ΦΠΑ"), false); // αγνοείται εν γνώσει μας
  assert.equal(unknownHeader(""), false);
  assert.deepEqual(suggestTarget("Εγγύηση (μήνες)"), { kind: "field", key: "guaranteeMonths" });
  assert.deepEqual(suggestTarget("Πλάτος (εκ.)"), { kind: "field", key: "widthCm" });
  assert.deepEqual(suggestTarget("Βάθος (εκ.)"), { kind: "field", key: "lengthCm" });
  assert.equal(unknownHeader("Ύψος (mm)"), true); // άλλη μονάδα → ρωτιέται
  assert.deepEqual(suggestTarget("ΕΤΑΙΡΕΙΑ"), { kind: "brand" });
});

test("resolveMatches: ίδιο είδος σε 2 γραμμές → πρόβλημα και στις δύο", () => {
  const r = resolveMatches([row(2, { code: "abc" }), row(3, { barcode: "5901234123457" }), row(4, { code: "xyz" })], idx());
  assert.equal(r[0].mtrl, 1); assert.ok(r[0].problem);
  assert.equal(r[1].mtrl, 1); assert.ok(r[1].problem);
  assert.equal(r[2].problem, null);
});

test("resolveMatches: κωδικός κατασκευαστή χωρίς μάρκα → καμία αντιστοίχιση (νέο είδος)", () => {
  const [r] = resolveMatches([row(2, { factoryCode: "WM100" })], idx());
  assert.deepEqual(r, { rowNo: 2, mtrl: null, problem: null });
});

test("blankOnly: μόνο πεδία που είναι κενά/null στο τρέχον και έχουν τιμή στο εισερχόμενο", () => {
  assert.deepEqual(
    blankOnly({ name: "Χ", barcode: null, factoryCode: "  ", shortDesc: undefined }, { name: "Υ", barcode: "5901234123457", factoryCode: "M1", shortDesc: "σ", descText: " " }),
    { barcode: "5901234123457", factoryCode: "M1", shortDesc: "σ" },
  );
});

test("newSpecs: αγνοεί ετικέτες που υπάρχουν (πεζά/τόνοι)", () => {
  const memo = "Περιγραφή\nχωρητικοτητα : 9kg\n• Χρώμα: λευκό";
  assert.deepEqual(newSpecs(memo, { "Χωρητικότητα": "10kg", "Βάρος": "60", "Χρώμα": "μαύρο", "Κενό": " " }), { "Βάρος": "60" });
  assert.deepEqual(newSpecs("", { A1: "x" }), { A1: "x" });
});

test("newSpecs: ίδια κανονικοποίηση ετικέτας με το composeMemo (ς/σ, αστερίσκος, κενά)", () => {
  assert.deepEqual(newSpecs("Ισχύς : 2000W", { "Ισχυσ": "1", "Ισχύς*": "2", "ΙΣΧΥΣ": "3", "Ισχύς  ": "4" }), {});
  assert.deepEqual(newSpecs("Μέγιστη   ισχύς : 5", { "μεγιστη ισχυς *": "1" }), {});
  assert.deepEqual(newSpecs("Ισχύς : 2000W", { "Ισχύς κινητήρα": "1" }), { "Ισχύς κινητήρα": "1" });
});

test("suggestTarget: επικεφαλίδες προμηθευτών που παλιότερα έβγαιναν λάθος", () => {
  const F = (key: string) => ({ kind: "field", key });
  assert.deepEqual(suggestTarget("Κωδ. κατασκευαστή"), F("factoryCode"));
  assert.deepEqual(suggestTarget("Κωδ.Κατασκευαστή"), F("factoryCode"));
  assert.deepEqual(suggestTarget("Manufacturer code"), F("factoryCode"));
  assert.deepEqual(suggestTarget("Model name"), F("name"));
  assert.deepEqual(suggestTarget("Model"), F("factoryCode"));
  assert.deepEqual(suggestTarget("Net weight"), F("weightKg"));
  assert.deepEqual(suggestTarget("Βάρος"), F("weightKg"));
  assert.deepEqual(suggestTarget("Καθαρό βάρος"), F("weightKg"));
  // μικτό βάρος / βάρος συσκευασίας → grossWeightKg (όχι το γενικό βάρος)
  for (const h of ["Βάρος συσκευασίας", "Μικτό βάρος", "Μικτό Βάρος (kg)", "Gross weight", "Package weight", "Shipping weight", "Weight (gross)", "gross_weight"]) assert.deepEqual(suggestTarget(h), F("grossWeightKg"), h);
  assert.deepEqual(suggestTarget("Net"), { kind: "cost" });
  for (const h of ["Vendor code", "Vendor", "Κωδικός προμηθευτή", "Supplier code", "Κωδικός χρώματος", "Color code", "Κατηγορία ΦΠΑ", "VAT category", "ΦΠΑ"]) {
    assert.deepEqual(suggestTarget(h), { kind: "ignore" }, h);
  }
  for (const h of ["Κωδικός", "Κωδ.", "Code", "SKU", "Κωδικός είδους", "Item code"]) assert.deepEqual(suggestTarget(h), F("code"), h);
  assert.deepEqual(suggestTarget("Κατηγορία"), { kind: "category" });
});

test("fillBlankMemo: memo μόνο με χαρακτηριστικά + νέα περιγραφή → όλες οι αρχικές γραμμές αυτούσιες και με τη σειρά", () => {
  const memo = "• Χωρητικότητα: 9 kg.\r\n\r\n\r\n- Στροφές : 1400;\r\nΕνεργειακή κλάση : A\r\n";
  const out = fillBlankMemo(memo, [{ label: "Βάρος", value: "60" }], "Νέο κείμενο.\nΔεύτερη γραμμή.");
  assert.equal(out, "Νέο κείμενο.\nΔεύτερη γραμμή.\n\n• Χωρητικότητα: 9 kg.\n\n\n- Στροφές : 1400;\nΕνεργειακή κλάση : A\nΒάρος : 60");
});

test("fillBlankMemo: υπάρχουσα ετικέτα δεν αντικαθίσταται ούτε διπλασιάζεται· χωρίς τίποτα νέο ο memo μένει ίδιος", () => {
  const memo = "Χρώμα : Μαύρο\nΙσχύς : 2000W";
  assert.equal(fillBlankMemo(memo, [{ label: "χρωμα", value: "Λευκό" }, { label: "Ισχύς*", value: "1" }]), memo);
  assert.equal(fillBlankMemo(memo, [{ label: "Βάρος", value: "6" }, { label: "ΒΑΡΟΣ", value: "7" }]), `${memo}\nΒάρος : 6`);
  assert.equal(fillBlankMemo("", [{ label: "Βάρος", value: "6" }], "Κείμενο"), "Κείμενο\n\nΒάρος : 6");
  assert.equal(fillBlankMemo("", [], "Κείμενο"), "Κείμενο");
});

test("fillBlankMemo: αν ο memo έχει ήδη ελεύθερο κείμενο, η περιγραφή δεν γράφεται", () => {
  const memo = "Ένα πλυντήριο για όλη την οικογένεια.\nΧρώμα : Μαύρο";
  assert.equal(fillBlankMemo(memo, [], "Άλλο κείμενο"), memo);
  assert.equal(fillBlankMemo(memo, [{ label: "Βάρος", value: "6" }], "Άλλο κείμενο"), `${memo}\nΒάρος : 6`);
});

// ---------- CSV ----------

test("detectDelimiter: το συχνότερο από ; , tab στις πρώτες μη κενές γραμμές (εκτός εισαγωγικών)", () => {
  assert.equal(detectDelimiter("\n\nΚωδικός;Όνομα;Τιμή\n1;Χ;2,5"), ";");
  assert.equal(detectDelimiter("a,b,c\n1,2,3\n4;5"), ",");
  assert.equal(detectDelimiter("a\tb\tc"), "\t");
  assert.equal(detectDelimiter('"a;b;c,d",e'), ","); // μέσα σε εισαγωγικά δεν μετράει
  assert.equal(detectDelimiter("μοναδική στήλη"), ",");
});

test("parseCsv: εισαγωγικά, \"\" escape, αλλαγή γραμμής μέσα σε εισαγωγικά, BOM, CRLF", () => {
  assert.deepEqual(parseCsv('a,b\n"x, y",2'), [["a", "b"], ["x, y", "2"]]);
  assert.deepEqual(parseCsv('"he said ""hi""",z'), [['he said "hi"', "z"]]);
  assert.deepEqual(parseCsv('"γραμμή1\nγραμμή2",ok\nnext,row'), [["γραμμή1\nγραμμή2", "ok"], ["next", "row"]]);
  assert.deepEqual(parseCsv("\uFEFFΚωδικός;Όνομα\r\n1;Τηλεόραση\r\n"), [["Κωδικός", "Όνομα"], ["1", "Τηλεόραση"]]);
  assert.deepEqual(parseCsv("a;b;;\n\n;x"), [["a", "b"], [], ["", "x"]]); // κενή γραμμή → [], ουρά κενών κομμένη, ευθυγράμμιση γραμμών
  assert.deepEqual(parseCsv(" a ; b \n"), [["a", "b"]]);
  assert.deepEqual(parseCsv(""), []);
});

// ---------- Αποθηκευμένες αντιστοιχίσεις ----------

const T_EAN: Target = { kind: "field", key: "barcode" };
const T_COST: Target = { kind: "cost" };
const T_SPEC: Target = { kind: "spec", label: "Χρώμα" };

test("configToSaved + configForHeaders: οι δείκτες ακολουθούν τις επικεφαλίδες όταν αλλάζει η σειρά", () => {
  const h1 = ["EAN", "Τιμή", "Χρώμα", "Σημειώσεις"];
  const saved = configToSaved({ columns: { 0: T_EAN, 1: T_COST, 2: T_SPEC }, brandMap: { Sony: "12" }, categoryMap: { TV: null } }, h1);
  assert.deepEqual(Object.keys(saved.columns).sort(), ["ean", "τιμη", "χρωμα"].sort()); // κανονικοποιημένο κλειδί
  const h2 = ["Χρώμα", "ΤΙΜΗ ", "Extra", "ean"]; // άλλη σειρά, πεζά/κεφαλαία, νέα στήλη, χωρίς «Σημειώσεις»
  const cfg = configForHeaders(saved, h2);
  assert.deepEqual(cfg.columns, { 0: T_SPEC, 1: T_COST, 3: T_EAN }); // «Extra» άγνωστη → δεν αντιστοιχίζεται
  assert.deepEqual(cfg.brandMap, { Sony: "12" });
  assert.deepEqual(cfg.categoryMap, { TV: null });
});

test("configToSaved: διπλές επικεφαλίδες ξεχωρίζουν με σειρά εμφάνισης, κενές αγνοούνται", () => {
  const h = ["Image", "Image", "", "EAN"];
  const saved = configToSaved({ columns: { 0: { kind: "media", type: "image" }, 1: { kind: "media", type: "banner" }, 2: T_COST, 3: T_EAN }, brandMap: {}, categoryMap: {} }, h);
  assert.equal(Object.keys(saved.columns).length, 3);
  const back = configForHeaders(saved, ["EAN", "Image", "Image"]);
  assert.deepEqual(back.columns, { 0: T_EAN, 1: { kind: "media", type: "image" }, 2: { kind: "media", type: "banner" } });
});

// ---------- Διορθώσεις μετά τα πραγματικά αρχεία ----------

test("detectHeaderRow: γραμμές μεταδεδομένων πάνω από την επικεφαλίδα (Gedore) — κερδίζει η γραμμή με τα περισσότερα κελιά", () => {
  const m = [
    ["", "GEDORE Werkzeugfabrik"],
    ["", "", "Version:", "1.1"],
    ["", "", "Datum:", "Stand 29.10.2025"],
    [""],
    [""],
    ["", "EAN", "Code", "Artikel-Nr.", "Kurzbezeichnung", "Description EN"],
    ["6000240", "4010886600023", "6000240", "1 B 5", "Ring-Maulschlüssel", "Combination spanner"],
  ];
  assert.equal(detectHeaderRow(m), 5);
  assert.equal(detectHeaderRow([["", "", "Version:", "1.1"], ["", "EAN", "Code", "Name", "Price", "Brand"], ["1", "2", "3", "4", "5", "6"]]), 1);
});

test("detectHeaderRow: τίτλος με συγχωνευμένα κελιά (ίδιο κείμενο σε πολλές στήλες) μετράει ως ένα κελί", () => {
  const m = [
    ["", "ΤΙΜΟΚΑΤΑΛΟΓΟΣ ΧΟΝΔΡΙΚΗΣ", "ΤΙΜΟΚΑΤΑΛΟΓΟΣ ΧΟΝΔΡΙΚΗΣ", "ΤΙΜΟΚΑΤΑΛΟΓΟΣ ΧΟΝΔΡΙΚΗΣ"],
    ["Part Number", "Περιγραφή", "Τιμή Μονάδος"],
    ["AK-1", "Θυροτηλέφωνο", "100"],
  ];
  assert.equal(detectHeaderRow(m), 1);
});

test("detectHeaderRow: ισοπαλία → η πρώτη· η τελευταία γραμμή χωρίς δεδομένα από κάτω δεν είναι επικεφαλίδα· μόνο οι πρώτες 30 γραμμές", () => {
  assert.equal(detectHeaderRow([["a", "b", "c"], ["d", "e", "f"], ["g"]]), 0);
  assert.equal(detectHeaderRow([["x", "y"], ["1", "2", "3", "4"]]), 0); // η πλουσιότερη είναι η τελευταία → δεν έχει δεδομένα από κάτω
  const long: string[][] = Array.from({ length: 40 }, () => [""]);
  long[35] = ["a", "b", "c", "d"]; long[36] = ["1"]; long[3] = ["pp", "qq"]; long[4] = ["1"];
  assert.equal(detectHeaderRow(long), 3); // το [35] είναι εκτός των πρώτων 30
});

test("suggestTarget: τιμές χονδρικής/μονάδος → cost, λιανικής → rrp, «Τιμή» μόνη → ignore", () => {
  for (const h of ["Τιμή μονάδος", "Τιμή Μονάδος", "Τιμή χονδρικής", "Χονδρική", "Dealer price", "Net price", "Τιμή αγοράς", "Unit price"]) assert.deepEqual(suggestTarget(h), { kind: "cost" }, h);
  for (const h of ["Τιμή λιανικής", "RRP", "MSRP", "Λιανική"]) assert.deepEqual(suggestTarget(h), { kind: "rrp" }, h);
  assert.deepEqual(suggestTarget("Τιμή"), { kind: "ignore" });
  assert.deepEqual(suggestTarget("ΤΙΜΟΚΑΤΑΛΟΓΟΣ ΧΟΝΔΡΙΚΗΣ"), { kind: "ignore" }); // τίτλος, όχι στήλη
});

test("detectHeaderRow: οι γραμμές δεδομένων δεν επιλέγονται ως επικεφαλίδα (αριθμοί/URL δεν μετράνε, πολλά κελιά δεδομένων δεν νικούν)", () => {
  // περισσότερα κελιά στα δεδομένα από την επικεφαλίδα
  assert.equal(detectHeaderRow([
    ["EAN", "Όνομα", "Τιμή", "Μάρκα"],
    ["5901234123457", "Ψυγείο X", "499,00", "LG", "σημείωση"],
    ["5901234123458", "Πλυντήριο Y", "399,00", "Bosch", "άλλη σημείωση"],
  ]), 0);
  // κενό πρώτο κελί επικεφαλίδας
  assert.equal(detectHeaderRow([["", "EAN", "Όνομα", "Τιμή"], ["1", "5901234123457", "Ψυγείο", "499"], ["2", "5901234123458", "Φούρνος", "299"]]), 0);
  // τρεις στήλες «Image» με URL στα δεδομένα
  assert.equal(detectHeaderRow([
    ["Image", "Image", "Image", "EAN"],
    ["https://x.gr/a.jpg", "https://x.gr/b.jpg", "http://x.gr/c.jpg", "5901234123457"],
    ["www.x.gr/d.jpg", "https://x.gr/e.jpg", "https://x.gr/f.jpg", "5901234123458"],
  ]), 0);
  // Gedore με δεύτερη, ποικίλη γραμμή δεδομένων (πολλές γλώσσες περιγραφής)
  const hdr = ["links", "EAN Code", "Code", "Article-No.", "Description DE", "Description EN", "Description FR", "Description IT", "Brand"];
  assert.equal(detectHeaderRow([
    ["", "GEDORE Werkzeugfabrik"], ["", "", "Version:", "1.1"], [""], hdr,
    ["6000240", "4010886600023", "6000240", "1 B 5", "Ring-Maulschlüssel", "Combination spanner", "Clé mixte hexagonale", "Chiave combinata", "GEDORE"],
    ["6000241", "4010886600030", "6000241", "2 B 6", "Gabelschlüssel doppelt", "Double open ended spanner", "Clé à fourche double", "Chiave a forchetta doppia", "GEDORE"],
  ]), 3);
});

// ---------- Διορθώσεις μετά την αναθεώρηση του Task 6 ----------

test("toRows: μάρκα/κατηγορία όλου του φύλλου ως εφεδρεία όταν η γραμμή δεν έχει τιμή στη στήλη (ή δεν υπάρχει στήλη)", () => {
  const m = [["EAN", "Brand", "Cat"], ["5901234123457", "Sony", ""], ["4006381333931", "", "TV"], ["4006381333931", "Άγνωστη", ""]];
  const cfg = { columns: { 0: { kind: "field", key: "barcode" } as Target, 1: { kind: "brand" } as Target, 2: { kind: "category" } as Target }, brandMap: { Sony: "b1", "Άγνωστη": null }, categoryMap: { TV: "c1" }, sheetBrandId: "bS", sheetCategoryId: "cS" };
  const r = toRows(m, 0, cfg);
  assert.deepEqual(r.map((x) => [x.brandId, x.categoryId]), [["b1", "cS"], ["bS", "c1"], [null, "cS"]]); // τιμή που ο χρήστης άφησε χωρίς αντιστοίχιση ΔΕΝ παίρνει τη μάρκα του φύλλου
  const noCols = toRows([["EAN"], ["5901234123457"]], 0, { columns: { 0: { kind: "field", key: "barcode" } }, brandMap: {}, categoryMap: {}, sheetBrandId: "bS", sheetCategoryId: null });
  assert.deepEqual([noCols[0].brandId, noCols[0].categoryId], ["bS", null]);
});

test("configToSaved + configForHeaders: κρατούν μάρκα/κατηγορία φύλλου", () => {
  const saved = configToSaved({ columns: { 0: T_EAN }, brandMap: {}, categoryMap: {}, sheetBrandId: "bS", sheetCategoryId: "cS" }, ["EAN"]);
  assert.equal(saved.sheetBrandId, "bS"); assert.equal(saved.sheetCategoryId, "cS");
  const back = configForHeaders(saved, ["EAN"]);
  assert.equal(back.sheetBrandId, "bS"); assert.equal(back.sheetCategoryId, "cS");
  const none = configForHeaders(configToSaved({ columns: { 0: T_EAN }, brandMap: {}, categoryMap: {} }, ["EAN"]), ["EAN"]);
  assert.equal(none.sheetBrandId ?? null, null); assert.equal(none.sheetCategoryId ?? null, null);
});

test("toRows: μονάδα/σήμανση — τιμή χωρίς αντιστοίχιση ΚΡΑΤΑ την επιλογή του φύλλου (είναι συμπλήρωμα, όχι κλειδί)", () => {
  const m = [["EAN", "UOM", "Line"], ["5901234123457", "ΤΕΜ", "QLED"], ["4006381333931", "ΑΓΝΩΣΤΗ", ""], ["4006381333932", "", "ΑΛΛΗ"]];
  const cfg = {
    columns: { 0: { kind: "field", key: "barcode" } as Target, 1: { kind: "unit" } as Target, 2: { kind: "mark" } as Target },
    brandMap: {}, categoryMap: {}, unitMap: { "ΤΕΜ": "u1", "ΑΓΝΩΣΤΗ": null }, markMap: { QLED: "m1" },
    sheetUnitId: "uS", sheetMarkId: "mS",
  };
  const r = toRows(m, 0, cfg);
  assert.deepEqual(r.map((x) => [x.unitId, x.markId]), [["u1", "m1"], ["uS", "mS"], ["uS", "mS"]]);
  const noCols = toRows([["EAN"], ["5901234123457"]], 0, { columns: { 0: { kind: "field", key: "barcode" } }, brandMap: {}, categoryMap: {}, sheetUnitId: "uS" });
  assert.deepEqual([noCols[0].unitId, noCols[0].markId], ["uS", null]);
});

test("configToSaved + configForHeaders: κρατούν μονάδα/σήμανση φύλλου και τους χάρτες τους", () => {
  const saved = configToSaved({ columns: { 0: T_EAN }, brandMap: {}, categoryMap: {}, unitMap: { "ΤΕΜ": "u1" }, markMap: {}, sheetUnitId: "uS", sheetMarkId: "mS" }, ["EAN"]);
  assert.deepEqual(saved.unitMap, { "ΤΕΜ": "u1" });
  assert.equal(saved.markMap, undefined); // κενός χάρτης δεν αποθηκεύεται
  assert.equal(saved.sheetUnitId, "uS"); assert.equal(saved.sheetMarkId, "mS");
  const back = configForHeaders(saved, ["EAN"]);
  assert.deepEqual(back.unitMap, { "ΤΕΜ": "u1" });
  assert.equal(back.sheetUnitId, "uS"); assert.equal(back.sheetMarkId, "mS");
});

test("suggestTarget: «Μονάδα μέτρησης» → unit, «Unit price» → cost (η τιμή προηγείται)", () => {
  for (const h of ["Μονάδα", "Μονάδα μέτρησης", "Unit of measure", "UOM"]) assert.deepEqual(suggestTarget(h), { kind: "unit" }, h);
  assert.deepEqual(suggestTarget("Unit price"), { kind: "cost" });
  assert.deepEqual(suggestTarget("Τιμή μονάδος"), { kind: "cost" });
});

test("buildMatchIndex: κανονικοποιημένα κλειδιά, και κλειδί σε 2+ είδη → διφορούμενο (όχι στους κανονικούς χάρτες)", () => {
  const ix = buildMatchIndex([
    { mtrl: 1, code: " ABC ", barcode: "5901234123457", factoryCode: "WM100", brandId: "b1" },
    { mtrl: 2, code: "xyz", barcode: "5901234123457", factoryCode: "wm100 ", brandId: "b1" },
    { mtrl: 3, code: "Q1", barcode: "4006381333931", factoryCode: "WM100", brandId: "b2" },
    { mtrl: 4, code: "q1", barcode: null, factoryCode: null, brandId: null },
    { mtrl: 5, code: "solo", barcode: "123", factoryCode: "F5", brandId: null }, // άκυρο EAN, χωρίς μάρκα → όχι στο byFactory
  ]);
  assert.deepEqual([...ix.byMtrl.keys()], [1, 2, 3, 4, 5]);
  assert.deepEqual([...ix.byCode.entries()], [["abc", 1], ["xyz", 2], ["solo", 5]]);
  assert.deepEqual([...ix.byEan.entries()], [["04006381333931", 3], ["123", 5]]); // GTIN-14
  assert.deepEqual([...ix.byFactory.entries()], [["b2|wm100", 3]]);
  assert.deepEqual([...ix.ambiguous!.byCode.entries()], [["q1", [3, 4]]]);
  assert.deepEqual([...ix.ambiguous!.byEan.entries()], [["05901234123457", [1, 2]]]);
  assert.deepEqual([...ix.ambiguous!.byFactory.entries()], [["b1|wm100", [1, 2]]]);
});

test("resolveMatches: γραμμή σε διφορούμενο κλειδί → πρόβλημα με τα MTRL", () => {
  const ix = buildMatchIndex([
    { mtrl: 1, code: "A", barcode: "5901234123457", factoryCode: "WM", brandId: "b1" },
    { mtrl: 2, code: "B", barcode: "5901234123457", factoryCode: "wm", brandId: "b1" },
    { mtrl: 3, code: "c", barcode: null, factoryCode: null, brandId: null },
    { mtrl: 4, code: "C", barcode: null, factoryCode: null, brandId: null },
  ]);
  const [e, c, f, ok] = resolveMatches([row(2, { barcode: "5901234123457" }), row(3, { code: "c" }), row(4, { factoryCode: "WM" }, "b1"), row(5, { code: "a" })], ix);
  assert.deepEqual([e.mtrl, e.problem], [null, "Το EAN 5901234123457 ανήκει σε περισσότερα από ένα είδη (MTRL 1, 2)"]);
  assert.equal(c.problem, "Ο κωδικός c ανήκει σε περισσότερα από ένα είδη (MTRL 3, 4)");
  assert.equal(f.problem, "Ο κωδικός κατασκευαστή WM ανήκει σε περισσότερα από ένα είδη (MTRL 1, 2)");
  assert.deepEqual(ok, { rowNo: 5, mtrl: 1, problem: null, matchedBy: "code" });
  // χωρίς ambiguous (παλιά μορφή ευρετηρίου) όλα δουλεύουν όπως πριν
  assert.deepEqual(resolveMatches([row(2, { code: "abc" })], idx()), [{ rowNo: 2, mtrl: 1, problem: null, matchedBy: "code" }]);
});

// ---------- Διορθώσεις τελικής αναθεώρησης ----------

test("I-1 normEan/gtin14: ψηφίο ελέγχου GS1 και EAN χωρίς τα αριστερά μηδενικά", () => {
  assert.equal(gs1Valid("5901234123457"), true);
  assert.equal(gs1Valid("5901234123458"), false);
  assert.equal(normEan("5901234123458"), null); // λάθος ψηφίο ελέγχου
  assert.equal(normEan("12345678"), null); // EAN-8 με λάθος ψηφίο ελέγχου
  assert.equal(normEan("12345678905"), "0012345678905"); // το Excel έφαγε τα μηδενικά
  assert.equal(gtin14("012345678905"), "00012345678905");
  assert.equal(gtin14("0012345678905"), "00012345678905");
  assert.equal(gtin14("12345678905"), "00012345678905");
  assert.equal(gtin14("bad"), null);
  assert.deepEqual(eanVariants("12345678905"), ["012345678905", "0012345678905", "00012345678905"]);
  assert.deepEqual(eanVariants("12345670"), ["12345670", "000012345670", "0000012345670", "00000012345670"]);
  assert.equal(sameEan("012345678905", "0012345678905"), true);
  assert.equal(sameEan("ABC", " ABC "), true); // όχι EAN → ίδιο κείμενο
  assert.equal(sameEan("5901234123457", "4006381333931"), false);
});

test("I-1 resolveMatches: «012345678905» στο αρχείο βρίσκει το αποθηκευμένο «0012345678905»· λάθος ψηφίο ελέγχου → πρόβλημα", () => {
  const index = buildMatchIndex([{ mtrl: 1, code: "X", barcode: "0012345678905", factoryCode: null, brandId: null }]);
  const [a, b, c] = resolveMatches([row(2, { barcode: "012345678905" }), row(3, { barcode: "5901234123458" }), row(4, { barcode: "12345678905" })], index);
  assert.equal(a.mtrl, 1); assert.equal(a.matchedBy, "ean");
  assert.equal(b.mtrl, null); assert.equal(b.problem, null);
  assert.equal(c.mtrl, 1); // ίδιο είδος από 2 γραμμές → και πρόβλημα
  assert.ok(c.problem);
  // διπλό στο SoftOne σε άλλη μορφή → διφορούμενο
  const amb = buildMatchIndex([{ mtrl: 1, code: "X", barcode: "0012345678905", factoryCode: null, brandId: null }, { mtrl: 2, code: "Y", barcode: "012345678905", factoryCode: null, brandId: null }]);
  assert.match(resolveMatches([row(2, { barcode: "12345678905" })], amb)[0].problem!, /περισσότερα από ένα είδη \(MTRL 1, 2\)/);
});

test("minor toRows: τιμή μάρκας/κατηγορίας «constructor» δεν παίρνει το prototype", () => {
  const [r] = toRows([["Brand", "Cat"], ["constructor", "toString"]], 0, { columns: { 0: { kind: "brand" }, 1: { kind: "category" } }, brandMap: {}, categoryMap: {} });
  assert.equal(r.brandId, null);
  assert.equal(r.categoryId, null);
});

test("minor detectDelimiter: τίτλος με κόμμα πάνω από γραμμές με ;", () => {
  assert.equal(detectDelimiter("Τιμοκατάλογος, Ιανουάριος 2026, όλα τα είδη\nΚωδικός;Όνομα;Τιμή\nA1;Ψυγείο;1,5\nA2;Πλυντήριο;2,5"), ";");
});

test("minor headerSignature/configForHeaders: επικεφαλίδα > 160 χαρακτήρων — η κομμένη της προεπισκόπησης = η πλήρης", () => {
  const long = `Περιγραφή ${"πολύ μεγάλη ".repeat(20)}τέλος`;
  const cut = `${long.slice(0, 159)}…`; // όπως το inspectSheet
  assert.equal(headerSignature(["EAN", cut]), headerSignature(["EAN", long]));
  const saved = configToSaved({ columns: { 1: { kind: "field", key: "name" } }, brandMap: {}, categoryMap: {} }, ["EAN", long]);
  assert.deepEqual(configForHeaders(saved, ["EAN", cut]).columns, { 1: { kind: "field", key: "name" } });
});

test("minor suggestTarget: λιανική με ΦΠΑ / ΤΛΤ / Retail price → ΤΛΤ (rrp)", () => {
  for (const h of ["Λιανική με ΦΠΑ", "Τιμή λιανικής με ΦΠΑ", "ΤΛΤ", "Retail price", "Λιανική τιμή (με ΦΠΑ)"]) assert.deepEqual(suggestTarget(h), { kind: "rrp" }, h);
  assert.deepEqual(suggestTarget("ΦΠΑ"), { kind: "ignore" });
  assert.deepEqual(suggestTarget("Κατηγορία ΦΠΑ"), { kind: "ignore" });
});

test("I-5 numCell: αριθμητικό κελί 1.234 (xlsx) → parseMoney 1.234· κείμενο «1.234» → 1234", async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("A");
  ws.getCell("A1").value = 1.234; ws.getCell("A2").value = "1.234"; ws.getCell("A3").value = 5901234123457; ws.getCell("A4").value = { formula: "A1*1", result: 12.345 };
  const back = new ExcelJS.Workbook();
  await back.xlsx.load(await wb.xlsx.writeBuffer());
  const c = (a: string) => back.getWorksheet("A")!.getCell(a).value;
  assert.equal(parseMoney(numCell(c("A1"))!), 1.234);
  assert.equal(numCell(c("A2")), null); // κείμενο → το cellText
  assert.equal(parseMoney(String(c("A2"))), 1234);
  assert.equal(numCell(c("A3")), "5901234123457");
  assert.equal(parseMoney(numCell(c("A4"))!), 12.345);
});

test("δεύτερο αρχείο πολυμέσων: διαβάζεται μόνο φύλλο με κλειδί + φωτογραφίες και δένει με τον κωδικό", () => {
  const photos = mediaRows([
    [["Οδηγίες"], ["κείμενο"]],
    [["MTRL", "Κωδικός είδους", "Έχει ήδη", "Φωτογραφία 1 (κύρια)", "Φωτογραφία 2"], ["", "bc 12", "", "https://x.gr/a.jpg", "https://x.gr/b.jpg"], ["", "ZZ 9", "", "https://x.gr/z.jpg", ""], ["", "B 10", "", "", ""]],
  ]);
  assert.equal(photos.length, 2); // η γραμμή χωρίς φωτογραφία δεν μετρά
  const main = [row(2, { code: "BC 12" }), row(3, { code: "B 10" })];
  main[0].media.image.push("https://x.gr/a.jpg");
  assert.deepEqual(mergeMedia(main, photos), { matched: 1, total: 2 });
  assert.deepEqual(main[0].media.image, ["https://x.gr/a.jpg", "https://x.gr/b.jpg"]); // χωρίς διπλό
  assert.deepEqual(main[1].media.image, []);
  assert.deepEqual(suggestTarget("MTRL"), { kind: "field", key: "mtrl" });
  assert.equal(unknownHeader("Έχει ήδη"), false);
});

test("σύνθετο πεδίο: Περιγραφή + Μάρκα + Μοντέλο γίνεται το όνομα, υπερισχύει της στήλης· κενά κομμάτια παραλείπονται", () => {
  const m = [["Κωδικός", "Περιγραφή", "Μάρκα", "Μοντέλο", "Χωρητικότητα"], ["A1", "Ψυγείο Ντουλάπα", "INV", "RD-46W", "452 lt"], ["A2", "Καταψύκτης", "XYZ", "", "198 lt"]];
  const config = {
    columns: { 0: { kind: "field", key: "code" }, 1: { kind: "field", key: "name" }, 2: { kind: "brand" } } as Record<number, Target>,
    compose: [
      { target: { kind: "field" as const, key: "name" as const }, parts: [{ kind: "col" as const, col: 1 }, { kind: "brand" as const }, { kind: "col" as const, col: 3 }] },
      { target: { kind: "spec" as const, label: "Όγκος" }, parts: [{ kind: "text" as const, text: "περίπου" }, { kind: "col" as const, col: 4 }] },
    ],
    brandMap: { INV: "b1" }, categoryMap: {},
  };
  const rows = toRows(m, 0, config, (id) => (id === "b1" ? "Inventor" : undefined));
  assert.equal(rows[0].fields.name, "Ψυγείο Ντουλάπα Inventor RD-46W"); // δική μας μάρκα
  assert.equal(rows[0].specs["Όγκος"], "περίπου 452 lt");
  assert.equal(rows[1].fields.name, "Καταψύκτης XYZ"); // χωρίς αντιστοίχιση μάρκας: το κείμενο του αρχείου· κενό μοντέλο χωρίς διπλό κενό
});

test("σύνθετο πεδίο: αποθηκεύεται με κλειδιά επικεφαλίδων και επανέρχεται σε αρχείο με άλλη σειρά στηλών", () => {
  const saved = configToSaved({ columns: {}, compose: [{ target: { kind: "field", key: "name" }, parts: [{ kind: "col", col: 1 }, { kind: "brand" }, { kind: "text", text: "-" }, { kind: "col", col: 0 }] }], brandMap: {}, categoryMap: {} }, ["Μοντέλο", "Περιγραφή"]);
  assert.deepEqual(saved.compose?.[0].parts[0], { kind: "col", col: "περιγραφη" });
  const back = configForHeaders(saved, ["Περιγραφή", "Κωδικός", "Μοντέλο"]);
  assert.deepEqual(back.compose?.[0].parts, [{ kind: "col", col: 0 }, { kind: "brand" }, { kind: "text", text: "-" }, { kind: "col", col: 2 }]);
  // λείπει η στήλη στο νέο αρχείο: το κομμάτι φεύγει, το πεδίο μένει
  assert.deepEqual(configForHeaders(saved, ["Μοντέλο"]).compose?.[0].parts, [{ kind: "brand" }, { kind: "text", text: "-" }, { kind: "col", col: 0 }]);
});

test("toRows: χαρακτηριστικά ανά κατηγορία — η ίδια στήλη πάει σε άλλο χαρακτηριστικό ανά κατηγορία, η κατηγορία ανά είδος υπερισχύει φύλλου και στήλης", () => {
  const m = [["Κωδικός", "Κατηγορία", "Λίτρα", "Τύπος"], ["A", "", "160", "Επιλεκτικός"], ["B", "", "100", "Ηλεκτρικός"], ["C", "Boiler", "80", "Ηλεκτρικός"]];
  const rows = toRows(m, 0, {
    columns: { 0: { kind: "field", key: "code" }, 1: { kind: "category" } }, brandMap: {}, categoryMap: { Boiler: "cB" }, sheetCategoryId: "cX",
    rowCats: { 2: "cS", 3: "cB", 4: "cS" },
    catSpecs: { cS: { 2: "Χωρητικότητα σε lt", 3: "Τύπος Συλλέκτη" }, cB: { 2: "Χωρητικότητα" } },
  });
  assert.deepEqual(rows.map((r) => r.categoryId), ["cS", "cB", "cB"]); // γραμμή 4: η στήλη κατηγορίας κερδίζει την πρόταση ανά είδος
  assert.deepEqual(rows[0].specs, { "Χωρητικότητα σε lt": "160", "Τύπος Συλλέκτη": "Επιλεκτικός" });
  assert.deepEqual(rows[1].specs, { "Χωρητικότητα": "100" });
  assert.deepEqual(rows[2].specs, { "Χωρητικότητα": "80" });
});

test("configToSaved / configForHeaders: τα χαρακτηριστικά ανά κατηγορία ακολουθούν τις επικεφαλίδες, όχι τη θέση· οι προτάσεις ανά γραμμή δεν αποθηκεύονται", () => {
  const saved = configToSaved({ columns: {}, brandMap: {}, categoryMap: {}, rowCats: { 2: "cS" }, catSpecs: { cS: { 1: "Χωρητικότητα σε lt", 2: "Τύπος" } } }, ["Κωδικός", "Λίτρα", "Τύπος"]);
  assert.deepEqual(saved.catSpecs, { cS: { "λιτρα": "Χωρητικότητα σε lt", "τυπος": "Τύπος" } });
  assert.equal("rowCats" in saved, false);
  const back = configForHeaders(saved, ["Τύπος", "Κωδικός", "Λίτρα"]);
  assert.deepEqual(back.catSpecs, { cS: { 0: "Τύπος", 2: "Χωρητικότητα σε lt" } });
  assert.equal(configForHeaders(saved, ["Κωδικός"]).catSpecs, undefined);
});

test("toRows: στήλη specCell γεμίζει specs από τη μνήμη της ομάδας· «ignore» δεν μπαίνει, «desc» πάει στην περιγραφή", () => {
  const m = [["Κωδικός", "Χαρακτηριστικά"], ["A", "Χρώμα: Λευκό; Βάρος: 9 kg; Εγγύηση: 2 έτη; Άγνωστο: x"]];
  const config = {
    columns: { 0: { kind: "field", key: "code" }, 1: { kind: "specCell" } } as Record<number, Target>, brandMap: {}, categoryMap: {}, sheetCategoryId: "c1",
    specCellMap: { "7": { [labelNorm("Χρώμα")]: "Χρώμα", [labelNorm("Βάρος")]: "ignore", [labelNorm("Εγγύηση")]: "desc" } },
  };
  const r = toRows(m, 0, config, undefined, (c) => (c === "c1" ? 7 : null));
  assert.deepEqual(r[0].specs, { "Χρώμα": "Λευκό" });
  assert.equal(r[0].fields.descText, "Εγγύηση: 2 έτη");
  // άλλη ομάδα ή άγνωστη ομάδα: τίποτα
  assert.deepEqual(toRows(m, 0, config, undefined, () => 8)[0].specs, {});
  assert.deepEqual(toRows(m, 0, config)[0].specs, {});
});

test("toRows: τιμή από ξεχωριστή στήλη spec υπερισχύει του κελιού χαρακτηριστικών", () => {
  const m = [["Χρώμα", "Χαρακτηριστικά"], ["Μαύρο", "Χρώμα: Λευκό; Βάρος: 9 kg"]];
  const r = toRows(m, 0, {
    columns: { 0: { kind: "spec", label: "Χρώμα" }, 1: { kind: "specCell" } }, brandMap: {}, categoryMap: {}, sheetCategoryId: "c1",
    specCellMap: { "7": { [labelNorm("Χρώμα")]: "Χρώμα", [labelNorm("Βάρος")]: "Βάρος" } },
  }, undefined, () => 7);
  assert.deepEqual(r[0].specs, { "Χρώμα": "Μαύρο", "Βάρος": "9 kg" });
});

test("suggestTarget: «Χαρακτηριστικά» με ≥2 ζεύγη στα δείγματα → specCell", () => {
  assert.deepEqual(suggestTarget("Specifications", ["Χρώμα: Λευκό; Βάρος: 9 kg"]), { kind: "specCell" });
  assert.notDeepEqual(suggestTarget("Χαρακτηριστικά", ["Λευκό"]), { kind: "specCell" });
  assert.notDeepEqual(suggestTarget("Χαρακτηριστικά"), { kind: "specCell" });
});

test("configToSaved / configForHeaders: το specCellMap ταξιδεύει", () => {
  const specCellMap = { "7": { "χρωμα": "Χρώμα" } };
  const saved = configToSaved({ columns: { 0: { kind: "specCell" } }, brandMap: {}, categoryMap: {}, specCellMap }, ["Χαρακτηριστικά"]);
  assert.deepEqual(configForHeaders(saved, ["Χαρακτηριστικά"]).specCellMap, specCellMap);
});

// ---------- Task 21: συνθετικά δείγματα στη μορφή των αρχείων Globalsat / Braintrust ----------
test("suggestTarget από περιεχόμενο: PartNumber με EAN → barcode, Attributes → specCell, BCRest → supplierStatus, Image1Link → εικόνα", () => {
  assert.deepEqual(suggestTarget("PartNumber", ["4006381333931", "5901234123457", "0012345678905"]), { kind: "field", key: "barcode" });
  assert.deepEqual(suggestTarget("PartNumber", ["GS-100", "XY-200"]), { kind: "field", key: "factoryCode" });
  assert.deepEqual(suggestTarget("Attributes", [" Χρώμα : Λευκό| Βάρος : 670 gr", " Ισχύς : 20 W | Τύπος : Ηχείο"]), { kind: "specCell" });
  assert.deepEqual(suggestTarget("BCRest", ["Obsolete", "Active", ""]), { kind: "supplierStatus" });
  assert.deepEqual(suggestTarget("Image1Link", ["https://x.gr/images/products/1.png"]), { kind: "media", type: "image" });
  assert.deepEqual(suggestTarget("Κωδικός", ["A1", "B2"]), { kind: "field", key: "code" }); // η επικεφαλίδα μένει
  assert.deepEqual(suggestTarget("barcode", ["5,21302E+12"]), { kind: "field", key: "barcode" }); // χαλασμένο barcode δεν αλλάζει στόχο
});

test("toRows: αγγλική μορφή στήλης για σαφή ποσά· το αμφίσημο «1.250» δεν το αποφασίζει η στήλη (μένει 1250 + προειδοποίηση)", () => {
  const en = toRows([["cost"], ["3.10"], ["12.50"], ["1.250"]], 0, { columns: { 0: { kind: "cost" } }, brandMap: {}, categoryMap: {} });
  assert.deepEqual(en.map((r) => parseMoney(r.cost!)), [3.1, 12.5, 1250]);
  assert.equal(en[2].warnings?.length, 1);
  const el = toRows([["timi"], ["111,22"], ["1.250"]], 0, { columns: { 0: { kind: "rrp" } }, brandMap: {}, categoryMap: {} });
  assert.deepEqual(el.map((r) => parseMoney(r.rrp!)), [111.22, 1250]);
  assert.equal(toRows([["cost"], ["κατόπιν"]], 0, { columns: { 0: { kind: "cost" } }, brandMap: {}, categoryMap: {} })[0].cost, "κατόπιν");
});

test("toRows: κατάσταση προμηθευτή (statusMap > αυτόματη)", () => {
  const rows = toRows([["k", "s"], ["A", "Obsolete"], ["B", "Active"], ["C", "Παλιό"]], 0, { columns: { 0: { kind: "field", key: "code" }, 1: { kind: "supplierStatus" } }, brandMap: {}, categoryMap: {}, statusMap: { "Παλιό": "obsolete" } });
  assert.deepEqual(rows.map((r) => r.supplierStatus), ["obsolete", "active", "obsolete"]);
});

test("toRows: εξαιρεμένη διαδρομή / κατηγορία → οι γραμμές της δεν μπαίνουν καθόλου (excludeCats)", () => {
  const m = [["k", "G", "C"], ["A", "Κινητή Τηλεφωνία", "SIM Cards"], ["B", "Κινητή Τηλεφωνία", "Θήκες"], ["C", "B2B Λύσεις", "Signage"]];
  const rows = toRows(m, 0, { columns: { 0: { kind: "field", key: "code" } }, pathColumns: [1, 2], brandMap: {}, categoryMap: {}, excludeCats: ["Κινητή Τηλεφωνία > SIM Cards", "B2B Λύσεις > Signage"] });
  assert.deepEqual(rows.map((r) => r.fields.code), ["B"]);
  // και με απλή στήλη κατηγορίας
  const one = toRows([["k", "cat"], ["A", "SIM"], ["B", "Θήκες"]], 0, { columns: { 0: { kind: "field", key: "code" }, 1: { kind: "category" } }, brandMap: {}, categoryMap: {}, excludeCats: ["SIM"] });
  assert.deepEqual(one.map((r) => r.fields.code), ["B"]);
  // θυμάται με την αποθηκευμένη αντιστοίχιση (επόμενο αρχείο του ίδιου προμηθευτή)
  const saved = configToSaved({ columns: {}, brandMap: {}, categoryMap: {}, excludeCats: ["SIM"] }, ["k", "cat"]);
  assert.deepEqual(configForHeaders(saved, ["k", "cat"]).excludeCats, ["SIM"]);
  assert.equal(configToSaved({ columns: {}, brandMap: {}, categoryMap: {} }, ["k"]).excludeCats, undefined);
});

test("toRows: κατηγορία από πολλές στήλες (pathColumns) με τον χάρτη της διαδρομής", () => {
  const m = [["k", "G", "C", "S1", "S2"], ["A", "Κινητή Τηλεφωνία", "Wearables1", "Smartwatch2", ""]];
  const rows = toRows(m, 0, { columns: { 0: { kind: "field", key: "code" } }, pathColumns: [1, 2, 3, 4], brandMap: {}, categoryMap: { "Κινητή Τηλεφωνία > Wearables1 > Smartwatch2": "c9" } });
  assert.equal(rows[0].categoryRaw, "Κινητή Τηλεφωνία > Wearables1 > Smartwatch2");
  assert.equal(rows[0].categoryId, "c9");
  const saved = configToSaved({ columns: {}, pathColumns: [1, 2], brandMap: {}, categoryMap: {} }, m[0]);
  assert.deepEqual(saved.pathColumns, ["g", "c"]);
  assert.deepEqual(configForHeaders(saved, ["C", "x", "G"]).pathColumns, [2, 0]);
  assert.equal(configForHeaders(saved, ["G"]).pathColumns, undefined); // μισή διαδρομή δεν κρατιέται
});

test("toRows: ετικέτες κελιού → πεδία (εγγύηση σε μήνες, «Βάρος (gr)» σε κιλά, διαστάσεις), <LI> χωρίς ετικέτα → περιγραφή", () => {
  const m = [["k", "attr"], ["A", "<UL><LI><STRONG>Warranty:</STRONG> 2 years</LI><LI><STRONG>Βάρος (gr):</STRONG> 670</LI><LI><STRONG>Διαστάσεις:</STRONG> 10.6 x 9.4 x 15.8</LI><LI><STRONG>Brand:</STRONG> X</LI><LI>Ιδανικό για gaming</LI></UL>"]];
  const map = { "7": { [labelNorm("Warranty")]: "field:guaranteeMonths", [labelNorm("Βάρος (gr)")]: "field:weightKg", [labelNorm("Διαστάσεις")]: "field:dims", [labelNorm("Brand")]: "ignore" } };
  const [r] = toRows(m, 0, { columns: { 0: { kind: "field", key: "code" }, 1: { kind: "specCell" } }, brandMap: {}, categoryMap: {}, sheetCategoryId: "cat", specCellMap: map }, undefined, () => 7);
  // «10.6 x 9.4 x 15.8» χωρίς σειρά/μονάδα: δεν μαντεύεται (θέλει αποκωδικοποίηση)
  assert.deepEqual(r.fields, { code: "A", descText: "Ιδανικό για gaming", guaranteeMonths: "24", weightKg: "0.67" });
  assert.deepEqual(r.warnings, [decodeNote("Διαστάσεις", "ετικέτα")]);
  assert.deepEqual(r.specs, {});
});

test("fieldLabelDefs: πεδίο που συγκρούεται με χαρακτηριστικό της ομάδας φεύγει", () => {
  assert.equal(fieldLabelDefs([]).length, FIELD_LABEL_DEFS.length);
  assert.deepEqual(fieldLabelDefs([{ key: "Weight", name: "Weight" }, { key: "Χρώμα", name: "Χρώμα" }]).map((d) => d.key), ["field:guaranteeMonths", "field:dims", "field:widthCm", "field:heightCm", "field:lengthCm", "ignore"]);
});

test("ετικέτα → βάρος: «1.009 kg» = 1,009, «1.250 gr» = 1,25, σκέτος αριθμός δεν μαντεύεται· διαστάσεις με σειρά από το κείμενο", () => {
  const one = (attr: string) => toRows([["k", "a"], ["A", attr]], 0, { columns: { 0: { kind: "field", key: "code" }, 1: { kind: "specCell" } }, brandMap: {}, categoryMap: {}, sheetCategoryId: "c", specCellMap: { "1": { [labelNorm("Βάρος")]: "field:weightKg", [labelNorm("Dimensions")]: "field:dims", [labelNorm("Εγγύηση")]: "field:guaranteeMonths" } } }, undefined, () => 1)[0].fields;
  assert.equal(one("Βάρος : 1.009 kg").weightKg, "1.009");
  assert.equal(one("Βάρος : 1.250 gr").weightKg, "1.25");
  assert.equal(one("Βάρος : 9,5kg (net)/ 10,1kg (gross)").weightKg, "9.5");
  assert.equal(one("Βάρος : 670").weightKg, undefined);
  assert.deepEqual(one("Dimensions : 350(W)x201(D)x405(H) mm."), { code: "A", widthCm: "35", lengthCm: "20.1", heightCm: "40.5" });
  assert.equal(one("Εγγύηση : 3 χρόνια με συλλογή. DOA 30 ημέρες").guaranteeMonths, "36");
  assert.equal(one("Εγγύηση : Χωρίς Εγγύηση").guaranteeMonths, undefined);
  assert.equal(one("Εγγύηση (έτη) : 2").guaranteeMonths, "24");
  assert.deepEqual(one("Dimensions (H x W x D, mm) : 400 x 300 x 200"), { code: "A", heightCm: "40", widthCm: "30", lengthCm: "20" });
});

test("αμφίσημη τιμή «1.299»: διαβάζεται όπως πάντα (1299) με προειδοποίηση· σαφείς τιμές χωρίς", () => {
  const cfgP = { columns: { 0: { kind: "field", key: "code" }, 1: { kind: "cost" } } as const, brandMap: {}, categoryMap: {}, sheetCategoryId: "c" };
  const rows = toRows([["k", "p"], ["A", "12.50"], ["B", "99.90"], ["C", "1.299"]], 0, cfgP);
  assert.deepEqual(rows.map((r) => parseMoney(r.cost ?? "")), [12.5, 99.9, 1299]);
  assert.deepEqual(rows.map((r) => r.warnings ?? []), [[], [], ["Η τιμή “1.299” είναι αμφίσημη (1.299 ή 1299) — έλεγξέ την"]]);
  const el = toRows([["k", "p"], ["A", "111,22"], ["B", "80"]], 0, cfgP);
  assert.deepEqual(el.map((r) => parseMoney(r.cost ?? "")), [111.22, 80]);
  assert.ok(el.every((r) => !r.warnings));
});

test("βάρος σε κιλά: ένας διαχωριστής = υποδιαστολή· διαστάσεις χωρίς σειρά/μονάδα → δεν γράφονται, θέλουν αποκωδικοποίηση", () => {
  const one = (attr: string) => toRows([["k", "a"], ["A", attr]], 0, { columns: { 0: { kind: "field", key: "code" }, 1: { kind: "specCell" } }, brandMap: {}, categoryMap: {}, sheetCategoryId: "c", specCellMap: { "1": { [labelNorm("Βάρος")]: "field:weightKg", [labelNorm("Διαστάσεις")]: "field:dims" } } }, undefined, () => 1)[0];
  assert.equal(one("Βάρος : 2,350 kg").fields.weightKg, "2.35");
  assert.equal(one("Βάρος : 1.009 kg").fields.weightKg, "1.009");
  assert.equal(one("Βάρος : 670 gr").fields.weightKg, "0.67");
  assert.deepEqual(one("Διαστάσεις : 10 x 20 x 30").warnings, [decodeNote("Διαστάσεις", "ετικέτα")]);
  assert.equal(one("Διαστάσεις : 10 x 20 x 30").fields.widthCm, undefined);
  assert.equal(one("Διαστάσεις : 10 x 20 x 30 cm").fields.widthCm, undefined); // μονάδα χωρίς σειρά: ούτε
  assert.deepEqual(one("Διαστάσεις (ΠxΥxΒ) : 10 x 20 x 30 cm").fields, { code: "A", widthCm: "10", heightCm: "20", lengthCm: "30" });
  assert.equal(one("Διαστάσεις : 350(W)x201(D)x405(H) mm.").warnings, undefined);
});

// ---------- Task 18b: κατηγορία πρώτα, μετά το κελί χαρακτηριστικών ----------
import { applyCellsLater, autoCellMap, cellLabels } from "./core";

const CELL_COLS = { 0: { kind: "field", key: "code" }, 1: { kind: "specCell" }, 2: { kind: "field", key: "descText" } } as Record<number, Target>;
test("toRows: γραμμή χωρίς κατηγορία κρατά τα κελιά χαρακτηριστικών για μετά (cellsLater), με κατηγορία όχι", () => {
  const m = [["k", "attr", "d"], ["A", "Συνδεσιμότητα: Bluetooth; Μικρόφωνο: Ναι", "Ακύρωση θορύβου: Ναι"]];
  const [r] = toRows(m, 0, { columns: CELL_COLS, brandMap: {}, categoryMap: {}, specsFromDesc: true }, undefined, () => 7);
  assert.deepEqual(r.cellsLater, { cells: ["Συνδεσιμότητα: Bluetooth; Μικρόφωνο: Ναι"], desc: true });
  assert.deepEqual(r.specs, {});
  assert.deepEqual(cellLabels(r), ["Συνδεσιμότητα", "Μικρόφωνο", "Ακύρωση θορύβου"]);
  const [c] = toRows(m, 0, { columns: CELL_COLS, brandMap: {}, categoryMap: {}, sheetCategoryId: "c", specCellMap: { "7": {} } }, undefined, () => 7);
  assert.equal(c.cellsLater, undefined);
});
test("applyCellsLater: η κατηγορία του καταρράκτη δίνει ομάδα → τα κελιά περνούν στα χαρακτηριστικά της (αντίγραφο, το αρχικό μένει)", () => {
  const m = [["k", "attr", "d"], ["A", "Συνδεσιμότητα: Bluetooth; Βάρος: 250 gr", "Ακύρωση θορύβου: Ναι"]];
  const [r] = toRows(m, 0, { columns: CELL_COLS, brandMap: {}, categoryMap: {}, specsFromDesc: true }, undefined, () => 7);
  const map = { [labelNorm("Συνδεσιμότητα")]: "Συνδεσιμότητα", [labelNorm("Ακύρωση θορύβου")]: "ANC", [labelNorm("Βάρος")]: "field:weightKg" };
  const x = applyCellsLater({ ...r, categoryId: "K" }, 7, map);
  assert.deepEqual(x.specs, { "Συνδεσιμότητα": "Bluetooth", ANC: "Ναι" });
  assert.equal(x.fields.weightKg, "0.25");
  assert.deepEqual(r.specs, {}); assert.equal(r.fields.weightKg, undefined);
});
test("autoCellMap: μόνο βέβαιες αντιστοιχίσεις (μνήμη, ίδιο όνομα, συνώνυμο, πεδία) — όχι «παρόμοιες»", () => {
  const map = autoCellMap(["Συνδεσιμότητα", "Colour", "Μικροφ", "Weight", "Brand"], ["Συνδεσιμότητα", "Χρώμα", "Μικρόφωνο"], {});
  assert.deepEqual(map, { [labelNorm("Συνδεσιμότητα")]: "Συνδεσιμότητα", [labelNorm("Colour")]: "Χρώμα", [labelNorm("Weight")]: "field:weightKg", [labelNorm("Brand")]: "ignore" });
  assert.deepEqual(autoCellMap(["Μικροφ"], ["Μικρόφωνο"], { [labelNorm("Μικροφ")]: "Μικρόφωνο" }), { [labelNorm("Μικροφ")]: "Μικρόφωνο" });
});

// ---------- Task 14: σύνθετο κελί, χαλασμένο barcode, πρόταση από περιεχόμενο ----------
test("σύνθετη στήλη: με αποκωδικοποίηση γράφει πεδία/χαρακτηριστικά· χωρίς → τίποτα και σημείωση «θέλει αποκωδικοποίηση»", () => {
  const m = [["k", "Dim", "Pw"], ["A", "106 x 94 x 158", "1200W/230V"], ["B", "10 x 20", ""]];
  const decode = { separator: "x", parts: [{ target: "field:widthCm", unit: "mm" }, { target: "field:lengthCm", unit: "mm" }, { target: "field:heightCm", unit: "mm" }] };
  const cfg = { columns: { 0: { kind: "field", key: "code" }, 1: { kind: "composite", decode }, 2: { kind: "composite", decode: { separator: "/", parts: [{ target: "spec:Ισχύς" }, { target: "ignore" }] } } } as Record<number, Target>, brandMap: {}, categoryMap: {} };
  const [a, b] = toRows(m, 0, cfg);
  assert.deepEqual(a.fields, { code: "A", widthCm: "10.6", lengthCm: "9.4", heightCm: "15.8" });
  assert.deepEqual(a.specs, { "Ισχύς": "1200W" });
  assert.equal(a.warnings, undefined);
  assert.deepEqual(b.fields, { code: "B" });
  assert.equal(b.warnings?.length, 1);
  const [c] = toRows(m, 0, { columns: { 0: { kind: "field", key: "code" }, 1: { kind: "composite" } }, brandMap: {}, categoryMap: {} });
  assert.deepEqual(c.fields, { code: "A" });
  assert.deepEqual(c.warnings, [decodeNote("Dim")]);
});

test("barcode σε επιστημονική μορφή («1,21E+12») δεν περνά (ούτε για εύρεση ούτε για εγγραφή)", () => {
  const rows = toRows([["k", "ean"], ["A", "1,21E+12"], ["B", "4006381333931"]], 0, { columns: { 0: { kind: "field", key: "code" }, 1: { kind: "field", key: "barcode" } }, brandMap: {}, categoryMap: {} });
  assert.deepEqual(rows.map((r) => r.fields.barcode), [undefined, "4006381333931"]);
  // τα ψηφία που έμειναν κρατιούνται ως ίχνος (για το Icecat στα νέα), όχι ως barcode
  assert.deepEqual(rows.map((r) => r.barcodeHint), ["1,21E+12", undefined]);
});

test("suggestTarget με δείγματα: διαστάσεις / σύνθετο κελί → composite (χωρίς αποκωδικοποίηση)· «Βάρος» με δύο τιμές → composite", () => {
  assert.deepEqual(suggestTarget("DimensionsPackage", ["10.6 x 9.4 x 15.8", "26 x 20 x 40"]), { kind: "composite" });
  assert.deepEqual(suggestTarget("PowerSpec", ["1200W/230V", "800W/230V"]), { kind: "composite" });
  assert.deepEqual(suggestTarget("Βάρος", ["3.10 kg / 4 kg", "2 kg / 3 kg"]), { kind: "composite" });
  assert.deepEqual(suggestTarget("Βάρος", ["3.10", "2"]), { kind: "field", key: "weightKg" });
  assert.deepEqual(suggestTarget("BCRest", ["Active", "Obsolete"]), { kind: "supplierStatus" });
});

test("αποθηκευμένη αντιστοίχιση κρατά την αποκωδικοποίηση της σύνθετης στήλης", () => {
  const decode = { separator: "/", parts: [{ target: "field:weightKg", unit: "kg" }, { target: "ignore" }] };
  const saved = configToSaved({ columns: { 1: { kind: "composite", decode } }, brandMap: {}, categoryMap: {} }, ["SKU", "Weights"]);
  assert.deepEqual(configForHeaders(saved, ["Weights", "SKU"]).columns, { 0: { kind: "composite", decode } });
});

// ---------- Task 14, γύρος 1: ετικέτα του κελιού με σύνθετη τιμή, αποκωδικοποιημένη από τον χρήστη ----------
test("κελί χαρακτηριστικών: ετικέτα «Διαστάσεις» με αποκωδικοποίηση (specCellDecode) → πεδία· χωρίς → θέλει αποκωδικοποίηση· ταξιδεύει στην αποθήκευση", () => {
  const specCellDecode = { [labelNorm("Διαστάσεις")]: { separator: "x", parts: [{ target: "field:heightCm", unit: "mm" }, { target: "field:widthCm", unit: "mm" }, { target: "ignore" }] } };
  const cfg: import("./core").MappingConfig = { columns: { 0: { kind: "field", key: "code" }, 1: { kind: "specCell" } }, brandMap: {}, categoryMap: {}, sheetCategoryId: "c", specCellMap: { "1": { [labelNorm("Διαστάσεις")]: "field:dims" } }, specCellDecode };
  const [r] = toRows([["k", "a"], ["A", "Διαστάσεις : 100 x 250 x 30"]], 0, cfg, undefined, () => 1);
  assert.deepEqual(r.fields, { code: "A", heightCm: "10", widthCm: "25" });
  assert.equal(r.warnings, undefined);
  const [bad] = toRows([["k", "a"], ["A", "Διαστάσεις : 100 x 250"]], 0, cfg, undefined, () => 1);
  assert.equal(bad.fields.widthCm, undefined);
  assert.match(bad.warnings?.[0] ?? "", /Διαστάσεις/);
  const saved = configToSaved(cfg, ["k", "a"]);
  assert.deepEqual(configForHeaders(saved, ["k", "a"]).specCellDecode, specCellDecode);
  const later = toRows([["k", "a"], ["A", "Διαστάσεις : 100 x 250 x 30"]], 0, { ...cfg, sheetCategoryId: null }, undefined, () => 1)[0];
  assert.equal(applyCellsLater({ ...later, categoryId: "c" }, 1, { [labelNorm("Διαστάσεις")]: "field:dims" }, specCellDecode).fields.widthCm, "25");
});

test("κατηγορία: η επιλογή διαδρομής κερδίζει παλιότερη πρόταση AI ανά είδος· η αλλαγή «μόνο για αυτό το είδος» κερδίζει και ξαναλλάζει", async () => {
  const { pickRowCategories } = await import("./core");
  const m = [["Κωδικός", "Ομάδα", "Υποομάδα"], ["A", "Audio", "Wireless"], ["B", "Audio", "Wireless"], ["C", "", ""]];
  const base = { columns: { 0: { kind: "field", key: "code" } }, pathColumns: [1, 2], brandMap: {}, rowCats: { 2: "cAI", 4: "cAI2" } } as unknown as import("./core").MappingConfig;
  // πριν: η διαδρομή αναπάντητη → η πρόταση AI δεν σκεπάζει τη διαδρομή, η γραμμή μένει χωρίς κατηγορία· χωρίς διαδρομή → η πρόταση AI ισχύει
  assert.deepEqual(toRows(m, 0, { ...base, categoryMap: {} }).map((r) => r.categoryId), [null, null, "cAI2"]);
  // ο χρήστης διάλεξε κατηγορία για τη διαδρομή: ισχύει για όλες τις γραμμές της, και για τη 2 που είχε πρόταση AI
  const rows = toRows(m, 0, { ...base, categoryMap: { "Audio > Wireless": "cHP" } });
  assert.deepEqual(rows.map((r) => r.categoryId), ["cHP", "cHP", "cAI2"]);
  // αλλαγή στην προεπισκόπηση μόνο για τη γραμμή 3: κερδίζει τη διαδρομή, οι άλλες μένουν· και ξαναλλάζει
  const once = pickRowCategories(rows, { 3: "cSP" }, new Set(["cSP", "cX"]));
  assert.deepEqual(once.map((r) => [r.categoryId, r.categorySrc ?? null]), [["cHP", "column"], ["cSP", "row"], ["cAI2", null]]);
  assert.equal(pickRowCategories(once, { 3: "cX" }, new Set(["cX"]))[1].categoryId, "cX");
  // άγνωστη κατηγορία ή γραμμή με πρόταση AI του βήματος 2 (χωρίς πηγή): δεν αλλάζει
  assert.deepEqual(pickRowCategories(once, { 2: "cZ", 4: "cX" }, new Set(["cX"])).map((r) => r.categoryId), ["cHP", "cSP", "cAI2"]);
});

test("μνήμη κατηγορίας από την προεπισκόπηση: μόνο επιλογές σε γραμμές που δεν είχαν κατηγορία· αλλαγή σε είδος που είχε ήδη δεν γίνεται κανόνας", async () => {
  const { picksToRemember } = await import("./core");
  const rows = [
    { rowNo: 2, categoryId: null, categoryRaw: "Εντοιχιζόμενα" },       // χωρίς κατηγορία: ο χρήστης διάλεξε από πρόταση ή δέντρο → μνήμη
    { rowNo: 3, categoryId: null, categoryRaw: "Πλυντήρια ρούχων" },    // είχε κατηγορία από τη διαδρομή (καταρράκτης): αλλαγή μόνο για το είδος
    { rowNo: 4, categoryId: "cWM", categoryRaw: "Πλυντήρια ρούχων" },   // είχε κατηγορία από τη στήλη (βήμα 2)
    { rowNo: 5, categoryId: null, categoryRaw: "Άλλα" },                // άγνωστη κατηγορία: τίποτα
  ];
  const picks = { 2: "cOV", 3: "cWD", 4: "cWD", 5: "cZ" };
  assert.deepEqual(picksToRemember(rows, picks, new Set(["cOV", "cWD"]), new Set([3, 4])), [{ value: "Εντοιχιζόμενα", categoryId: "cOV" }]);
});

test("διόρθωση κλειδιών επί τόπου: αλλάζει μόνο τη γραμμή και τα κλειδιά που δόθηκαν· κενό = το κλειδί αγνοείται", async () => {
  const { editRowKeys, rowKeys } = await import("./core");
  const rows = [{ rowNo: 2, fields: { code: "A-1", name: "Ένα" } }, { rowNo: 3, fields: { mtrl: "1", code: " A-1 ", barcode: "5201234500017", name: "Δύο" } }] as unknown as import("./core").ForeignRow[];
  assert.deepEqual(rowKeys(rows[1]), { mtrl: "1", code: "A-1", barcode: "5201234500017" });
  const out = editRowKeys(rows, 3, { mtrl: "  ", code: " A-2 " });
  assert.equal(out[0], rows[0]); // η άλλη γραμμή μένει η ίδια
  assert.deepEqual(out[1].fields, { code: "A-2", barcode: "5201234500017", name: "Δύο" }); // MTRL έφυγε, κωδικός άλλαξε, τα υπόλοιπα έμειναν
  assert.deepEqual(rows[1].fields.mtrl, "1"); // δεν πειράζει το αρχικό
  assert.deepEqual(editRowKeys(rows, 9, { code: "X" }), rows); // άγνωστη γραμμή: τίποτα
});

// ---------- Task 14c: «Μόνο στο site» ----------
test("toRows: ετικέτα «site» και στήλη-χαρακτηριστικό site → siteSpecs, ΠΟΤΕ στα specs (που πάνε στο SoftOne)", () => {
  const m = [["Κωδικός", "Υλικό θήκης", "Χαρακτηριστικά"], ["AX-410-B", "Σιλικόνη", "Χρώμα: Μαύρο; Συμβατό μοντέλο: NOVA A55; Διαστάσεις: 10x20x30"]];
  const r = toRows(m, 0, {
    columns: { 0: { kind: "field", key: "code" }, 1: { kind: "spec", label: "Υλικό θήκης", site: true }, 2: { kind: "specCell" } }, brandMap: {}, categoryMap: {}, sheetCategoryId: "c1",
    specCellMap: { "7": { [labelNorm("Χρώμα")]: "Χρώμα", [labelNorm("Συμβατό μοντέλο")]: "site", [labelNorm("Διαστάσεις")]: "site" } },
    specCellDecode: { [labelNorm("Διαστάσεις")]: { separator: "x", parts: [{ target: "field:widthCm", unit: "cm" }, { target: "field:heightCm", unit: "cm" }, { target: "field:lengthCm", unit: "cm" }] } },
  }, undefined, () => 7)[0];
  assert.deepEqual(r.specs, { "Χρώμα": "Μαύρο" });
  assert.deepEqual(r.siteSpecs, { "Υλικό θήκης": "Σιλικόνη", "Συμβατό μοντέλο": "NOVA A55", "Διαστάσεις": "10x20x30" }); // «site» κερδίζει την αποκωδικοποίηση
  assert.equal(r.fields.widthCm, undefined);
});
test("configToSaved / configForHeaders: η στήλη «μόνο στο site» ταξιδεύει· παλιές αποθηκεύσεις χωρίς site μένουν χαρακτηριστικά", () => {
  const saved = configToSaved({ columns: { 0: { kind: "spec", label: "Υλικό", site: true }, 1: { kind: "spec", label: "Χρώμα" } }, brandMap: {}, categoryMap: {} }, ["Υλικό", "Χρώμα"]);
  assert.deepEqual(configForHeaders(saved, ["Υλικό", "Χρώμα"]).columns, { 0: { kind: "spec", label: "Υλικό", site: true }, 1: { kind: "spec", label: "Χρώμα" } });
});

test("labelExample: μονάδα και σειρά από την ετικέτα → παράδειγμα· ό,τι δεν διαβάζεται → null (χωρίς μάντεμα)", () => {
  assert.equal(labelExample("field:dims", "Διαστάσεις ΠxΥxΒ mm (με βάση)", "1230x770x240"), "«1230x770x240» → Π 123 · Υ 77 · Β 24 εκ.");
  assert.equal(labelExample("field:weightKg", "Βάρος (gr)", "180"), "«180» → 0,18 κιλά");
  assert.equal(labelExample("field:guaranteeMonths", "Διάρκεια εγγύησης", "2 Χρόνια"), "«2 Χρόνια» → 24 μήνες");
  assert.equal(labelExample("field:dims", "Product Size", "10x20x30"), null);
  assert.equal(labelExample("field:weightKg", "Βάρος", "670"), null);
  assert.equal(labelExample("Χρώμα", "Χρώμα", "Μαύρο"), null);
});

test("enrichIdsOf: Icecat/EPREL με MPN + κείμενο μάρκας του αρχείου όταν η μάρκα δεν έχει ακόμη αντιστοίχιση (βήμα 2)", () => {
  // SKU και PartNumber = MPN, Code = αριθμητικός κωδικός αποθήκης, μάρκα από στήλη, barcode χαλασμένο
  const m = [["SKU", "PartNumber", "Code", "Brand", "barcode"], ["AX-410-B", "AX-410-B", "69000333", "AX", "5,2E+12"]];
  const columns: Record<number, Target> = { 0: { kind: "field", key: "code" }, 1: { kind: "field", key: "factoryCode" }, 2: { kind: "field", key: "code" }, 3: { kind: "brand" }, 4: { kind: "field", key: "barcode" } };
  const [r] = toRows(m, 0, { columns, brandMap: {}, categoryMap: {} });
  assert.equal(r.brandId, null);
  assert.deepEqual(enrichIdsOf(r), { code: "AX-410-B", model: "AX-410-B", brand: "AX" });
  // η δική μας μάρκα, όταν υπάρχει, προηγείται του κειμένου
  assert.equal(enrichIdsOf(r, "AX Electronics").brand, "AX Electronics");
  // μόνο αριθμητικός κωδικός + PartNumber: MPN από τον κωδικό κατασκευαστή
  const [n] = toRows([["Code", "PartNumber", "Brand"], ["69000333", "AX-410-B", "AX"]], 0, { columns: { 0: { kind: "field", key: "code" }, 1: { kind: "field", key: "factoryCode" }, 2: { kind: "brand" } }, brandMap: { AX: "bAX" }, categoryMap: {} });
  assert.deepEqual(enrichIdsOf(n, "AX Electronics"), { code: "69000333", model: "AX-410-B", brand: "AX Electronics" });
});

test("14f πεδία: μονάδες με τους ίδιους μετατροπείς — g→kg, mm→εκ., «2 έτος(η)» → 24, ζεύγος μόνο όταν λέει ποιο είναι ποιο, συσκευασία ποτέ", () => {
  assert.deepEqual(fieldsFromLabel("field:weightKg", "Βάρος", "285 g"), { weightKg: "0.285" });
  assert.deepEqual(fieldsFromLabel("field:weightKg", "Βάρος (χωρίς βάση)", "6,6 kg"), { weightKg: "6.6" });
  assert.deepEqual(fieldsFromLabel("field:guaranteeMonths", "Περίοδος εγγύησης", "2 έτος(η)"), { guaranteeMonths: "24" });
  assert.deepEqual(fieldsFromLabel("field:widthCm", "Πλάτος (χωρίς βάση)", "956 mm"), { widthCm: "95.6" });
  assert.deepEqual(fieldsFromLabel("field:heightCm", "Ύψος", "95"), {}); // χωρίς μονάδα: δεν μαντεύεται
  assert.deepEqual(fieldsFromLabel("field:weightKg", "Βάρος καθαρό /μικτό σε Kg", "12,5 / 15,8"), { weightKg: "12.5" });
  assert.deepEqual(fieldsFromLabel("field:weightKg", "Βάρος με βάση /χωρίς βάση σε Kg", "14,2 / 12,9"), { weightKg: "12.9" });
  assert.deepEqual(fieldsFromLabel("field:weightKg", "Βάρος σε Kg", "12,5 / 15,8"), {}); // δεν λέει ποιο είναι ποιο
  assert.deepEqual(fieldsFromLabel("field:weightKg", "Βάρος πακέτου", "8 kg"), {});
  assert.deepEqual(fieldsFromLabel("field:dims", "Διαστάσεις συσκευασίας (ΠxΥxΜ) σε mm", "1300x800x150"), {});
  assert.equal(labelExample("field:widthCm", "Πλάτος", "956 mm"), "«956 mm» → 95,6 εκ.");
});

test("14f προτάσεις: όνομα πεδίου (όχι συσκευασία) και «υπάρχει» από όνομα λεπτομέρειας — ποτέ βέβαιες", () => {
  const defs = [{ key: "WiFi", name: "WiFi", existing: [{ value: "Ναι", count: 30 }, { value: "Όχι", count: 3 }] }, { key: "Χρώμα", name: "Χρώμα", existing: [{ value: "Μαύρο", count: 9 }] },
    ...FIELD_LABEL_DEFS.filter((d) => d.key !== "ignore")];
  const L = (label: string, samples: string[], key: string | null = null, how = "none") => ({ label, count: 10, samples, key, how });
  const out = moreSuggestions([
    L("Βάρος καθαρό /μικτό σε Kg", ["12,5 / 15,8"]), L("Βάρος πακέτου", ["14 kg"]), L("Διαστάσεις συσκευασίας (ΠxΥxΜ) σε mm", ["1300x800x150"], "field:dims", "similar"),
    L("Περίοδος εγγύησης", ["2 έτος(η)"]), L("Wi-Fi πρότυπα", ["Wi-Fi 6 (802.11ax)"]), L("Ζώνη Wi-Fi", ["Διπλής ζώνης (2.4 GHz / 5 GHz)"]), L("Αριθμός ηχείων", ["2"]),
  ], defs);
  assert.deepEqual(out.map((o) => [o.key, o.how, o.sure ?? false]), [
    ["field:weightKg", "similar", false], [null, "none", false], [null, "none", false],
    ["field:guaranteeMonths", "similar", false], ["WiFi", "similar", false], ["WiFi", "similar", false], [null, "none", false],
  ]);
  assert.equal(out[0].evidence?.transform, "«12,5 / 15,8» → 12,5 κιλά");
  assert.equal(out[4].evidence?.transform, "υπάρχει τιμή → Ναι");
});

test("14f στήλη → πεδίο: «αυτόματα · από τη στήλη», διαστάσεις μόνο με τρεις άξονες", () => {
  const head = (i: number) => ["SKU", "NetProductWeight", "W", "H", "D"][i];
  assert.deepEqual(columnFedFields({ columns: { 0: { kind: "field", key: "code" }, 1: { kind: "field", key: "weightKg" } }, brandMap: {}, categoryMap: {} } as never, head), { "field:weightKg": "NetProductWeight" });
  const all = columnFedFields({ columns: { 2: { kind: "field", key: "widthCm" }, 3: { kind: "field", key: "heightCm" }, 4: { kind: "field", key: "lengthCm" } }, brandMap: {}, categoryMap: {} } as never, head);
  assert.equal(all["field:dims"], "W», «H», «D");
  // η στήλη μετρά πρώτη ανά είδος, η ετικέτα γεμίζει μόνο τα κενά
  const rows = toRows([["k", "w", "a"], ["A", "7", "Βάρος : 9 kg"], ["B", "", "Βάρος : 9 kg"]], 0, { columns: { 0: { kind: "field", key: "code" }, 1: { kind: "field", key: "weightKg" }, 2: { kind: "specCell" } }, brandMap: {}, categoryMap: {}, sheetCategoryId: "c", specCellMap: { "1": { [labelNorm("Βάρος")]: "field:weightKg" } } }, undefined, () => 1);
  assert.deepEqual(rows.map((r) => r.fields.weightKg), ["7", "9"]);
});

test("14f-1 Icecat πεδία (I1): υπάρχον είδος ακολουθεί την πολιτική ανά πεδίο — Τεχνικά «όχι» = χωρίς βάρος, νέο = γράφεται", () => {
  const F = [{ key: "field:weightKg", label: "Βάρος", value: "6,6 kg" }, { key: "field:guaranteeMonths", label: "Περίοδος εγγύησης", value: "2 έτος(η)" }];
  const pol = (tech: "off" | "blank", content: "off" | "blank") => ({ tech, content });
  // υπάρχον, Τεχνικά «όχι»: τίποτα στο βάρος· η εγγύηση (Περιγραφές) μπαίνει στο πέρασμα «μόνο κενά»
  const r1 = row(1, {}), p1 = { fields: {} as ForeignRow["fields"] };
  assert.deepEqual(icecatFieldsInto(F, r1, p1, true, pol("off", "blank")), []);
  assert.deepEqual([r1.fields, p1.fields], [{}, { guaranteeMonths: "24" }]);
  // υπάρχον, Περιγραφές «όχι»: βάρος ναι, εγγύηση όχι
  const p2 = { fields: {} as ForeignRow["fields"] };
  icecatFieldsInto(F, row(2, {}), p2, true, pol("blank", "off"));
  assert.deepEqual(p2.fields, { weightKg: "6.6" });
  // νέο: γράφεται στη γραμμή (και επιστρέφεται για τις αλλαγές του πλάνου) — η πολιτική αφορά μόνο υπάρχοντα
  const r3 = row(3, {});
  assert.deepEqual(icecatFieldsInto(F, r3, null, false, pol("off", "off")), [["weightKg", "6.6"], ["guaranteeMonths", "24"]]);
  // το αρχείο κερδίζει: πεδίο με τιμή αρχείου δεν αλλάζει
  const r4 = row(4, { weightKg: "7" });
  assert.deepEqual(icecatFieldsInto(F, r4, null, false, pol("blank", "blank")), [["guaranteeMonths", "24"]]);
  assert.equal(r4.fields.weightKg, "7");
  // «Διαστάσεις» μετά τους άξονες: ο άξονας με δική του ετικέτα μετρά πρώτος
  const r5 = row(5, {});
  icecatFieldsInto([{ key: "field:dims", label: "Διαστάσεις (ΠxΥxΒ) σε cm", value: "100x60x10" }, { key: "field:widthCm", label: "Πλάτος", value: "956 mm" }], r5, null, false, pol("blank", "blank"));
  assert.deepEqual([r5.fields.widthCm, r5.fields.heightCm, r5.fields.lengthCm], ["95.6", "60", "10"]);
});

test("14f-1 μέρη / εξαρτήματα (R1): ποτέ βάρος ή διαστάσεις του προϊόντος· «χωρίς βάση» πριν από σκέτο, «με βάση» τελευταίο, κανένα βέβαιο", () => {
  assert.deepEqual(["Πλάτος/Βάθος βάσης σε mm", "Ύψος ηχείου", "Βάρος τηλεχειριστηρίου", "Βάρος μπαταρίας", "Stand width", "Ύψος (με τη βάση)", "Ύψος (χωρίς βάση)", "Διαστάσεις χωρίς την βάση (ΠxΥxΜ) σε mm", "Πλάτος"].map(bodyQuality),
    ["part", "part", "part", "part", "part", "mixed", "net", "net", "plain"]);
  assert.deepEqual(fieldsFromLabel("field:widthCm", "Πλάτος/Βάθος βάσης σε mm", "2055 / 445"), {});
  assert.deepEqual(fieldsFromLabel("field:heightCm", "Ύψος (με τη βάση)", "640 mm"), { heightCm: "64" }); // με ρητή αποδοχή γράφεται
  // «με τη βάση» δεν ταυτίζεται πια με «Ύψος» (ούτε με «χωρίς βάση»): το κλειδί κρατά τον προσδιορισμό
  assert.notEqual(labelNorm("Ύψος (με τη βάση)"), labelNorm("Ύψος (χωρίς βάση)"));
  assert.equal(labelNorm("Βάρος (kg)"), labelNorm("Βάρος"));
  const defs = FIELD_LABEL_DEFS.filter((d) => d.key !== "ignore");
  const L = (label: string, samples: string[], key: string | null = null, how = "none") => ({ label, count: 10, samples, key, how });
  const out = moreSuggestions([
    L("Πλάτος/Βάθος βάσης σε mm", ["2055 / 445"]), L("Ύψος (με τη βάση)", ["640 mm"]), L("Ύψος (χωρίς βάση)", ["560 mm"]), L("Βάθος ηχείου", ["90 mm"], "field:lengthCm", "similar"),
    L("Βάθος", ["80 mm"], "field:lengthCm", "exact"), L("Βάρος (net)", ["6 kg"], "field:weightKg", "exact"),
  ], defs);
  assert.deepEqual(out.map((o) => [o.key, o.sure ?? false, o.evidence?.score ?? null]), [
    [null, false, null], ["field:heightCm", false, 0.5], ["field:heightCm", false, 0.7], [null, false, null], ["field:lengthCm", false, null], ["field:weightKg", false, 0.7],
  ]);
  assert.match(out[1].evidence!.reason, /με τη βάση/);
});

test("14f-1 «Διαστάσεις» και άξονες στο αρχείο (R2): ο άξονας με δική του ετικέτα μετρά πρώτος, οι «Διαστάσεις» γεμίζουν τους άλλους", () => {
  const m = { [labelNorm("Διαστάσεις (ΠxΥxΒ) σε cm")]: "field:dims", [labelNorm("Πλάτος")]: "field:widthCm" };
  const [r] = toRows([["k", "c"], ["A", "Διαστάσεις (ΠxΥxΒ) σε cm : 100x60x10 | Πλάτος : 956 mm"]], 0, { columns: { 0: { kind: "field", key: "code" }, 1: { kind: "specCell" } }, brandMap: {}, categoryMap: {}, sheetCategoryId: "c", specCellMap: { "1": m } }, undefined, () => 1);
  assert.deepEqual([r.fields.widthCm, r.fields.heightCm, r.fields.lengthCm], ["95.6", "60", "10"]);
});

test("14f-2 «υπάρχει» στο όνομα της ετικέτας → πρόταση και σε στόχο με ελεύθερες τιμές (η τιμή γράφεται όπως είναι)", () => {
  // επινοημένες δικές μας τιμές WiFi: κυρίως ελεύθερο κείμενο, λίγα Ναι/Όχι → όχι στόχος Ναι/Όχι
  const WIFI = [{ value: "Τηλεχειρισμός (Wi-Fi)", count: 8 }, { value: "Ναι (802.11ac)", count: 5 }, { value: "AX Wi-Fi 6 (2x2)", count: 5 }, { value: "Όχι", count: 3 }, { value: "Ναι", count: 3 }, { value: "WiFi 6", count: 2 }, { value: "2.4/5 GHz", count: 1 }];
  const L = (label: string, samples: string[], count = 10) => ({ label, count, samples, key: null, how: "none" });
  const out = moreSuggestions([L("Wi-Fi πρότυπα", ["Wi-Fi 6 (802.11ax)"], 40), L("Ζώνη Wi-Fi", ["Διπλής ζώνης"], 12), L("Αριθμός ηχείων", ["2"])], [{ key: "WiFi", name: "WiFi", existing: WIFI }]);
  assert.deepEqual(out.map((o) => [o.key, o.sure ?? false]), [["WiFi", false], ["WiFi", false], [null, false]]);
  assert.equal(out[0].evidence?.reason, "η ετικέτα ονομάζει «WiFi»");
  assert.equal(out[0].evidence?.transform, undefined); // όχι «υπάρχει τιμή → Ναι»: η τιμή γράφεται όπως είναι
  // στόχος Ναι/Όχι: όπως πριν
  const yn = moreSuggestions([L("Wi-Fi πρότυπα", ["Wi-Fi 6 (802.11ax)"])], [{ key: "WiFi", name: "WiFi", existing: [{ value: "Ναι", count: 30 }, { value: "Όχι", count: 3 }] }]);
  assert.equal(yn[0].evidence?.transform, "υπάρχει τιμή → Ναι");
});

import { meaningSuggestions } from "./core";
test("meaningSuggestions: τιμές = δικές μας τιμές (α), όνομα = δική μας τιμή (β), ποτέ βέβαιες, όχι σε πιασμένο στόχο", () => {
  const defs = [
    { key: "Σύνδεση", name: "Σύνδεση", existing: [{ value: "Ασύρματη", count: 7 }, { value: "Bluetooth", count: 3 }, { value: "3,5 mm", count: 3 }] },
    { key: "Χρώμα", name: "Χρώμα", existing: [{ value: "Μαύρο", count: 9 }] },
  ];
  const lab = (label: string, samples: string[], key: string | null = null, how = "none") => ({ label, samples, key, how });
  // (α) «Συμβατότητα: Bluetooth» → Σύνδεση· η «Bluetooth: 5.3» δεν παίρνει τον ίδιο στόχο
  const a = meaningSuggestions([lab("Bluetooth", ["5.3", "5.2"]), lab("Συμβατότητα", ["Bluetooth"])], defs); // η σειρά του αρχείου δεν μετρά
  assert.equal(a.labels[1].key, "Σύνδεση"); assert.equal(a.labels[1].how, "meaning"); assert.equal(a.labels[1].sure, false);
  assert.equal(a.labels[0].key, null);
  // (β) μόνη της η «Bluetooth: 5.3 / Όχι» → Σύνδεση με υπόδειξη τιμής προς «Bluetooth» (όχι για το «Όχι»)
  const b = meaningSuggestions([lab("Bluetooth", ["5.3", "Όχι"])], defs);
  assert.equal(b.labels[0].key, "Σύνδεση"); assert.match(b.labels[0].evidence!.reason, /είναι τιμή μας/);
  assert.deepEqual(Object.values(b.hints["Σύνδεση"]).map((h) => h.to), ["Bluetooth"]);
  // πιασμένος στόχος, αριθμοί, μνήμη: τίποτα
  assert.equal(meaningSuggestions([lab("Χ", ["x"], "Σύνδεση", "exact"), lab("Συμβατότητα", ["Bluetooth"])], defs).labels[1].key, null);
  assert.equal(meaningSuggestions([lab("Ισχύς", ["20W", "50 W"])], defs).labels[0].key, null);
  assert.equal(meaningSuggestions([lab("Bluetooth", ["5.3"], null, "memory")], defs).labels[0].key, null);
  // μόνο μία κοινή λέξη ανάμεσα σε πολλές άσχετες: όχι
  assert.equal(meaningSuggestions([lab("Τύπος", ["Bluetooth", "Android", "iOS"])], defs).labels[0].key, null);
});

test("wordInText: ολόκληρη λέξη χωρίς τόνους, η μεγαλύτερη φράση, δύο διαφορετικές = τίποτα", () => {
  assert.equal(wordInText("Ηχείο JBL Go 4 ΜΑΥΡΟ", ["Μαύρο", "Λευκό"]), "Μαύρο");
  assert.equal(wordInText("Ηχείο Μαυροβούνιο", ["Μαύρο"]), null); // όχι μέρος λέξης
  assert.equal(wordInText("Θήκη Μαύρο Ματ", ["Μαύρο", "Μαύρο Ματ"]), "Μαύρο Ματ");
  assert.equal(wordInText("Διαθέσιμο σε Μαύρο / Λευκό", ["Μαύρο", "Λευκό"]), null);
  assert.equal(wordInText("Ακουστικά Bluetooth 5.3", ["Bluetooth", "Wi-Fi"]), "Bluetooth");
  assert.equal(wordInText("USB-C (2m)", ["Wi-Fi", "Ok"]), null); // κάτω από 3 γράμματα δεν μετρά
});

test("nameWordSuggestions: πρόταση από νόημα μόνο σε ελεύθερο στόχο, μνήμη = βέβαιη, απόρριψη = τίποτα, κοινή λέξη = τίποτα", () => {
  const rows = [{ name: "Ηχείο Go Μαύρο" }, { name: "Ηχείο Flip Λευκό" }, { name: "Ηχείο Clip" }, { name: "Ηχείο Mini", descText: "Σύνδεση Bluetooth" }];
  const defs = [
    { key: "Χρώμα", name: "Χρώμα", existing: [{ value: "Μαύρο", count: 9 }, { value: "Λευκό", count: 4 }] },
    { key: "Σύνδεση", name: "Σύνδεση", existing: [{ value: "Bluetooth", count: 9 }] },
    { key: "Εταιρία", name: "Εταιρία", auto: "από τη στήλη μάρκας", existing: [{ value: "Clip", count: 1 }] },
    { key: "Τύπος", name: "Τύπος", existing: [{ value: "Clip", count: 1 }, { value: "Mini", count: 1 }] },
    { key: "Είδος", name: "Είδος", existing: [{ value: "Mini", count: 1 }] },
  ];
  const out = nameWordSuggestions(rows, defs, new Set(), {}, new Map([[labelNorm("Χρώμα"), 2]]));
  const c = out.find((l) => l.key === "Χρώμα")!;
  assert.equal(c.label, nameLabel("Χρώμα"));
  assert.ok(isNameLabel(labelNorm(c.label)));
  assert.equal(c.how, "meaning"); assert.equal(c.sure, false); assert.equal(c.count, 2);
  assert.deepEqual(c.samples.sort(), ["Λευκό", "Μαύρο"]);
  assert.match(c.evidence!.reason, /2 από 4 είδη.*2 άλλες ομάδες/);
  const conn = out.find((l) => l.key === "Σύνδεση")!; // 1 στα 4 (25 % ≥ 20 %), από την περιγραφή — λέγεται ρητά
  assert.deepEqual(conn.samples, ["Bluetooth"]);
  assert.match(conn.evidence!.reason, /^η περιγραφή έχει .*από περιγραφή π\.χ\. «Ηχείο Mini» → Bluetooth, έλεγξέ το/);
  assert.ok(!nameWordSuggestions([...rows, ...rows.slice(0, 3)], defs, new Set()).some((l) => l.key === "Σύνδεση")); // 1 στα 7: λίγο
  assert.ok(!out.some((l) => l.key === "Εταιρία")); // αυτόματο
  assert.ok(!out.some((l) => l.key === "Είδος" || l.key === "Τύπος" && l.samples.includes("Mini"))); // «Mini» ανήκει σε δύο
  // πιασμένος στόχος → τίποτα· μνήμη → βέβαιη ακόμη κι αν πιασμένος· απόρριψη στη μνήμη → τίποτα
  assert.ok(!nameWordSuggestions(rows, defs, new Set(["Χρώμα"])).some((l) => l.key === "Χρώμα"));
  const k = labelNorm(nameLabel("Χρώμα"));
  assert.equal(nameWordSuggestions(rows, defs, new Set(["Χρώμα"]), { [k]: "Χρώμα" }).find((l) => l.key === "Χρώμα")?.how, "memory");
  const no = nameWordSuggestions(rows, defs, new Set(), { [k]: "ignore" }).find((l) => l.label === nameLabel("Χρώμα"))!;
  assert.equal(no.key, null); assert.equal(no.how, "memory"); // ρητό «Όχι»: μένει ως αγνόηση, όχι πρόταση
});

test("toRows / applyCellsLater: η λέξη του ονόματος γράφει μόνο με στόχο στο specCellMap και μόνο σε κενό", () => {
  const k = labelNorm(nameLabel("Χρώμα"));
  const m = [["Όνομα", "Χρώμα"], ["Ηχείο Go Μαύρο", ""], ["Ηχείο Flip Μαύρο", "Κόκκινο"]];
  const base = { columns: { 0: { kind: "field", key: "name" }, 1: { kind: "spec", label: "Χρώμα" } } as Record<number, Target>, brandMap: {}, categoryMap: {}, sheetCategoryId: "c1", specNameWords: { "7": { [k]: ["Μαύρο", "Λευκό"] } } };
  const g = (c: string) => (c === "c1" ? 7 : null);
  assert.deepEqual(toRows(m, 0, base, undefined, g).map((r) => r.specs["Χρώμα"]), [undefined, "Κόκκινο"]); // χωρίς «Δέξου»
  const yes = { ...base, specCellMap: { "7": { [k]: "Χρώμα" } } };
  assert.deepEqual(toRows(m, 0, yes, undefined, g).map((r) => r.specs["Χρώμα"]), ["Μαύρο", "Κόκκινο"]); // η στήλη μετρά πρώτη
  assert.equal(toRows(m, 0, { ...yes, specCellMap: { "7": { [k]: "ignore" } } }, undefined, g)[0].specs["Χρώμα"], undefined);
  // καταρράκτης: κατηγορία βρέθηκε αργότερα
  const later = applyCellsLater({ rowNo: 2, fields: { name: "Ηχείο Λευκό" }, specs: {}, categoryId: "c1" } as unknown as ForeignRow, 7, { [k]: "Χρώμα" }, undefined, { [k]: ["Μαύρο", "Λευκό"] });
  assert.equal(later.specs["Χρώμα"], "Λευκό");
});

test("guessAvail: σημαία 1/0 ή ποσότητα", () => {
  assert.equal(guessAvail("1"), "in-stock");
  assert.equal(guessAvail("12"), "in-stock");
  assert.equal(guessAvail("0"), "unavailable");
  assert.equal(guessAvail("Κατόπιν παραγγελίας"), "order");
});

test("suggestTarget: «MainCategory» / «SubCategory» → κατηγορία (επίπεδα διαδρομής)· σκέτη «timi» ρωτιέται", () => {
  for (const h of ["MainCategory", "SubCategory", "Main Category"]) assert.deepEqual(suggestTarget(h), { kind: "category" }, h);
  assert.equal(unknownHeader("timi"), true);
});

test("suggestTarget: πεδία Site Info και τιμές web — η σειρά των κανόνων κρίνει", () => {
  // «Επέκταση εγγύησης» περιέχει «εγγυηση»: χωρίς δικό της κανόνα πρώτα θα γινόταν μήνες εγγύησης
  assert.deepEqual(suggestTarget("Επέκταση εγγύησης"), { kind: "field", key: "extWarranty" });
  assert.deepEqual(suggestTarget("Extended warranty"), { kind: "field", key: "extWarranty" });
  assert.deepEqual(suggestTarget("Εγγύηση (μήνες)"), { kind: "field", key: "guaranteeMonths" });
  // «Αρχική τιμή web» περιέχει «τιμη web»: πρέπει να προηγείται της τιμής web
  assert.deepEqual(suggestTarget("Αρχική τιμή web"), { kind: "initialPrice" });
  assert.deepEqual(suggestTarget("Διαγραμμένη τιμή"), { kind: "initialPrice" });
  assert.deepEqual(suggestTarget("Τιμή web"), { kind: "webPrice" });
  assert.deepEqual(suggestTarget("Τιμή eshop"), { kind: "webPrice" });
  // η λιανική του προμηθευτή μένει πλαφόν, δεν γίνεται τιμή μας
  assert.deepEqual(suggestTarget("Λιανική"), { kind: "rrp" });
  assert.deepEqual(suggestTarget("Κόστος"), { kind: "cost" });
});
