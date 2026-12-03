import { test } from "node:test";
import assert from "node:assert/strict";
import { valueNorm, matchValue } from "./value-match";

test("valueNorm: ομόγλυφα, μονάδες, δεκαδικά", () => {
  assert.equal(valueNorm("Α+++"), valueNorm("A+++"));
  assert.equal(valueNorm("9kg"), "9 kg");
  assert.equal(valueNorm("9,0 kg"), "9 kg");
  assert.equal(valueNorm("9,50"), "9.5");
  assert.equal(valueNorm("  Λευκό  "), valueNorm("λευκο"));
});
test("matchValue", () => {
  assert.deepEqual(matchValue("Α+++", ["A++", "A+++"], {}), { option: "A+++", how: "normalized" });
  assert.deepEqual(matchValue("9kg", ["8 kg", "9 kg"], {}), { option: "9 kg", how: "normalized" });
  assert.deepEqual(matchValue(" Λευκό ", ["Λευκό"], {}), { option: "Λευκό", how: "exact" });
  assert.deepEqual(matchValue("Bianco", ["Λευκό", "Μαύρο"], { [valueNorm("Bianco")]: "Λευκό" }), { option: "Λευκό", how: "memory" });
  assert.deepEqual(matchValue("Bianco", ["Μαύρο"], { [valueNorm("Bianco")]: "Λευκό" }), { option: null, how: "none" }); // η μνήμη δείχνει επιλογή που δεν υπάρχει
  assert.deepEqual(matchValue("Πράσινο", ["Λευκό"], {}), { option: null, how: "none" });
  assert.equal(matchValue("ε", ["Ε", "E"], {}).how, "none"); // δύο επιλογές με ίδια κανονικοποίηση
});
test("matchValue: μονάδες με διαφορά πεζών/κεφαλαίων δεν ταυτίζονται", () => {
  assert.equal(matchValue("5 mW", ["5 MW"], {}).how, "none");
  assert.equal(matchValue("500 MB", ["500 Mb"], {}).how, "none");
  assert.deepEqual(matchValue("9kg", ["9 kg"], {}), { option: "9 kg", how: "normalized" });
});
test("matchValue: χιλιάδες και υποδιαστολή", () => {
  assert.equal(matchValue("1.200 rpm", ["1200 rpm"], {}).option, "1200 rpm");
  assert.equal(matchValue("2.000 W", ["2 W"], {}).how, "none");
  assert.equal(matchValue("9,5", ["9.5"], {}).option, "9.5");
});
test("matchValue: «0.500» δεν είναι χιλιάδες", () => {
  assert.equal(matchValue("0.500 kg", ["0.5 kg"], {}).option, "0.5 kg");
  assert.equal(matchValue("1.200 rpm", ["1200 rpm"], {}).option, "1200 rpm");
  assert.equal(valueNorm("10.500"), "10500");
});
