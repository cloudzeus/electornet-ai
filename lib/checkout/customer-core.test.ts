import { test } from "node:test";
import assert from "node:assert/strict";
import { guestCustomerData, newsletterConsent } from "./customer-core";

test("guestCustomerData: email πεζά, κινητό στο mobile, καρτέλα χωρίς κωδικό και χωρίς newsletter", () => {
  const d = guestCustomerData({ firstName: " Μαρία ", lastName: "Παππά ", phone: "+30 694 123 4567" }, " Maria@Example.GR ");
  assert.deepEqual(d, { email: "maria@example.gr", firstName: "Μαρία", lastName: "Παππά", mobile: "6941234567", phone: null, phoneKey: "6941234567", source: "web", tags: ["αγορά-επισκέπτη"] });
  assert.ok(!("passwordHash" in d) && !("newsletter" in d));
});

test("guestCustomerData: σταθερό τηλέφωνο στο phone", () => {
  const d = guestCustomerData({ firstName: "Α", lastName: "Β", phone: "2101234567" }, "a@b.gr");
  assert.equal(d.mobile, null);
  assert.equal(d.phone, "2101234567");
  assert.equal(d.phoneKey, "2101234567");
});

test("newsletterConsent: μόνο το ρητό true είναι συγκατάθεση", () => {
  assert.equal(newsletterConsent(true), true);
  for (const v of [false, undefined, null, "true", "false", 1, "on", {}]) assert.equal(newsletterConsent(v), false);
});
