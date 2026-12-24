import assert from "node:assert/strict";
import test from "node:test";
import { askText, colRef, rawView, RAW_COLS, RAW_FIELDS, RAW_ROWS } from "./raw-core";

test("η στήλη παίρνει το γράμμα που βλέπει ο χειριστής στο Excel", () => {
  assert.equal(colRef(0), "A");
  assert.equal(colRef(25), "Z");
  assert.equal(colRef(26), "AA");
  assert.equal(colRef(27), "AB");
});

test("κρατά όσα πεδία χωρούν στο «ένα-ένα» και λέει τι έμεινε απ' έξω", () => {
  const heads = Array.from({ length: 74 }, (_, i) => `Στήλη ${i + 1}`);
  const body = Array.from({ length: 50 }, (_, r) => heads.map((_, c) => `${r}-${c}`));
  const v = rawView("xml", heads, body, 50);
  assert.equal(v.cols.length, RAW_FIELDS, "ο πίνακας κόβεται στην οθόνη, τα δεδομένα όχι στις 12");
  assert.ok(RAW_FIELDS > RAW_COLS);
  assert.equal(v.rows.length, RAW_ROWS);
  assert.equal(v.rows[0].length, RAW_FIELDS);
  assert.equal(v.moreCols, 14);
  assert.equal(v.total, 50);
  assert.ok(v.wide, "74 στήλες: ξεκινά ένα-ένα");
});

test("κενή επικεφαλίδα κρατά τη θέση της και τα κελιά καθαρίζονται", () => {
  const v = rawView("xml", ["sku", "", "name"], [["  A1 ", "x", "Ψυγείο\n  Inox"]], 1);
  assert.deepEqual(v.cols.map((c) => c.head), ["sku", "Στήλη 2", "name"]);
  assert.deepEqual(v.rows[0], ["A1", "x", "Ψυγείο Inox"]);
  assert.equal(v.cols[0].ref, "", "στο XML δεν υπάρχουν γράμματα στηλών");
  assert.ok(!v.wide, "3 στήλες: ο πίνακας διαβάζεται");
});

test("τα σύμβολα του φυλλομετρητή γίνονται κανονικό κείμενο", () => {
  const v = rawView("pim", ["Description"], [["Ο&nbsp;σύγχρονος&nbsp;καταψύκτης&nbsp;Total&nbsp;No&nbsp;Frost &amp; Inverter"]], 1);
  assert.equal(v.rows[0][0], "Ο σύγχρονος καταψύκτης Total No Frost & Inverter");
});

test("τα κενά μετριούνται σε όλη την πηγή, όχι στις γραμμές που δείχνουμε", () => {
  const body = Array.from({ length: 100 }, (_, r) => ["κωδ" + r, r < 3 ? "Όνομα" : "", "", "49,90"]);
  const v = rawView("csv", ["Code", "Name", "Ισχύς", "Price"], body, 100, undefined, new Set(["ισχυσ"]));
  assert.deepEqual(v.gaps.map((g) => [g.head, g.empty, g.all]), [["Name", 97, false], ["Ισχύς", 100, true]], "τα βασικά πρώτα, μετά τα δικά μας χαρακτηριστικά");
  assert.equal(v.cols[3].empty, 0, "η τιμή δεν λείπει από κανένα");
  assert.equal(v.fields, 4);
});

test("δεν ζητάμε πεδία που δεν χρησιμοποιούμε πουθενά", () => {
  const body = Array.from({ length: 270 }, () => ["110.0324", "HOOD VEIL", "", "", ""]);
  const v = rawView("csv", ["Code", "Name", "IEC 61591 p=0", "Capac_IEC_inten", "Χρώμα"], body, 270, undefined, new Set(["χρωμα"]));
  assert.deepEqual(v.gaps.map((g) => g.head), ["Χρώμα"], "μόνο το δικό μας χαρακτηριστικό");
  assert.equal(v.gaps[0].role, null, "δικό μας χαρακτηριστικό: δεν έχει ρόλο βασικού");
  assert.equal(v.skipped, 2, "τα δύο εργοστασιακά μετρήθηκαν και σιώπησαν");
});

test("το μήνυμα προς τον προμηθευτή λέει τι λείπει, με τα δικά του ονόματα", () => {
  const body = Array.from({ length: 270 }, () => ["110.0324", "HOOD VEIL", ""]);
  const t = askText("Faber Greece Products.csv", rawView("csv", ["Code", "Name", "Τιμή"], body, 270));
  assert.ok(t.includes("«Faber Greece Products.csv»"), "αναγνωρίζει το αρχείο του");
  assert.ok(t.includes("«Τιμή»: ήρθε κενό σε όλα τα προϊόντα (270)."), "ίδιο όνομα, χωρίς περιττή παρένθεση");
  assert.ok(!t.includes("«Code»"), "ό,τι ήρθε σωστά δεν μπαίνει στο μήνυμα");
  assert.ok(!/φταί|λάθος σας/i.test(t), "χωρίς κατηγορίες");
});

test("το όνομα της στήλης του μένει, και δίπλα τι είναι για εμάς", () => {
  const body = Array.from({ length: 270 }, (_, i) => ["110.0324", i < 262 ? "https://x/1.jpg" : ""]);
  const v = rawView("csv", ["Code", "Gallery URL"], body, 270);
  assert.equal(v.gaps[0].role, "φωτογραφία");
  assert.ok(askText("Faber.csv", v).includes("«Gallery URL» (φωτογραφία): λείπει από 8 από τα 270 προϊόντα."));
});

test("πολλές διευθύνσεις σε ένα κελί δεν κόβονται στη μέση", () => {
  const two = "https://a.example/ALL/1000-1x1/PP001_110.0324.954.jpg, https://a.example/ALL/TE/PNG/TE001_110.0324.952.png";
  const v = rawView("csv", ["Gallery URL"], [[two]], 1);
  assert.deepEqual(v.rows[0][0].split("\n"), ["https://a.example/ALL/1000-1x1/PP001_110.0324.954.jpg", "https://a.example/ALL/TE/PNG/TE001_110.0324.952.png"]);
  const many = rawView("csv", ["x"], [[Array.from({ length: 9 }, (_, i) => `https://a.example/${i}.jpg`).join(", ")]], 1);
  assert.ok(many.rows[0][0].endsWith("…και 3 ακόμη"));
});
