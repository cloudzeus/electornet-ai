import { test } from "node:test";
import assert from "node:assert/strict";
import { boxnowQuote, boxnowWhy, compartmentFees, compartmentFor, DEFAULT_COMPARTMENT_FEES } from "./boxnow";

const F = DEFAULT_COMPARTMENT_FEES; // 1: 290, 2: 350, 3: 420

test("compartmentFor: το μικρότερο μέγεθος που δέχεται το δέμα, όπως κι αν γυρίσει", () => {
  assert.equal(compartmentFor({ dimsCm: [40, 30, 5], weightKg: 1 }, 20), 1); // 5 εκ. βάθος → μικρή
  assert.equal(compartmentFor({ dimsCm: [5, 30, 40], weightKg: 1 }, 20), 1); // ίδιο δέμα, άλλη σειρά πλευρών
  assert.equal(compartmentFor({ dimsCm: [40, 30, 12], weightKg: 1 }, 20), 2);
  assert.equal(compartmentFor({ dimsCm: [40, 30, 30], weightKg: 1 }, 20), 3);
  assert.equal(compartmentFor({ dimsCm: [60, 44, 20], weightKg: 1 }, 20), 3); // 60 ≤ 62 στη μεγάλη πλευρά
});

test("compartmentFor: δεν χωράει, βαρύ, ή άγνωστες διαστάσεις → null", () => {
  assert.equal(compartmentFor({ dimsCm: [70, 30, 10], weightKg: 1 }, 20), null); // 70 > 62
  assert.equal(compartmentFor({ dimsCm: [40, 30, 40], weightKg: 1 }, 20), 3); // γυρισμένο χωράει: 30 στο βάθος, 40 × 40 στο άνοιγμα
  assert.equal(compartmentFor({ dimsCm: [40, 40, 40], weightKg: 1 }, 20), null); // κύβος 40: καμία πλευρά κάτω από 36
  assert.equal(compartmentFor({ dimsCm: [40, 30, 5], weightKg: 25 }, 20), null); // πάνω από τα κιλά
  assert.equal(compartmentFor({ dimsCm: null, weightKg: 1 }, 20), null); // χωρίς διαστάσεις δεν μαντεύουμε
  assert.equal(compartmentFor({ dimsCm: [40, 30, 5], weightKg: null }, 20), 1); // άγνωστο βάρος δεν εμποδίζει
});

test("boxnowQuote: ένα δέμα ανά τεμάχιο — η χρέωση είναι άθροισμα θυρίδων, όχι σταθερή", () => {
  const one = boxnowQuote([{ qty: 1, dimsCm: [40, 30, 5], weightKg: 1 }], F, 20);
  assert.deepEqual(one, { fee: F[1], parcels: [{ size: 1, fee: F[1] }] });
  // τρία ίδια τεμάχια = τρεις θυρίδες
  assert.equal(boxnowQuote([{ qty: 3, dimsCm: [40, 30, 5], weightKg: 1 }], F, 20)!.fee, F[1] * 3);
  // μικτό καλάθι: μικρή + μεγάλη
  const mix = boxnowQuote([{ qty: 1, dimsCm: [40, 30, 5], weightKg: 1 }, { qty: 1, dimsCm: [40, 30, 30], weightKg: 2 }], F, 20)!;
  assert.equal(mix.fee, F[1] + F[3]);
  assert.equal(boxnowWhy(mix), "2 θυρίδες (1 μικρή, 1 μεγάλη)");
  assert.equal(boxnowWhy(one), "1 θυρίδα (1 μικρή)");
});

test("boxnowQuote: ένα τεμάχιο που δεν χωράει ακυρώνει όλο το καλάθι", () => {
  assert.equal(boxnowQuote([{ qty: 1, dimsCm: [40, 30, 5], weightKg: 1 }, { qty: 1, dimsCm: [90, 40, 30], weightKg: 2 }], F, 20), null);
  assert.equal(boxnowQuote([], F, 20), null);
});

test("compartmentFees: ευρώ των ρυθμίσεων → λεπτά, προεπιλογές όπου λείπουν", () => {
  assert.deepEqual(compartmentFees({ boxnowFeeS: "2.50", boxnowFeeM: 3, boxnowFeeL: "" }), { 1: 250, 2: 300, 3: F[3] });
  assert.deepEqual(compartmentFees({}), F);
  assert.deepEqual(compartmentFees({ boxnowFeeS: -5 }), F); // αρνητικό → προεπιλογή
});
