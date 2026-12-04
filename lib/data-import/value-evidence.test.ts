import { test } from "node:test";
import assert from "node:assert/strict";
import { valueEvidence, decideMatches, type EvidenceLabel } from "./value-evidence";

const ex = (...xs: [string, number][]) => xs.map(([value, count]) => ({ value, count }));
// Επινοημένα δείγματα, ισοδύναμα με όσα βγάζει ένα πραγματικό αρχείο προμηθευτή
const RAM = ex(["8 GB", 120], ["12 GB", 30], ["6 GB", 21], ["4 GB", 12], ["16 GB", 5]);
const STORAGE = ex(["128 GB", 180], ["256 GB", 150], ["64 GB", 60], ["512 GB", 20], ["1 TB", 5], ["9 kg", 12], ["300 lt", 4]);
const SIZE = ex(["55″", 30], ["65″", 25], ["75″", 12], ["43″", 9]);
const RES = ex(["4K", 40], ["Full HD", 15], ["HD Ready", 6]);
const LINK = ex(["Bluetooth", 40], ["Wi-Fi", 22], ["USB", 10]);
const YESNO = ex(["Ναι", 300], ["Όχι", 9], ["ΝΑΙ", 2]);

test("ίδιες τιμές με τις δικές μας: σκορ από την επικάλυψη και λόγος με νούμερα", () => {
  const e = valueEvidence(["12GB", "8GB", "6GB", "16GB", "24GB"], RAM, "Μνήμη Ram");
  assert.ok(e.score >= 0.85, `${e.score}`);
  assert.equal(e.reason, "οι τιμές μοιάζουν με τις δικές μας (4 από 5)");
});

test("ίδια μονάδα: τεκμήριο μόνο με πραγματική επικάλυψη στη βασική μονάδα (όχι «ίδιο είδος»)", () => {
  // 14f: χωρίς κοινή τιμή δεν είναι τεκμήριο (πριν: 0,65 μόνο από την οικογένεια μονάδας)
  assert.equal(valueEvidence(["20GB", "24GB"], RAM, "Μνήμη Ram").score, 0);
  // 1 TB = 1024 GB: ίδια τιμή σε άλλη κλίμακα
  const e = valueEvidence(["1024 GB", "2048 GB"], ex(["1 TB", 9], ["2 TB", 3]), "Χωρητικότητα");
  assert.ok(e.score >= 0.6 && e.score < 0.7, `${e.score}`);
  assert.match(e.reason, /ίδιο είδος τιμής: αριθμός σε GB/);
});

test("ψεύτικα τεκμήρια: σκέτοι μικροί ακέραιοι, GHz/kHz ≠ Hz, μία σταθερά δεν φτάνει για πρόταση μόνο από τιμές", () => {
  const USBC = ex(["2", 1], ["1", 3]), HZ = ex(["50Hz", 1], ["50 Hz", 1], ["120 Hz", 4]);
  for (const S of [["6", "8", "2"], ["4", "3"], ["2", "1"]]) assert.equal(valueEvidence(S, USBC, "USB Cloning").score, 0, S.join());
  assert.equal(valueEvidence(["1,1 GHz", "1,5 GHz"], HZ, "Ρυθμός Ανανέωσης Εικόνας").score, 0);
  assert.equal(valueEvidence(["48 kHz", "96 kHz"], HZ, "Ρυθμός Ανανέωσης Εικόνας").score, 0);
  const T = [{ key: "USB Cloning", name: "USB Cloning", existing: USBC }, { key: "Ρυθμός Ανανέωσης Εικόνας", name: "Ρυθμός Ανανέωσης Εικόνας", existing: HZ }];
  const L2 = (label: string, samples: string[]): EvidenceLabel => ({ label, count: 20, samples, key: null, how: "none" });
  const out = decideMatches([L2("Αριθμός ηχείων", ["6", "8", "2"]), L2("Ποσότητα θυρών HDMI", ["4", "3"]), L2("Ποσότητα θυρών RF", ["2", "1"]),
    L2("Συχνότητα επεξεργαστή", ["1,1 GHz"]), L2("Συχνότητα εισόδου AC", ["50 Hz", "50/60 Hz"])], T);
  assert.deepEqual(out.map((o) => o.key), [null, null, null, null, null]);
  // δύο διαφορετικές κοινές τιμές: πρόταση μόνο από τιμές όπως πριν
  assert.equal(decideMatches([L2("Refresh", ["50 Hz", "120 Hz"])], T)[0].key, "Ρυθμός Ανανέωσης Εικόνας");
  // R4: όνομα που μοιάζει + μία κοινή τιμή = πρόταση (το «≥ 2» ισχύει μόνο για τιμές χωρίς όνομα)
  const r4 = decideMatches([L2("Ρυθμός ανανέωσης οθόνης", ["120/144 HZ", "60 HZ", "120 HZ"])], T)[0];
  assert.deepEqual([r4.key, r4.how, r4.sure], ["Ρυθμός Ανανέωσης Εικόνας", "value", false]);
  // R4 με τις πραγματικές μας τιμές (μόνο «50Hz» / «50 Hz»): καμία κοινή τιμή, αλλά όνομα που μοιάζει + ίδια μονάδα στην ίδια κλίμακα
  const T2 = [{ key: "Ρυθμός Ανανέωσης Εικόνας", name: "Ρυθμός Ανανέωσης Εικόνας", existing: ex(["50Hz", 1], ["50 Hz", 1]) }];
  const r42 = decideMatches([L2("Ρυθμός ανανέωσης οθόνης", ["120/144 HZ", "60 HZ", "120 HZ"])], T2)[0];
  assert.deepEqual([r42.key, r42.how, r42.sure, r42.evidence?.reason], ["Ρυθμός Ανανέωσης Εικόνας", "value", false, "όνομα που μοιάζει, ίδια μονάδα (Hz)"]);
  // όνομα που μοιάζει αλλά άλλη κλίμακα (GHz) ή χωρίς όνομα (AC): τίποτα
  assert.equal(decideMatches([L2("Ρυθμός ανανέωσης επεξεργαστή", ["1,1 GHz", "2 GHz"])], T2)[0].key, null);
  assert.equal(decideMatches([L2("Συχνότητα εισόδου AC", ["60 Hz", "50/60 Hz"])], T2)[0].key, null);
});

