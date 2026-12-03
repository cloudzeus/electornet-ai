import { test } from "node:test";
import assert from "node:assert/strict";
import { UserError } from "@/lib/catalog/foreign-import/core";
import { parseSpecAiAsk, readSpecAi, specAiUser, type SpecAiAsk } from "./spec-ai-core";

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
