import { test } from "node:test";
import assert from "node:assert/strict";
import { inRanges, isIncomingDeposit, orderNumbersIn, VIVA_WEBHOOK_IPS } from "./bank-deposit-core";

test("μόνο εισερχόμενες ολοκληρωμένες καταθέσεις", () => {
  const base = { WalletTransactionId: "w1", Amount: 205.94, StatusId: "F", SubTypeId: 25 };
  assert.equal(isIncomingDeposit(base), true);
  assert.equal(isIncomingDeposit({ ...base, SubTypeId: 140, Tag: "PayinIris" }), true);
  assert.equal(isIncomingDeposit({ ...base, Amount: -205.94 }), false);
  assert.equal(isIncomingDeposit({ ...base, StatusId: "A" }), false);
  assert.equal(isIncomingDeposit({ ...base, SubTypeId: 83 }), false);
  assert.equal(isIncomingDeposit({ ...base, SubTypeId: 140, Tag: "PayInIbanReversal" }), false);
});

test("αριθμός παραγγελίας όπως τον γράφει ο πελάτης", () => {
  assert.deepEqual(orderNumbersIn("ΤΡΑΚΑΚΗΣ ΔΗΜ. EUR-20261202-0009"), ["EUR-20261202-0009"]);
  assert.deepEqual(orderNumbersIn("eur 20261202 0010", "202612020010"), ["EUR-20261202-0010"]);
  assert.deepEqual(orderNumbersIn("ΠΑΡΑΓΓΕΛΙΑ 20261202-0009 ΚΑΙ 20261202-0010"), ["EUR-20261202-0009", "EUR-20261202-0010"]);
  assert.deepEqual(orderNumbersIn("IBAN GR0905700000000000000008139", null), []);
  assert.deepEqual(orderNumbersIn("ΠΛΗΡΩΜΗ 0009"), []);
});

test("μόνο διευθύνσεις της Viva", () => {
  assert.equal(inRanges("51.138.37.238", VIVA_WEBHOOK_IPS.live), true);
  assert.equal(inRanges("40.127.253.120", VIVA_WEBHOOK_IPS.live), true);
  assert.equal(inRanges("40.127.253.128", VIVA_WEBHOOK_IPS.live), false);
  assert.equal(inRanges("84.254.60.118", VIVA_WEBHOOK_IPS.live), false);
  assert.equal(inRanges(null, VIVA_WEBHOOK_IPS.live), false);
  assert.equal(inRanges("::1", VIVA_WEBHOOK_IPS.live), false);
});
