import { test } from "node:test";
import assert from "node:assert/strict";
import { runEnrich, fillFrom, sampleByGroup, icecatLabels, parseEnrich, applyBudget, shortfalls, LATER_NOTE, type EnrichDeps, type EnrichOpts, type EnrichRow, type EnrichLimits, type Enriched } from "./enrich-sources-core";

const enrichRows = (rows: EnrichRow[], opts: EnrichOpts, deps: EnrichDeps, limits?: EnrichLimits) => runEnrich(rows, opts, deps, limits);

// Ψεύτικες πηγές: καμία κλήση Icecat/EPREL/βάσης. Ομάδα 1 = πλυντήρια (έχει EPREL), ομάδα 2 = καφετιέρες (χωρίς).
const GROUPS = new Map([
  [1, { name: "Πλυντήρια ρούχων", specs: [{ name: "Χωρητικότητα" }, { name: "Ενεργειακή κλάση" }, { name: "Στροφές" }] }],
  [2, { name: "Καφετιέρες", specs: [{ name: "Ισχύς" }] }],
]);
function fakes(over: Partial<EnrichDeps> = {}, clock = { t: 0 }) {
  const calls = { icecat: 0, eprel: 0 };
  const deps: EnrichDeps = {
    now: () => clock.t,
    icecat: async () => { calls.icecat++; return { status: "found", specs: [{ key: "Χωρητικότητα", value: "9 kg" }, { key: "Ενεργειακή κλάση", value: "B" }, { key: "Χρώμα πλαισίου", value: "λευκό" }], images: ["https://x/1.jpg", "https://x/2.jpg"] }; },
    eprel: async () => { calls.eprel++; return { status: "matched", model: "WW90T", energyClass: "A" }; },
    cached: async () => new Map(),
    groups: async () => GROUPS,
    labelMemory: async () => ({}),
    ...over,
  };
  return { deps, calls };
}
const row = (key: string, groupS1Id: number | null = 1, extra = {}) => ({ key, ean: "8806090000000", code: "WW90T", model: "WW90T", brand: "Samsung", title: "Πλυντήριο", groupS1Id, ...extra });

test("enrichRows: Icecat αντιστοιχισμένο στην ομάδα, EPREL στην ενεργειακή κλάση, σημειώσεις", async () => {
  const { deps } = fakes();
  const e = (await enrichRows([row("a")], { icecat: true, eprel: true }, deps)).get("a")!;
  assert.deepEqual(e.layers, [{ source: "icecat", specs: { Χωρητικότητα: "9 kg", "Ενεργειακή κλάση": "B" } }, { source: "eprel", specs: { "Ενεργειακή κλάση": "A" } }]);
  assert.deepEqual(e.images, ["https://x/1.jpg", "https://x/2.jpg"]);
  assert.deepEqual(e.notes, ["Icecat: 2 χαρακτηριστικά, 2 φωτογραφίες (1 χωρίς αντιστοίχιση στην ομάδα — αγνοούνται)", "EPREL: βρέθηκε (μοντέλο WW90T)"]);
  assert.equal(e.eprelModel, "WW90T");
});

test("enrichRows: EPREL μόνο σε ομάδες με ενεργειακή σήμανση· φωτογραφίες μόνο αν το είδος δεν έχει", async () => {
  const { deps, calls } = fakes();
  const m = await enrichRows([row("a", 2, { hasImages: true })], { icecat: true, eprel: true }, deps);
  assert.equal(calls.eprel, 0);
  assert.deepEqual(m.get("a")!.images, []);
  assert.equal(m.get("a")!.notes[0], "Icecat: 0 χαρακτηριστικά (3 χωρίς αντιστοίχιση στην ομάδα — αγνοούνται)");
});

test("enrichRows: σφάλμα πηγής = σημείωση, όχι αποτυχία της γραμμής· διφορούμενο / δεν βρέθηκε", async () => {
  const { deps } = fakes({ icecat: async () => { throw new Error("timeout"); }, eprel: async () => ({ status: "ambiguous", model: null }) });
  const e = (await enrichRows([row("a")], { icecat: true, eprel: true }, deps)).get("a")!;
  assert.deepEqual(e.notes, ["Icecat: σφάλμα — timeout", "EPREL: διφορούμενο — έλεγξέ το"]);
  const { deps: d2 } = fakes({ icecat: async () => ({ status: "none", specs: [] }), eprel: async () => ({ status: "none", model: null }) });
  assert.deepEqual((await enrichRows([row("a")], { icecat: true, eprel: true }, d2)).get("a")!.notes, ["Icecat: δεν βρέθηκε", "EPREL: δεν βρέθηκε"]);
});

