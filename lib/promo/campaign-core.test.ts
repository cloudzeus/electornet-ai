import { test } from "node:test";
import assert from "node:assert/strict";
import { budgetUse, campaignDay, displayStatus, liveState, publishOutcome, takesCampaignDates, nextCampaignCode, validateCampaign, CAMPAIGN_GOALS, CAMPAIGN_STATUS, athensDateTime, gateMessage, gateOf, ruleScopes, campaignProducts } from "./campaign-core";

test("κωδικός: επόμενος της χρονιάς, ξεκινά από 001", () => {
  assert.equal(nextCampaignCode([], 2026), "KAM-2026-001");
  assert.equal(nextCampaignCode(["KAM-2026-007", "KAM-2026-002", "KAM-2025-030"], 2026), "KAM-2026-008");
});

test("κατάσταση από ημερομηνίες", () => {
  const s = new Date("2026-11-20"), e = new Date("2026-11-30");
  assert.equal(liveState(s, e, new Date("2026-11-01")), "scheduled");
  assert.equal(liveState(s, e, new Date("2026-11-25")), "live");
  assert.equal(liveState(s, e, new Date("2026-12-01")), "ended");
});

test("έλεγχος: όνομα, ημερομηνίες, λήξη πριν την έναρξη", () => {
  const now = new Date("2026-10-16");
  const r = validateCampaign({ title: "", goal: "sales", startsAt: "2026-11-30", endsAt: "2026-11-20", budgetEur: null }, [], { publish: true, now });
  assert.ok(r.errors.some((e) => e.includes("όνομα")));
  assert.ok(r.errors.some((e) => e.includes("λήξη")));
});

test("έλεγχος: δημοσίευση χωρίς προσφορές = λάθος, πρόχειρο = προειδοποίηση", () => {
  const d = { title: "Black Friday 2026", goal: "sales" as const, startsAt: "2026-11-20", endsAt: "2026-11-30", budgetEur: 10000 };
  const now = new Date("2026-10-16");
  assert.ok(validateCampaign(d, [], { publish: true, now }).errors.some((e) => e.includes("προσφορά")));
  assert.ok(validateCampaign(d, [], { publish: false, now }).warnings.some((e) => e.includes("προσφορά")));
  assert.deepEqual(validateCampaign(d, [], { publish: false, now }).errors, []);
});

test("έλεγχος: προσφορά με δικές της ημερομηνίες εκτός καμπάνιας → προειδοποίηση με το όνομά της", () => {
  const d = { title: "BF 2026", goal: "sales" as const, startsAt: "2026-11-20", endsAt: "2026-11-30", budgetEur: null };
  const r = validateCampaign(d, [{ id: "p1", name: "TV −20%", startsAt: new Date("2026-11-10"), endsAt: new Date("2026-11-25") }], { publish: true, now: new Date("2026-10-16") });
  assert.ok(r.warnings.some((w) => w.includes("TV −20%")));
  assert.deepEqual(r.errors, []);
});

test("έλεγχος: λήξη στο παρελθόν μπλοκάρει τη δημοσίευση", () => {
  const r = validateCampaign({ title: "Παλιά", goal: "sales", startsAt: "2026-01-01", endsAt: "2026-01-10", budgetEur: null }, [{ id: "p", name: "x", startsAt: null, endsAt: null }], { publish: true, now: new Date("2026-10-16") });
  assert.ok(r.errors.some((e) => e.includes("παρελθόν")));
});

test("έλεγχος: χωρίς ημερομηνίες και αρνητικό budget", () => {
  const r = validateCampaign({ title: "Χωρίς", goal: "sales", startsAt: null, endsAt: null, budgetEur: -5 }, [], { publish: false, now: new Date("2026-10-16") });
  assert.ok(r.errors.some((e) => e.includes("έναρξη")));
  assert.ok(r.errors.some((e) => e.includes("budget")));
});

test("budget: χωρίς budget, κανονικό, υπέρβαση", () => {
  assert.deepEqual(budgetUse(500, null), { pct: null, over: false, left: null });
  assert.deepEqual(budgetUse(0, 0), { pct: null, over: false, left: null });
  assert.deepEqual(budgetUse(2500, 10000), { pct: 25, over: false, left: 7500 });
  assert.equal(budgetUse(12000, 10000).over, true);
});

