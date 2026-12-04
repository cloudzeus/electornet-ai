import { test } from "node:test";
import assert from "node:assert/strict";
import { bannerState, clickRate, textIssues } from "./campaign-status-core";

const now = new Date("2026-12-04T10:00:00Z");
// Cyber Week: λήγει Κυριακή 6 Δεκ 23:59 ώρα Ελλάδας
const cw = { endsAt: new Date("2026-12-06T21:59:00Z"), coupons: [] as string[], products: 195 };

test("κατάσταση banner: ίδιο φίλτρο με το site", () => {
  const a = { status: "active", startsAt: null, endsAt: null, promoLive: null };
  assert.equal(bannerState(a, now), "live");
  assert.equal(bannerState({ ...a, status: "draft" }, now), "draft");
  assert.equal(bannerState({ ...a, status: "paused" }, now), "paused");
  assert.equal(bannerState({ ...a, endsAt: new Date("2026-11-30T21:59:00Z") }, now), "expired"); // Black Friday: «ενεργό» αλλά έληξε
  assert.equal(bannerState({ ...a, startsAt: new Date("2026-12-10") }, now), "scheduled");
  assert.equal(bannerState({ ...a, promoLive: false }, now), "blocked");
  assert.equal(bannerState({ ...a, promoLive: true }, now), "live");
});

test("έλεγχος κειμένου: ημερομηνία λήξης", () => {
  assert.deepEqual(textIssues("Έως −20 % έως 07 Δεκεμβρίου", cw), ["Γράφει «έως 07 Δεκεμβρίου»· η καμπάνια λήγει 6 Δεκ"]);
  assert.deepEqual(textIssues("Έως −20 % έως 6 Δεκεμβρίου", cw), []);
  assert.deepEqual(textIssues("Μέχρι τις 6/12 ή έως 06 Δεκ", cw), []);
  assert.equal(textIssues("Μέχρι 30/11", cw).length, 1);
  assert.deepEqual(textIssues("Έως 20 τεμάχια ανά πελάτη, έως −20 %", cw), []); // όχι ημερομηνία
});

test("έλεγχος κειμένου: κουπόνι και αριθμός προϊόντων", () => {
  assert.deepEqual(textIssues("Γράψε CW26 στο πεδίο κουπονιού", cw), ["Μιλά για κουπόνι· η καμπάνια δεν έχει κουπόνι"]);
  assert.deepEqual(textIssues("Γράψε CW26 στο πεδίο κουπονιού", { ...cw, coupons: ["CW26"] }), []);
  assert.deepEqual(textIssues("12 συσκευές έως −20 %", cw), ["Γράφει «12 συσκευές»· η προσφορά έχει 195 προϊόντα"]);
  assert.deepEqual(textIssues("195 προϊόντα σε προσφορά", cw), []);
  assert.deepEqual(textIssues("12 συσκευές έως −20 %", { ...cw, products: null }), []); // ολόκληρες κατηγορίες: δεν μετριούνται
});

test("κλικ στις 100 προβολές", () => {
  assert.equal(clickRate(0, 0), null);
  assert.equal(clickRate(188, 39330)!.rate.toFixed(2), "0.48");
  assert.equal(clickRate(3, 1224)!.thin, true);
});
