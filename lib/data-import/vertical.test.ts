import test from "node:test";
import assert from "node:assert/strict";
import { foldVertical } from "./vertical";

const block = (name: string, pairs: [string, string][]) => [[name, name], ...pairs.map(([l, v]) => [l, v])];
const sheet = (...blocks: string[][][]) => blocks.flatMap((b, i) => (i ? [[], ...b] : b));

test("κάθετος κατάλογος → μία γραμμή ανά προϊόν, ετικέτες = στήλες", () => {
  const m = sheet(
    block("Κλιματιστικό 24k", [["Btu/h", "23385"], ["Κλάση", "A++"], ["Ψυκτικό", "R32"]]),
    block("Κλιματιστικό 18k", [["Btu/h", "17743"], ["Κλάση", "A++"], ["Ψυκτικό", "R32"]]),
  );
  const out = foldVertical(m);
  assert.ok(out);
  assert.deepEqual(out.matrix[0], ["Όνομα", "Btu/h", "Κλάση", "Ψυκτικό"]);
  assert.deepEqual(out.matrix[1], ["Κλιματιστικό 24k", "23385", "A++", "R32"]);
  assert.deepEqual(out.matrix[2], ["Κλιματιστικό 18k", "17743", "A++", "R32"]);
  assert.deepEqual([out.products, out.labels], [2, 3]);
});

test("ετικέτα που έχει μόνο ένα προϊόν → στήλη με κενό στα υπόλοιπα", () => {
  const out = foldVertical(sheet(
    block("Α", [["Btu/h", "1"], ["Κλάση", "A"], ["Μόνο εδώ", "ναι"]]),
    block("Β", [["Btu/h", "2"], ["Κλάση", "B"]]),
  ));
  assert.deepEqual(out?.matrix[0], ["Όνομα", "Btu/h", "Κλάση", "Μόνο εδώ"]);
  assert.deepEqual(out?.matrix[2], ["Β", "2", "B", ""]);
});

test("τίτλος στην κορυφή πετιέται, τα προϊόντα μένουν", () => {
  const out = foldVertical([["Τιμοκατάλογος 2026", ""], [], ...sheet(
    block("Α", [["Btu/h", "1"], ["Κλάση", "A"]]),
    block("Β", [["Btu/h", "2"], ["Κλάση", "B"]]),
    block("Γ", [["Btu/h", "3"], ["Κλάση", "C"]]),
  )]);
  assert.equal(out?.products, 3);
});

test("ετικέτα δύο φορές στο ίδιο μπλοκ → κρατιέται η πρώτη τιμή", () => {
  const out = foldVertical(sheet(
    block("Α", [["Κλάση", "A"], ["Κλάση", "B"], ["Btu/h", "1"]]),
    block("Β", [["Κλάση", "C"], ["Btu/h", "2"]]),
  ));
  assert.deepEqual(out?.matrix[1], ["Α", "A", "1"]);
});

test("κανονική οριζόντια λίστα δύο στηλών → null (οι τιμές δεν επαναλαμβάνονται ως ετικέτες)", () => {
  const m = [["Κωδικός", "Τιμή"], ...Array.from({ length: 20 }, (_, i) => [`K${i}`, String(i)])];
  assert.equal(foldVertical(m), null);
});

test("τρεις στήλες → null", () => {
  const out = foldVertical(sheet(
    [["Α", "Α", "x"], ["Btu/h", "1", ""], ["Κλάση", "A", ""]],
    [["Β", "Β", "y"], ["Btu/h", "2", ""], ["Κλάση", "B", ""]],
  ));
  assert.equal(out, null);
});

test("ένα μόνο μπλοκ → null", () => {
  assert.equal(foldVertical(block("Α", [["Btu/h", "1"], ["Κλάση", "A"]])), null);
});

test("ίδιο όνομα σε όλα τα μπλοκ → null (δεν είναι προϊόντα)", () => {
  assert.equal(foldVertical(sheet(
    block("Σύνολο", [["Α", "1"], ["Β", "2"]]),
    block("Σύνολο", [["Α", "3"], ["Β", "4"]]),
  )), null);
});

test("known: φύλλο με ένα προϊόν περνά με τις ετικέτες άλλου φύλλου του ίδιου αρχείου", () => {
  const one = block("Μόνο ένα", [["Btu/h", "1"], ["Κλάση", "A"]]);
  assert.equal(foldVertical(one), null);
  assert.equal(foldVertical(one, { known: new Set(["Btu/h", "Κλάση"]) })?.products, 1);
});

test("known: τιμοκατάλογος δύο στηλών στο ίδιο αρχείο δεν γυρίζει (οι κωδικοί του δεν είναι γνωστές ετικέτες)", () => {
  const m = [["Κωδικός", "Τιμή"], ...Array.from({ length: 20 }, (_, i) => [`K${i}`, String(i)])];
  assert.equal(foldVertical(m, { known: new Set(["Btu/h", "Κλάση"]) }), null);
});