test("στόχοι και καταστάσεις έχουν ετικέτες και εξήγηση", () => {
  for (const g of Object.values(CAMPAIGN_GOALS)) assert.ok(g.label && g.help && g.measures);
  assert.equal(CAMPAIGN_STATUS.live.tone, "good");
  assert.equal(Object.keys(CAMPAIGN_STATUS).length, 9);
});

test("έλεγχος: η λήξη μετρά ως το τέλος της ημέρας — προσφορά που λήγει το ίδιο βράδυ είναι εντός", () => {
  const d = { title: "Black Friday 2026", goal: "sales" as const, startsAt: "2026-11-20", endsAt: "2026-11-30", budgetEur: null };
  const r = validateCampaign(d, [{ id: "p1", name: "Ψυγεία −15%", startsAt: new Date("2026-11-20T08:00:00+02:00"), endsAt: new Date("2026-11-30T21:00:00+02:00") }], { publish: true, now: new Date("2026-10-16") });
  assert.deepEqual(r.warnings, []);
});

test("ημέρα καμπάνιας σε ώρα Ελλάδας (χειμερινή +2, θερινή +3)", () => {
  assert.equal(campaignDay("2026-11-30", "end")!.toISOString(), "2026-11-30T21:59:59.999Z");
  assert.equal(campaignDay("2026-07-01", "start")!.toISOString(), "2026-06-30T21:00:00.000Z");
  assert.equal(campaignDay("", "start"), null);
  assert.equal(campaignDay("όχι ημερομηνία", "start"), null);
});

test("κατάσταση προς προβολή: η «Λήξη» είναι οριστική, ακόμη κι αν η λήξη έγινε πριν την έναρξη", () => {
  const s = new Date("2026-11-20"), e = new Date("2026-10-16T10:00:00Z"), now = new Date("2026-10-16T12:00:00Z");
  assert.equal(displayStatus("ended", s, e, now), "ended");
  assert.equal(displayStatus("ended", new Date("2026-10-01"), new Date("2026-10-31"), now), "ended");
  assert.equal(displayStatus("scheduled", new Date("2026-10-01"), new Date("2026-10-31"), now), "live");
  assert.equal(displayStatus("live", new Date("2026-10-01"), new Date("2026-10-10"), now), "ended");
  assert.equal(displayStatus("paused", new Date("2026-10-01"), new Date("2026-10-31"), now), "paused");
  assert.equal(displayStatus("draft", new Date("2026-10-01"), new Date("2026-10-31"), now), "draft");
});

test("liveState: λήξη πριν την έναρξη (τερματισμένη) = έληξε", () => {
  assert.equal(liveState(new Date("2026-11-20"), new Date("2026-10-16"), new Date("2026-10-17")), "ended");
});

test("μήνυμα δημοσίευσης: επιτυχία, μερική, απόρριψη", () => {
  assert.deepEqual(publishOutcome({ errors: [], published: 3, pending: 1, rejected: false }), { tone: "ok", text: "Δημοσιεύτηκε: 3 σε ισχύ / προγραμματισμένες · 1 αναμένει έγκριση." });
  const p = publishOutcome({ errors: ["«A»: λάθος"], published: 2, pending: 0, rejected: false });
  assert.equal(p.tone, "warn"); assert.match(p.text, /^Δημοσιεύτηκε με προβλήματα: 2 σε ισχύ/); assert.match(p.text, /1 απέτυχε: «A»: λάθος/);
  assert.deepEqual(publishOutcome({ errors: ["Η λήξη είναι στο παρελθόν."], published: 0, pending: 0, rejected: true }), { tone: "bad", text: "Δεν δημοσιεύτηκε: Η λήξη είναι στο παρελθόν." });
});

test("ποια δεν παίρνουν ημερομηνίες καμπάνιας: μόνο πρόχειρα χωρίς δικές τους", () => {
  assert.equal(takesCampaignDates({ status: "draft", startsAt: null }), true);
  assert.equal(takesCampaignDates({ status: "active", startsAt: null }), false);
  assert.equal(takesCampaignDates({ status: "draft", startsAt: new Date() }), false);
});

test("στόχος: άγνωστη τιμή απορρίπτεται", () => {
  const r = validateCampaign({ title: "Black Friday", goal: "x" as never, startsAt: "2026-11-20", endsAt: "2026-11-30", budgetEur: null }, [], { publish: false, now: new Date("2026-10-16") });
  assert.ok(r.errors.some((e) => e.includes("στόχο")));
});