test("enrichRows: cache υπάρχοντος προϊόντος → καμία κλήση, και χωρίς eprelModel (είναι ήδη δεμένο)", async () => {
  const { deps, calls } = fakes({ cached: async (ids) => new Map(ids.map((id) => [id, { icecat: { status: "found" as const, specs: [{ key: "Στροφές", value: "1400" }] }, eprel: { status: "matched" as const, model: "WW90T", energyClass: "A" } }])) });
  const e = (await enrichRows([row("a", 1, { productId: "p1" })], { icecat: true, eprel: true }, deps)).get("a")!;
  assert.deepEqual(calls, { icecat: 0, eprel: 0 });
  assert.deepEqual(e.layers[0], { source: "icecat", specs: { Στροφές: "1400" } });
  assert.equal(e.eprelModel, undefined);
});

test("enrichRows: όριο γραμμών → οι υπόλοιπες «μετά την εκτέλεση» χωρίς καμία κλήση", async () => {
  const { deps, calls } = fakes({}, { t: 0 });
  const m = await enrichRows([row("a"), row("b"), row("c"), row("d"), row("e")], { icecat: true, eprel: false }, deps, { cap: 2 });
  assert.equal(calls.icecat, 2);
  for (const k of ["c", "d", "e"]) assert.deepEqual(m.get(k), { layers: [], images: [], notes: [LATER_NOTE], groupS1Id: 1, later: true });
  assert.equal(m.get("a")!.later, undefined);
});

test("enrichRows: όριο χρόνου → όσες δεν ξεκίνησαν σημειώνονται, όσες ξεκίνησαν τελειώνουν", async () => {
  const clock = { t: 0 };
  // 4 ταυτόχρονες κλήσεις ξεκινούν στο 0 και τελειώνουν στα 100 s (> 90 s): οι υπόλοιπες δεν ξεκινούν
  let n = 0;
  const { deps } = fakes({ icecat: async () => { n++; await new Promise((r) => setTimeout(r, 5)); clock.t = 100_000; return { status: "none", specs: [] }; } }, clock);
  const keys = ["a", "b", "c", "d", "e", "f"];
  const m = await enrichRows(keys.map((k) => row(k)), { icecat: true, eprel: false }, deps, { budgetMs: 90_000, laterNote: "ΑΡΓΟΤΕΡΑ" });
  assert.equal(n, 4);
  assert.deepEqual(keys.filter((k) => m.get(k)?.later), ["e", "f"]);
  assert.deepEqual(m.get("e")!.notes, ["ΑΡΓΟΤΕΡΑ"]);
});

test("enrichRows: χωρίς ομάδα ή με κλειστές επιλογές → τίποτα", async () => {
  const { deps, calls } = fakes();
  assert.equal((await enrichRows([row("a", null)], { icecat: true, eprel: true }, deps)).size, 0);
  assert.equal((await enrichRows([row("a")], { icecat: false, eprel: false }, deps)).size, 0);
  assert.equal(calls.icecat + calls.eprel, 0);
});

test("fillFrom: μόνο κενά της ομάδας, ευθυγράμμιση στις επιλογές, διαφωνία αρχείου/EPREL ως προειδοποίηση", () => {
  const e: Enriched = { layers: [{ source: "icecat", specs: { Χωρητικότητα: "9 kg", Στροφές: "1400 rpm", Άγνωστο: "x" } }, { source: "eprel", specs: { "Ενεργειακή κλάση": "B" } }], images: [], notes: [], groupS1Id: 1 };
  const defs = [{ name: "Χωρητικότητα", code: 1, options: [] }, { name: "Ενεργειακή κλάση", code: 2, options: [{ name: "A" }, { name: "B" }] }, { name: "Στροφές", code: 3, options: [{ name: "1400 στροφές" }] }];
  const r = fillFrom({ Χωρητικότητα: "8 kg" }, { "Ενεργειακή κλάση": "A" }, e, defs, { 3: { "1400 rpm": "1400 στροφές" } });
  assert.deepEqual(r.add, { Στροφές: "1400 στροφές" });
  assert.deepEqual(r.from, { Στροφές: "icecat" });
  assert.equal(r.warnings.length, 1);
  assert.match(r.warnings[0], /το αρχείο γράφει «A», το EPREL «B»/);
  assert.deepEqual(fillFrom({}, {}, undefined, defs), { add: {}, from: {}, warnings: [] });
});

