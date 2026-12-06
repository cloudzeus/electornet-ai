import { test } from "node:test";
import assert from "node:assert/strict";
import { contactError, contactFields, toErpCoords, toErpContact, toErpContactLink } from "./contacts-core";

const base = { firstName: "Νίκος", lastName: "Βλάχος", role: "Υπεύθυνος προμηθειών", email: "N.Vlachos@Aigaio.gr", phone: null, mobile: "6971 440 215", isPrimary: true };

test("η επαφή θέλει ονοματεπώνυμο και έναν τρόπο επικοινωνίας", () => {
  assert.equal(contactError(base), null);
  assert.match(contactError({ ...base, lastName: "  " }) ?? "", /επώνυμο/);
  assert.match(contactError({ ...base, email: null, phone: null, mobile: null }) ?? "", /επικοινωνίας/);
  assert.match(contactError({ ...base, email: "οχι-email" }) ?? "", /email/);
});

test("τα στοιχεία καθαρίζονται πριν αποθηκευτούν", () => {
  const f = contactFields(base);
  assert.equal(f.email, "n.vlachos@aigaio.gr");
  assert.equal(f.mobile, "6971 440 215");
  assert.equal(f.phone, null);
});

test("η επαφή πάει στο SoftOne ως «Out», όχι ως εργαζόμενος", () => {
  const r = toErpContact({ ...contactFields(base), s1Prsn: null });
  assert.equal(r.TPRSN, "0");
  assert.equal(r.NAME, "Νίκος");
  assert.equal(r.NAME2, "Βλάχος");
  assert.equal(r.MOBILEPHONE, "6971 440 215");
  assert.equal("PHONE1" in r, false, "κενό τηλέφωνο δεν στέλνεται");
  assert.equal("PRSN" in r, false, "νέα επαφή δεν στέλνει κλειδί");
  assert.equal(toErpContact({ ...contactFields(base), s1Prsn: 4471 }).PRSN, 4471);
});

test("η επαφή δένεται με τον συναλλασσόμενο", () => {
  assert.deepEqual(toErpContactLink("10482"), [{ LINENUM: 9000001, TRDR: 10482, ISACTIVE: "1" }]);
});

test("συντεταγμένες: έξι δεκαδικά, τίποτα όταν λείπουν", () => {
  assert.deepEqual(toErpCoords(37.4412, 25.3256), { LATITUDE: "37.441200", LONGITUDE: "25.325600" });
  assert.deepEqual(toErpCoords(null, 25.3), {});
  assert.deepEqual(toErpCoords(37.4, undefined), {});
});
