import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { AadeCompany } from "@/lib/aade/vat";
import { aadeIsActive, aadeLookupError, applicationFromAade, applyFlag, confirmOutcome, duplicateAfmBlocks, isMemberAfm } from "./apply-core";

const company = (over: Partial<AadeCompany> = {}): AadeCompany => ({
  afm: "094127893", name: "ΞΕΝΟΔΟΧΕΙΑΚΗ Α.Ε.", shortName: null, doyCode: "1104", doyDescr: "Δ.Ο.Υ. Α΄ ΑΘΗΝΩΝ",
  legalForm: "ΑΕ", address: "ΜΕΣΟΓΕΙΩΝ 64", zip: "11527", city: "ΑΘΗΝΑ", country: "GR",
  foundingDate: null, stopDate: null, profession: "ΞΕΝΟΔΟΧΕΙΟ", aadeStatus: "ΕΝΕΡΓΟΣ ΑΦΜ", aadeFirmKind: null,
  isActive: true, activities: [{ code: "55101", descr: "ΞΕΝΟΔΟΧΕΙΑ", kind: "PRIMARY" }], source: "soap", ...over,
});
const contact = { firstName: " Μαρία ", lastName: "Παπά", email: "M.Papa@Hotel.GR ", phone: "2107709247" };

test("χαρτογράφηση μητρώου σε αίτηση", () => {
  const a = applicationFromAade(company(), contact);
  assert.equal(a.afm, "094127893");
  assert.equal(a.company, "ΞΕΝΟΔΟΧΕΙΑΚΗ Α.Ε.");
  assert.equal(a.doy, "Δ.Ο.Υ. Α΄ ΑΘΗΝΩΝ");
  assert.equal(a.activity, "ΞΕΝΟΔΟΧΕΙΟ");
  assert.equal(a.street, "ΜΕΣΟΓΕΙΩΝ 64");
  assert.equal(a.zip, "11527");
  assert.equal(a.city, "ΑΘΗΝΑ");
  assert.equal(a.firstName, "Μαρία");
  assert.equal(a.email, "m.papa@hotel.gr");
});

test("ανενεργή επιχείρηση απορρίπτεται", () => {
  assert.equal(aadeIsActive(company()), true);
  assert.equal(aadeIsActive(company({ isActive: false, aadeStatus: "ΜΗ ΕΝΕΡΓΟΣ ΑΦΜ" })), false);
  assert.equal(aadeIsActive(company({ stopDate: "2024-01-31" })), false);
});

test("ΑΦΜ μέλους σημαίνεται", () => {
  assert.equal(isMemberAfm("094127893", new Set(["094127893"])), true);
  assert.equal(isMemberAfm(" 094127893 ", new Set(["094127893"])), true);
  assert.equal(isMemberAfm("999999999", new Set(["094127893"])), false);
});

test("δεύτερη αίτηση για ΑΦΜ που κρατά ήδη άλλος B2B μπλοκάρεται", () => {
  assert.equal(duplicateAfmBlocks("094127893", [{ vatNumber: "094127893", b2bStatus: "approved" }]), true);
  assert.equal(duplicateAfmBlocks("094127893", [{ vatNumber: "094127893", b2bStatus: "pending" }]), true);
  assert.equal(duplicateAfmBlocks("094127893", [{ vatNumber: "094127893", b2bStatus: null }]), false);
  assert.equal(duplicateAfmBlocks("094127893", [{ vatNumber: "094127893", b2bStatus: "rejected" }]), false);
  assert.equal(duplicateAfmBlocks("094127893", []), false);
});

test("το κλικ δεύτερη φορά δεν φτιάχνει δεύτερο πελάτη", () => {
  assert.equal(confirmOutcome(null), "create");
  assert.equal(confirmOutcome({ customerId: "c1", b2bStatus: null }), "flag");
  assert.equal(confirmOutcome({ customerId: "c1", b2bStatus: "pending" }), "already");
  assert.equal(confirmOutcome({ customerId: "c1", b2bStatus: "approved" }), "already");
});

test("όταν το μητρώο δεν απαντά, η αίτηση δεν περνά", () => {
  assert.equal(aadeLookupError({ ok: false, code: "AADE_UNREACHABLE", message: "" }), "Δεν μπορέσαμε να ελέγξουμε το ΑΦΜ στο μητρώο της ΑΑΔΕ. Δοκίμασε ξανά σε λίγο.");
  assert.equal(aadeLookupError({ ok: false, code: "NOT_FOUND", message: "" }), "Το ΑΦΜ δεν βρέθηκε στο μητρώο της ΑΑΔΕ.");
  assert.equal(aadeLookupError({ ok: true, company: company() }), null);
});

/* ---------- Τελικός έλεγχος κλαδιού: ευρήματα 1 και 3 ---------- */

test("μετά από απόρριψη, νέα αίτηση ξαναμπαίνει σε εκκρεμότητα", () => {
  assert.equal(confirmOutcome({ customerId: "c1", b2bStatus: "rejected" }), "flag");
});

test("ΑΦΜ μέλους ή διπλό: η αίτηση συνεχίζει με προειδοποίηση για το προσωπικό", () => {
  assert.match(applyFlag({ isMember: true, duplicate: false }) ?? "", /μέλος/);
  assert.match(applyFlag({ isMember: false, duplicate: true }) ?? "", /ΑΦΜ/);
  assert.equal(applyFlag({ isMember: false, duplicate: false }), null);
});

/** Φρουρός: η απάντηση στον χρήστη είναι μία και μόνη — και πάντα μετά την αποστολή του email. */
test("κάθε αίτηση που περνά τον ΑΑΔΕ στέλνει σύνδεσμο επιβεβαίωσης", () => {
  const src = readFileSync(join(import.meta.dirname, "apply.ts"), "utf8");
  assert.equal(src.match(/return SAME_ANSWER/g)?.length, 1, "η ροή κόβεται πριν το email για κάποια αίτηση");
});
