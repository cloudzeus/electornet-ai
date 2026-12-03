import { test } from "node:test";
import assert from "node:assert/strict";
import { valueEvidence, decideMatches, type EvidenceLabel } from "./value-evidence";

const ex = (...xs: [string, number][]) => xs.map(([value, count]) => ({ value, count }));
// Επινοημένα δείγματα, ισοδύναμα με όσα βγάζει ένα πραγματικό αρχείο προμηθευτή
const RAM = ex(["8 GB", 203], ["12 GB", 40], ["6 GB", 31], ["4 GB", 22], ["16 GB", 9]);
const STORAGE = ex(["128 GB", 180], ["256 GB", 150], ["64 GB", 60], ["512 GB", 20], ["1 TB", 5], ["9 kg", 12], ["300 lt", 4]);
const SIZE = ex(["55″", 30], ["65″", 25], ["75″", 12], ["43″", 9]);
const RES = ex(["4K", 40], ["Full HD", 15], ["HD Ready", 6]);
const LINK = ex(["Bluetooth", 40], ["Wi-Fi", 22], ["USB", 10]);
const YESNO = ex(["Ναι", 656], ["Όχι", 7], ["ΝΑΙ", 1]);

test("ίδιες τιμές με τις δικές μας: σκορ από την επικάλυψη και λόγος με νούμερα", () => {
  const e = valueEvidence(["12GB", "8GB", "6GB", "16GB", "24GB"], RAM, "Μνήμη Ram");
  assert.ok(e.score >= 0.85, `${e.score}`);
  assert.equal(e.reason, "οι τιμές μοιάζουν με τις δικές μας (4 από 5)");
});

test("ίδια μονάδα χωρίς κοινές τιμές: ίδιο είδος τιμής, μέτριο σκορ", () => {
  const e = valueEvidence(["20GB", "24GB"], RAM, "Μνήμη Ram");
  assert.ok(e.score >= 0.6 && e.score < 0.7, `${e.score}`);
  assert.match(e.reason, /ίδιο είδος τιμής: αριθμός σε GB/);
});

test("ζεύγος «ίντσες / εκατοστά» → ίντσες: μετατροπή με σημείωση", () => {
  const e = valueEvidence(["115 / 292", "65 / 165", "75 / 190"], SIZE, "Εύρος Οθόνης");
  assert.ok(e.score >= 0.6, `${e.score}`);
  assert.equal(e.transform, "παίρνουμε το πρώτο μέρος (ίντσες)");
  assert.match(e.reason, /μετατροπή σε ίντσες όπως το δικό μας «55″»/);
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
