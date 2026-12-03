import { test } from "node:test";
import assert from "node:assert/strict";
import { healthLine, stallLine } from "./health-core";

test("healthLine: μνήμη, καθυστέρηση και εργασίες με χρόνο", () => {
  const line = healthLine({ rssMb: 512, heapUsedMb: 300, heapTotalMb: 400, lagP99: 35, lagMax: 120, jobs: [{ key: "xml-feeds", at: 0 }] }, 90_000);
  assert.equal(line, "[health] rss 512MB · heap 300/400MB · καθυστέρηση p99 35ms max 120ms · εργασίες: xml-feeds 90″");
});

test("stallLine: χωρίς εργασίες λέει «καμία»", () => {
  assert.equal(stallLine(5300, { rssMb: 900, heapUsedMb: 700, heapTotalMb: 800, jobs: [] }, 0), "[health] ΠΑΓΩΣΕ για 5.3″ · rss 900MB · heap 700/800MB · εργασίες: καμία");
});
