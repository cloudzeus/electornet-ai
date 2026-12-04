import test from "node:test";
import assert from "node:assert/strict";
import { matchCategory, splitCategoryPath, categoryMemoryKey, agreedCategories, folderFallback, type CatHow, type CatNode, type CatContext } from "./category-match";
import { labelNorm } from "./label-match";

const nodes: CatNode[] = [
  { id: "wm", path: ["Οικιακές συσκευές", "Πλυντήρια ρούχων"], groupS1Id: 1 },
  { id: "dr", path: ["Οικιακές συσκευές", "Στεγνωτήρια"], groupS1Id: 2 },
  { id: "acc-home", path: ["Οικιακές συσκευές", "Αξεσουάρ"], groupS1Id: null },
  { id: "acc-tv", path: ["Τηλεοράσεις", "Αξεσουάρ"], groupS1Id: null },
];
const ctx = (o: Partial<CatContext> = {}): CatContext => ({ nodes, memory: {}, siblings: [], ...o });

test("splitCategoryPath: 5 διαχωριστικά", () => {
  const want = ["A", "B", "C"];
  for (const s of ["A > B > C", "A/B/C", "A | B | C", "A » B » C", "A\\B\\C"]) assert.deepEqual(splitCategoryPath(s), want, s);
});
test("memory νικά path", () => {
  const r = matchCategory({ value: "Οικιακές > Πλυντήρια Ρούχων", name: "x" }, ctx({ memory: { [categoryMemoryKey("Οικιακές > Πλυντήρια Ρούχων")]: "dr" } }));
  assert.equal(r?.categoryId, "dr"); assert.equal(r?.how, "memory"); assert.ok(r?.sure);
});
test("path: ενικός/πληθυντικός", () => {
  const r = matchCategory({ value: "Οικιακές > Πλυντήρια Ρούχων", name: "x" }, ctx());
  assert.equal(r?.categoryId, "wm"); assert.equal(r?.how, "path"); assert.ok(r?.sure);
});
test("path: δύο «Αξεσουάρ» → σωστός γονιός, όχι sure", () => {
  const r = matchCategory({ value: "Τηλεοράσεις > Αξεσουάρ", name: "x" }, ctx());
  assert.equal(r?.categoryId, "acc-tv"); assert.equal(r?.sure, false);
});
test("sibling: WW90T554DAW ~ WW80T554DAW (μάσκα ψηφίων), sure", () => {
  const r = matchCategory({ name: "x", brand: "Samsung", model: "WW90T554DAW" }, ctx({ siblings: [{ brand: "SAMSUNG", model: "WW80T554DAW", categoryId: "wm" }] }));
  assert.equal(r?.categoryId, "wm"); assert.equal(r?.how, "sibling"); assert.ok(r?.sure);
});
test("sibling: άλλο σχήμα μοντέλου της ίδιας μάρκας δεν ταιριάζει στο μήκος WW", () => {
  const sib = [{ brand: "Samsung", model: "WW80T554DAW", categoryId: "wm" }];
  assert.equal(matchCategory({ name: "x", brand: "Samsung", model: "WD90T654DBH" }, ctx({ siblings: sib })), null);
});
test("sibling: ισοπαλία σε 2 κατηγορίες → null", () => {
  const sib = [{ brand: "Samsung", model: "WW80T554DAW", categoryId: "wm" }, { brand: "Samsung", model: "WW70T554DAW", categoryId: "dr" }];
  assert.equal(matchCategory({ name: "x", brand: "Samsung", model: "WW90T554DAW" }, ctx({ siblings: sib })), null);
});
test("keywords: «Πλυντήριο Ρούχων Bosch 9kg» → Πλυντήρια ρούχων, sure:false", () => {
  const r = matchCategory({ name: "Πλυντήριο Ρούχων Bosch 9kg" }, ctx());
  assert.equal(r?.categoryId, "wm"); assert.equal(r?.how, "keywords"); assert.equal(r?.sure, false);
});
test("χωρίς τίποτα → null", () => {
  assert.equal(matchCategory({ name: "Κάτι άσχετο" }, ctx()), null);
});

test("path: ισοβαθμία κόμβων → null", () => {
  assert.equal(matchCategory({ value: "Αξεσουάρ", name: "x" }, ctx()), null);
});
test("λέξεις κάτω από 5 γράμματα πρέπει να είναι ίδιες", () => {
  const n: CatNode[] = [{ id: "a", path: ["Φουρνοι"], groupS1Id: null }, { id: "b", path: ["Σετ"], groupS1Id: null }];
  assert.equal(matchCategory({ name: "Σεθ Bosch" }, ctx({ nodes: n })), null);
  assert.equal(matchCategory({ name: "Σετ Bosch" }, ctx({ nodes: n }))?.categoryId, "b");
});
test("keywords: νικά το μακρύτερο όνομα", () => {
  const n: CatNode[] = [{ id: "tv", path: ["Τηλεοράσεις"], groupS1Id: null }, { id: "acc", path: ["Αξεσουάρ", "Βάσεις τηλεόρασης"], groupS1Id: null }, { id: "tv2", path: ["Τηλεόραση"], groupS1Id: null }];
  assert.equal(matchCategory({ name: "Βάσεις τηλεόρασης Vogels" }, ctx({ nodes: n }))?.categoryId, "acc");
});
test("keywords: μόνο φύλλα (ο γονιός δεν ταιριάζει)", () => {
  const n: CatNode[] = [{ id: "tv", path: ["Τηλεοράσεις"], groupS1Id: null }, { id: "acc", path: ["Τηλεοράσεις", "Αξεσουάρ"], groupS1Id: null }];
  assert.equal(matchCategory({ name: "Τηλεόραση Samsung 55" }, ctx({ nodes: n })), null);
});
test("sibling: κωδικός μόνο από ψηφία δεν ταιριάζει", () => {
  const sib = [{ brand: "Samsung", model: "12345678", categoryId: "wm" }];
  assert.equal(matchCategory({ name: "x", brand: "Samsung", model: "12345679" }, ctx({ siblings: sib })), null);
});
test("agreedCategories: μόνο όταν όλες οι γραμμές συμφωνούν", () => {
  assert.deepEqual(agreedCategories([{ value: "Οικιακές", categoryId: "a" }, { value: "Οικιακές", categoryId: "b" }, { value: "Άλλο", categoryId: "c" }, { value: "Άλλο", categoryId: "c" }, { categoryId: "z" }]), { "Άλλο": "c" });
});
test("διαδρομή «Κινητή Τηλεφωνία > Wearables1 > Smartwatch2» καθαρίζεται· PS5/Xbox360 μένουν", () => {
  assert.deepEqual(splitCategoryPath("Κινητή Τηλεφωνία > Wearables1 > Smartwatch2"), ["Κινητή Τηλεφωνία", "Wearables", "Smartwatch"]);
  assert.deepEqual(splitCategoryPath("Gaming > PS5 > Xbox360"), ["Gaming", "PS5", "Xbox360"]);
});
test("κομμένο όνομα («Τηλεόραση & Περ») ταιριάζει με πρόθεμα της τελευταίας λέξης", () => {
  const nodes: CatNode[] = [{ id: "tvp", path: ["Εικόνα", "Τηλεόραση & Περιφερειακά"], groupS1Id: 1 }, { id: "tv", path: ["Εικόνα", "Τηλεόραση"], groupS1Id: 2 }];
  assert.equal(matchCategory({ value: "Εικόνα > Τηλεόραση & Περ", name: "x" }, { nodes, memory: {}, siblings: [] })?.categoryId, "tvp");
  assert.equal(matchCategory({ value: "Εικόνα > Τηλεόραση & Περιφερι", name: "x" }, { nodes, memory: {}, siblings: [] })?.categoryId, "tvp");
});
test("ακριβές φύλλο πριν από πρόθεμα: «CPU» → «CPU» (όχι «CPUs»), σίγουρο", () => {
  const nodes: CatNode[] = [{ id: "cpu", path: ["Υπολογιστές", "CPU"], groupS1Id: 1 }, { id: "cpus", path: ["Υπολογιστές", "CPUs"], groupS1Id: 2 }];
  const r = matchCategory({ value: "Υπολογιστές > CPU", name: "x" }, { nodes, memory: {}, siblings: [] });
  assert.equal(r?.categoryId, "cpu"); assert.equal(r?.sure, true);
});

