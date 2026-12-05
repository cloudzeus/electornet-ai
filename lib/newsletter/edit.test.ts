import { test } from "node:test";
import assert from "node:assert/strict";
import { athensLocal, canResume, resumeBlock, fromForm, isNight, maskEmails, safeHref, sanitizeNewsletter, toForm, type NewsletterForm } from "./edit";
import type { Block } from "./core";

test("href: http(s), σχετικοί του site και mailto περνούν", () => {
  for (const h of ["https://euronics.gr/prosfores/x", "http://a.gr", "/prosfores/bf?x=1", "mailto:info@euronics.gr", "  /proion/abc  "]) assert.ok(safeHref(h), h);
  assert.equal(safeHref("  /proion/abc  "), "/proion/abc");
});

test("href: javascript:, data:, //άλλο-site, σχετικό χωρίς / και κενό απορρίπτονται", () => {
  for (const h of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,x", "//evil.com/x", "prosfores", "", "  ", "vbscript:x", "https://", "/\\evil.com"]) assert.equal(safeHref(h), null, h);
});

const blocks0: Block[] = [
  { type: "hero", image: null, alt: "Εικόνα", href: "/prosfores/x", headline: "Τίτλος", sub: "Υπότιτλος" },
  { type: "text", body: "Κείμενο" },
  { type: "products", ids: ["p1", "p2"] },
  { type: "cta", label: "Δείτε", href: "/prosfores/x" },
];
const base: NewsletterForm = { title: "Newsletter · ΔΟΚΙΜΗ 2030", subject: "Θέμα", preheader: "Preheader", blocks: blocks0, segmentId: null };
const withBlock = (b: Record<string, unknown>) => ({ ...base, blocks: [...blocks0, b as unknown as Block] });

test("blocks του αυτόματου προχείρου → φόρμα → ίδια blocks (το αποτύπωμα δεν αλλάζει)", () => {
  const form = toForm({ title: "t", subject: "s", preheader: "p", blocks: blocks0, audience: {} });
  assert.deepEqual(fromForm(form).blocks, blocks0);
  const r = sanitizeNewsletter({ ...form, title: "t" });
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.value.blocks, blocks0);
});

test("toForm: άγνωστοι τύποι αγνοούνται", () => {
  assert.equal(toForm({ title: "t", subject: "s", preheader: "p", blocks: [{ type: "x" }, null, ...blocks0], audience: {} }).blocks.length, 4);
});

test("sanitize: λάθος σύνδεσμος → ελληνικό σφάλμα, χωρίς αποθήκευση", () => {
  const r = sanitizeNewsletter(withBlock({ type: "cta", label: "Δείτε", href: "javascript:alert(1)" }));
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.errors.join(" "), /σύνδεσμος/i);
});

test("sanitize: εικόνα μόνο http(s) ή σχετική· ζώνη «Εικόνα» χωρίς εικόνα απορρίπτεται", () => {
  assert.equal(sanitizeNewsletter(withBlock({ type: "image", src: "javascript:x", alt: "" })).ok, false);
  assert.equal(sanitizeNewsletter(withBlock({ type: "image", src: "", alt: "" })).ok, false);
  assert.ok(sanitizeNewsletter(withBlock({ type: "image", src: "https://cdn.x/a.email.jpg", alt: "α" })).ok);
});

test("sanitize: σκληρά όρια (θέμα 150, preheader 200, κείμενο 2000) — τα προτεινόμενα δεν μπλοκάρουν", () => {
  assert.ok(sanitizeNewsletter({ ...base, subject: "α".repeat(100), preheader: "β".repeat(150) }).ok);
  assert.equal(sanitizeNewsletter({ ...base, subject: "α".repeat(151) }).ok, false);
  assert.equal(sanitizeNewsletter({ ...base, preheader: "β".repeat(201) }).ok, false);
  assert.equal(sanitizeNewsletter(withBlock({ type: "text", body: "γ".repeat(2001) })).ok, false);
  assert.equal(sanitizeNewsletter({ ...base, subject: "  " }).ok, false);
});

test("sanitize: έως 12 προϊόντα σε όλο το newsletter, χωρίς διπλά", () => {
  const r = sanitizeNewsletter({ ...base, blocks: [{ type: "products", ids: ["a", "a", "b"] }] });
  assert.ok(r.ok && r.value.blocks.some((b) => b.type === "products" && b.ids.join() === "a,b"));
  const many = (n: number, k: string) => ({ type: "products", ids: Array.from({ length: n }, (_, i) => `${k}${i}`) });
  assert.equal(sanitizeNewsletter({ ...base, blocks: [many(7, "x"), many(6, "y")] as Block[] }).ok, false);
});

test("sanitize: εμφάνιση — μόνο γνωστά κλειδιά, hex χρώματα, εικόνα φόντου με έλεγχο", () => {
  const r = sanitizeNewsletter({ ...base, blocks: [{ type: "heading", text: "Α", style: { bg: "#122a58", color: "red", font: "comic", padTop: 13, evil: 1, bgImage: "/u/bg.email.jpg", bgMode: "repeat" } } as unknown as Block] });
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.value.blocks[0].style, { bg: "#122A58", padTop: 12, bgImage: "/u/bg.email.jpg", bgMode: "repeat" });
  assert.equal(sanitizeNewsletter({ ...base, blocks: [{ type: "heading", text: "Α", style: { bgImage: "javascript:x" } } as unknown as Block] }).ok, false);
});

