import { test } from "node:test";
import assert from "node:assert/strict";
import { healthLine, stallLine, overMemory, memGuardLine } from "./health-core";

test("healthLine: μνήμη, καθυστέρηση και εργασίες με χρόνο", () => {
  const line = healthLine({ rssMb: 512, heapUsedMb: 300, heapTotalMb: 400, externalMb: 60, nativeMb: 52, lagP99: 35, lagMax: 120, jobs: [{ key: "xml-feeds", at: 0 }] }, 90_000);
  assert.equal(line, "[health] rss 512MB · heap 300/400MB · buffers 60MB · native 52MB · καθυστέρηση p99 35ms max 120ms · εργασίες: xml-feeds 90″");
});

test("stallLine: χωρίς εργασίες λέει «καμία»", () => {
  assert.equal(stallLine(5300, { rssMb: 900, heapUsedMb: 700, heapTotalMb: 800, jobs: [] }, 0), "[health] ΠΑΓΩΣΕ για 5.3″ · rss 900MB · heap 700/800MB · εργασίες: καμία");
});

test("overMemory: πιάνει το όριο μόνο αφού ζεσταθεί ο server", () => {
  assert.equal(overMemory(2600, 2500, 300_000), true);
  assert.equal(overMemory(2400, 2500, 300_000), false);
  assert.equal(overMemory(9000, 2500, 30_000), false); // μόλις ξεκίνησε — δεν κλείνει
  assert.equal(overMemory(9000, 0, 300_000), false); // χωρίς όριο, καμία ενέργεια
});

test("memGuardLine: λέει το γιατί", () => {
  assert.equal(memGuardLine(2600, 2500), "[health] ΟΡΙΟ ΜΝΗΜΗΣ: rss 2600MB ≥ 2500MB — κλείνω για να με ξαναξεκινήσει το Docker");
});