test("ζεύγος «ίντσες / εκατοστά» (το δεύτερο ≈ 2,54 × το πρώτο) → ίντσες: ισχυρό τεκμήριο με μετατροπή", () => {
  const e = valueEvidence(["115 / 292", "55 / 139", "32 / 80"], SIZE, "Εύρος Οθόνης");
  assert.ok(e.score >= 0.85, `${e.score}`);
  assert.equal(e.transform, "παίρνουμε το πρώτο μέρος (ίντσες)");
  assert.match(e.reason, /ίντσες \/ εκατοστά/);
});

test("ζεύγος βάρους (καθαρό / μικτό) ποτέ σε ίντσες ή μήκος", () => {
  assert.equal(valueEvidence(["99,8 / 229,3", "12,4 / 15,1"], SIZE, "Εύρος Οθόνης", "Βάρος καθαρό /μικτό σε Kg").score, 0);
  assert.equal(valueEvidence(["99,8 / 229,3", "12,4 / 15,1"], SIZE, "Εύρος Οθόνης").score, 0); // λόγος ≠ 2,54
  assert.equal(valueEvidence(["12 kg", "9 kg"], ex(["120 cm", 4], ["90 cm", 3]), "Πλάτος", "Weight").score, 0);
});

test("Ναι/Όχι ↔ Ναι/Όχι: γενικό τεκμήριο (δεν φτάνει μόνο του)", () => {
  const e = valueEvidence(["Yes", "No", "ΝΑΙ"], YESNO, "Dual Sim");
  assert.ok(e.score >= 0.7);
  assert.equal(e.generic, true);
});

test("έκδοση Bluetooth «5.3» ↔ «Σύνδεση» (λέξεις): κανένα τεκμήριο", () => {
  assert.equal(valueEvidence(["5.3", "5.0", "5.4"], LINK, "Σύνδεση").score, 0);
});

test("χωρίς δικές μας τιμές ή χωρίς δείγματα: 0", () => {
  assert.equal(valueEvidence(["8GB"], [], "Μνήμη Ram").score, 0);
  assert.equal(valueEvidence([], RAM, "Μνήμη Ram").score, 0);
});

const L = (label: string, samples: string[], key: string | null = null, how: EvidenceLabel["how"] = "none", count = 10): EvidenceLabel => ({ label, count, samples, key, how });
const TARGETS = [
  { key: "Μνήμη Ram", name: "Μνήμη Ram", existing: RAM }, { key: "Χωρητικότητα", name: "Χωρητικότητα", existing: STORAGE },
  { key: "Εύρος Οθόνης", name: "Εύρος Οθόνης", existing: SIZE }, { key: "Ανάλυση Οθόνης", name: "Ανάλυση Οθόνης", existing: RES },
  { key: "Σύνδεση", name: "Σύνδεση", existing: LINK }, { key: "Dual Sim", name: "Dual Sim", existing: YESNO },
];

