import test from "node:test";
import assert from "node:assert/strict";
import { hierarchyLinks, hierarchyChain } from "./hierarchy";

// Γραμμές: Ομάδα › Υποκατηγορία › Υπο-υποκατηγορία, μάρκα (σε όλες), χρώμα (σε όλες), όνομα (μοναδικό)
const subs: Record<string, string[]> = { Κινητή: ["Θήκες", "Τζάμια"], Ήχος: ["Ακουστικά", "Ηχεία"] };
const leaves: Record<string, string[]> = { Θήκες: ["Θήκες κινητών", "Θήκες tablet"], Τζάμια: ["Προστασία οθόνης"], Ακουστικά: ["Ψείρες", "Κεφαλής"], Ηχεία: ["Φορητά ηχεία"] };
const rows: string[][] = [];
let k = 0;
for (const [g, ss] of Object.entries(subs)) for (const s of ss) for (const l of leaves[s]) for (let i = 0; i < 6; i++) rows.push([g, s, l, ["NOVA", "ORBIT", "PIXA"][k % 3], ["Μαύρο", "Λευκό"][k % 2], `AX-${410 + k++}-B`]);

test("hierarchyLinks: παιδί = κάθε τιμή του κάτω από μία μόνο τιμή του γονιού, με περισσότερες τιμές, λίγες", () => {
  const links = hierarchyLinks(rows);
  const has = (p: number, c: number) => links.find((l) => l.parent === p && l.child === c);
  assert.ok(has(0, 1)); assert.ok(has(1, 2)); assert.ok(has(0, 2)); // και μεταβατικά
  assert.equal(has(0, 3), undefined); // μάρκα σε όλες τις ομάδες
  assert.equal(has(0, 5), undefined); // όνομα: μοναδικό σε κάθε γραμμή → πάρα πολλές τιμές
  assert.equal(has(1, 0), undefined); // ο γονιός δεν έχει περισσότερες τιμές
  const l = has(1, 2)!;
  assert.equal(l.childValues, 6); assert.equal(l.parentValues, 4); assert.equal(l.paths, 6);
  assert.equal(l.top.parent, "Θήκες"); assert.equal(l.top.rows, 12);
  assert.deepEqual(l.top.parts, [{ value: "Θήκες κινητών", rows: 6 }, { value: "Θήκες tablet", rows: 6 }]);
});
test("hierarchyLinks: 98% των τιμών του παιδιού κάτω από έναν γονιό· μία τιμή σε δύο γονείς από τις 4 → όχι", () => {
  const bad = rows.map((r, i) => (i === 0 ? [r[0], "Ακουστικά", ...r.slice(2)] : r));
  assert.ok(!hierarchyLinks(bad).some((l) => l.parent === 0 && l.child === 1));
});
test("hierarchyChain: από τις στήλες κατηγορίας, το κοντινότερο επίπεδο κάθε φορά (0 → 1 → 2)· κλειδωμένες στήλες δεν μπαίνουν", () => {
  const links = hierarchyLinks(rows);
  assert.deepEqual(hierarchyChain(links, [0]).order, [0, 1, 2]);
  assert.deepEqual(hierarchyChain(links, [0, 1]).order, [0, 1, 2]);
  assert.deepEqual(hierarchyChain(links, [0], new Set([1])).order, [0, 2]);
  assert.deepEqual(hierarchyChain(links, []).order, []);
  assert.deepEqual(hierarchyChain(links, [0]).added.map((l) => [l.parent, l.child]), [[0, 1], [1, 2]]);
});
