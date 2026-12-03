import test from "node:test";
import assert from "node:assert/strict";
import { runStatus, whenLabel, isAutoRun, XML_JOB_PREFIX } from "./history-core";

test("runStatus: καμία / μερική / πλήρης αναίρεση", () => {
  assert.deepEqual(runStatus({ fields: 10, undone: 0, undoneAt: null }), { tone: "ok", text: "Μπορεί να αναιρεθεί", action: "Επαναφορά" });
  assert.deepEqual(runStatus({ fields: 34, undone: 30, undoneAt: "2026-12-02T10:00:00Z" }), { tone: "part", text: "Αναιρέθηκε εν μέρει · 30 από 34", action: "Επαναφορά υπολοίπων" });
  assert.deepEqual(runStatus({ fields: 5, undone: 5, undoneAt: "2026-11-29T10:00:00Z" }), { tone: "done", text: "Αναιρέθηκε 29/11", action: null });
  assert.equal(runStatus({ fields: 0, undone: 0, undoneAt: null }).action, null);
});

test("whenLabel: σήμερα, χθες, αλλιώς ημερομηνία (ώρα Αθήνας)", () => {
  const now = new Date("2026-12-03T12:00:00Z");
  assert.equal(whenLabel("2026-12-03T08:42:00Z", now), "Σήμερα 10:42");
  assert.equal(whenLabel("2026-12-02T15:05:00Z", now), "Χθες 17:05");
  assert.equal(whenLabel("2026-11-28T07:12:00Z", now), "28/11 09:12");
});

test("αυτόματες εισαγωγές XML: φαίνονται, χωρίς «Επαναφορά»", () => {
  assert.equal(isAutoRun(`${XML_JOB_PREFIX}Globalsat`), true);
  assert.equal(isAutoRun("globalsat.xlsx"), false);
  assert.equal(isAutoRun(null), false);
  assert.deepEqual(runStatus({ fields: 10, undone: 0, undoneAt: null, auto: true }), { tone: "none", text: "Αυτόματη εισαγωγή XML", action: null });
});
