import test from "node:test";
import assert from "node:assert/strict";
import { undoPlan, specRowsLeft, CHANGED_BY_OTHER, UNREADABLE, NO_PRICE_BEFORE, type Written } from "./undo";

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

test("specRowsLeft: νέα ομάδα → όλες οι γραμμές που γράφτηκαν· μόνο νέα περιγραφή → όσα χαρακτηριστικά δεν είχε η παλιά", () => {
  assert.equal(specRowsLeft(["webGroup"], 14, [], []), 14);
  assert.equal(specRowsLeft(["webGroup", "longDesc"], 9, ["Χρώμα"], ["Χρώμα", "Βάρος"]), 9);
  assert.equal(specRowsLeft(["longDesc"], 12, ["Χρώμα", "Βάρος"], ["χρώμα", "Βάρος", "Ισχύς", "Τάση"]), 2);
  assert.equal(specRowsLeft(["longDesc"], 0, [], ["Ισχύς"]), 0); // ο πίνακας δεν γράφτηκε
  assert.equal(specRowsLeft(["name"], 0, [], []), 0);
  // ο απευθείας γέμισμα του πίνακα (χωρίς αλλαγή πεδίων) μετρά όσες γραμμές γράφτηκαν
  assert.equal(specRowsLeft([], 7, [], []), 7);
});
