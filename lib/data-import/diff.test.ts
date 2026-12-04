import test from "node:test";
import assert from "node:assert/strict";
import { summarize, type PreviewRow, type RowStatus } from "./diff";

const row = (status: RowStatus, highlight?: string): PreviewRow => ({ key: `${status}-${highlight ?? ""}`, rowNo: 1, title: "Είδος", status, ...(highlight ? { highlight } : {}), groups: [], notes: [], warnings: [], errors: [] });

test("summarize: μετρά κάθε κατάσταση", () => {
  const s = summarize([row("create"), row("create"), row("fill"), row("update"), row("unchanged"), row("problem"), row("problem")]);
  assert.deepEqual(s, { create: 2, fill: 1, update: 1, unchanged: 1, problem: 2, highlighted: 0 });
});

test("summarize: highlighted μόνο σε fill/update με highlight", () => {
  const s = summarize([row("fill", "Μπαίνει τώρα"), row("update", "Μπαίνει τώρα"), row("create", "x"), row("unchanged", "x"), row("problem", "x"), row("fill")]);
  assert.equal(s.highlighted, 2);
});

test("summarize: κενή λίστα = όλα μηδέν", () => {
  assert.deepEqual(summarize([]), { create: 0, fill: 0, update: 0, unchanged: 0, problem: 0, highlighted: 0 });
});

import { seenSig, seenChanged, retryKeys, SEEN_CHANGED, SEEN_REQUIRED } from "./diff";

test("seenSig: κατάσταση + εγγραφή που βρέθηκε", () => {
  assert.equal(seenSig({ status: "fill", ref: { label: "MTRL 5" } }), "fill|MTRL 5");
  assert.equal(seenSig({ status: "create" }), "create|");
});

test("seenChanged: χωρίς seen (άλλος καλών) δεν φρουρεί", () => {
  assert.equal(seenChanged(undefined, "a", { status: "fill" }), false);
});

test("seenChanged: ίδια κατάσταση και εγγραφή = εκτελείται", () => {
  assert.equal(seenChanged({ a: "fill|MTRL 5" }, "a", { status: "fill", ref: { label: "MTRL 5" } }), false);
});

test("seenChanged: άλλη ενέργεια, άλλο είδος ή γραμμή που δεν είδε = άρνηση", () => {
  assert.equal(seenChanged({ a: "create|" }, "a", { status: "fill", ref: { label: "MTRL 5" } }), true);
  assert.equal(seenChanged({ a: "fill|MTRL 5" }, "a", { status: "fill", ref: { label: "MTRL 6" } }), true);
  assert.equal(seenChanged({ a: "fill|MTRL 5" }, "b", { status: "fill", ref: { label: "MTRL 5" } }), true);
  assert.match(SEEN_CHANGED, /Άλλαξε από την προεπισκόπηση/);
  assert.match(SEEN_REQUIRED, /Ξαναφόρτωσε τη σελίδα/);
});

test("retryKeys: μόνο όσες απέτυχαν, όχι όσες άλλαξαν από την προεπισκόπηση", () => {
  const k = retryKeys({ a: { ok: true }, b: { ok: false }, c: { ok: false, stale: true }, d: { ok: false } });
  assert.deepEqual(k, ["b", "d"]);
  assert.deepEqual(retryKeys({}), []);
});

import { parseSeen } from "./diff";
test("parseSeen: μόνο αντικείμενο με κείμενα· αλλιώς undefined (ο καλών το απορρίπτει)", () => {
  assert.deepEqual(parseSeen('{"a":"fill|MTRL 5","b":3}'), { a: "fill|MTRL 5" });
  assert.deepEqual(parseSeen({ "7": "create|" }), { "7": "create|" });
  assert.equal(parseSeen("χάλια"), undefined);
  assert.equal(parseSeen(null), undefined);
  assert.equal(parseSeen("[1,2]"), undefined);
});
