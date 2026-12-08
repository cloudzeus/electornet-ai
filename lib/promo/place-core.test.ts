import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_BANNER_DESIGN } from "./banner-design";
import { buildPlacement, designFits, shapesOf, toPause, type PlaceChoice } from "./place-core";

const WS = { id: "k", title: "Winter Sales", startsAt: "2026-12-07T22:00:00Z", endsAt: "2026-12-31T21:59:59Z", landingId: "l1" };
const base: PlaceChoice = { slot: "home-strip", kind: "design", design: { key: "d:giortino", name: "Γιορτινό οριζόντιο", design: DEFAULT_BANNER_DESIGN }, campaign: null, promotionId: null, look: {}, mode: "replace" };
const NOW = new Date("2026-12-10T10:00:00Z");
const row = (id: string, o: Partial<{ slot: string; status: string; campaignId: string | null; promotionId: string | null; startsAt: string | null; endsAt: string | null }> = {}) => ({ id, slot: "home-strip", status: "active", campaignId: null, promotionId: null, startsAt: null, endsAt: null, ...o });

test("buildPlacement: banner καμπάνιας παίρνει ημερομηνίες, landing και προτεραιότητα πάνω από τα άλλα", () => {
  const p = buildPlacement({ ...base, campaign: WS, promotionId: "p1" }, 40);
  assert.equal(p.status, "active"); assert.equal(p.startsAt, WS.startsAt); assert.equal(p.endsAt, WS.endsAt);
  assert.equal(p.priority, 39); assert.equal(p.landingId, "l1"); assert.equal(p.href, null);
  assert.equal(p.title, "Winter Sales · Αρχική");
  assert.equal(p.design?.designKey, "d:giortino"); assert.equal(p.design?.products.source, "promotion");
  assert.equal(p.image, null); assert.equal(p.id, null);
});
test("buildPlacement: διαρκές — χωρίς ημερομηνίες και προϊόντα, οδηγεί στις προσφορές", () => {
  const p = buildPlacement(base, undefined);
  assert.equal(p.startsAt, null); assert.equal(p.endsAt, null); assert.equal(p.design?.products.source, "none");
  assert.equal(p.priority, 100); assert.equal(p.href, "/prosfores"); assert.equal(p.title, "Γιορτινό οριζόντιο · Αρχική");
});
test("buildPlacement: σχέδιο χωρίς προϊόντα δεν δένεται με τα είδη της προσφοράς", () =>
  assert.equal(buildPlacement({ ...base, design: { ...base.design!, design: { ...DEFAULT_BANNER_DESIGN, noProducts: true } }, campaign: WS, promotionId: "p1" }, 5).design?.products.source, "none"));
test("buildPlacement: στατικό — εικόνες, εναλλακτικό κείμενο, δικός σύνδεσμος, χωρίς σχέδιο", () => {
  const p = buildPlacement({ ...base, kind: "image", design: undefined, image: "https://cdn/x.webp", imageMobile: "https://cdn/m.webp", alt: "Χειμερινές προσφορές", href: "/prosfores/xmas" }, 1);
  assert.equal(p.image, "https://cdn/x.webp"); assert.equal(p.imageMobile, "https://cdn/m.webp"); assert.equal(p.alt, "Χειμερινές προσφορές");
  assert.equal(p.href, "/prosfores/xmas"); assert.equal(p.design, null); assert.equal(p.priority, 1); assert.equal(p.title, "Εικόνα · Αρχική");
});
test("toPause replace: μόνο τα ενεργά της ίδιας ζώνης και βαθμίδας· δεν αγγίζει το διαρκές", () =>
  assert.deepEqual(toPause([row("camp-old", { campaignId: "k" }), row("perm"), row("other-slot", { slot: "cart-top", campaignId: "k" }), row("paused", { campaignId: "k", status: "paused" })], { ...base, campaign: WS }, NOW), ["camp-old"]));
test("toPause rotate: κανένα", () => assert.deepEqual(toPause([row("camp-old", { campaignId: "k" })], { ...base, campaign: WS, mode: "rotate" }, NOW), []));
test("toPause: νέο διαρκές αντικαθιστά μόνο το παλιό διαρκές", () =>
  assert.deepEqual(toPause([row("camp-old", { campaignId: "k" }), row("perm")], base, NOW), ["perm"]));
test("shapesOf / designFits: τετράγωνη ζώνη θέλει σχέδιο για τετράγωνες· χωρίς δήλωση χωρά παντού", () => {
  assert.deepEqual(shapesOf(undefined), ["wide", "square"]); assert.deepEqual(shapesOf(["square", "x", "square"]), ["square"]); assert.deepEqual(shapesOf([]), ["wide", "square"]);
  assert.equal(designFits({ shapes: ["wide"] }, "info-aside"), false); assert.equal(designFits({ shapes: ["wide"] }, "home-strip"), true); assert.equal(designFits({ shapes: ["square"] }, "home-strip"), false);
});

test("buildPlacement: «Εναλλάσσονται» παίρνει την ίδια προτεραιότητα με το πρώτο της ζώνης", () =>
  assert.equal(buildPlacement({ ...base, campaign: WS, mode: "rotate" }, 40).priority, 40));
test("toPause: καμπάνια που ξεκινά αργότερα δεν βγάζει τίποτα από τη ζώνη σήμερα", () =>
  assert.deepEqual(toPause([row("camp-old", { campaignId: "k" })], { ...base, campaign: { ...WS, startsAt: "2026-12-20T00:00:00Z" } }, NOW), []));
test("toPause: δεν αγγίζει banner που δεν έχει ξεκινήσει ακόμη", () =>
  assert.deepEqual(toPause([row("later", { campaignId: "x", startsAt: "2026-12-20T00:00:00Z" }), row("live", { campaignId: "y" })], { ...base, campaign: WS }, NOW), ["live"]));