test("έλεγχος: ενεργή προσφορά χωρίς λήξη μέσα στην καμπάνια → προειδοποίηση (δεν αλλάζει σιωπηλά)", () => {
  const d = { title: "Black Friday 2026", goal: "sales" as const, startsAt: "2026-11-20", endsAt: "2026-11-30", budgetEur: null };
  const r = validateCampaign(d, [{ id: "p", name: "Airfryer −20%", status: "active", startsAt: new Date("2026-10-01"), endsAt: null }], { publish: true, now: new Date("2026-10-16") });
  assert.ok(r.warnings.some((w) => w.includes("Airfryer −20%") && w.includes("χωρίς λήξη")));
});

test("έναρξη αγορών: ώρα Ελλάδας, φραγή μόνο πριν ανοίξουν οι αγορές, μήνυμα με την ημερομηνία", () => {
  const opens = athensDateTime("2026-11-27T00:01")!;
  assert.equal(opens.toISOString(), "2026-11-26T22:01:00.000Z");
  const gates = [{ ids: ["a", "b"], opensAt: opens.toISOString(), title: "BF", message: "x", href: null }];
  assert.equal(gateOf(gates, "a", opens.getTime() - 1)?.title, "BF");
  assert.equal(gateOf(gates, "a", opens.getTime()), null);
  assert.equal(gateOf(gates, "c", opens.getTime() - 1), null);
  assert.match(gateMessage(null, opens), /27 Νοεμβρίου/);
  assert.match(gateMessage("Ανοίγουμε {ημερομηνία}!", opens), /^Ανοίγουμε Παρασκευή 27 Νοεμβρίου/);
});

test("έναρξη αγορών μετά τη λήξη της καμπάνιας είναι λάθος", () => {
  const r = validateCampaign({ title: "Black Friday", goal: "sales", startsAt: "2026-11-20", endsAt: "2026-11-30", budgetEur: null, cartOpensAt: "2026-12-01T09:00" }, [], { publish: false, now: new Date("2026-10-16") });
  assert.ok(r.errors.some((e) => e.includes("έναρξη αγορών")));
});

test("κανόνες καμπάνιας: σε τι ισχύουν και ποιοι πιάνουν τα ίδια προϊόντα", () => {
  const r = ruleScopes([
    { id: "a", name: "LG", mechanism: "special-price", reward: { price: { p1: 100, p2: 200 } }, targets: [] },
    { id: "b", name: "Philips", mechanism: "price-percent", reward: {}, targets: [{ kind: "brandcat", refId: "b1|c1", exclude: false }, { kind: "product", refId: "p9", exclude: true }] },
    { id: "c", name: "Πλυντήρια", mechanism: "price-amount", reward: {}, targets: [{ kind: "product", refId: "p2", exclude: false }, { kind: "product", refId: "p3", exclude: false }] },
    { id: "d", name: "Μεταφορικά", mechanism: "shipping", reward: {}, targets: [{ kind: "product", refId: "p2", exclude: false }] },
  ], { "b1|c1": "Philips στα Μικροσυσκευές" });
  assert.deepEqual(r.a, { scope: "2 προϊόντα", overlap: "1 προϊόν είναι και στον κανόνα «Πλυντήρια»" });
  assert.deepEqual(r.b, { scope: "Philips στα Μικροσυσκευές · εκτός 1", overlap: null });
  assert.equal(r.c.overlap, "1 προϊόν είναι και στον κανόνα «LG»");
  assert.equal(r.d.overlap, null);
});

test("προϊόντα καμπάνιας: μία φορά το καθένα, χωρίς τις εξαιρέσεις· κατηγορίες και μάρκες χωριστά", () => {
  const r = campaignProducts([
    { reward: { price: { p1: 99, p9: 10 } }, targets: [{ kind: "product", refId: "p1" }, { kind: "product", refId: "p2" }, { kind: "product", refId: "p3", exclude: true }, { kind: "category", refId: "c1" }] },
    { reward: {}, targets: [{ kind: "product", refId: "p2" }, { kind: "brand", refId: "b1" }, { kind: "category", refId: "c1" }, { kind: "category", refId: "c2", exclude: true }] },
    { targets: [] },
  ]);
  assert.deepEqual(r, { products: 3, groups: 2 });
  assert.deepEqual(campaignProducts([]), { products: 0, groups: 0 });
});
