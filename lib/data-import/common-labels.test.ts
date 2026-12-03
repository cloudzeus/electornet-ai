import test from "node:test";
import assert from "node:assert/strict";
import { commonLabels, applyCommon, unplacedOf, assignUnplaced, missingLabels, missingText, type LabelGroup } from "./common-labels";

const g = (key: string, labels: [string, number, string?][], targets: string[]): LabelGroup => ({
  key, title: `Ομάδα ${key}`, targets: targets.map((t) => ({ key: t, label: t })),
  labels: labels.map(([label, count, sug]) => ({ key: label.toLowerCase(), label, count, samples: [`τιμή ${label}`], ...(sug ? { suggestion: { key: sug, how: "exact" as const } } : {}) })),
});
const groups = [
  g("1", [["Brand", 10], ["Βάρος", 8], ["Ισχύς", 5, "Ισχύς"]], ["field:weightKg", "Ισχύς"]),
  g("2", [["Brand", 20], ["Βάρος", 4], ["Αδιάβροχο", 3]], ["field:weightKg", "Χρώμα"]),
  g("3", [["Brand", 7], ["Υλικό", 30]], ["field:weightKg"]),
  g("4", [["Brand", 1], ["Βάρος", 2]], ["field:weightKg"]),
];
const EXTRA = ["ignore", "desc", "site"];

test("commonLabels: σε ≥ 3 ομάδες (ή ≥ 50% τους) → μία γραμμή με είδη, ομάδες, κοινούς στόχους· «Πριν» όταν διέφεραν", () => {
  const map = { "1": { brand: "ignore" }, "2": { brand: "desc" }, "3": { brand: "ignore" } };
  const c = commonLabels(groups, map, EXTRA);
  assert.deepEqual(c.map((x) => x.key), ["brand", "βάρος"]);
  const brand = c[0];
  assert.equal(brand.items, 38); assert.deepEqual(brand.groups, ["1", "2", "3", "4"]);
  assert.deepEqual(brand.targets, ["field:weightKg", "ignore", "desc", "site"]);
  assert.equal(brand.value, null);
  assert.deepEqual(brand.before, [{ target: "ignore", groups: 2 }, { target: "desc", groups: 1 }, { target: "", groups: 1 }]);
  const same = commonLabels(groups, { "1": { βάρος: "field:weightKg" }, "2": { βάρος: "field:weightKg" }, "4": { βάρος: "field:weightKg" } }, EXTRA).find((x) => x.key === "βάρος")!;
  assert.equal(same.value, "field:weightKg"); assert.deepEqual(same.before, []);
  assert.deepEqual(commonLabels([groups[0], groups[1]], {}, EXTRA).map((x) => x.key), ["brand", "βάρος"]); // 2 από 2 ομάδες = 100%
});
test("applyCommon: μία επιλογή → σε κάθε ομάδα που έχει την ετικέτα και τον στόχο· η ανά ομάδα αλλαγή μένει δυνατή μετά", () => {
  const m = applyCommon(groups, {}, "βάρος", "field:weightKg", EXTRA);
  assert.deepEqual(m, { "1": { βάρος: "field:weightKg" }, "2": { βάρος: "field:weightKg" }, "4": { βάρος: "field:weightKg" } });
  assert.deepEqual(applyCommon(groups, {}, "brand", "Ισχύς", EXTRA), { "1": { brand: "Ισχύς" } }); // στόχος μόνο της ομάδας 1
});
test("unplacedOf / assignUnplaced: ετικέτες χωρίς επιλογή της ομάδας → όλες στην περιγραφή ή μόνο στο site", () => {
  const map = { "2": { brand: "ignore" } };
  const u = unplacedOf(groups[1], map);
  assert.deepEqual(u.map((l) => l.key), ["βάρος", "αδιάβροχο"]);
  assert.deepEqual(assignUnplaced(groups[1], map, "site"), { "2": { brand: "ignore", βάρος: "site", αδιάβροχο: "site" } });
});
test("missingLabels: χωρίς ταίριασμα στην ομάδα τους (και όχι αντιστοιχισμένες σε στόχο της), τα περισσότερα είδη πρώτα· κείμενο αντιγραφής", () => {
  const map = { "1": { brand: "ignore" }, "3": { υλικό: "site" }, "2": { βάρος: "field:weightKg" } };
  const m = missingLabels(groups, map);
  assert.deepEqual(m.map((x) => `${x.group}:${x.key}`), ["3:υλικό", "2:brand", "1:βάρος", "3:brand", "2:αδιάβροχο", "4:βάρος", "4:brand"]);
  assert.ok(!m.some((x) => x.group === "1" && x.key === "brand")); // ρητή «Αγνόηση»: δεν τη θέλουμε, δεν «λείπει»
  assert.equal(m[0].key, "υλικό"); assert.equal(m[0].count, 30);
  assert.ok(!m.some((x) => x.group === "1" && x.key === "ισχύς")); // έχει πρόταση στην ομάδα της
  assert.ok(!m.some((x) => x.group === "2" && x.key === "βάρος")); // αντιστοιχίστηκε σε πεδίο
  assert.equal(missingText(m.slice(0, 2)), "Υλικό · Ομάδα 3 · 30 είδη\nBrand · Ομάδα 2 · 20 είδη");
});
