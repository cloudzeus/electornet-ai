import { test } from "node:test";
import assert from "node:assert/strict";
import { byFile, draftProgress, parseDraftBody, resumeStep, recToArr, recToSet, toSet, ago, latestAppliedAfter } from "./draft-core";

test("resumeStep: 4–5 ανοίγουν στο 3 (θέλουν νέα προεπισκόπηση)", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 0, 9].map(resumeStep), [1, 2, 3, 3, 3, 1, 3]);
});

test("draftProgress: εξαιρεμένη διαδρομή δεν μετρά ως κατηγορία", () => {
  const paths = [{ key: "a", raws: ["A"] }, { key: "b", raws: ["B", "b"] }, { key: "c", raws: ["C"] }];
  assert.deepEqual(draftProgress(100, paths, new Set(["a", "b"]), new Set(["b"])), { rows: 100, paths: 3, decided: 1, excluded: 1 });
  assert.deepEqual(draftProgress(-1, null, new Set(), new Set()), { rows: 0, paths: 0, decided: 0, excluded: 0 });
});

test("parseDraftBody: δέχεται σωστό, απορρίπτει άκυρα", () => {
  const ok = parseDraftBody({ state: { v: 1, sheetIdx: 0, headerRow: 2, cols: { 0: "field:code" } }, step: 2, progress: { rows: 5, paths: 2, decided: 1, excluded: -3 } });
  assert.ok(!("error" in ok));
  if (!("error" in ok)) { assert.equal(ok.step, 2); assert.deepEqual(ok.progress, { rows: 5, paths: 2, decided: 1, excluded: 0 }); }
  assert.ok("error" in parseDraftBody(null));
  assert.ok("error" in parseDraftBody({ state: { v: 2, sheetIdx: 0, headerRow: 0 }, step: 1 }));
  assert.ok("error" in parseDraftBody({ state: { v: 1, sheetIdx: 0, headerRow: 0 }, step: 7 }));
  assert.ok("error" in parseDraftBody({ state: { v: 1, sheetIdx: 0, headerRow: 0, big: "x".repeat(2 * 1024 * 1024) }, step: 1 }));
});

test("Set ↔ πίνακας: roundtrip μέσα από JSON", () => {
  const r = { g: new Set(["x", "y"]) };
  const back = recToSet(JSON.parse(JSON.stringify(recToArr(r))));
  assert.deepEqual([...back.g], ["x", "y"]);
  assert.deepEqual([...toSet<number>([1, 2])], [1, 2]);
  assert.equal(toSet("όχι πίνακας").size, 0);
});

test("ago: δευτερόλεπτα, λεπτά, ώρες", () => {
  const now = Date.parse("2026-12-04T10:00:00Z");
  assert.equal(ago("2026-12-04T09:59:57Z", now), "πριν 3″");
  assert.equal(ago("2026-12-04T09:56:00Z", now), "πριν 4′");
  assert.equal(ago("2026-12-04T09:00:00Z", now), "πριν 1 ώρα");
});

test("latestAppliedAfter: μόνο ίδιο αρχείο και εκτέλεση μετά την έναρξη, η πιο πρόσφατη", () => {
  const d = { fileName: "a.xlsx", createdAt: new Date("2026-12-07T12:17:00Z") };
  const jobs = [
    { fileName: "a.xlsx", createdAt: new Date("2026-12-07T12:29:00Z") },
    { fileName: "a.xlsx", createdAt: new Date("2026-12-07T13:00:00Z") },
    { fileName: "a.xlsx", createdAt: new Date("2026-12-01T09:00:00Z") }, // παλιότερη από τη δουλειά
    { fileName: "b.xlsx", createdAt: new Date("2026-12-07T14:00:00Z") }, // άλλο αρχείο
  ];
  assert.equal(latestAppliedAfter(d, jobs), "2026-12-07T13:00:00.000Z");
  assert.equal(latestAppliedAfter({ ...d, fileName: "c.xlsx" }, jobs), null);
  assert.equal(latestAppliedAfter(d, []), null);
});

test("byFile: το ίδιο όνομα αρχείου γίνεται μία γραμμή με εκδόσεις, νεότερη μπροστά", () => {
  const d = (id: string, fileName: string, updatedAt: string) => ({ id, fileName, step: 1, progress: null, createdAt: updatedAt, updatedAt, createdBy: null, updatedBy: null, appliedAt: null });
  const g = byFile([
    d("a", "TCL-nea-v4.xlsx", "2026-12-23T10:57:18Z"),
    d("b", "TCL smartphones Μόνο τιμές.xlsx", "2026-12-23T14:08:28Z"),
    d("c", "TCL-nea-v4.xlsx", "2026-12-23T11:00:22Z"),
  ]);
  assert.equal(g.length, 2, "δύο δουλειές, όχι τρεις γραμμές");
  const tcl = g.find((x) => x.head.fileName === "TCL-nea-v4.xlsx")!;
  assert.equal(tcl.head.id, "c", "μπροστά η νεότερη");
  assert.deepEqual(tcl.older.map((o) => o.id), ["a"]);
  assert.deepEqual(g.find((x) => x.head.id === "b")!.older, []);
});
