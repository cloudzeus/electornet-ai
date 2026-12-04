import { test } from "node:test";
import assert from "node:assert/strict";
import { prefillGroup, targetRows, groupCounts, restOf, restDest, pickLabel, setRestDest, withSources, icecatMapOf, type TVGroup, type TVLabel } from "./target-view";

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
  assert.deepEqual(groupCounts(rows), { ready: 2, icecat: 0, eprel: 0, look: 1, auto: 1, empty: 1 }); // χωρίς τα πεδία του είδους
  // η λίστα επιλογών: η πρόταση του στόχου πρώτη, μετά κατά πλήθος
  assert.equal(rows[0].options[0].key, "μεγεθος οθονης");
  assert.equal(rows[0].options.find((o) => o.key === "αναλυση οθονης")?.used, "Ανάλυση Οθόνης");
  // απορριφθείσα πρόταση («Κανένα») → κενό
  assert.equal(targetRows(G, map, new Set(["Εύρος Οθόνης"])).find((r) => r.target.key === "Εύρος Οθόνης")?.status, "empty");
  // νέα πρόταση AI περνά πάνω από το «Κανένα» (χωρίς να το σβήσει): το Vesa προτείνεται για το Εύρος Οθόνης
  const ai: TVGroup = { ...G, labels: G.labels.map((l) => (l.key === "vesa" ? { ...l, suggestion: { key: "Εύρος Οθόνης", how: "ai", sure: false } } : l)) };
  const r = targetRows(ai, map, new Set(["Εύρος Οθόνης"])).find((x) => x.target.key === "Εύρος Οθόνης")!;
  assert.deepEqual([r.status, r.proposal?.key], ["look", "vesa"]);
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

// Ετικέτες του Icecat για την ίδια ομάδα (επινοημένες): βέβαιη, πρόταση, και μία για στόχο που το αρχείο ήδη γεμίζει
const ICE: TVLabel[] = [
  { key: "usb cloning", label: "USB cloning", count: 30, samples: ["Ναι"], suggestion: { key: "USB Cloning", how: "exact", sure: true } },
  { key: "display resolution", label: "Display resolution", count: 41, samples: ["3840 x 2160"], suggestion: { key: "Ανάλυση Οθόνης", how: "similar", sure: false } },
  { key: "colour", label: "Colour", count: 20, samples: ["Black"], suggestion: { key: "Χρώμα", how: "alias", sure: true } },
];
// το αρχείο δεν έχει ανάλυση οθόνης
const G2: TVGroup = { ...G, labels: G.labels.filter((l) => l.key !== "αναλυση οθονης"), targets: [...G.targets, { key: "Ενεργειακή Κλάση", label: "Ενεργειακή Κλάση" }] };

test("πηγές: Icecat / EPREL μόνο σε κενά· βέβαιη = έτοιμο, πρόταση = θέλει ματιά· το αρχείο κερδίζει όταν έχουν και τα δύο", () => {
  const map2 = prefillGroup(G2, {}).map;
  const src = { icecat: { labels: ICE, searched: 50 }, eprel: { target: "Ενεργειακή Κλάση", matched: 40, searched: 45, samples: ["E"] } };
  const rows = withSources(targetRows(G2, map2), src, {});
  const by = (k: string) => rows.find((r) => r.target.key === k)!;
  assert.deepEqual([by("USB Cloning").status, by("USB Cloning").source, by("USB Cloning").sourceLabel?.key, by("USB Cloning").sourceCount], ["ready", "icecat", "usb cloning", 30]);
  assert.deepEqual([by("Ανάλυση Οθόνης").status, by("Ανάλυση Οθόνης").source], ["look", "icecat"]);
  assert.deepEqual([by("Ενεργειακή Κλάση").status, by("Ενεργειακή Κλάση").source, by("Ενεργειακή Κλάση").sourceCount], ["ready", "eprel", 40]);
  // το αρχείο γεμίζει το Χρώμα: μένει του αρχείου, με σημείωση ότι το έχει και το Icecat
  assert.deepEqual([by("Χρώμα").status, by("Χρώμα").source, by("Χρώμα").alsoIcecat, by("Χρώμα").alsoIcecatKey], ["ready", undefined, 20, "colour"]);
  assert.deepEqual(groupCounts(rows), { ready: 1, icecat: 1, eprel: 1, look: 2, auto: 1, empty: 0 });
  // «Δέξου» στην πρόταση του Icecat → έτοιμο· «Κανένα» → κενό (καμία πηγή)
  assert.equal(withSources(targetRows(G2, map2), src, { "Ανάλυση Οθόνης": "display resolution" }).find((r) => r.target.key === "Ανάλυση Οθόνης")!.status, "ready");
  const off = withSources(targetRows(G2, map2), src, { "USB Cloning": "none" }).find((r) => r.target.key === "USB Cloning")!;
  assert.equal(off.status, "empty");
  assert.equal(off.source, undefined);
  assert.equal(off.sourceLabel?.key, "usb cloning", "η ετικέτα μένει ως επιλογή για να ξαναγυρίσει");
  // χωρίς αναζήτηση: τίποτα δεν αλλάζει
  assert.deepEqual(withSources(targetRows(G2, map2), {}, {}), targetRows(G2, map2));
});