// ---------- Task 18b: κατηγορία από τεκμήρια (βάρη, όχι πρώτο-εύρημα) ----------
import { scoreCategories, tallyVotes } from "./category-match";

const ev: CatNode[] = [
  { id: "K", path: ["Ήχος", "Ακουστικά"], groupS1Id: 10 },
  { id: "L", path: ["Κινητή", "Θήκες"], groupS1Id: 20 },
  { id: "M", path: ["Οικιακές", "Ψυγεία"], groupS1Id: 30 },
];
const ectx = (o: Partial<CatContext> = {}): CatContext => ({ nodes: ev, memory: {}, siblings: [], ...o });
const PATH = "Κινητή Τηλεφωνία > Αξεσουάρ Ήχου > Ακουστικά Κεφαλής";

test("αρχείο: 9/10 γνωστά της ίδιας διαδρομής στο K → νέο είδος K, sure, how file", () => {
  const known = [...Array(9).fill("K"), "L"].map((categoryId) => ({ key: PATH, categoryId }));
  const r = scoreCategories({ value: PATH, name: "Κάτι" }, ectx({ fileVotes: tallyVotes(known, categoryMemoryKey) }));
  assert.equal(r.pick?.categoryId, "K"); assert.equal(r.pick?.how, "file"); assert.equal(r.pick?.sure, true);
  assert.match(r.pick!.why, /9 από τα 10 είδη της διαδρομής/);
  assert.equal(r.candidates[0].categoryId, "K"); assert.ok(r.candidates.some((c) => c.categoryId === "L"));
});
test("αρχείο: μόνο 2 γνωστά → πρόταση, όχι sure", () => {
  const known = [{ key: PATH, categoryId: "K" }, { key: PATH, categoryId: "K" }];
  const r = scoreCategories({ value: PATH, name: "Κάτι" }, ectx({ fileVotes: tallyVotes(known, categoryMemoryKey) }));
  assert.equal(r.pick?.categoryId, "K"); assert.equal(r.pick?.sure, false);
});
test("αρχείο: «A > B» και «A/B» είναι η ίδια διαδρομή", () => {
  const known = Array(3).fill({ key: "Ήχος/Ακουστικά Κεφαλής", categoryId: "K" });
  const r = scoreCategories({ value: "Ήχος > Ακουστικά Κεφαλής", name: "x" }, ectx({ fileVotes: tallyVotes(known, categoryMemoryKey) }));
  assert.equal(r.pick?.categoryId, "K"); assert.equal(r.pick?.sure, true);
});

const groupLabels = { 10: ["Συνδεσιμότητα", "Μικρόφωνο", "Ακύρωση θορύβου", "Χρώμα", "Βάρος"], 30: ["Χρώμα", "Βάρος", "Ενεργειακή κλάση"] };
test("αποτύπωμα: ετικέτες ακουστικών → ομάδα 10 (K) πρώτη, how specs", () => {
  const r = scoreCategories({ name: "x", labels: ["Συνδεσιμότητα", "Μικρόφωνο:", "Ακύρωση Θορύβου", "Χρώμα"] }, ectx({ groupLabels }));
  assert.equal(r.pick?.categoryId, "K"); assert.equal(r.pick?.how, "specs"); assert.equal(r.pick?.sure, false);
  assert.match(r.pick!.why, /Ίδια χαρακτηριστικά με την ομάδα «Ακουστικά» \(Συνδεσιμότητα, Μικρόφωνο, Ακύρωση Θορύβου\)/);
});
test("αποτύπωμα: μόνο γενικές ετικέτες (Χρώμα, Βάρος) → καμία ψήφος", () => {
  const r = scoreCategories({ name: "x", labels: ["Χρώμα", "Weight"] }, ectx({ groupLabels }));
  assert.equal(r.pick, null); assert.deepEqual(r.candidates, []);
});
test("αποτύπωμα + αρχείο συμφωνούν → sure (2 ανεξάρτητα τεκμήρια)", () => {
  const known = [{ key: PATH, categoryId: "K" }, { key: PATH, categoryId: "K" }];
  const r = scoreCategories({ value: PATH, name: "x", labels: ["Συνδεσιμότητα", "Μικρόφωνο"] }, ectx({ groupLabels, fileVotes: tallyVotes(known, categoryMemoryKey) }));
  assert.equal(r.pick?.categoryId, "K"); assert.equal(r.pick?.sure, true);
  assert.equal(r.candidates[0].evidence.length, 2);
});

test("μάρκα + όνομα: «Marshall Major V Black» ~ «Marshall Major IV Bluetooth» στο K → ψήφος K", () => {
  const siblings = [{ brand: "MARSHALL", model: "1005773", categoryId: "K", title: "Marshall Major IV Bluetooth Ακουστικά" }, { brand: "Marshall", model: "1006", categoryId: "M", title: "Marshall Mini Fridge" }];
  const r = scoreCategories({ name: "Marshall Major V Black", brand: "Marshall", model: "1006832" }, ectx({ siblings }));
  assert.equal(r.pick?.categoryId, "K"); assert.equal(r.pick?.how, "sibling"); assert.equal(r.pick?.sure, false);
  assert.match(r.pick!.why, /Μοιάζει με το Marshall Major IV Bluetooth Ακουστικά/);
  assert.ok(!r.candidates.some((c) => c.categoryId === "M"));
});
test("μάρκα + όνομα: άλλη μάρκα δεν ψηφίζει", () => {
  const siblings = [{ brand: "Sony", model: "X", categoryId: "K", title: "Sony Major Headphones" }];
  assert.equal(scoreCategories({ name: "Marshall Major V", brand: "Marshall" }, ectx({ siblings })).pick, null);
});