test("parseEnrich: απουσία → και τα δύο ανοιχτά· JSON κλείνει όποιο είναι false", () => {
  assert.deepEqual(parseEnrich(null), { icecat: true, eprel: true });
  assert.deepEqual(parseEnrich("όχι json"), { icecat: true, eprel: true });
  assert.deepEqual(parseEnrich('{"icecat":false}'), { icecat: false, eprel: true });
  assert.deepEqual(parseEnrich({ icecat: true, eprel: false }), { icecat: true, eprel: false });
});

test("runEnrich: κλήση που δεν απαντά ποτέ → η γραμμή γίνεται «later» μόλις τελειώσει ο χρόνος (το όριο δεσμεύει τον πραγματικό χρόνο)", async () => {
  const { deps } = fakes({ now: () => Date.now(), icecat: () => new Promise(() => {}), eprel: () => new Promise(() => {}) });
  const t = Date.now();
  const keys = ["a", "b", "c", "d", "e", "f"];
  const m = await enrichRows(keys.map((k) => row(k)), { icecat: true, eprel: true }, deps, { budgetMs: 40, laterNote: "ΑΡΓΟΤΕΡΑ" });
  assert.ok(Date.now() - t < 1000);
  assert.deepEqual(keys.filter((k) => m.get(k)?.later), keys);
  assert.deepEqual(m.get("a")!.notes, ["ΑΡΓΟΤΕΡΑ"]);
});

test("runEnrich: όριο ≤ 0 → καμία κλήση (ούτε βάση), όλες οι γραμμές «later»", async () => {
  let n = 0;
  const { deps, calls } = fakes({ groups: async () => { n++; return GROUPS; } });
  const m = await enrichRows([row("a"), row("b")], { icecat: true, eprel: true }, deps, { budgetMs: 0 });
  assert.deepEqual([calls.icecat, calls.eprel, n], [0, 0, 0]);
  assert.equal(m.get("b")!.later, true);
});

test("runEnrich: η κλάση του EPREL μόνο στο κύριο χαρακτηριστικό (όχι SDR/HDR)", async () => {
  const tv = new Map([[3, { name: "Τηλεοράσεις", specs: [{ name: "Ενεργειακή κλάση SDR" }, { name: "Ενεργειακή κλάση" }, { name: "Ενεργειακή κλάση HDR" }] }]]);
  const { deps } = fakes({ groups: async () => tv });
  const e = (await enrichRows([row("a", 3)], { icecat: false, eprel: true }, deps)).get("a")!;
  assert.deepEqual(e.layers, [{ source: "eprel", specs: { "Ενεργειακή κλάση": "A" } }]);
  const only = new Map([[3, { name: "Τηλεοράσεις", specs: [{ name: "Ενεργειακή κλάση SDR" }] }]]);
  const { deps: d2 } = fakes({ groups: async () => only });
  assert.deepEqual((await enrichRows([row("a", 3)], { icecat: false, eprel: true }, d2)).get("a")!.layers, []);
});

test("runEnrich: έως 4 φωτογραφίες Icecat ανά γραμμή", async () => {
  const { deps } = fakes({ icecat: async () => ({ status: "found", specs: [], images: ["1", "2", "3", "4", "5", "6"] }) });
  assert.deepEqual((await enrichRows([row("a")], { icecat: true, eprel: false }, deps)).get("a")!.images, ["1", "2", "3", "4"]);
});

test("applyBudget: έως 60 s και πάντα 30 s πριν από το όριο δημιουργίας (120 s)· shortfalls: μόνο ό,τι δεν συμπληρώθηκε", () => {
  assert.equal(applyBudget(0, 0), 60_000);
  assert.equal(applyBudget(0, 50_000), 40_000);
  assert.ok(applyBudget(0, 95_000) <= 0);
  assert.deepEqual(shortfalls(["Icecat: 3 χαρακτηριστικά, 2 φωτογραφίες", "EPREL: βρέθηκε (μοντέλο X)", "EPREL: δεν βρέθηκε", "Icecat: σφάλμα — x", LATER_NOTE]), ["EPREL: δεν βρέθηκε", "Icecat: σφάλμα — x", LATER_NOTE]);
  assert.deepEqual(shortfalls(undefined), []);
});

