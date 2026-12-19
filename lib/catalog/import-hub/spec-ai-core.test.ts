import { test } from "node:test";
import assert from "node:assert/strict";
import { UserError } from "@/lib/catalog/foreign-import/core";
import { parseSpecAiAsk, readSpecAi, specAiUser, withDoubts, type SpecAiAsk } from "./spec-ai-core";

// Επινοημένα δεδομένα: ομάδα «Τηλεοράσεις AX», ετικέτες τύπου AX-410-B
const ASK: SpecAiAsk = {
  group: "Τηλεοράσεις",
  targets: [{ key: "Smart TV", values: ["Ναι", "Όχι"] }, { key: "Δέκτης DVB-T2", values: ["Ναι"] }, { key: "Ανάλυση Οθόνης", values: ["1920 x 1080"] }],
  labels: [{ key: "smart platform", label: "Smart platform", samples: ["QuuxOS"] }, { key: "tuner", label: "Tuner", samples: ["DVB-T2/C/S2"] }],
};

test("specAiUser: αριθμημένοι στόχοι και ετικέτες (όχι ελεύθερο κείμενο ως κλειδί)", () => {
  const u = specAiUser(ASK);
  assert.deepEqual(u.targets[0], { n: 1, name: "Smart TV", values: ["Ναι", "Όχι"] });
  assert.deepEqual(u.labels[1], { n: 2, label: "Tuner", samples: ["DVB-T2/C/S2"] });
});

test("readSpecAi: μόνο αριθμοί που δόθηκαν, ένα ζεύγος ανά στόχο και ανά ετικέτα, εμπιστοσύνη 0–1, σύντομος λόγος", () => {
  const j = { pairs: [
    { t: 1, l: 1, why: "η πλατφόρμα smart σημαίνει Smart TV", c: 0.8 },
    { t: 2, l: 2, why: "ο δέκτης γράφει DVB-T2", c: 1.7 },
    { t: 3, l: 2, why: "διπλή ετικέτα", c: 0.9 }, // ετικέτα ήδη σε στόχο
    { t: 9, l: 1, why: "άγνωστος στόχος", c: 0.9 },
    { t: 1, l: 2, why: "διπλός στόχος", c: 0.9 },
    { t: 3, l: 1, why: "χαμηλή", c: 0.1 },
    "σκουπίδι",
  ] };
  assert.deepEqual(readSpecAi(j, ASK), [
    { target: "Smart TV", label: "smart platform", reason: "η πλατφόρμα smart σημαίνει Smart TV", confidence: 0.8 },
    { target: "Δέκτης DVB-T2", label: "tuner", reason: "ο δέκτης γράφει DVB-T2", confidence: 1 },
  ]);
  assert.deepEqual(readSpecAi(null, ASK), []);
  assert.deepEqual(readSpecAi({ pairs: [{ t: 1, l: 1, why: "x".repeat(500), c: 0.9 }] }, ASK)[0].reason.length, 160);
});

test("parseSpecAiAsk: όρια μεγέθους, μόνο κείμενα· τίποτα για ρώτημα → σφάλμα χρήστη", () => {
  const a = parseSpecAiAsk({ group: "Τηλεοράσεις", targets: [{ key: "Smart TV", values: ["Ναι", 3, "x".repeat(200)] }], labels: [{ key: "tuner", label: "Tuner", samples: Array(9).fill("DVB") }] });
  assert.deepEqual(a.targets, [{ key: "Smart TV", values: ["Ναι"] }]);
  assert.equal(a.labels[0].samples.length, 5);
  assert.throws(() => parseSpecAiAsk({ group: "x", targets: [], labels: [] }), UserError);
  assert.throws(() => parseSpecAiAsk("x"), UserError);
});

test("14f: ετικέτες Icecat με source «icecat», έως 60 ανά πηγή, και στο μήνυμα προς το AI", () => {
  const L = (n: number, source?: string) => ({ key: `${source ? "icecat:" : ""}l${n}`, label: `Ετικέτα ${n}`, samples: ["x"], ...(source ? { source } : {}) });
  const a = parseSpecAiAsk({ group: "TV", targets: [{ key: "WiFi", values: ["Ναι"] }], labels: [...Array.from({ length: 70 }, (_, i) => L(i)), ...Array.from({ length: 70 }, (_, i) => L(i, "icecat")), { key: "k", label: "Κακό", samples: [], source: "άλλο" }] });
  assert.equal(a.labels.filter((l) => !l.source).length, 60);
  assert.equal(a.labels.filter((l) => l.source === "icecat").length, 60);
  assert.equal(specAiUser(a).labels[60].source, "icecat");
  assert.equal(specAiUser(a).labels[0].source, undefined);
  // επιλογή ετικέτας Icecat: το κλειδί της επιστρέφει όπως δόθηκε
  assert.deepEqual(readSpecAi({ pairs: [{ t: 1, l: 61, why: "Wi-Fi πρότυπα = WiFi", c: 0.8 }] }, a), [{ target: "WiFi", label: "icecat:l0", reason: "Wi-Fi πρότυπα = WiFi", confidence: 0.8 }]);
});

test("withDoubts: δική μας αβέβαιη πρόταση που το AI είδε και δεν έδωσε γίνεται σημάδι, όχι πρόταση", () => {
  const picks = [{ target: "Smart TV", label: "smart platform", reason: "πλατφόρμα = Smart TV", confidence: 0.9 }];
  const out = withDoubts(picks, [{ target: "Smart TV", label: "smart platform" }, { target: "Ανάλυση Οθόνης", label: "tuner" }]);
  // το ζεύγος που επιβεβαίωσε μένει όπως ήταν· το άλλο μπαίνει ως αμφιβολία χωρίς εμπιστοσύνη
  assert.deepEqual(out, [picks[0], { target: "Ανάλυση Οθόνης", label: "tuner", reason: "", confidence: 0, doubt: true }]);
  // ίδιος στόχος με ΑΛΛΗ ετικέτα δεν είναι επιβεβαίωση
  assert.equal(withDoubts(picks, [{ target: "Smart TV", label: "tuner" }]).filter((p) => p.doubt).length, 1);
  assert.deepEqual(withDoubts(picks, []), picks);
});
