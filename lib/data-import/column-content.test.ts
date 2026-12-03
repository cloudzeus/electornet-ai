import test from "node:test";
import assert from "node:assert/strict";
import { columnProfile, sameShare, contentFinding, type ColProfile } from "./column-content";

const longEl = "Προστατεύει από πτώσεις έως 2 μέτρα. ".repeat(8), longEn = "Drop protection up to 2 metres, card slot. ".repeat(6);

test("columnProfile: γεμάτα, διαφορετικές, μέσο μήκος, μερίδιο ελληνικών γραμμάτων", () => {
  const p = columnProfile(["Θήκη NOVA", "", "Θήκη NOVA", "Case"]);
  assert.equal(p.filled, 3); assert.equal(p.distinct, 2);
  assert.equal(p.meanLen, Math.round((9 + 9 + 4) / 3));
  assert.ok(p.greek > 0.3 && p.greek < 0.6);
});
test("sameShare: ίδια (χωρίς πεζά/τόνους/σημεία) στις γραμμές που η πρώτη έχει τιμή", () => {
  assert.equal(sameShare(["Θήκη Book NOVA A55", "AX-410-B", "", "x"], ["θήκη book nova a55.", "AX 410 B", "z", "y"]), 2 / 3);
});
const prof = (o: Partial<ColProfile>): ColProfile => ({ filled: 100, distinct: 100, meanLen: 30, greek: 1, ...o });
test("contentFinding: ίδια με το Όνομα ≥ 80% → Αγνόηση, βέβαιη", () => {
  const f = contentFinding(prof({}), { sameAsName: 0.91, weak: true, unknown: false })!;
  assert.deepEqual([f.target, f.sure, f.rule], ["ignore", true, "same-name"]); assert.match(f.why, /91%/); assert.equal(f.meter, 0.91);
});
test("contentFinding: μακρύ ελληνικό κείμενο → Αναλυτική περιγραφή, βέβαιη· αγγλικό αντίγραφο → Αγνόηση, πρόταση", () => {
  const el = contentFinding(columnProfile([longEl, longEl]), { weak: true, unknown: false })!;
  assert.deepEqual([el.target, el.sure, el.rule], ["field:descText", true, "greek-text"]); assert.match(el.why, /μέσο μήκος \d+ χαρακτήρες/);
  const en = contentFinding(columnProfile([longEn]), { weak: true, unknown: false, longGreekElsewhere: true })!;
  assert.deepEqual([en.target, en.sure, en.rule], ["ignore", false, "english-copy"]);
  assert.equal(contentFinding(columnProfile([longEn]), { weak: true, unknown: false }), null); // χωρίς ελληνικό αντίστοιχο: δεν αγγίζεται
});
test("contentFinding: λίγες σύντομες τιμές με άγνωστη επικεφαλίδα → Αγνόηση, πρόταση· με γνωστή (π.χ. Μάρκα) → τίποτα", () => {
  const codes = prof({ distinct: 12, meanLen: 3, greek: 0 });
  const f = contentFinding(codes, { weak: true, unknown: true })!;
  assert.deepEqual([f.target, f.sure, f.rule], ["ignore", false, "codes"]); assert.match(f.why, /12 διαφορετικές/);
  assert.equal(contentFinding(codes, { weak: false, unknown: false }), null);
});
test("contentFinding: ισχυρή επικεφαλίδα (όχι αδύναμη) κερδίζει πάντα", () => {
  assert.equal(contentFinding(prof({}), { sameAsName: 0.95, weak: false, unknown: false }), null);
});
