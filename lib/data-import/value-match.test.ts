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
