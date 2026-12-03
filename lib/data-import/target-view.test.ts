import { test } from "node:test";
import assert from "node:assert/strict";
import { prefillGroup, targetRows, groupCounts, restOf, restDest, pickLabel, setRestDest, type TVGroup } from "./target-view";

// Επινοημένη ομάδα «Τηλεοράσεις» με ετικέτες ενός φανταστικού προμηθευτή (μάρκα AX)
const G: TVGroup = {
  key: "77", title: "Τηλεοράσεις",
  targets: [
    { key: "Εταιρία", label: "Εταιρία", auto: "από τη στήλη μάρκας" }, { key: "Ανάλυση Οθόνης", label: "Ανάλυση Οθόνης" },
    { key: "Εύρος Οθόνης", label: "Εύρος Οθόνης" }, { key: "Χρώμα", label: "Χρώμα" }, { key: "USB Cloning", label: "USB Cloning" },
    { key: "field:weightKg", label: "Βάρος", kind: "field" },
  ],
  labels: [
    { key: "αναλυση οθονης", label: "Ανάλυση οθόνης", count: 60, samples: ["4K"], suggestion: { key: "Ανάλυση Οθόνης", how: "exact", sure: true } },
    { key: "μεγεθος οθονης", label: "Μέγεθος Οθόνης", count: 63, samples: ["115 / 292"], suggestion: { key: "Εύρος Οθόνης", how: "value", sure: false, evidence: { score: 0.7, reason: "μετατροπή" } } },
    { key: "χρωμα", label: "Χρώμα", count: 40, samples: ["Black"], suggestion: { key: "Χρώμα", how: "exact", sure: true } },
    { key: "colour", label: "Colour", count: 12, samples: ["Black"], suggestion: { key: "Χρώμα", how: "alias", sure: true } },
    { key: "brand", label: "Brand", count: 63, samples: ["AX"], suggestion: { key: "ignore", how: "alias", sure: true } },
    { key: "vesa", label: "Vesa", count: 50, samples: ["300x300"] },
    { key: "hdmi", label: "HDMI", count: 55, samples: ["4"] },
  ],
};

test("προσυμπλήρωση: βέβαια μέσα, ένα ανά στόχο (κρατά το με τα περισσότερα είδη), τα υπόλοιπα «μόνο στο site»", () => {
  const { map, notes } = prefillGroup(G, {});
  assert.deepEqual(map, { "αναλυση οθονης": "Ανάλυση Οθόνης", "χρωμα": "Χρώμα", colour: "site", brand: "ignore", "μεγεθος οθονης": "site", vesa: "site", hdmi: "site" });
  assert.deepEqual(notes, [{ target: "Χρώμα", kept: "Χρώμα", moved: ["Colour"] }]);
  // αποθηκευμένη επιλογή δεν αλλάζει
  assert.equal(prefillGroup(G, { vesa: "desc" }).map.vesa, "desc");
  // «μόνο στο site» (προεπιλογή υπολοίπου, π.χ. από παλιό πρόχειρο) δεν κρύβει βέβαιη πρόταση· «αγνόηση»/«περιγραφή» μένουν
  assert.equal(prefillGroup(G, { "αναλυση οθονης": "site" }).map["αναλυση οθονης"], "Ανάλυση Οθόνης");
  assert.equal(prefillGroup(G, { "αναλυση οθονης": "ignore" }).map["αναλυση οθονης"], "ignore");
  // αβέβαιη πρόταση δεν μπαίνει ποτέ χωρίς «Δέξου»
  assert.equal(prefillGroup(G, { "μεγεθος οθονης": "site" }).map["μεγεθος οθονης"], "site");
});