test("πραγματικές περιπτώσεις: τουλάχιστον πρόταση, ποτέ βέβαιο χωρίς όνομα", () => {
  const out = decideMatches([
    L("Μέγεθος Οθόνης", ["115 / 292", "65 / 165"]),
    L("Ανάλυση οθόνης", ["4K 3840x2160", "4K"], "Ανάλυση Οθόνης", "exact"),
    L("RAM / Εσωτερική Μνήμη", ["12GB", "8GB", "6GB"]),
    L("ROM Size", ["256GB", "128GB", "512GB"]),
    L("Bluetooth", ["5.3", "5.4"]),
  ], TARGETS);
  assert.deepEqual(out.map((o) => [o.key, o.how, o.sure]), [
    ["Εύρος Οθόνης", "value", false],
    ["Ανάλυση Οθόνης", "exact", true],
    ["Μνήμη Ram", "value", false],
    ["Χωρητικότητα", "value", false],
    [null, "none", false],
  ]);
  assert.equal(out[0].evidence?.transform, "παίρνουμε το πρώτο μέρος (ίντσες)");
});

test("μέγεθος οθόνης σε ζεύγος: προτείνεται πρώτο για τον στόχο με ίντσες, το βάρος καθόλου", () => {
  const out = decideMatches([
    L("Βάρος καθαρό /μικτό σε Kg", ["99,8 / 229,3", "12,4 / 15,1"], null, "none", 46),
    L("Μέγεθος Οθόνης", ["115 / 292", "55 / 139", "32 / 80"], null, "none", 40),
  ], TARGETS);
  assert.deepEqual(out.map((o) => [o.key, o.how]), [[null, "none"], ["Εύρος Οθόνης", "value"]]);
  // ακόμη κι αν το όνομα έδειξε αλλού χωρίς τεκμήριο τιμών, το ισχυρό τεκμήριο ιντσών κερδίζει
  const named = decideMatches([L("Μέγεθος Οθόνης", ["115 / 292", "55 / 139"], "Ανάλυση Οθόνης", "similar")], TARGETS);
  assert.deepEqual([named[0].key, named[0].how], ["Εύρος Οθόνης", "value"]);
});

test("χαρακτηριστικό Ναι/Όχι: όχι «παρόμοιο» από ετικέτα με άλλου είδους τιμές", () => {
  const T = [...TARGETS, { key: "USB Cloning", name: "USB Cloning", existing: YESNO }];
  const out = decideMatches([L("USB", ["1x 3.0 + 1x 2.0", "2x 2.0"], "USB Cloning", "similar"), L("USB Rec", ["Ναι", "Όχι"], "USB Cloning", "similar")], T);
  assert.deepEqual(out.map((o) => o.key), [null, "USB Cloning"]);
});

test("συνώνυμο/παρόμοιο γίνεται βέβαιο μόνο με ισχυρές τιμές και χωρίς ανταγωνιστή", () => {
  const strong = decideMatches([L("Μνήμη RAM συσκευής", ["8GB", "12GB", "6GB"], "Μνήμη Ram", "similar")], TARGETS);
  assert.equal(strong[0].sure, true);
  const weak = decideMatches([L("Μνήμη RAM συσκευής", ["20GB"], "Μνήμη Ram", "similar")], TARGETS);
  assert.equal(weak[0].sure, false);
  // δύο ετικέτες με παρόμοια τεκμήρια για τον ίδιο στόχο: καμία βέβαιη
  const two = decideMatches([L("Μνήμη RAM συσκευής", ["8GB", "12GB"], "Μνήμη Ram", "similar"), L("RAM", ["8GB", "12GB"], "Μνήμη Ram", "synonym")], TARGETS);
  assert.deepEqual(two.map((o) => o.sure), [false, false]);
  // Ναι/Όχι δεν ανεβάζει συνώνυμο σε βέβαιο
  const yn = decideMatches([L("Διπλή κάρτα SIM", ["Ναι", "Όχι"], "Dual Sim", "synonym")], TARGETS);
  assert.equal(yn[0].sure, false);
});

test("μνήμη / ίδιο όνομα / alias μένουν βέβαια, με τεκμήριο τιμών για εμφάνιση", () => {
  const out = decideMatches([L("Dual Sim", ["Ναι"], "Dual Sim", "exact"), L("Παλιά", ["x"], "Σύνδεση", "memory")], TARGETS);
  assert.deepEqual(out.map((o) => o.sure), [true, true]);
  assert.ok(out[0].evidence);
});

test("«5G» / «4G LTE» δεν είναι γραμμάρια", () => {
  const e = valueEvidence(["55 / 139", "65 / 165"], SIZE, "Εύρος Οθόνης", "Τηλεόραση 5G");
  assert.ok(e.score >= 0.85, `${e.score}`);
  assert.ok(valueEvidence(["55 / 139", "65 / 165"], SIZE, "Εύρος Οθόνης", "Δίκτυο 4G LTE").score >= 0.85);
  assert.equal(valueEvidence(["55 / 139", "65 / 165"], SIZE, "Εύρος Οθόνης", "Βάρος σε g").score, 0);
});