test("enrichRows: η κατηγορία του Icecat (ίδια απάντηση, καμία νέα κλήση) κρατιέται ως τεκμήριο κατηγορίας", async () => {
  const { deps } = fakes({ icecat: async () => ({ status: "found", specs: [], category: "Washing Machines" }) });
  const e = (await enrichRows([row("a")], { icecat: true, eprel: false }, deps)).get("a")!;
  assert.equal(e.icecatCategory, "Washing Machines");
});

// ---------- Task 18b fix 1: Icecat πριν την κατηγορία, μία κλήση ανά γραμμή ----------
import { prefetchIcecat } from "./enrich-sources-core";

test("prefetchIcecat: φέρνει το Icecat των γραμμών μέσα στο όριο· σφάλμα = απάντηση «failed»· ό,τι δεν προλάβει → late", async () => {
  const clock = { t: 0 };
  let n = 0;
  const icecat = async (p: { sku: string }) => { n++; if (p.sku === "ERR") throw new Error("timeout"); if (n >= 3) clock.t = 999_999; return { status: "found" as const, specs: [], category: `C-${p.sku}` }; };
  const rows = ["A", "ERR", "B", "C", "D", "E"].map((k) => row(k, null, { code: k }));
  const { hits, late } = await prefetchIcecat(rows, { icecat, now: () => clock.t }, { budgetMs: 1000, cap: 5 });
  assert.equal(hits.get("A")?.category, "C-A");
  assert.equal(hits.get("ERR")?.status, "failed");
  assert.ok(late.includes("E")); // πάνω από το cap
  assert.ok(late.length >= 2);
  for (const k of late) assert.ok(!hits.has(k));
});
test("runEnrich: γραμμή με Icecat που φέραμε ήδη δεν ξαναρωτά το Icecat (μία κλήση ανά γραμμή)", async () => {
  const { deps, calls } = fakes();
  const pre = { status: "found" as const, specs: [{ key: "Χωρητικότητα", value: "8 kg" }], category: "Washers" };
  const e = (await enrichRows([row("a", 1, { icecat: pre })], { icecat: true, eprel: false }, deps)).get("a")!;
  assert.equal(calls.icecat, 0);
  assert.deepEqual(e.layers, [{ source: "icecat", specs: { Χωρητικότητα: "8 kg" } }]);
  assert.equal(e.icecatCategory, "Washers");
});

test("runEnrich: Icecat γεμίζει μόνο με βέβαιο όνομα (μνήμη / ίδιο / alias) ή με απόφαση του βήματος (`icecatMap`)", async () => {
  const icecat = async () => ({ status: "found" as const, specs: [{ key: "Χωρητικότητα πλύσης", value: "9 kg" }, { key: "Στροφές", value: "1400" }, { key: "Ενεργειακή κλάση", value: "B" }] });
  const { deps } = fakes({ icecat });
  // «Χωρητικότητα πλύσης» ≈ «Χωρητικότητα» = πρόταση: χωρίς έγκριση δεν γράφεται
  assert.deepEqual((await enrichRows([row("a")], { icecat: true, eprel: false }, deps)).get("a")!.layers, [{ source: "icecat", specs: { Στροφές: "1400", "Ενεργειακή κλάση": "B" } }]);
  // εγκρίθηκε στο βήμα · «Στροφές» = «Κανένα» στο βήμα
  const map = { 1: { "Χωρητικότητα πλύσης": "Χωρητικότητα", Στροφές: "ignore" } };
  assert.deepEqual((await enrichRows([row("a")], { icecat: true, eprel: false }, deps, { icecatMap: map })).get("a")!.layers, [{ source: "icecat", specs: { Χωρητικότητα: "9 kg", "Ενεργειακή κλάση": "B" } }]);
});

