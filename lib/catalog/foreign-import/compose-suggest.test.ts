import { test } from "node:test";
import assert from "node:assert/strict";
import { proposeNameCompose } from "./compose-suggest";
import { composeValue, type ComposePart } from "./core";

// Επινοημένα δεδομένα: στήλες 0 = Περιγραφή, 1 = Μοντέλο, 2 = Σύντομη περιγραφή · μάρκα «Acme»
const row = (name: string, model: string, brand = "Acme", short = "") => ({ line: [name, model, short], brand });

test("όνομα χωρίς μάρκα και μοντέλο → πρόταση «όνομα + μάρκα + μοντέλο» με πριν → μετά", () => {
  const p = proposeNameCompose({ nameCol: 0, descCol: null, modelCol: 1, rows: [row("Πλυντήριο ρούχων 8kg", "AX-410-B"), row("Στεγνωτήριο 9kg", "AX-520"), row("Ψυγείο", "AX-900")] });
  assert.deepEqual(p?.field, { target: { kind: "field", key: "name" }, parts: [{ kind: "col", col: 0 }, { kind: "brand" }, { kind: "col", col: 1 }] });
  assert.equal(p?.before, "Πλυντήριο ρούχων 8kg");
  assert.equal(p?.after, "Πλυντήριο ρούχων 8kg Acme AX-410-B");
  assert.equal(p?.why, "Στις πρώτες γραμμές το όνομα δεν γράφει τη μάρκα σε 3 από 3 και το μοντέλο σε 3 από 3 είδη.");
});

test("προστίθεται μόνο ό,τι λείπει: όνομα που έχει ήδη τη μάρκα παίρνει μόνο το μοντέλο", () => {
  const p = proposeNameCompose({ nameCol: 0, descCol: null, modelCol: 1, rows: [row("ACME Πλυντήριο 8kg", "AX-410-B"), row("Στεγνωτήριο acme 9kg", "AX-520")] });
  assert.deepEqual(p?.field.parts, [{ kind: "col", col: 0 }, { kind: "col", col: 1 }]);
  assert.equal(p?.after, "ACME Πλυντήριο 8kg AX-410-B");
});

test("πλήρες όνομα → καμία πρόταση (το μοντέλο μετρά και με άλλα διαχωριστικά, η μάρκα μόνο ως ολόκληρη λέξη)", () => {
  assert.equal(proposeNameCompose({ nameCol: 0, descCol: null, modelCol: 1, rows: [row("Acme Πλυντήριο AX 410B", "AX-410-B"), row("Στεγνωτήριο ACME AX520", "AX-520")] }), null);
  // «LG» μέσα στο «Bulgaria» δεν είναι μάρκα στο όνομα
  const p = proposeNameCompose({ nameCol: 0, descCol: null, modelCol: null, rows: [row("Ψυγείο Bulgaria", "", "LG")] });
  assert.deepEqual(p?.field.parts, [{ kind: "col", col: 0 }, { kind: "brand" }]);
});

test("εξαίρεση ενός είδους δεν φέρνει πρόταση· κενές γραμμές δεν μετρούν", () => {
  const rows = [row("Acme Πλυντήριο AX-410-B", "AX-410-B"), row("Acme Στεγνωτήριο AX-520", "AX-520"), row("Ψυγείο", "AX-900"), row("", "AX-901")];
  assert.equal(proposeNameCompose({ nameCol: 0, descCol: null, modelCol: 1, rows }), null);
});

test("χωρίς στήλη «Όνομα»: βάση η σύντομη περιγραφή· χωρίς καμία βάση, τίποτα", () => {
  const p = proposeNameCompose({ nameCol: null, descCol: 2, modelCol: 1, rows: [row("", "AX-410-B", "Acme", "Πλυντήριο ρούχων 8kg")] });
  assert.deepEqual(p?.field.parts, [{ kind: "col", col: 2 }, { kind: "brand" }, { kind: "col", col: 1 }]);
  assert.equal(p?.before, "");
  assert.equal(p?.after, "Πλυντήριο ρούχων 8kg Acme AX-410-B");
  assert.match(p!.why, /^Το αρχείο δεν έχει στήλη για το όνομα/);
  assert.equal(proposeNameCompose({ nameCol: null, descCol: null, modelCol: 1, rows: [row("", "AX-410-B")] }), null);
});

test("σύνθετο όνομα: ό,τι γράφει ήδη το όνομα δεν ξαναγράφεται· στα άλλα πεδία τα κομμάτια μένουν όλα", () => {
  const parts: ComposePart[] = [{ kind: "col", col: 0 }, { kind: "brand" }, { kind: "col", col: 1 }];
  assert.equal(composeValue(parts, ["Πλυντήριο ρούχων 8kg", "AX-410-B"], "Acme", true), "Πλυντήριο ρούχων 8kg Acme AX-410-B");
  assert.equal(composeValue(parts, ["Acme Απορροφητήρας 60cm AX 60S", "AX-60S"], "Acme", true), "Acme Απορροφητήρας 60cm AX 60S");
  // και με τη μάρκα πρώτη
  assert.equal(composeValue([{ kind: "brand" }, { kind: "col", col: 0 }], ["ACME Φούρνος 71L"], "Acme", true), "ACME Φούρνος 71L");
  // σταθερό κείμενο και επαναλαμβανόμενες τιμές άλλων πεδίων (π.χ. διαστάσεις) δεν κόβονται
  assert.equal(composeValue([{ kind: "col", col: 0 }, { kind: "text", text: "x" }, { kind: "col", col: 1 }, { kind: "text", text: "x" }, { kind: "col", col: 2 }], ["60", "60", "85"], ""), "60 x 60 x 85");
  assert.equal(composeValue([{ kind: "col", col: 0 }, { kind: "col", col: 1 }], ["60", "60"], "", true), "60");
});
