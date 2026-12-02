import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeSources, isEnergyKey, primaryEnergyKey } from "./merge-sources";

const KL = "Ενεργειακή κλάση";

test("mergeSources: η τρέχουσα μη κενή τιμή του είδους νικά τα πάντα", () => {
  const r = mergeSources({ Χωρητικότητα: "9 kg", [KL]: "A" }, [
    { source: "icecat", specs: { Χωρητικότητα: "8 kg", [KL]: "B" } },
    { source: "file", specs: { Χωρητικότητα: "10 kg" } },
    { source: "eprel", specs: { [KL]: "C" } },
  ]);
  assert.equal(r.specs.Χωρητικότητα, "9 kg");
  assert.equal(r.specs[KL], "A");
  assert.deepEqual(r.from, {});
  assert.deepEqual(r.conflicts, []);
});

test("mergeSources: κενή τρέχουσα τιμή δεν μετρά· αρχείο > Icecat", () => {
  const r = mergeSources({ Χωρητικότητα: "  " }, [
    { source: "icecat", specs: { Χωρητικότητα: "8 kg", Στροφές: "1400" } },
    { source: "file", specs: { Χωρητικότητα: "9 kg" } },
  ]);
  assert.equal(r.specs.Χωρητικότητα, "9 kg");
  assert.equal(r.from.Χωρητικότητα, "file");
  assert.equal(r.specs.Στροφές, "1400");
  assert.equal(r.from.Στροφές, "icecat");
});

test("mergeSources: EPREL > Icecat στην ενεργειακή κλάση (με όποια σειρά κι αν έρθουν τα επίπεδα)", () => {
  const r = mergeSources({}, [{ source: "icecat", specs: { [KL]: "B" } }, { source: "eprel", specs: { [KL]: "A" } }]);
  assert.equal(r.specs[KL], "A");
  assert.equal(r.from[KL], "eprel");
});

test("mergeSources: αρχείο «A» και EPREL «B» → conflicts, κρατά «A»", () => {
  const r = mergeSources({}, [{ source: "eprel", specs: { [KL]: "B" } }, { source: "file", specs: { [KL]: "A" } }]);
  assert.equal(r.specs[KL], "A");
  assert.equal(r.from[KL], "file");
  assert.deepEqual(r.conflicts, [{ spec: KL, file: "A", eprel: "B" }]);
});

test("mergeSources: ίδια κλάση γραμμένη αλλιώς (ελληνικό Α, πεζά, κενά) δεν είναι διαφωνία", () => {
  const r = mergeSources({}, [{ source: "file", specs: { [KL]: "Α " } }, { source: "eprel", specs: { [KL]: "a" } }]);
  assert.deepEqual(r.conflicts, []);
});

test("mergeSources: διαφωνία σε μη ενεργειακό χαρακτηριστικό δεν είναι conflict", () => {
  const r = mergeSources({}, [{ source: "file", specs: { Στροφές: "1200" } }, { source: "eprel", specs: { Στροφές: "1400" } }]);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.specs.Στροφές, "1200");
});

test("mergeSources: μόνο Icecat → from = icecat", () => {
  const r = mergeSources({}, [{ source: "icecat", specs: { Βάρος: "60 kg" } }]);
  assert.deepEqual(r.specs, { Βάρος: "60 kg" });
  assert.deepEqual(r.from, { Βάρος: "icecat" });
});

test("isEnergyKey: οι ίδιες γραφές με το energyFromSpecs", () => {
  for (const k of ["Ενεργειακή κλάση", "Κλάση ενεργειακής απόδοσης", "Ενεργειακή Kλάση", "Τάξη ενεργειακής απόδοσης", "Ενεργειακή σήμανση"]) assert.equal(isEnergyKey(k), true, k);
  for (const k of ["Κλάση θορύβου", "Ενεργειακή κατανάλωση", "Χωρητικότητα"]) assert.equal(isEnergyKey(k), false, k);
});

test("primaryEnergyKey: μόνο το κύριο χαρακτηριστικό, χωρίς προσδιορισμό (SDR/HDR/στεγνώματος)", () => {
  assert.equal(primaryEnergyKey(["Ενεργειακή κλάση SDR", "Ενεργειακή κλάση", "Ενεργειακή κλάση HDR"]), "Ενεργειακή κλάση");
  assert.equal(primaryEnergyKey(["Χωρητικότητα", "Κλάση ενεργειακής απόδοσης"]), "Κλάση ενεργειακής απόδοσης");
  assert.equal(primaryEnergyKey(["Ενεργειακή κλάση στεγνώματος", "Ενεργειακή κλάση πλύσης"]), null);
  assert.equal(primaryEnergyKey(["Ενεργειακή κλάση (SDR)"]), null);
  assert.equal(primaryEnergyKey([]), null);
});
