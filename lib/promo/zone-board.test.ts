import { test } from "node:test";
import assert from "node:assert/strict";
import { dateRange, zoneBoard, type BoardAd } from "./zone-board";

const NOW = new Date("2026-12-10T10:00:00Z");
const b = (id: string, o: Partial<BoardAd> = {}): BoardAd => ({ id, slot: "home-strip", title: id, status: "active", startsAt: null, endsAt: null, priority: 100, campaignId: null, promotionId: null, promotionLive: true, designed: true, campaign: null, ...o });
const WS = { campaignId: "k", campaign: { title: "Winter Sales" }, startsAt: "2026-12-07T22:00:00Z", endsAt: "2026-12-31T21:59:59Z" };
const states = (rows: BoardAd[]) => zoneBoard(rows, "home-strip", NOW).map((x) => [x.ad.id, x.state]);

test("ένα ενεργό καμπάνιας και ένα διαρκές: το πρώτο φαίνεται, το δεύτερο περιμένει", () => {
  const r = zoneBoard([b("perm", { priority: 1 }), b("camp", WS)], "home-strip", NOW);
  assert.deepEqual(r.map((x) => [x.ad.id, x.state]), [["camp", "now"], ["perm", "waiting"]]);
  assert.equal(r[0].when, "Winter Sales · 8–31 Δεκ");
  assert.equal(r[0].stateLabel, "Φαίνεται τώρα");
  assert.equal(r[1].when, "Όταν δεν τρέχει καμπάνια");
  assert.equal(r[1].stateLabel, "Σε αναμονή");
});
test("δύο ενεργά καμπάνιας με ίδια προτεραιότητα: και τα δύο «Εναλλάσσεται»", () => {
  const r = zoneBoard([b("a", WS), b("b", WS)], "home-strip", NOW);
  assert.deepEqual(r.map((x) => [x.ad.id, x.state, x.stateLabel]), [["a", "rotating", "Εναλλάσσεται"], ["b", "rotating", "Εναλλάσσεται"]]);
});
test("δύο ενεργά καμπάνιας με διαφορετική προτεραιότητα: φαίνεται μόνο το πρώτο", () =>
  assert.deepEqual(states([b("a", WS), b("b", { ...WS, priority: 50 })]), [["b", "now"], ["a", "waiting"]]));
test("μόνο διαρκές: «Φαίνεται τώρα»", () => assert.deepEqual(states([b("perm")]), [["perm", "now"]]));
test("προσφορά εκτός: το banner της δεν μετρά και φαίνεται το διαρκές", () => {
  const r = zoneBoard([b("promo", { promotionId: "p", promotionLive: false }), b("perm")], "home-strip", NOW);
  assert.deepEqual(r.map((x) => [x.ad.id, x.state]), [["perm", "now"], ["promo", "offer-off"]]);
  assert.equal(r[1].stateLabel, "Η προσφορά του δεν τρέχει");
});
test("μελλοντική έναρξη, λήξη στο παρελθόν, παύση, πρόχειρο· το αρχείο δεν εμφανίζεται", () => {
  const r = zoneBoard([
    b("old", { endsAt: "2026-11-30T21:59:59Z" }), b("draft", { status: "draft" }), b("paused", { status: "paused" }), b("gone", { status: "archived" }),
    b("next", { campaignId: "k2", campaign: { title: "Ιανουάριος" }, startsAt: "2027-01-01T22:00:00Z", endsAt: "2027-01-15T21:59:59Z" }), b("perm"),
  ], "home-strip", NOW);
  assert.deepEqual(r.map((x) => [x.ad.id, x.state]), [["perm", "now"], ["next", "scheduled"], ["paused", "paused"], ["draft", "draft"], ["old", "ended"]]);
  assert.equal(r[1].stateLabel, "Ξεκινά 2 Ιαν");
  assert.equal(r[1].when, "Ιανουάριος · 2–15 Ιαν");
});
test("πρόχειρο ή σε παύση με λήξη στο παρελθόν μετρά ως «Έληξε»", () =>
  assert.deepEqual(states([b("d", { status: "draft", endsAt: "2026-11-30T21:59:59Z" }), b("p", { status: "paused", endsAt: "2026-11-30T21:59:59Z" })]).map((x) => x[1]), ["ended", "ended"]));
test("άλλη ζώνη δεν μπαίνει", () => assert.equal(zoneBoard([b("x", { slot: "cart-top" })], "home-strip", NOW).length, 0));
test("είδος: σχεδιασμένο = Δυναμικό, εικόνα = Στατικό", () => assert.deepEqual(zoneBoard([b("a"), b("b", { designed: false, priority: 200 })], "home-strip", NOW).map((x) => x.kind), ["Δυναμικό", "Στατικό"]));
test("dateRange: ίδιος μήνας, δύο μήνες, μόνο αρχή ή τέλος (ώρα Ελλάδας)", () => {
  assert.equal(dateRange("2026-12-07T22:00:00Z", "2026-12-31T21:59:59Z"), "8–31 Δεκ");
  assert.equal(dateRange("2026-11-27T22:00:00Z", "2026-12-02T21:59:59Z"), "28 Νοε – 2 Δεκ");
  assert.equal(dateRange(null, "2026-12-31T21:59:59Z"), "έως 31 Δεκ");
  assert.equal(dateRange("2026-12-07T22:00:00Z", null), "από 8 Δεκ");
  assert.equal(dateRange(null, null), "");
});