test("icecatMapOf: η εγγραφή = ό,τι δείχνει η οθόνη — μόνο «έτοιμο από Icecat», όλα τα άλλα ignore", () => {
  const map2 = prefillGroup(G2, {}).map, src = { icecat: { labels: ICE, searched: 50 } };
  const of = (picks: Record<string, string>) => icecatMapOf(ICE, withSources(targetRows(G2, map2), src, picks));
  // το Χρώμα το γεμίζει το αρχείο σε κάποια είδη: η βέβαιη ετικέτα του Icecat γράφει (μόνο στα είδη χωρίς τιμή αρχείου, mergeSources)
  // — η οθόνη το λέει στη γραμμή («το Icecat μόνο στα είδη χωρίς τιμή»)
  assert.deepEqual(of({}), { "usb cloning": "USB Cloning", "display resolution": "ignore", colour: "Χρώμα" });
  assert.deepEqual(of({ "Ανάλυση Οθόνης": "display resolution", "USB Cloning": "none" }), { "usb cloning": "ignore", "display resolution": "Ανάλυση Οθόνης", colour: "Χρώμα" });
  // «Κανένα» στο Χρώμα (καμία πηγή): ούτε συμπλήρωμα από Icecat
  assert.equal(of({ "Χρώμα": "none" }).colour, "ignore");
  // ο στόχος γεμίζει από EPREL: το Icecat δεν γράφει εκεί
  const ep = { ...src, eprel: { target: "USB Cloning", matched: 3, searched: 5, samples: [] } };
  assert.equal(icecatMapOf(ICE, withSources(targetRows(G2, map2), ep, {}))["usb cloning"], "ignore");
});

test("14f πεδίο από στήλη: «αυτόματα», μετρά, καμία πρόταση· ετικέτα/Icecat μόνο ως επιλογή — οθόνη = εγγραφή", () => {
  const W: TVGroup = {
    key: "9", title: "Τηλεοράσεις", targets: [{ key: "Χρώμα", label: "Χρώμα" }, { key: "field:weightKg", label: "Βάρος", kind: "field", auto: "από τη στήλη «NetProductWeight»" }, { key: "field:guaranteeMonths", label: "Εγγύηση", kind: "field" }],
    labels: [{ key: "βαρος", label: "Βάρος", count: 30, samples: ["9 kg"], suggestion: { key: "field:weightKg", how: "exact", sure: true } }],
  };
  const map = prefillGroup(W, {}).map;
  assert.equal(map["βαρος"], "site", "η βέβαιη ετικέτα δεν μπαίνει μόνη της πάνω από τη στήλη");
  const rows = targetRows(W, map), w = rows.find((r) => r.target.key === "field:weightKg")!;
  assert.deepEqual([w.status, w.proposal], ["auto", undefined]);
  assert.deepEqual(groupCounts(rows), { ready: 0, icecat: 0, eprel: 0, look: 0, auto: 1, empty: 1 });
  // ρητή επιλογή της ετικέτας: μένει «αυτόματα» (η στήλη μετρά πρώτη), με την ετικέτα
  const picked = targetRows(W, { ...map, βαρος: "field:weightKg" }).find((r) => r.target.key === "field:weightKg")!;
  assert.deepEqual([picked.status, picked.label?.key], ["auto", "βαρος"]);
  // Icecat: επιλογή μόνο· με ρητή επιλογή γράφει στα είδη χωρίς τιμή στη στήλη
  const ICEW = [{ key: "βαρος (χωρις βαση)", label: "Βάρος (χωρίς βάση)", count: 8, samples: ["6,6 kg"], suggestion: { key: "field:weightKg", how: "exact", sure: true } }];
  const src = { icecat: { labels: ICEW, searched: 10 } };
  const off = withSources(targetRows(W, map), src, {});
  assert.equal(off.find((r) => r.target.key === "field:weightKg")!.sourceLabel?.key, "βαρος (χωρις βαση)");
  assert.equal(icecatMapOf(ICEW, off)["βαρος (χωρις βαση)"], "ignore");
  const on = withSources(targetRows(W, map), src, { "field:weightKg": "βαρος (χωρις βαση)" });
  assert.equal(icecatMapOf(ICEW, on)["βαρος (χωρις βαση)"], "field:weightKg");
  // πεδίο χωρίς στήλη: το Icecat γεμίζει όπως στα χαρακτηριστικά
  const G3: TVGroup = { ...W, targets: W.targets.map((t) => (t.key === "field:weightKg" ? { ...t, auto: undefined } : t)), labels: [] };
  const r3 = withSources(targetRows(G3, {}), src, {}).find((r) => r.target.key === "field:weightKg")!;
  assert.deepEqual([r3.status, r3.source], ["ready", "icecat"]);
});

