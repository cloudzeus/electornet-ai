import test from "node:test";
import assert from "node:assert/strict";
import { detectKind, suggestIntent } from "./detect";

const meta = { v: 1, kind: "new", brandId: "b1", brand: "Δοκιμή", generatedAt: "2026-12-01T10:00:00Z", sheets: [{ name: "Τηλεόραση", groupS1Id: 1, group: "Τηλεοράσεις" }, { name: "Πλυντήρια", groupS1Id: 2, group: "Πλυντήρια ρούχων" }] };

test("meta.kind=new → template/new με τα ονόματα ομάδων", () => {
  const k = detectKind({ sheetNames: ["Οδηγίες", "Τηλεόραση", "Πλυντήρια", "_meta"], meta, firstSheet: [["Κωδικός", "Όνομα"], ["1", "a"], ["2", "b"]] });
  assert.deepEqual(k, { kind: "template", sub: "new", brand: "Δοκιμή", groups: ["Τηλεοράσεις", "Πλυντήρια ρούχων"], rows: 2, generatedAt: "2026-12-01T10:00:00Z" });
  assert.equal(suggestIntent(k), "upsert");
});
test("1 στήλη «Κωδικός» + 40 γραμμές → keys, deactivate", () => {
  const k = detectKind({ sheetNames: ["Φύλλο1"], meta: null, firstSheet: [["Κωδικός"], ...Array.from({ length: 40 }, (_, i) => [`K${i}`])] });
  assert.deepEqual(k, { kind: "keys", rows: 40, keyColumn: "Κωδικός" });
  assert.equal(suggestIntent(k), "deactivate");
});
test("τιμοκατάλογος 12 στηλών → foreign, upsert", () => {
  const head = Array.from({ length: 12 }, (_, i) => (i === 0 ? "SKU" : `Στήλη ${i}`));
  const k = detectKind({ sheetNames: ["Τιμές"], meta: null, firstSheet: [["Τιμοκατάλογος 2026"], head, head.map(() => "x"), head.map(() => "y")] });
  assert.equal(k.kind, "foreign");
  assert.equal(suggestIntent(k), "upsert");
});
test("χαλασμένο meta → foreign, όχι σφάλμα", () => {
  const k = detectKind({ sheetNames: ["A"], meta: "{", firstSheet: [["a", "b", "c", "d"], ["1", "2", "3", "4"]] });
  assert.equal(k.kind, "foreign");
});

test("«Κωδικός | Τιμή» με τιμές → foreign/upsert (όχι deactivate)", () => {
  const k = detectKind({ sheetNames: ["A"], meta: null, firstSheet: [["Κωδικός", "Τιμή"], ["A1", "12,50"], ["A2", "9,90"]] });
  assert.equal(k.kind, "foreign");
  assert.equal(suggestIntent(k), "upsert");
});
test("«SKU | Όνομα | Τιμή» → foreign", () => {
  assert.equal(detectKind({ sheetNames: ["A"], meta: null, firstSheet: [["SKU", "Όνομα", "Τιμή"], ["A1", "Φούρνος", "100"]] }).kind, "foreign");
});
test("«Κωδικός | EAN» → keys/deactivate", () => {
  const k = detectKind({ sheetNames: ["A"], meta: null, firstSheet: [["Κωδικός", "EAN"], ["A1", "4006381333931"], ["A2", "4006381333932"]] });
  assert.deepEqual(k, { kind: "keys", rows: 2, keyColumn: "Κωδικός" });
  assert.equal(suggestIntent(k), "deactivate");
});
test("template existing / media και totalRows", () => {
  const fs = [["Κωδικός"], ["1"]];
  const e = detectKind({ sheetNames: ["x"], meta: { ...meta, kind: "existing" }, firstSheet: fs, totalRows: 57 });
  assert.equal(e.kind === "template" && e.sub, "existing");
  assert.equal(e.kind === "template" && e.rows, 57);
  const m = detectKind({ sheetNames: ["x"], meta: JSON.stringify({ ...meta, kind: "media" }), firstSheet: fs });
  assert.equal(m.kind === "template" && m.sub, "media");
  assert.equal(m.kind === "template" && m.rows, 1);
});
