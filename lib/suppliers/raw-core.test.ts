import assert from "node:assert/strict";
import test from "node:test";
import { colRef, rawView, RAW_COLS, RAW_FIELDS, RAW_ROWS } from "./raw-core";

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