test("sampleByGroup: έως `cap` γραμμές, εναλλάξ από κάθε ομάδα (κάθε ομάδα παίρνει δείγμα)", () => {
  const rows = [...["a1", "a2", "a3", "a4"].map((k) => ({ key: k, groupS1Id: 1 })), { key: "b1", groupS1Id: 2 }, { key: "c1", groupS1Id: 3 }, { key: "c2", groupS1Id: 3 }];
  assert.deepEqual(sampleByGroup(rows, 4).map((r) => r.key), ["a1", "b1", "c1", "a2"]);
  assert.equal(sampleByGroup(rows, 100).length, 7);
});

test("icecatLabels: ετικέτες του Icecat ανά ομάδα — σε πόσα είδη βρέθηκε η καθεμία και έως 30 διαφορετικά δείγματα", () => {
  const hits = [
    { status: "found" as const, specs: [{ key: "Smart TV", value: "Ναι" }, { key: "Wi-Fi", value: "Ναι" }] },
    { status: "found" as const, specs: [{ key: "Smart TV", value: "Ναι" }, { key: "Smart TV", value: "Ναι" }] },
    { status: "none" as const, specs: [] },
  ];
  assert.deepEqual(icecatLabels(hits), [{ label: "Smart TV", count: 2, samples: ["Ναι"] }, { label: "Wi-Fi", count: 1, samples: ["Ναι"] }]);
});

test("fillFrom: με `write` η τιμή του Icecat περνά από την ίδια συνάρτηση με τις τιμές του αρχείου (ενιαίες τιμές)", () => {
  const e: Enriched = { layers: [{ source: "icecat", specs: { "Smart TV": "QuuxOS TV" } }], images: [], notes: [], groupS1Id: 1 };
  const r = fillFrom({}, {}, e, [{ name: "Smart TV", code: 9, options: [] }], {}, (name, v) => (name === "Smart TV" && v === "QuuxOS TV" ? "Ναι" : v));
  assert.deepEqual(r.add, { "Smart TV": "Ναι" });
});

test("Icecat: «δεν βρέθηκε» με τη δική μας μάρκα → μία ακόμη δοκιμή με τη γραφή του αρχείου (ίδιο με το βήμα)", async () => {
  const asked: string[] = [];
  const icecat = async (p: { brand: string }) => { asked.push(p.brand); return p.brand === "AX" ? { status: "found" as const, specs: [{ key: "Colour", value: "Black" }] } : { status: "none" as const, specs: [] }; };
  const r = { key: "1", ean: null, code: "AX-410-B", model: "AX-410-B", brand: "AX Electronics", brandRaw: "AX", title: "Τηλεόραση", groupS1Id: null };
  const { hits } = await prefetchIcecat([r], { icecat, now: () => 0 }, { budgetMs: 1000, cap: 5 });
  assert.equal(hits.get("1")?.status, "found");
  assert.deepEqual(asked, ["AX Electronics", "AX"]);
  // ίδια γραφή (ή καμία): μία κλήση
  asked.length = 0;
  await prefetchIcecat([{ ...r, brandRaw: "ax electronics" }], { icecat, now: () => 0 }, { budgetMs: 1000, cap: 5 });
  assert.deepEqual(asked, ["AX Electronics"]);
});

test("14f: ετικέτα Icecat σε πεδίο του είδους (μόνο από απόφαση του βήματος) → `fields`, όχι χαρακτηριστικό", async () => {
  const { deps } = fakes({ icecat: async () => ({ status: "found", specs: [{ key: "Βάρος (χωρίς βάση)", value: "6,6 kg" }, { key: "Βάρος πακέτου", value: "9 kg" }, { key: "Χωρητικότητα", value: "9 kg" }] }) });
  const out = await enrichRows([row("1")], { icecat: true, eprel: false }, deps, { icecatMap: { 1: { "Βάρος (χωρίς βάση)": "field:weightKg", "Βάρος πακέτου": "ignore" } } });
  const e = out.get("1")!;
  assert.deepEqual(e.fields, [{ key: "field:weightKg", label: "Βάρος (χωρίς βάση)", value: "6,6 kg" }]);
  assert.ok(!e.layers.some((l) => "field:weightKg" in l.specs));
  // χωρίς απόφαση του βήματος: κανένα πεδίο από Icecat
  assert.equal((await enrichRows([row("1")], { icecat: true, eprel: false }, deps)).get("1")!.fields, undefined);
});