test("μνήμη υπερισχύει σε όλα τα τεκμήρια", () => {
  const known = Array(5).fill({ key: PATH, categoryId: "K" });
  const r = scoreCategories({ value: PATH, name: "x", labels: ["Συνδεσιμότητα", "Μικρόφωνο"] }, ectx({ groupLabels, fileVotes: tallyVotes(known, categoryMemoryKey), memory: { [categoryMemoryKey(PATH)]: "L" } }));
  assert.equal(r.pick?.categoryId, "L"); assert.equal(r.pick?.how, "memory"); assert.equal(r.pick?.sure, true);
});
test("μνήμη «χωρίς κατηγορία» (null) → τίποτα, ό,τι κι αν λένε τα άλλα", () => {
  const known = Array(5).fill({ key: PATH, categoryId: "K" });
  assert.equal(scoreCategories({ value: PATH, name: "x" }, ectx({ fileVotes: tallyVotes(known, categoryMemoryKey), memory: { [categoryMemoryKey(PATH)]: null } })).pick, null);
});
test("ισοβαθμία δύο κατηγοριών → όχι sure", () => {
  // αρχείο 3/3 στο K (βέβαιο) και EPREL 3/3 στο M (βέβαιο): ίσα βάρη → κανένα προβάδισμα
  const r = scoreCategories({ value: PATH, name: "x", eprel: "fridges2019" }, ectx({
    fileVotes: tallyVotes(Array(3).fill({ key: PATH, categoryId: "K" }), categoryMemoryKey),
    eprelVotes: tallyVotes(Array(3).fill({ key: "fridges2019", categoryId: "M" })),
  }));
  assert.equal(r.pick?.sure, false);
  assert.equal(r.candidates.length, 2);
});
test("EPREL: ομάδα με ≥ 3 δικά μας στην ίδια κατηγορία → sure, how eprel", () => {
  const r = scoreCategories({ name: "x", eprel: "fridges2019" }, ectx({ eprelVotes: tallyVotes([...Array(4).fill({ key: "fridges2019", categoryId: "M" })]) }));
  assert.equal(r.pick?.categoryId, "M"); assert.equal(r.pick?.how, "eprel"); assert.equal(r.pick?.sure, true);
  assert.match(r.pick!.why, /EPREL/);
});
test("Icecat: ψήφος με βάρος, μόνη της όχι sure· η κατηγορία Icecat συγκρίνεται χωρίς τόνους/πεζά", () => {
  const icecatVotes = tallyVotes(Array(32).fill({ key: "Headphones & Headsets", categoryId: "K" }), labelNorm);
  const r = scoreCategories({ name: "x", icecat: "HEADPHONES & HEADSETS" }, ectx({ icecatVotes }));
  assert.equal(r.pick?.categoryId, "K"); assert.equal(r.pick?.how, "icecat"); assert.equal(r.pick?.sure, false);
  assert.match(r.pick!.why, /Το Icecat το έχει στα «HEADPHONES & HEADSETS» → «Ακουστικά» \(32 δικά μας/);
});
test("τα λέξεις του ονόματος δεν μετρούν ως ανεξάρτητο τεκμήριο", () => {
  const n: CatNode[] = [{ id: "wm", path: ["Οικιακές", "Πλυντήρια ρούχων"], groupS1Id: 1 }, { id: "x", path: ["Οικιακές", "Αξεσ"], groupS1Id: 2 }];
  const known = [{ key: "Λευκά > Πλυντ.", categoryId: "wm" }, { key: "Λευκά > Πλυντ.", categoryId: "wm" }];
  const r = scoreCategories({ value: "Λευκά > Πλυντ.", name: "Πλυντήριο Ρούχων 9kg" }, { nodes: n, memory: {}, siblings: [], fileVotes: tallyVotes(known, categoryMemoryKey) });
  assert.equal(r.pick?.categoryId, "wm"); assert.equal(r.pick?.sure, false);
});
test("κατηγορία που δεν υπάρχει πια στους κόμβους δεν προτείνεται", () => {
  const r = scoreCategories({ value: PATH, name: "x" }, ectx({ fileVotes: tallyVotes(Array(5).fill({ key: PATH, categoryId: "gone" }), categoryMemoryKey) }));
  assert.equal(r.pick, null);
});
test("αρχείο: λίγα γνωστά σε μεγάλη διαδρομή (3 από 2.694 γραμμές) → κανένα τεκμήριο (ούτε πρόταση)· με ≥ 10% γνωστά → sure", () => {
  const fileVotes = tallyVotes(Array(3).fill({ key: "Κινητή Τηλεφωνία", categoryId: "K" }), categoryMemoryKey);
  const key = categoryMemoryKey("Κινητή Τηλεφωνία");
  assert.equal(scoreCategories({ value: "Κινητή Τηλεφωνία", name: "x" }, ectx({ fileVotes, fileRows: { [key]: 2694 } })).pick, null);
  assert.equal(scoreCategories({ value: "Κινητή Τηλεφωνία", name: "x" }, ectx({ fileVotes, fileRows: { [key]: 30 } })).pick?.sure, true);
});

// ---------- Task 18b, fix round 1 ----------
import { learnablePaths } from "./category-match";

test("learnablePaths: 2 γνωστά (όχι βέβαιη ψήφος) → καμία μνήμη, ακόμη κι αν η γραμμή βγήκε sure από άλλο τεκμήριο", () => {
  const fileVotes = tallyVotes([{ key: PATH, categoryId: "K" }, { key: PATH, categoryId: "K" }], categoryMemoryKey);
  assert.deepEqual(learnablePaths({ fileVotes }, [{ value: PATH, categoryId: "K" }]), {});
});
test("learnablePaths: βέβαιη ψήφος (≥ 3, ≥ 80%, ≥ 10% γνωστά) ΚΑΙ όλες οι γραμμές της διαδρομής συμφωνούν → μνήμη", () => {
  const fileVotes = tallyVotes(Array(4).fill({ key: PATH, categoryId: "K" }), categoryMemoryKey), key = categoryMemoryKey(PATH);
  assert.deepEqual(learnablePaths({ fileVotes, fileRows: { [key]: 20 } }, [{ value: PATH, categoryId: "K" }, { value: PATH, categoryId: "K" }]), { [PATH]: "K" });
  // μία γραμμή της διαδρομής σε άλλη κατηγορία (ή χωρίς) → όχι
  assert.deepEqual(learnablePaths({ fileVotes, fileRows: { [key]: 20 } }, [{ value: PATH, categoryId: "K" }, { value: PATH, categoryId: "L" }]), {});
  assert.deepEqual(learnablePaths({ fileVotes, fileRows: { [key]: 20 } }, [{ value: PATH, categoryId: "K" }, { value: PATH, categoryId: null }]), {});
  // η ψήφος λέει K, οι γραμμές L → όχι
  assert.deepEqual(learnablePaths({ fileVotes }, [{ value: PATH, categoryId: "L" }]), {});
  // λιγότερα από 10% γνωστά → όχι
  assert.deepEqual(learnablePaths({ fileVotes, fileRows: { [key]: 100 } }, [{ value: PATH, categoryId: "K" }]), {});
});

test("όμοια είδη μάρκας: η προετοιμασμένη αναζήτηση (ανά μάρκα) δίνει ίδιες επιλογές με νέο context", () => {
  const siblings = [
    { brand: "MARSHALL", model: "1005773", categoryId: "K", title: "Marshall Major IV Bluetooth Ακουστικά" },
    { brand: "Marshall", model: "MX-2000", categoryId: "M", title: "Marshall Mini Fridge" },
    ...Array.from({ length: 3000 }, (_, i) => ({ brand: `Brand${i % 50}`, model: `AB${i}X`, categoryId: i % 2 ? "K" : "L", title: `Brand${i % 50} Major Thing ${i}` })),
  ];
  const c = ectx({ siblings });
  const inputs = [{ name: "Marshall Major V Black", brand: "Marshall", model: "1006832" }, { name: "Marshall Mini Fridge Cream", brand: "marshall", model: "MX-2100" }, { name: "Άσχετο", brand: "Brand7", model: "AB7Y" }];
  const first = inputs.map((x) => scoreCategories(x, c));
  const again = inputs.map((x) => scoreCategories(x, c)); // ίδιο context: από την προετοιμασία
  const fresh = inputs.map((x) => scoreCategories(x, ectx({ siblings: [...siblings] }))); // νέος πίνακας: νέα προετοιμασία
  assert.deepEqual(again, first); assert.deepEqual(fresh, first);
  assert.equal(first[0].pick?.categoryId, "K"); assert.equal(first[1].pick?.categoryId, "M");
  const t = Date.now();
  for (let i = 0; i < 2000; i++) scoreCategories({ name: `Marshall Major ${i}`, brand: "Marshall", model: `Q${i}` }, c);
  assert.ok(Date.now() - t < 1500, "2.000 γραμμές × 3.000 αδελφά: γρήγορα, μόνο η ίδια μάρκα σαρώνεται");
});

test("Icecat χωρίς μαθημένο πίνακα: ασθενής ψήφος από ταίριασμα με ονόματα κατηγοριών μας· μνήμη για την κατηγορία Icecat μετρά", () => {
  const n: CatNode[] = [{ id: "hp", path: ["Ήχος", "Headphones"], groupS1Id: 1 }, { id: "tv", path: ["Εικόνα", "TV"], groupS1Id: 2 }];
  const r = scoreCategories({ name: "x", icecat: "Headphones" }, { nodes: n, memory: {}, siblings: [] });
  assert.equal(r.pick?.categoryId, "hp"); assert.equal(r.pick?.how, "icecat"); assert.equal(r.pick?.sure, false);
  assert.ok(r.candidates[0].score <= 1.5);
  const m = scoreCategories({ name: "x", icecat: "Headphones & Headsets" }, { nodes: n, memory: { [categoryMemoryKey("Headphones & Headsets")]: "tv" }, siblings: [] });
  assert.equal(m.pick?.categoryId, "tv"); assert.equal(m.pick?.how, "icecat");
});

import { topCandidates } from "./category-match";

test("scoreCategories: οι υποψήφιες κρατούν τα είδη τεκμηρίων (και τις λέξεις)", () => {
  const { candidates } = scoreCategories({ name: "Πλυντήριο Ρούχων Bosch 9kg", brand: "Samsung", model: "WW90T554DAW" }, ctx({ siblings: [{ brand: "SAMSUNG", model: "WW80T554DAW", categoryId: "wm" }] }));
  const wm = candidates.find((c) => c.categoryId === "wm")!;
  assert.ok(wm.kinds.includes("sibling") && wm.kinds.includes("keywords"));
});

test("topCandidates: καλύτερη πρώτη, μόνο γνωστές κατηγορίες, έως max, με διαδρομή", () => {
  const out = topCandidates([
    { categoryId: "dr", score: 2, evidence: [], kinds: ["keywords"] },
    { categoryId: "gone", score: 9, evidence: [], kinds: ["file"] },
    { categoryId: "wm", score: 5, evidence: [], kinds: ["sibling", "keywords"] },
    { categoryId: "acc-tv", score: 1, evidence: [], kinds: ["path"] },
  ], nodes, 2);
  assert.deepEqual(out, [
    { categoryId: "wm", path: "Οικιακές συσκευές › Πλυντήρια ρούχων", kinds: ["sibling", "keywords"] },
    { categoryId: "dr", path: "Οικιακές συσκευές › Στεγνωτήρια", kinds: ["keywords"] },
  ]);
});

// ---------- Task 14: κατηγορία ανά διαδρομή του προμηθευτή ----------
import { scorePaths, type PathRowInput } from "./category-match";

const cand = (categoryId: string, score: number, kinds: PathRowInput["candidates"][number]["kinds"], extra: Partial<PathRowInput["candidates"][number]> = {}) => ({ categoryId, score, kinds, evidence: [`τεκμήριο ${categoryId}`], ...extra });

test("scorePaths: άθροισμα τεκμηρίων ανά διαδρομή, πλήθος γραμμών, δείγματα ονομάτων, μερίδιο", () => {
  const rows: PathRowInput[] = [
    { path: "Ήχος > Ακουστικά", name: "AX-410-B", candidates: [cand("hp", 2.5, ["specs"]), cand("sp", 1, ["keywords"])] },
    { path: "Ήχος > Ακουστικά", name: "AX-200-C", candidates: [cand("hp", 3, ["sibling"])] },
    { path: "Ήχος>Ακουστικά", name: "AX-300", candidates: [cand("hp", 2, ["specs", "keywords"])] },
    { path: "Σπίτι > Διάφορα", name: "Z1", candidates: [] },
  ];
  const [a, b] = scorePaths(rows);
  assert.equal(a.path, "Ήχος > Ακουστικά");
  assert.equal(a.rows, 3);
  assert.deepEqual(a.names, ["AX-410-B", "AX-200-C", "AX-300"]);
  assert.deepEqual(a.raws, ["Ήχος > Ακουστικά", "Ήχος>Ακουστικά"]); // όλες οι γραφές της ίδιας διαδρομής (η αντιστοίχιση τιμών είναι ανά γραφή)
  assert.equal(a.candidates[0].categoryId, "hp");
  assert.equal(a.candidates[0].score, 7.5);
  assert.equal(a.candidates[0].rows, 3);
  assert.equal(a.candidates[0].share, 7.5 / 8.5);
  assert.deepEqual(a.candidates[0].kinds.sort(), ["keywords", "sibling", "specs"]);
  assert.equal(a.pick, "hp");
  assert.equal(a.sure, true); // 2 είδη τεκμηρίων (specs, sibling) και 7,5 ≥ 1,5 × 1
  assert.equal(b.path, "Σπίτι > Διάφορα");
  assert.equal(b.pick, null); assert.equal(b.sure, false); assert.deepEqual(b.candidates, []);
});

test("scorePaths: ένα είδος τεκμηρίου χωρίς βέβαιο → όχι σίγουρη· ένα βέβαιο (strong) αρκεί· χωρίς προβάδισμα 1,5× → όχι", () => {
  const one = scorePaths([{ path: "A", candidates: [cand("x", 2, ["keywords", "specs"])] }, { path: "A", candidates: [cand("x", 2, ["specs"])] }])[0];
  assert.equal(one.sure, false);
  const strong = scorePaths([{ path: "A", candidates: [cand("x", 3, ["path"], { strong: true })] }])[0];
  assert.equal(strong.sure, true);
  const close = scorePaths([{ path: "A", candidates: [cand("x", 3, ["path", "specs"], { strong: true }), cand("y", 2.5, ["sibling", "specs"])] }])[0];
  assert.equal(close.pick, "x"); assert.equal(close.sure, false);
});

test("scorePaths: μνήμη (score ∞) → βέβαιη από μνήμη· έως 5 υποψήφιες· διαδρομές με περισσότερες γραμμές πρώτες", () => {
  const mem = scorePaths([{ path: "M", candidates: [cand("m", Infinity, ["memory"])] }, { path: "M", candidates: [cand("m", Infinity, ["memory"])] }]);
  assert.deepEqual([mem[0].pick, mem[0].sure, mem[0].memory], ["m", true, true]);
  assert.equal(mem[0].candidates[0].share, 1);
  const many = scorePaths([{ path: "P", candidates: ["a", "b", "c", "d", "e", "f"].map((id, i) => cand(id, 6 - i, ["keywords"])) }])[0];
  assert.equal(many.candidates.length, 5);
  const order = scorePaths([{ path: "few", candidates: [] }, { path: "lots", candidates: [] }, { path: "lots", candidates: [] }]);
  assert.deepEqual(order.map((p) => p.path), ["lots", "few"]);
});

// ---------- Task 14c: «Smartphones → Smartwatches», συνώνυμα, κάλυψη χαρακτηριστικών ----------
import { pathCoverage } from "./category-match";

const tel: CatNode[] = [
  { id: "sw", path: ["Τηλεφωνία", "Wearables", "Smartwatches"], groupS1Id: 50 },
  { id: "mob", path: ["Τηλεφωνία", "Κινητά τηλέφωνα"], groupS1Id: 51 },
  { id: "tws", path: ["Εικόνα και ήχος", "Ακουστικά", "Ψείρες"], groupS1Id: 52 },
  { id: "pb", path: ["Τηλεφωνία", "Αξεσουάρ", "Power Bank"], groupS1Id: 53 },
];
const tctx = (o: Partial<CatContext> = {}): CatContext => ({ nodes: tel, memory: {}, siblings: [], ...o });

test("bug: κοινό πρόθεμα «smart…» δεν δίνει κατηγορία — «Mobiles › Smartphones» / «Αξεσουάρ Σπιτιού › Smarthome» όχι στα Smartwatches", () => {
  for (const value of ["Mobiles > Smartphones", "Αξεσουάρ Σπιτιού > Smarthome"]) {
    const r = scoreCategories({ value, name: `${value.split(" > ")[1]} NOVA AX-410-B` }, tctx());
    assert.ok(!r.candidates.some((c) => c.categoryId === "sw"), value);
    const [p] = scorePaths([{ path: value, candidates: r.candidates }]);
    assert.notEqual(p.sure && p.pick, "sw", value);
  }
});
test("κλίσεις μένουν ίδια λέξη («Πλυντήριο» = «Πλυντήρια», «Τηλεόραση» = «Τηλεοράσεις») αλλά όχι βέβαιο τεκμήριο μόνο από κλίση", () => {
  const n: CatNode[] = [{ id: "tv", path: ["Εικόνα", "Τηλεοράσεις"], groupS1Id: 1 }];
  const r = scoreCategories({ value: "Εικόνα > Τηλεόραση", name: "x" }, { nodes: n, memory: {}, siblings: [] });
  assert.equal(r.pick?.categoryId, "tv"); assert.equal(r.pick?.sure, false);
  assert.equal(scoreCategories({ value: "Εικόνα > Τηλεοράσεις", name: "x" }, { nodes: n, memory: {}, siblings: [] }).pick?.sure, true); // ίδιο όνομα
});
test("συνώνυμο EL/EN: «True Wireless» → Ψείρες, «Powerbanks» → Power Bank, «Smartwatch2» → Smartwatches· πρόταση, ποτέ μόνο του βέβαιο", () => {
  const tw = scoreCategories({ value: "Αξεσουάρ ήχου > True Wireless", name: "x" }, tctx());
  assert.equal(tw.pick?.categoryId, "tws"); assert.equal(tw.pick?.how, "synonym"); assert.equal(tw.pick?.sure, false);
  assert.equal(scoreCategories({ value: "Αξεσουάρ > Powerbanks", name: "x" }, tctx()).pick?.categoryId, "pb");
  const sw = scoreCategories({ value: "Wearables1 > Smartwatch2", name: "x" }, tctx());
  assert.equal(sw.pick?.categoryId, "sw"); assert.equal(sw.pick?.sure, false);
  const [p] = scorePaths([{ path: "Αξεσουάρ ήχου > True Wireless", candidates: tw.candidates }]);
  assert.equal(p.pick, "tws"); assert.equal(p.sure, false);
});
test("pathCoverage: ετικέτες της διαδρομής που υπάρχουν στην ομάδα (χωρίς γενικές, με συνώνυμα)", () => {
  assert.deepEqual(pathCoverage(["Οθόνη", "Μπαταρία", "Κάμερα", "Brand", "Color", "RAM"], ["Οθόνη", "Μπαταρία", "Κάμερα", "Χρώμα"]), { hit: 3, of: 4 });
  assert.equal(pathCoverage(["Brand"], ["Χρώμα"]), null); // μόνο γενικές: τίποτα να μετρηθεί
});
test("scorePaths με κάλυψη: η καλύτερη κάλυψη (≥ 50%) γίνεται τεκμήριο «specs» της διαδρομής· άγνωστη ομάδα → καμία κάλυψη", () => {
  const groupLabels = { 51: ["Οθόνη", "Μπαταρία", "Κάμερα", "RAM"], 50: ["Παλμοί", "Οθόνη"] };
  const labels = ["Οθόνη", "Μπαταρία", "Κάμερα", "RAM", "Brand"];
  const rows: PathRowInput[] = Array.from({ length: 3 }, () => ({ path: "Mobiles > Smartphones", labels, candidates: [cand("mob", 2, ["synonym"]), cand("sw", 1, ["keywords"])] }));
  const [p] = scorePaths(rows, 5, { nodes: tel, groupLabels });
  const mob = p.candidates.find((c) => c.categoryId === "mob")!, sw = p.candidates.find((c) => c.categoryId === "sw")!;
  assert.deepEqual(mob.coverage, { hit: 4, of: 4 }); assert.deepEqual(sw.coverage, { hit: 1, of: 4 });
  assert.ok(mob.kinds.includes("specs")); assert.ok(!sw.kinds.includes("specs"));
  assert.equal(p.pick, "mob"); assert.equal(p.sure, true); // συνώνυμο + κάλυψη = 2 είδη τεκμηρίων, με προβάδισμα
  const [q] = scorePaths(rows, 5, { nodes: tel, groupLabels: {} });
  assert.equal(q.candidates[0].coverage, undefined); assert.equal(q.sure, false);
});
test("scorePaths με κάλυψη: όταν οι γραμμές μέτρησαν ήδη «specs» από τις ίδιες ετικέτες, η κάλυψη δεν προσθέτει δεύτερο βάρος (τίμιο προβάδισμα)", () => {
  const groupLabels = { 51: ["Οθόνη", "Μπαταρία", "Κάμερα", "RAM"], 50: ["Παλμοί", "Οθόνη"] };
  const labels = ["Οθόνη", "Μπαταρία", "Κάμερα", "RAM"];
  // ίδιο βάρος, το mob με «specs» από τις γραμμές: χωρίς διπλομέτρημα δεν παίρνει 1,5× προβάδισμα → όχι βέβαιη
  const rows: PathRowInput[] = Array.from({ length: 3 }, () => ({ path: "Mobiles > Smartphones", labels, candidates: [cand("mob", 1.2, ["specs", "sibling"]), cand("sw", 1, ["sibling"])] }));
  const [p] = scorePaths(rows, 5, { nodes: tel, groupLabels }), [plain] = scorePaths(rows, 5);
  const mob = p.candidates.find((c) => c.categoryId === "mob")!;
  assert.deepEqual(mob.coverage, { hit: 4, of: 4 });
  assert.equal(mob.score, plain.candidates.find((c) => c.categoryId === "mob")!.score);
  assert.equal(p.sure, false);
});

test("folderFallback: διαδρομή χωρίς υποψήφια παίρνει τον γονέα όπου πάνε οι αδελφές της, ποτέ βέβαιη", () => {
  const cats = [{ id: "tel", path: "Τηλεφωνία" }, { id: "wear", path: "Τηλεφωνία › Wearables" }, { id: "sw", path: "Τηλεφωνία › Wearables › Smartwatches" }, { id: "bands", path: "Τηλεφωνία › Wearables › Fitness Bands" }, { id: "acc", path: "Τηλεφωνία › Wearables › Αξεσουάρ Wearables" }];
  const P = (path: string, pick: string | null) => ({ path, key: categoryMemoryKey(path), raws: [path], rows: 3, names: [], candidates: pick ? [{ categoryId: pick, score: 5, share: 1, rows: 3, kinds: ["path" as const], evidence: [] }] : [], pick, sure: !!pick });
  const [sw, acc] = folderFallback([P("Κινητή Τηλεφωνία › Wearables1 › Smartwatch2", "sw"), P("Κινητή Τηλεφωνία › Wearables1 › AccesWearables", null)], cats);
  assert.equal(sw.pick, "sw");
  // παιδί του γονέα με όνομα που ταιριάζει («AccesWearables» ≈ «Αξεσουάρ Wearables») πρώτο, ο γονέας δεύτερος
  assert.equal(acc.pick, "acc"); assert.equal(acc.sure, false); assert.deepEqual(acc.candidates.map((c) => c.categoryId), ["acc", "wear", "sw", "bands"]);
  assert.deepEqual(acc.candidates[0].kinds, ["folder"]);
  assert.match(acc.candidates[1].evidence[0], /Wearables.*Τηλεφωνία › Wearables/);
  // αδελφές σε διαφορετικά φύλλα → ο κοινός γονέας· μόνο ρίζα → τίποτα
  assert.equal(folderFallback([P("A › B › x", "sw"), P("A › B › y", "bands"), P("A › B › z", null)], cats)[2].pick, "wear");
  assert.equal(folderFallback([P("A › B › x", "tel"), P("A › B › z", null)], cats)[1].pick, null);
  // χωρίς αδελφές → τίποτα
  assert.equal(folderFallback([P("A › z", null)], cats)[0].pick, null);
});

test("folderFallback: αδελφή με αβέβαιη πρόταση από λέξεις δεν δίνει φάκελο", () => {
  const cats = [{ id: "cam", path: "Imaging › Φωτογραφικές Μηχανές › Mirrorless" }, { id: "img", path: "Imaging › Φωτογραφικές Μηχανές" }];
  const P = (path: string, pick: string | null, kinds: CatHow[] = []) => ({ path, key: categoryMemoryKey(path), raws: [path], rows: 3, names: [], candidates: pick ? [{ categoryId: pick, score: 1, share: 1, rows: 3, kinds, evidence: [] }] : [], pick, sure: false });
  assert.equal(folderFallback([P("A › B › x", "cam", ["keywords"]), P("A › B › z", null)], cats)[1].pick, null);
  assert.equal(folderFallback([P("A › B › x", "cam", ["path"]), P("A › B › z", null)], cats)[1].pick, null); // άσχετος φάκελος, μία αδελφή
  assert.equal(folderFallback([P("Κάμερες › Φωτογραφικές Μηχανές › x", "cam", ["path"]), P("Κάμερες › Φωτογραφικές Μηχανές › z", null)], cats)[1].pick, "img");
});

test("διαδρομή: ισοβαθμία συνωνύμων σπάει με κοινές λέξεις γονέων («Κινητή Τηλεφωνία» → Τηλεφωνία)", () => {
  const nodes: CatNode[] = [
    { id: "av", path: ["Εικόνα και Ήχος", "Ακουστικά", "Ακουστικά Ψείρες"], groupS1Id: 1 }, { id: "tel", path: ["Τηλεφωνία", "Ακουστικά", "Ακουστικά Ψείρες"], groupS1Id: 2 },
  ];
  const r = matchCategory({ value: "Κινητή Τηλεφωνία › Αξεσουάρ Ήχου › True Wireless", name: "x" }, { nodes, memory: {}, siblings: [] } as unknown as CatContext);
  assert.equal(r?.categoryId, "tel"); assert.equal(r?.how, "synonym"); assert.equal(r?.sure, false);
});

test("διαδρομή: «Θήκες για Tablet» ≈ «Θήκες Tablets» χωρίς τη λέξη «για» — πρόταση, όχι βέβαιο", () => {
  const nodes: CatNode[] = [{ id: "tab", path: ["Computing", "Laptops-Tablets- iPad", "Θήκες Tablets"], groupS1Id: 1 }, { id: "mob", path: ["Τηλεφωνία", "Κινητή Τηλεφωνία", "Θήκες Κινητών"], groupS1Id: 2 }];
  const r = matchCategory({ value: "Κινητή Τηλεφωνία › Αξεσουάρ Προστασίας › Θήκες για Tablet", name: "x" }, { nodes, memory: {}, siblings: [] } as unknown as CatContext);
  assert.equal(r?.categoryId, "tab"); assert.equal(r?.sure, false);
});

test("διαδρομή με όλο το πλαίσιο: «Κινητή Τηλεφωνία › Αξεσουάρ Προστασίας › Θήκες για Smartphone» → Θήκες Κινητών, «Προστασία Οθόνης» → Προστασία Οθόνης Κινητών", () => {
  const nodes: CatNode[] = [
    { id: "case", path: ["Τηλεφωνία", "Κινητή Τηλεφωνία", "Θήκες Κινητών"], groupS1Id: 1 }, { id: "scr", path: ["Τηλεφωνία", "Κινητή Τηλεφωνία", "Προστασία Οθόνης Κινητών"], groupS1Id: 2 },
    { id: "tab", path: ["Computing", "Laptops-Tablets- iPad", "Θήκες Tablets"], groupS1Id: 3 }, { id: "cam", path: ["Imaging", "Φωτογραφικές Μηχανές", "Θήκες Φωτογραφικής"], groupS1Id: 4 },
    { id: "mon", path: ["Computing", "Οθόνες Υπολογιστών", "Όλες οι οθόνες"], groupS1Id: 5 },
  ];
  const ctx = { nodes, memory: {}, siblings: [] } as unknown as CatContext;
  const m = (v: string) => matchCategory({ value: v, name: "x" }, ctx);
  assert.equal(m("Κινητή Τηλεφωνία › Αξεσουάρ Προστασίας › Θήκες για Smartphone")?.categoryId, "case");
  assert.equal(m("Κινητή Τηλεφωνία › Αξεσουάρ Προστασίας › Προστασία Οθόνης")?.categoryId, "scr");
  assert.equal(m("Κινητή Τηλεφωνία › Αξεσουάρ Προστασίας › Θήκες για Tablet")?.categoryId, "tab");
  assert.equal(m("Κινητή Τηλεφωνία › Αξεσουάρ Προστασίας › Θήκες για Smartphone")?.sure, false);
  // λέξη της κατηγορίας μας που δεν υπάρχει πουθενά στη διαδρομή: όχι
  assert.equal(m("Αξεσουάρ › Προστασία Οθόνης")?.categoryId ?? null, null);
});

test("folderFallback: γονέας από τον αρχικό φάκελο του αρχείου, παιδί με κοινή λέξη πρώτο, λέξεις ονομάτων στο τέλος", () => {
  const cats = [{ id: "tel", path: "Τηλεφωνία" }, { id: "mob", path: "Τηλεφωνία › Κινητή Τηλεφωνία" }, { id: "pb", path: "Τηλεφωνία › Κινητή Τηλεφωνία › Power Bank" },
    { id: "acc", path: "Τηλεφωνία › Κινητή Τηλεφωνία › Αξεσουάρ Κινητών" }, { id: "case", path: "Τηλεφωνία › Κινητή Τηλεφωνία › Θήκες Κινητών" },
    { id: "tv", path: "Εικόνα και Ήχος › Τηλεοράσεις & Αξεσουάρ" }, { id: "cab", path: "Εικόνα και Ήχος › Τηλεοράσεις & Αξεσουάρ › Καλώδια" }, { id: "cmp", path: "Imaging › Compact" },
    { id: "hub", path: "Computing › Περιφερειακά PC › Καλώδια – Hubs" }]; // «Καλώδια» σε δύο κατηγορίες = γενικό όνομα
  const P = (path: string, pick: string | null, kinds: CatHow[] = ["path"], sure = false) => ({ path, key: categoryMemoryKey(path), raws: [path], rows: 3, names: [], candidates: pick ? [{ categoryId: pick, score: 1, share: 1, rows: 3, kinds, evidence: [] }] : [], pick, sure });
  const out = folderFallback([P("Κινητή Τηλεφωνία › Αξεσουάρ Φόρτισης › Καλώδια", "cab", ["path"], true), P("Κινητή Τηλεφωνία › Αξεσουάρ Φόρτισης › Powerbanks", "pb", ["synonym"]),
    P("Κινητή Τηλεφωνία › Αξεσουάρ Φόρτισης › Αντάπτορας Ταξιδιού", "cmp", ["keywords"])], cats)[2];
  assert.equal(out.pick, "mob"); assert.equal(out.sure, false);
  assert.equal(out.candidates.at(-1)?.categoryId, "cmp"); // η πρόταση από λέξεις μένει, τελευταία
  assert.ok(!out.candidates.some((c) => c.categoryId === "tv")); // «Αξεσουάρ» μόνο του δεν ταιριάζει φάκελο
  const air = folderFallback([P("Κινητή Τηλεφωνία › Αξεσουάρ Προστασίας › Θήκες για Smartphone", "case"), P("Κινητή Τηλεφωνία › Αξεσουάρ Προστασίας › Θήκες για Airpods", null)], cats)[1];
  assert.equal(air.pick, "case"); // κοινή λέξη «Θήκες» πριν από τον γονέα
  // άσχετος αρχικός φάκελος με μία αδελφή: τίποτα
  assert.equal(folderFallback([P("Διάφορα › Αξεσουάρ Σπιτιού › Σταθερή", "cab", ["path"], true), P("Διάφορα › Αξεσουάρ Σπιτιού › Smarthome", null)], cats)[1].pick, null);
  // ο αρχικός φάκελος μόνος του αρκεί, χωρίς αδελφές
  assert.equal(folderFallback([P("Κινητή Τηλεφωνία › Φόρτιση › Αντάπτορας Αυτοκινήτου", null)], cats)[0].pick, "mob");
  // βέβαιο ίδιο όνομα σε άλλη ρίζα («Καλώδια» → TV) γίνεται πρόταση, πρώτα ο φάκελος του αρχείου, η TV μένει τελευταία
  const cab = folderFallback([P("Κινητή Τηλεφωνία › Αξεσουάρ Φόρτισης › Καλώδια", "cab", ["path"], true)], cats)[0];
  assert.equal(cab.sure, false); assert.equal(cab.pick, "mob"); assert.equal(cab.candidates.at(-1)?.categoryId, "cab");
});

test("διαδρομή με όλο το πλαίσιο: Smartphones → «Κινητά - Smartphones», Tablets → «Tablets – iPad», Headset → «Περιφερειακά PC › Ακουστικά – Headsets», Handsfree → «Handsfree Bluetooth»", () => {
  const nodes: CatNode[] = [
    { id: "sp", path: ["Τηλεφωνία", "Κινητή Τηλεφωνία", "Κινητά - Smartphones"], groupS1Id: 1 }, { id: "kt", path: ["Τηλεφωνία", "Κινητή Τηλεφωνία", "Κινητά Τηλέφωνα"], groupS1Id: 2 },
    { id: "tab", path: ["Computing", "Laptops-Tablets- iPad", "Tablets – iPad"], groupS1Id: 3 }, { id: "tcase", path: ["Computing", "Laptops-Tablets- iPad", "Θήκες Tablets"], groupS1Id: 4 },
    { id: "tacc", path: ["Computing", "Laptops-Tablets- iPad", "Αξεσουάρ Tablet"], groupS1Id: 5 },
    { id: "hs", path: ["Computing", "Περιφερειακά PC", "Ακουστικά – Headsets"], groupS1Id: 6 }, { id: "ghs", path: ["Gaming", "PC", "Gaming Headsets"], groupS1Id: 7 },
    { id: "hf", path: ["Τηλεφωνία", "Ακουστικά", "Handsfree Bluetooth"], groupS1Id: 8 },
  ];
  const ctx = { nodes, memory: {}, siblings: [] } as unknown as CatContext;
  const m = (v: string) => matchCategory({ value: v, name: "x" }, ctx)?.categoryId ?? null;
  assert.equal(m("Κινητή Τηλεφωνία › Mobiles › Smartphones"), "sp");
  assert.equal(m("Κινητή Τηλεφωνία › Tablets › Tablets"), "tab");
  assert.equal(m("ΙΤAccessories&Gaming › Περιφερειακά PC › Headset"), "hs");
  assert.equal(m("Κινητή Τηλεφωνία › Αξεσουάρ Ήχου › Handsfree"), "hf");
});

test("folderFallback: ο αρχικός φάκελος είναι η πιο ψηλή κατηγορία με το όνομά του· ίδιο όνομα χωρίς αντίστοιχο στον φάκελο μένει πρώτο", () => {
  const cats = [{ id: "tel", path: "Τηλεφωνία" }, { id: "mob", path: "Τηλεφωνία › Κινητή Τηλεφωνία" }, { id: "kt", path: "Τηλεφωνία › Κινητή Τηλεφωνία › Κινητά Τηλέφωνα" },
    { id: "kt2", path: "Τηλεφωνία › Κινητή Τηλεφωνία › Κινητά Τηλέφωνα › Όλα" }, { id: "spk", path: "Εικόνα και Ήχος › Ηχος › Φορητά Ηχεία" },
    { id: "mon", path: "Computing › Οθόνες Υπολογιστών" }];
  const P = (path: string, pick: string | null, kinds: CatHow[] = ["path"], sure = false) => ({ path, key: categoryMemoryKey(path), raws: [path], rows: 3, names: [], candidates: pick ? [{ categoryId: pick, score: 1, share: 1, rows: 3, kinds, evidence: [] }] : [], pick, sure });
  assert.equal(folderFallback([P("Κινητή Τηλεφωνία › Gadgets › Smart Pen", null)], cats)[0].pick, "mob");
  const spk = folderFallback([P("Κινητή Τηλεφωνία › Αξεσουάρ Ήχου › Φορητά Ηχεία", "spk", ["path"], true)], cats)[0];
  assert.equal(spk.pick, "spk"); assert.equal(spk.sure, false); assert.ok(spk.candidates.some((c) => c.categoryId === "mob"));
  // χωρίς γονέα: η κατηγορία της αδελφής με κοινή λέξη
  assert.equal(folderFallback([P("IT › Οθόνες Υπολογιστών C › Οθόνες", "mon"), P("IT › Οθόνες Υπολογιστών C › Gaming Οθόνες", null)], cats)[1].pick, "mon");
});

test("μέρος ονόματος και λεξικό: «Καθαριστές Αέρα», «Προτζέκτορες-Προβο»", () => {
  const nodes: CatNode[] = [
    { id: "air", path: ["Κλιματισμός & Θέρμανση", "Ιονιστές - Υγραντήρες - Καθαριστές Αέρα"], groupS1Id: 1 }, { id: "tvc", path: ["Εικόνα και Ήχος", "Τηλεοράσεις & Αξεσουάρ", "Καθαριστικά"], groupS1Id: 2 },
    { id: "pr", path: ["Εικόνα και Ήχος", "Home Cinema", "Projectors, Προβολείς"], groupS1Id: 3 },
  ];
  const ctx = { nodes, memory: {}, siblings: [] } as unknown as CatContext;
  const m = (v: string) => matchCategory({ value: v, name: "x" }, ctx)?.categoryId ?? null;
  assert.equal(m("Ψύξη & Θέρμανση › Καθαριστές Αέρα › Καθαριστές Αέρα"), "air");
  assert.equal(m("Εικόνα & Ήχος › Προτζ-Προβ-Αξεσο › Προτζέκτορες-Προβο"), "pr");
  assert.notEqual(matchCategory({ value: "Κινητή Τηλεφωνία › Μνήμη › microSD", name: "x" }, { nodes: [{ id: "mm", path: ["Εικόνα και Ήχος", "Ηχος", "Mini - Micro"], groupS1Id: 9 }], memory: {}, siblings: [] } as unknown as CatContext)?.categoryId, "mm");
});

test("folderFallback: χωρίς αδελφή στον ίδιο φάκελο → αδελφές στον ίδιο αρχικό φάκελο (Έξυπνη Μετακίνηση → Ηλεκτρικά Πατίνια)", () => {
  const cats = [{ id: "gam", path: "Gaming" }, { id: "sc", path: "Gaming › Ηλεκτρικά Πατίνια" }, { id: "scall", path: "Gaming › Ηλεκτρικά Πατίνια › Όλα τα ηλεκτρικά πατίνια" },
    { id: "scacc", path: "Gaming › Ηλεκτρικά Πατίνια › Αξεσουάρ" }];
  const P = (path: string, pick: string | null, kinds: CatHow[] = ["path"]) => ({ path, key: categoryMemoryKey(path), raws: [path], rows: 3, names: [], candidates: pick ? [{ categoryId: pick, score: 1, share: 1, rows: 3, kinds, evidence: [] }] : [], pick, sure: false });
  const out = folderFallback([P("Έξυπνη Μετακίνηση › Ηλεκτροκίνητα Οχήματ › e-Scooters", "sc"), P("Έξυπνη Μετακίνηση › Ηλεκτροκίνητα Οχήματ › ΑξεσουάρΗλεκτροκινητ", null),
    P("Έξυπνη Μετακίνηση › Φόρτιση Ηλ. Οχημάτων › Φορτιστές Ηλ. Οχημάτ", null), P("Άλλο › Κάτι › Φορτιστές", null)], cats);
  assert.equal(out[1].pick, "scacc"); // ίδιος φάκελος, παιδί «Αξεσουάρ»
  assert.equal(out[2].pick, "sc"); assert.equal(out[2].sure, false); // ίδιος αρχικός φάκελος
  assert.equal(out[3].pick, null); // άλλος αρχικός φάκελος: τίποτα
  const nodes: CatNode[] = [{ id: "sc", path: ["Gaming", "Ηλεκτρικά Πατίνια"], groupS1Id: 1 }];
  assert.equal(matchCategory({ value: "Έξυπνη Μετακίνηση › Ηλεκτροκίνητα Οχήματ › e-Scooters", name: "x" }, { nodes, memory: {}, siblings: [] } as unknown as CatContext)?.categoryId, "sc");
});

test("ομάδα χαρακτηριστικών: όνομα ομάδας ως όνομα κατηγορίας, και ετικέτες με νόημα («Μέγιστη ισχύς σε WATT» = «Ισχύς»)", () => {
  const nodes: CatNode[] = [{ id: "spk", path: ["Εικόνα και Ήχος", "Ηχος", "Bluetooth Ηχεία"], groupS1Id: 1, group: "Φορητά Ηχεία" }, { id: "tv", path: ["Εικόνα και Ήχος", "Τηλεοράσεις"], groupS1Id: 2 }, { id: "fr", path: ["Λευκές", "Ψυγεία"], groupS1Id: 3 }];
  const ctx = { nodes, memory: {}, siblings: [] } as unknown as CatContext;
  assert.equal(matchCategory({ value: "Ήχος › Φορητά Ηχεία", name: "x" }, ctx)?.categoryId, "spk");
  const gl = { 1: ["Ισχύς", "Σύνδεση", "Εταιρία"], 2: ["Διαγώνιος", "Ανάλυση", "Εταιρία"], 3: ["Χωρητικότητα", "Ενεργειακή κλάση", "Εταιρία"] };
  const r = scoreCategories({ value: "", name: "Marshall Emberton", labels: ["Μέγιστη ισχύς σε WATT", "Τύπος σύνδεσης", "Χρώμα"] }, { ...ctx, groupLabels: gl } as CatContext);
  assert.equal(r.candidates[0]?.categoryId, "spk");
  assert.deepEqual(pathCoverage(["Μέγιστη ισχύς σε WATT", "Τύπος σύνδεσης", "Χρώμα"], gl[1]), { hit: 2, of: 2 });
});

test("γονική κατηγορία χωρίς ομάδα χαρακτηριστικών: το είδος πάει στη μοναδική υποκατηγορία με ομάδα· με περισσότερες προτείνονται όλες, ποτέ βέβαιο", () => {
  const n: CatNode[] = [
    { id: "hoods", path: ["Λευκές Συσκευές", "Απορροφητήρες"], groupS1Id: null },
    { id: "hoods-all", path: ["Λευκές Συσκευές", "Απορροφητήρες", "Όλοι οι απορροφητήρες"], groupS1Id: 7 },
    { id: "ac", path: ["Κλιματισμός", "Air Condition"], groupS1Id: null },
    { id: "ac-inv", path: ["Κλιματισμός", "Air Condition", "Κλιματιστικά Inverter"], groupS1Id: 8 },
    { id: "ac-port", path: ["Κλιματισμός", "Air Condition", "Φορητά Κλιματιστικά"], groupS1Id: 9 },
    { id: "misc", path: ["Διάφορα"], groupS1Id: null },
  ];
  const c = { nodes: n, memory: {}, siblings: [] };
  const one = scoreCategories({ value: "Απορροφητήρες", name: "Απορροφητήρας 90cm" }, c);
  assert.equal(one.pick?.categoryId, "hoods-all");
  assert.equal(one.pick?.sure, true);
  assert.match(one.pick!.why, /«Απορροφητήρες».*μπαίνουν στο «Όλοι οι απορροφητήρες»/);
  const many = scoreCategories({ value: "Air Condition", name: "Κλιματιστικό Inverter 12000 BTU" }, c);
  assert.deepEqual(many.candidates.map((x) => x.categoryId).sort(), ["ac-inv", "ac-port"]);
  assert.equal(many.pick?.categoryId, "ac-inv"); // το όνομα του είδους λέει «Κλιματιστικό Inverter»
  assert.equal(many.pick?.sure, false);
  // γονική χωρίς υποκατηγορίες με ομάδα: όπως πριν
  assert.equal(scoreCategories({ value: "Διάφορα", name: "κάτι" }, c).pick?.categoryId, "misc");
});

test("πληροφορική: «/» μέσα στο φύλλο, σύντομη λέξη = μέρος ονόματος, συνώνυμα λέξεων και φράσεων (Braintrust 4/12)", () => {
  const it: CatNode[] = [
    { id: "desk", path: ["Computing", "Desktop Computers"], groupS1Id: 1 },
    { id: "deskup", path: ["Computing", "Desktop Computers - Αναβάθμιση"], groupS1Id: null },
    { id: "vga", path: ["Computing", "Desktop Computers - Αναβάθμιση", "Κάρτες Γραφικών"], groupS1Id: 2 },
    { id: "ups", path: ["Computing", "Περιφερειακά PC", "Προστασία ρεύματος – UPS"], groupS1Id: 3 },
    { id: "nas", path: ["Computing", "Storage-HDD-Sticks", "File Servers-NAS"], groupS1Id: 4 },
    { id: "mac", path: ["Computing", "Laptops-Tablets- iPad", "Laptop – MacBook"], groupS1Id: 5 },
    { id: "lacc", path: ["Computing", "Laptops-Tablets- iPad", "Αξεσουάρ Laptop"], groupS1Id: 6 },
    { id: "lbag", path: ["Computing", "Laptops-Tablets- iPad", "Τσάντες Laptop"], groupS1Id: 7 },
    { id: "ipcam", path: ["Computing", "Smart Home", "IP Κάμερα"], groupS1Id: 8 },
    { id: "sw", path: ["Computing", "Networking", "Switch, Access Points"], groupS1Id: 9 },
    { id: "mini", path: ["Εικόνα", "Ήχος", "Mini - Micro"], groupS1Id: 10 },
  ];
  const ctx: CatContext = { nodes: it, memory: {}, siblings: [] };
  const pick = (value: string) => matchCategory({ value, name: "" }, ctx)?.categoryId ?? null;
  assert.equal(pick("PC > Desktop/Tower"), "desk");
  assert.equal(pick("Peripherals > UPS"), "ups");
  assert.equal(pick("Network Access Storage > NAS systems"), "nas");
  assert.equal(pick("Computer Systems > Notebook"), "mac");
  assert.equal(pick("Networking > IP Cameras"), "ipcam");
  assert.equal(pick("Networking > Switches"), "sw");
  assert.equal(pick("Components > VGA"), "vga");
  assert.equal(pick("Κάρτες > microSD"), null, "κοινή αρχή δεν είναι ίδια λέξη");
  assert.equal(categoryMemoryKey("PC > Desktop/Tower"), "pc > desktop > tower", "το κλειδί μνήμης δεν αλλάζει");
});
