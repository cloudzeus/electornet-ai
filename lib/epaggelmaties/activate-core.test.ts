import { test } from "node:test";
import assert from "node:assert/strict";
import { erpOutcome, isMemberCard, needsActivation } from "./activate-core";

test("ήδη ενεργοποιημένος δεν ξαναστέλνεται", () => {
  assert.equal(needsActivation({ b2bStatus: "approved", erpTrdr: "1842" }), false);
});

test("εγκεκριμένος χωρίς ERP θέλει ενεργοποίηση", () => {
  assert.equal(needsActivation({ b2bStatus: "approved", erpTrdr: null }), true);
});

test("μη εγκεκριμένος δεν ενεργοποιείται ποτέ", () => {
  assert.equal(needsActivation({ b2bStatus: "pending", erpTrdr: null }), false);
  assert.equal(needsActivation({ b2bStatus: null, erpTrdr: null }), false);
});

test("TRDR που το κρατά άλλος πελάτης δίνει conflict", () => {
  assert.equal(erpOutcome({ found: "1842", takenByOther: true }), "conflict");
});

test("καρτέλα μέλους δεν δένεται", () => {
  assert.equal(erpOutcome({ found: "900", isMember: true }), "member");
  assert.equal(erpOutcome({ found: "900", isMember: true, takenByOther: true }), "member");
});

test("καθαρή καρτέλα δένεται, καμία καρτέλα → νέα ή ουρά", () => {
  assert.equal(erpOutcome({ found: "1842" }), "linked");
  assert.equal(erpOutcome({ found: null, canWrite: true }), "created");
  assert.equal(erpOutcome({ found: null }), "queued");
});

test("κάρτα μέλους: τιμολογιακή 100/110/200/210 ή εμπορική 1–4", () => {
  assert.equal(isMemberCard({ prcCategory: "110", trdBusiness: "" }), true);
  assert.equal(isMemberCard({ prcCategory: "", trdBusiness: "3" }), true);
  assert.equal(isMemberCard({ prcCategory: "", trdBusiness: "50" }), false);
  assert.equal(isMemberCard({ prcCategory: "", trdBusiness: "" }), false);
});

/** Εύρημα 2: κενή απάντηση GetTable ΔΕΝ σημαίνει «καθαρή καρτέλα» — δεν δένεται τυφλά. */
test("όταν δεν ξέρουμε τι καρτέλα είναι, δεν γίνεται σύνδεση", () => {
  assert.equal(erpOutcome({ found: "1842", isMember: false, takenByOther: false, cardUnknown: true }), "conflict");
  assert.equal(erpOutcome({ found: "1842", isMember: false, takenByOther: false, cardUnknown: false }), "linked");
});