test("γραμμές ανά στόχο: ματιά πρώτα, μετά έτοιμα, αυτόματα, κενά· μετρητές", () => {
  const { map } = prefillGroup(G, {});
  const rows = targetRows(G, map);
  assert.deepEqual(rows.map((r) => [r.target.key, r.status, r.label?.label ?? r.proposal?.label ?? null]), [
    ["Εύρος Οθόνης", "look", "Μέγεθος Οθόνης"], ["Ανάλυση Οθόνης", "ready", "Ανάλυση οθόνης"], ["Χρώμα", "ready", "Χρώμα"],
    ["Εταιρία", "auto", null], ["USB Cloning", "empty", null], ["field:weightKg", "empty", null],
  ]);
  assert.deepEqual(groupCounts(rows), { ready: 2, look: 1, auto: 1, empty: 1 }); // χωρίς τα πεδία του είδους
  // η λίστα επιλογών: η πρόταση του στόχου πρώτη, μετά κατά πλήθος
  assert.equal(rows[0].options[0].key, "μεγεθος οθονης");
  assert.equal(rows[0].options.find((o) => o.key === "αναλυση οθονης")?.used, "Ανάλυση Οθόνης");
  // απορριφθείσα πρόταση («Κανένα») → κενό
  assert.equal(targetRows(G, map, new Set(["Εύρος Οθόνης"])).find((r) => r.target.key === "Εύρος Οθόνης")?.status, "empty");
});

test("ένα ανά στόχο: η νέα ετικέτα παίρνει τη θέση, η παλιά πάει στο «υπόλοιπο»· «Κανένα» αδειάζει", () => {
  const { map } = prefillGroup(G, {});
  const m1 = pickLabel(G, map, "Χρώμα", "colour");
  assert.equal(m1.colour, "Χρώμα"); assert.equal(m1["χρωμα"], "site");
  // ετικέτα από άλλον στόχο: φεύγει από εκεί
  const m2 = pickLabel(G, map, "Εύρος Οθόνης", "αναλυση οθονης");
  assert.equal(m2["αναλυση οθονης"], "Εύρος Οθόνης");
  assert.equal(targetRows(G, m2).find((r) => r.target.key === "Ανάλυση Οθόνης")?.status, "empty");
  assert.equal(pickLabel(G, map, "Χρώμα", null)["χρωμα"], "site");
});

test("υπόλοιπο: ένας προορισμός για όλη την ομάδα, η μάρκα μένει «αγνόηση»", () => {
  const { map } = prefillGroup(G, {});
  assert.deepEqual(restOf(G, map).map((l) => l.key), ["μεγεθος οθονης", "brand", "hdmi", "vesa", "colour"]);
  assert.equal(restDest(G, map), "site");
  const d = setRestDest(G, map, "desc");
  assert.equal(restDest(G, d), "desc");
  assert.deepEqual([d.vesa, d.hdmi, d.brand, d["χρωμα"]], ["desc", "desc", "ignore", "Χρώμα"]);
});

test("ρητή απόφαση του χρήστη δεν αναιρείται από προσυμπλήρωση / «Αποδοχή»", () => {
  const start = prefillGroup(G, {}).map;
  // «Κανένα» σε βέβαιη γραμμή: η ετικέτα πάει στο υπόλοιπο και ΜΕΝΕΙ εκεί
  const none = pickLabel(G, start, "Ανάλυση Οθόνης", null);
  const again = prefillGroup(G, none, new Set(["αναλυση οθονης"])).map;
  assert.equal(again["αναλυση οθονης"], "site");
  assert.equal(targetRows(G, again, new Set(["Ανάλυση Οθόνης"])).find((r) => r.target.key === "Ανάλυση Οθόνης")?.status, "empty");
  // αλλαγή ετικέτας σε βέβαιη γραμμή (Χρώμα → Colour): η νέα μένει, η παλιά δεν ξαναμπαίνει
  const swap = pickLabel(G, start, "Χρώμα", "colour");
  const kept = prefillGroup(G, swap, new Set(["colour", "χρωμα"]));
  assert.equal(kept.map.colour, "Χρώμα");
  assert.equal(kept.map["χρωμα"], "site");
  assert.deepEqual(kept.notes, []);
  // σταθερή: δεύτερη προσυμπλήρωση δεν αλλάζει τίποτα (η οθόνη την τρέχει σε κάθε αλλαγή)
  assert.deepEqual(prefillGroup(G, kept.map, new Set(["colour", "χρωμα"])).map, kept.map);
  assert.deepEqual(prefillGroup(G, start).map, start);
});
