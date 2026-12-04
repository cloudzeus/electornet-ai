import { test } from "node:test";
import assert from "node:assert/strict";
import { blockLayout, sheetBlocks, modelFromTitle, BLOCK_HEADERS } from "./block-layout";
import { parseSpecCell } from "./spec-cell";

const fridge = (title: string, ean: string, extra: string[][] = []) => [[title, title], ["EAN CODE", ean], ["Ενεργειακή Κλάση", "E"], ["Χωρητικότητα", "593 lt"], ["Χρώμα", "Inox"], ...extra, []];

test("μπλοκ με συγχωνευμένο τίτλο, κενές γραμμές ανάμεσα", () => {
  const b = sheetBlocks({ name: "Ψυγεία", matrix: [...fridge("Midea Ψυγείο MDRB593FGE45", "6954903820002"), ...fridge("Midea Ψυγείο MDRB593FGE46", "6954903820088")] });
  assert.equal(b?.length, 2);
  assert.equal(b?.[0].title, "Midea Ψυγείο MDRB593FGE45");
  assert.deepEqual(b?.[0].pairs[1], ["Ενεργειακή Κλάση", "E"]);
});

test("κανονικός πίνακας (επικεφαλίδα + γραμμές) δεν είναι μπλοκ", () => {
  assert.equal(sheetBlocks({ name: "x", matrix: [["Κωδικός", "Όνομα"], ["1", "Ψυγείο"], ["2", "Πλυντήριο"]] }), null);
  assert.equal(sheetBlocks({ name: "x", matrix: [["Κωδικός", "Όνομα", "Τιμή"], ["1", "Ψυγείο", "10"], ["2", "Πλυντήριο", "20"]] }), null);
});

test("μοντέλο από τον τίτλο", () => {
  assert.equal(modelFromTitle("Midea Ψυγειοκαταψύκτης MDRB593FGE45"), "MDRB593FGE45");
  assert.equal(modelFromTitle("Midea Πλυντήριο Ρούχων MF110W70B/W-GR"), "MF110W70B/W-GR");
  assert.equal(modelFromTitle("Midea Κλιματιστικό Τοίχου SOLUNAR 24kBTU"), null);
  assert.equal(modelFromTitle("Midea Κλιματιστικό Κονσόλα Δαπέδου MFA2U 12k Btu/h"), null);
});

test("πολλά φύλλα → ένας πίνακας· κατηγορία = φύλλο· διπλό EAN = μία γραμμή· επαναλαμβανόμενη ετικέτα ενώνεται", () => {
  const r = blockLayout([
    { name: "Ψυγεία", matrix: [...fridge("Midea Ψυγείο MDRB593FGE45", "6954903820002", [["Επιπλέον", "Ροδάκια"], ["Επιπλέον", "Βάση | στήριξης"]])] },
    { name: "Λευκές", matrix: fridge("Midea Ψυγείο MDRB593FGE45 (ξανά)", "6954903820002") },
    { name: "Τιμές", matrix: [["Κωδικός", "Τιμή", "ΦΠΑ"], ["1", "10", "24"]] },
  ]);
  assert.ok(r);
  assert.deepEqual(r.matrix[0], [...BLOCK_HEADERS]);
  assert.equal(r.matrix.length, 2);
  const [name, cat, model, ean, cell] = r.matrix[1];
  assert.equal(name, "Midea Ψυγείο MDRB593FGE45");
  assert.equal(cat, "Ψυγεία");
  assert.equal(model, "MDRB593FGE45");
  assert.equal(ean, "6954903820002");
  const pairs = parseSpecCell(cell).pairs;
  assert.deepEqual(pairs.find((p) => p.label === "Επιπλέον"), { label: "Επιπλέον", value: "Ροδάκια, Βάση / στήριξης" });
  assert.ok(!pairs.some((p) => /ean/i.test(p.label)), "το EAN έχει δική του στήλη");
  assert.deepEqual([...r.converted], ["Ψυγεία", "Λευκές"]);
  assert.deepEqual(r.summary.duplicates, [{ title: "Midea Ψυγείο MDRB593FGE45", sheets: ["Ψυγεία", "Λευκές"] }]);
  assert.equal(r.summary.products, 1);
});

test("χωρίς μπλοκ → null", () => {
  assert.equal(blockLayout([{ name: "x", matrix: [["Κωδικός", "Όνομα"], ["1", "Ψυγείο"]] }]), null);
});

test("παράδειγμα πριν → μετά και φύλλο με τα περισσότερα «χωρίς κωδικό»", () => {
  const ac = (t: string) => [[t, t], ["Απόδοση", "9000"], ["Κλάση", "A++"], ["Θόρυβος", "20 dB"], []];
  const r = blockLayout([
    { name: "Split", matrix: [...ac("Midea Κλιματιστικό Xtreme 9kBTU"), ...ac("Midea Κλιματιστικό Xtreme 12kBTU")] },
    { name: "Ψυγεία", matrix: fridge("Midea Ψυγείο MDRB593FGE45", "6954903820002") },
  ])!;
  assert.deepEqual(r.summary.noCodeTop, { sheet: "Split", count: 2 });
  const ex = r.summary.example!;
  assert.equal(ex.title, "Midea Ψυγείο MDRB593FGE45"); // προτιμάται αυτό με EAN και μοντέλο
  assert.equal(ex.category, "Ψυγεία");
  assert.equal(ex.model, "MDRB593FGE45");
  assert.equal(ex.ean, "6954903820002");
  assert.deepEqual(ex.pairs.at(-1), ["EAN CODE", "6954903820002"]);
  assert.equal(ex.pairs.length, 4);
});
