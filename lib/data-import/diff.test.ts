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
