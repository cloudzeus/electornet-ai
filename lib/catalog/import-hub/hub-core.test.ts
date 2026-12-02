import { test } from "node:test";
import assert from "node:assert/strict";
import { hubTarget, detectedCard } from "./hub-core";

const E = { icecat: true, eprel: false };
test("hubTarget: απενεργοποίηση, template, ξένο/κλειδιά", () => {
  assert.equal(hubTarget("keys", "deactivate", "j1", E), "/admin/catalog/templates/apenergopoiisi?job=j1");
  assert.equal(hubTarget("foreign", "deactivate", "j1", E), "/admin/catalog/templates/apenergopoiisi?job=j1");
  const t = new URL(hubTarget("template", "fill", "j2", E), "http://x");
  assert.equal(t.pathname, "/admin/catalog/templates");
  assert.deepEqual([t.searchParams.get("job"), t.searchParams.get("intent"), JSON.parse(t.searchParams.get("enrich")!)], ["j2", "fill", E]);
  assert.equal(new URL(hubTarget("foreign", "upsert", "j3", E), "http://x").pathname, "/admin/catalog/templates/import");
  assert.equal(new URL(hubTarget("keys", "fill", "j3", E), "http://x").pathname, "/admin/catalog/templates/import");
});

test("detectedCard: template, ξένο με/χωρίς αποθηκευμένη αντιστοίχιση, κλειδιά", () => {
  const t = detectedCard({ kind: "template", sub: "existing", brand: "Hoover", groups: ["Πλυντήρια", "Στεγνωτήρια"], rows: 48, generatedAt: "2026-11-28T10:00:00Z" }, null);
  assert.equal(t.meta, "Hoover · 2 ομάδες · 48 είδη · βγήκε 28/11");
  const f = detectedCard({ kind: "foreign", rows: 312, headerRow: 2, sheets: ["Τιμοκατάλογος"] }, { name: "Estia" });
  assert.equal(f.meta, "312 γραμμές · φύλλο «Τιμοκατάλογος»");
  assert.match(f.memory!, /«Estia»/);
  assert.equal(f.checks.length, 1);
  assert.equal(detectedCard({ kind: "foreign", rows: 1, headerRow: 0, sheets: ["a", "b"] }, null).checks.length, 2);
  assert.equal(detectedCard({ kind: "keys", rows: 40, keyColumn: "EAN" }, null).meta, "40 γραμμές → προτείνεται απενεργοποίηση");
});
