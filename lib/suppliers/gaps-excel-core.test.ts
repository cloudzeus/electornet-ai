import assert from "node:assert/strict";
import { test } from "node:test";
import { fillPlan } from "./gaps-excel-core";
import { rawView } from "./raw-core";

const heads = ["Code", "Name", "Gallery URL", "Energy Label", "Noiselevel min"];
const body = Array.from({ length: 10 }, (_, i) => ["11" + i, "HOOD " + i, i < 8 ? "https://a/1.jpg" : "", i < 3 ? "A" : "", ""]);
const v = rawView("csv", heads, body, 10);

test("στο φύλλο μπαίνουν μόνο τα προϊόντα που λείπει κάτι, και μόνο οι στήλες που ζητάμε", () => {
  const p = fillPlan(heads, body, v.gaps);
  assert.deepEqual(p.cols.map((c) => [c.head, c.ask]), [["Code", false], ["Name", false], ["Energy Label", true], ["Gallery URL", true]], "κλειδιά πρώτα, μετά τα ζητούμενα· το Noiselevel min δεν μας αφορά");
  assert.equal(p.rows.length, 7, "τα τρία πρώτα προϊόντα τα έχουν όλα και μένουν έξω");
  assert.deepEqual(p.rows[0].cells, ["113", "HOOD 3", "", "https://a/1.jpg"], "η πρώτη γραμμή του φύλλου είναι το τέταρτο προϊόν");
  assert.equal(p.rows[0].missing, 1);
});

test("όσα έχει ήδη ο προμηθευτής μένουν μέσα, για να μη τα ξαναγράψει", () => {
  const p = fillPlan(heads, body, v.gaps);
  const last = p.rows.at(-1)!;
  assert.equal(last.missing, 2, "στο τελευταίο προϊόν λείπουν φωτογραφία και ετικέτα");
  assert.deepEqual(last.cells.slice(2), ["", ""]);
  assert.equal(p.of, 10);
});
