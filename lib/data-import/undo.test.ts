import test from "node:test";
import assert from "node:assert/strict";
import { undoPlan, runCounts, CHANGED_BY_OTHER, UNREADABLE, NO_PRICE_BEFORE, type Written } from "./undo";

const w = (mtrl: number, field: string, before: string | null, after: string | null, id = `${mtrl}-${field}`): Written & { id: string } => ({ id, mtrl, field, before, after });

test("undoPlan: τρέχον = μετά → επαναφορά", () => {
  const p = undoPlan([w(1, "weightKg", "10", "12.5")], { 1: { weightKg: "12.5" } });
  assert.deepEqual(p.restore.map((r) => [r.field, r.before, r.after]), [["weightKg", "10", "12.5"]]);
  assert.equal(p.skipped.length, 0);
});

test("undoPlan: τρέχον διαφορετικό → παραλείπεται με λόγο", () => {
  const p = undoPlan([w(1, "name", "Παλιό", "Νέο")], { 1: { name: "Τρίτο" } });
  assert.equal(p.restore.length, 0);
  assert.equal(p.skipped[0].why, CHANGED_BY_OTHER);
});

test("undoPlan: κενό ≡ null", () => {
  const p = undoPlan([w(1, "webGroup", null, "963")], { 1: { webGroup: "963" } });
  assert.equal(p.restore.length, 1);
  const q = undoPlan([w(1, "weightKg", null, "3")], { 1: { weightKg: "" } });
  assert.equal(q.already.length, 1, "έχει ήδη την παλιά (κενή) τιμή");
});

test("undoPlan: τρέχον = πριν → ήδη επανήλθε, χωρίς εγγραφή", () => {
  const p = undoPlan([w(1, "name", "Παλιό", "Νέο")], { 1: { name: "Παλιό" } });
  assert.equal(p.already.length, 1);
  assert.equal(p.restore.length, 0);
});

test("undoPlan: το created γίνεται active:false", () => {
  const p = undoPlan([w(7, "created", null, "AX-410-B")], { 7: { active: "1" } });
  assert.equal(p.restore.length, 1);
  assert.deepEqual([p.restore[0].field, p.restore[0].before, p.restore[0].after], ["created", "0", "1"]);
  const off = undoPlan([w(7, "created", null, "AX-410-B")], { 7: { active: "0" } });
  assert.equal(off.already.length, 1, "ήδη ανενεργό: τίποτα να γραφτεί");
});

test("undoPlan: είδος που δεν διαβάστηκε → παραλείπεται", () => {
  const p = undoPlan([w(1, "name", "a", "b"), w(2, "created", null, "X")], { 2: {} });
  assert.deepEqual(p.skipped.map((s) => s.why), [UNREADABLE, UNREADABLE]);
});

test("undoPlan: τιμή web χωρίς τιμή πριν δεν σβήνεται", () => {
  const p = undoPlan([w(1, "webPrice", null, "599")], { 1: { webPrice: "599" } });
  assert.equal(p.skipped[0].why, NO_PRICE_BEFORE);
});

test("undoPlan: ίδιο πεδίο δύο φορές στην εκτέλεση → πρώτο «πριν», τελευταίο «μετά»", () => {
  const p = undoPlan([w(1, "name", "A", "B", "x1"), w(1, "name", "B", "C", "x2")], { 1: { name: "C" } });
  assert.equal(p.restore.length, 1);
  assert.deepEqual([p.restore[0].id, p.restore[0].before, p.restore[0].after], ["x2", "A", "C"]);
});

test("undoPlan: φωτογραφίες και «μόνο στο site» δεν αναιρούνται", () => {
  const p = undoPlan([w(1, "media", null, "4")], { 1: {} });
  assert.equal(p.restore.length + p.already.length, 0);
  assert.equal(p.skipped.length, 1);
});

test("runCounts: ενημερώθηκαν / νέα / απενεργοποιήθηκαν, πεδία, αναιρέθηκαν, δεν αναιρούνται", () => {
  const c = runCounts([
    { mtrl: 1, field: "name", after: "x", undone: true }, { mtrl: 1, field: "webExcluded", after: "0", undone: false },
    { mtrl: 2, field: "created", after: "AX", undone: false },
    { mtrl: 3, field: "webExcluded", after: "1", undone: false }, { mtrl: 3, field: "active", after: "0", undone: false },
    { mtrl: 4, field: "media", after: "5", undone: false }, { mtrl: 1, field: "media", after: "2", undone: false }, { mtrl: 1, field: "siteSpecs", after: "3", undone: false },
  ]);
  assert.deepEqual(c, { items: 3, fields: 5, undone: 1, updated: 1, created: 1, deactivated: 1, notUndone: { media: 7, siteSpecs: 3, specTable: 0 }, left: { fields: 3, items: 2, created: 1 } });
});

test("runCounts: ό,τι μένει — είδος με όλα αναιρεμένα δεν μετρά", () => {
  const c = runCounts([{ mtrl: 1, field: "name", after: "x", undone: true }, { mtrl: 2, field: "created", after: "X", undone: true }, { mtrl: 3, field: "name", after: "y", undone: false }]);
  assert.deepEqual(c.left, { fields: 1, items: 1, created: 0 });
});

test("runCounts: ίδιο πεδίο δύο φορές = ένα πεδίο", () => {
  const c = runCounts([{ mtrl: 1, field: "name", after: "a", undone: true }, { mtrl: 1, field: "name", after: "b", undone: false }, { mtrl: 1, field: "media", after: "2", undone: false }, { mtrl: 1, field: "media", after: "3", undone: false }]);
  assert.deepEqual([c.fields, c.undone, c.left.fields, c.notUndone.media], [1, 0, 1, 5]);
});