test("14f-1 μετρητές: πεδίο του είδους με πρόταση («Δέξου») μετρά στην κεφαλίδα· κενό πεδίο όχι", () => {
  const W: TVGroup = { ...G, labels: [...G.labels, { key: "βαρος (χωρισ βαση)", label: "Βάρος (χωρίς βάση)", count: 20, samples: ["6 kg"], suggestion: { key: "field:weightKg", how: "similar", sure: false, evidence: { score: 0.7, reason: "η συσκευή χωρίς βάση" } } }] };
  const rows = targetRows(W, prefillGroup(W, {}).map);
  assert.equal(rows.find((r) => r.target.key === "field:weightKg")?.status, "look");
  assert.deepEqual(groupCounts(rows), { ready: 2, icecat: 0, eprel: 0, look: 2, auto: 1, empty: 1 });
});

test("ψευδο-ετικέτα ενός στόχου (`only`): όχι στο υπόλοιπο, όχι σε άλλους στόχους, «Όχι» = αγνόηση, φεύγει = σβήνεται", () => {
  const g: TVGroup = { key: "7", title: "Ηχεία", targets: [{ key: "Χρώμα", label: "Χρώμα" }, { key: "Ισχύς", label: "Ισχύς" }], labels: [
    { key: "χρωμα", label: "Χρώμα", count: 3, samples: ["Μαύρο"] },
    { key: "λεξη: χρωμα", label: "Λέξη του ονόματος: Χρώμα", count: 5, samples: ["Μαύρο", "Λευκό"], only: "Χρώμα", suggestion: { key: "Χρώμα", how: "meaning", sure: false } },
  ] };
  const { map } = prefillGroup(g, {});
  assert.equal(map["λεξη: χρωμα"], undefined); // όχι «μόνο στο site»
  assert.deepEqual(restOf(g, map).map((l) => l.key), ["χρωμα"]);
  const rows = targetRows(g, map);
  assert.ok(!rows.find((r) => r.target.key === "Ισχύς")!.options.some((o) => o.key === "λεξη: χρωμα"));
  assert.equal(rows.find((r) => r.target.key === "Χρώμα")!.proposal?.key, "λεξη: χρωμα");
  const yes = pickLabel(g, map, "Χρώμα", "λεξη: χρωμα");
  assert.equal(yes["λεξη: χρωμα"], "Χρώμα");
  assert.equal(pickLabel(g, yes, "Χρώμα", "χρωμα")["λεξη: χρωμα"], undefined); // άλλη ετικέτα στον στόχο: σβήνεται, όχι «site»
  assert.equal(pickLabel(g, map, "Χρώμα", null)["λεξη: χρωμα"], "ignore"); // «Όχι»
});