test("sanitize: κενό newsletter και πάνω από 40 ζώνες απορρίπτονται", () => {
  assert.equal(sanitizeNewsletter({ ...base, blocks: [] }).ok, false);
  assert.equal(sanitizeNewsletter({ ...base, blocks: Array.from({ length: 41 }, () => ({ type: "divider" }) as Block) }).ok, false);
});

test("sanitize: κοινό = {} ή { segmentId }", () => {
  const a = sanitizeNewsletter(base);
  assert.ok(a.ok && JSON.stringify(a.value.audience) === "{}");
  const b = sanitizeNewsletter({ ...base, segmentId: "seg1" });
  assert.ok(b.ok && JSON.stringify(b.value.audience) === '{"segmentId":"seg1"}');
});

test("ώρα Ελλάδας → UTC, και με αλλαγή ώρας (θερινή +3, χειμερινή +2)", () => {
  assert.equal(athensLocal.toDate("2030-07-20T10:00")?.toISOString(), "2030-07-20T07:00:00.000Z");
  assert.equal(athensLocal.toDate("2030-11-20T10:00")?.toISOString(), "2030-11-20T08:00:00.000Z");
  assert.equal(athensLocal.toDate("όχι"), null);
  assert.equal(athensLocal.fromDate(new Date("2030-07-20T07:00:00Z")), "2030-07-20T10:00");
  assert.equal(athensLocal.fromDate(new Date("2030-11-20T08:05:00Z")), "2030-11-20T10:05");
});

test("νύχτα = 22:00–08:00 ώρα Ελλάδας", () => {
  assert.equal(isNight(new Date("2030-07-20T19:00:00Z")), true); // 22:00
  assert.equal(isNight(new Date("2030-07-20T04:59:00Z")), true); // 07:59
  assert.equal(isNight(new Date("2030-07-20T05:00:00Z")), false); // 08:00
  assert.equal(isNight(new Date("2030-07-20T18:59:00Z")), false); // 21:59
});

test("συνέχεια: μόνο σε παύση, με παραλήπτες στην ουρά ή αν δεν ξεκίνησε", () => {
  const tested = { contentHash: "h1", testHash: "h1", blocks: [{ type: "products", ids: ["p1"] }] };
  assert.equal(canResume({ status: "paused", started: true, queued: 10, ...tested }), true);
  assert.equal(canResume({ status: "paused", started: false, queued: 0, ...tested }), true);
  assert.equal(canResume({ status: "paused", started: true, queued: 0, ...tested }), false);
  assert.equal(canResume({ status: "sending", started: true, queued: 5, ...tested }), false);
});

test("συνέχεια πριν την έναρξη: όχι αν άλλαξε το περιεχόμενο μετά τη δοκιμή ή άδειασε block προϊόντων", () => {
  const MSG = "Το περιεχόμενο άλλαξε πριν την αποστολή· κάνε «Αντίγραφο», έλεγξε και ξαναδοκίμασε";
  const base = { status: "paused", started: false, queued: 0 };
  // άδειασε το block προϊόντων (startSending: ids: [] και νέο contentHash)
  assert.equal(canResume({ ...base, contentHash: "h2", testHash: "h1", blocks: [{ type: "products", ids: [] }] }), false);
  assert.equal(resumeBlock({ ...base, contentHash: "h2", testHash: "h1", blocks: [{ type: "products", ids: [] }] }), MSG);
  // άδειο block ακόμη κι αν (θεωρητικά) ταιριάζει το αποτύπωμα
  assert.equal(resumeBlock({ ...base, contentHash: "h1", testHash: "h1", blocks: [{ type: "text", body: "x" }, { type: "products", ids: [] }] }), MSG);
  // άλλαξε μόνο το αποτύπωμα (π.χ. αφαιρέθηκε ένα από τα προϊόντα) ή δεν έγινε ποτέ δοκιμή
  assert.equal(resumeBlock({ ...base, contentHash: "h2", testHash: "h1", blocks: [{ type: "products", ids: ["p1"] }] }), MSG);
  assert.equal(resumeBlock({ ...base, contentHash: "h1", testHash: null, blocks: [] }), MSG);
  // ίδιο αποτύπωμα, προϊόντα εκεί → επιτρέπεται
  assert.equal(resumeBlock({ ...base, contentHash: "h1", testHash: "h1", blocks: [{ type: "products", ids: ["p1"] }] }), null);
  // μετά την έναρξη μετρά μόνο η ουρά (το αποτύπωμα δεν παίζει ρόλο)
  assert.equal(resumeBlock({ status: "paused", started: true, queued: 3, contentHash: "h2", testHash: "h1", blocks: [] }), null);
  assert.match(resumeBlock({ status: "paused", started: true, queued: 0, contentHash: "h1", testHash: "h1", blocks: [] }) ?? "", /ουρά/);
  assert.match(resumeBlock({ status: "sent", started: true, queued: 0, contentHash: "h1", testHash: "h1", blocks: [] }) ?? "", /παύση/);
});

test("emails στο ιστορικό εμφανίζονται κρυμμένα", () => {
  assert.equal(maskEmails("Δοκιμή σε maria@euronics.gr, nikos.p@x.gr."), "Δοκιμή σε m•••@euronics.gr, n•••@x.gr.");
});
