import { test } from "node:test";
import assert from "node:assert/strict";
import { uniformValue, valueChanges, ENUM_MAX } from "./value-uniform";
import { valueNorm } from "./value-match";

const ex = (...xs: [string, number][]) => xs.map(([value, count]) => ({ value, count }));
const COLOUR = ex(["Μαύρο", 207], ["Black", 55], ["Λευκό", 410], ["White", 45]);
const CLASS = ex(["E", 78], ["Ε", 14], ["F", 30]);
const COOL = ex(["Συμβατικός", 18], ["Στατικός", 16], ["Total No Frost", 15]);

test("γράφεται η συχνότερη δική μας μορφή της ίδιας τιμής", () => {
  assert.deepEqual(uniformValue("Χρώμα", "BLACK", COLOUR), { value: "Μαύρο", changed: true, isNew: false, ours: 262 });
  assert.equal(uniformValue("Ενεργειακή Κλάση", "Ε", CLASS).value, "E");
  assert.equal(uniformValue("Τύπος Ψύξης", "TOTAL NO FROST", COOL).value, "Total No Frost");
  assert.equal(uniformValue("Dual Sim", "Yes", ex(["Ναι", 656], ["ΝΑΙ", 1])).value, "Ναι");
  assert.equal(uniformValue("Χρώμα", "Μαύρο", COLOUR).changed, false);
});

test("ζεύγος ίντσες / εκατοστά σε χαρακτηριστικό με ίντσες: το πρώτο μέρος με τη δική μας κατάληξη", () => {
  const SIZE = ex(["55″", 30], ["75″", 12]);
  assert.deepEqual(uniformValue("Εύρος Οθόνης", "75 / 190", SIZE), { value: "75″", changed: true, isNew: false, ours: 12 });
  assert.equal(uniformValue("Εύρος Οθόνης", "115 / 292", SIZE).value, "115″");
  assert.equal(uniformValue("Βάρος", "99,8 / 229,3", ex(["10 kg", 3])).value, "99,8 / 229,3"); // όχι ίντσες: όπως είναι
});

test("νέα τιμή: κανονική μορφή, σημαία «νέα», πρόταση από αβέβαιο συνώνυμο", () => {
  assert.deepEqual(uniformValue("Τεχνολογία Panel", "RGB-Mini LED", ex(["LED", 20], ["QLED", 9])), { value: "RGB-Mini LED", changed: false, isNew: true });
  assert.deepEqual(uniformValue("Ρυθμός", "50Hz", []), { value: "50 Hz", changed: true, isNew: true });
  assert.equal(uniformValue("Τύπος Ψύξης", "Συμβατική", COOL).proposal, "Στατικός");
});

test("απόφαση του χρήστη (μνήμη ή αυτό το αρχείο) μετρά πρώτη", () => {
  const u = uniformValue("Τεχνολογία Panel", "RGB-Mini LED", ex(["Mini LED", 4]), { [valueNorm("RGB-Mini LED")]: "Mini LED" });
  assert.deepEqual(u, { value: "Mini LED", changed: true, isNew: false, chosen: true });
});

test("πίνακας τιμών: μετατροπές με ομαδοποίηση και νέες τιμές μόνο σε απαριθμητά", () => {
  const r = valueChanges("Χρώμα", ["Black", "BLACK", "Μαύρο", "Fuchsia"], COLOUR, {}, 4);
  assert.deepEqual(r.conversions, [{ to: "Μαύρο", from: ["Black", "BLACK"], ours: 262 }]);
  assert.deepEqual(r.fresh, [{ value: "Fuchsia", norm: valueNorm("Fuchsia") }]);
  // πολλές διαφορετικές δικές μας τιμές (ελεύθερο κείμενο): μόνο μορφή, καμία ερώτηση
  assert.deepEqual(valueChanges("Χωρητικότητα", ["999 GB"], ex(["128 GB", 1]), {}, ENUM_MAX + 1).fresh, []);
});
