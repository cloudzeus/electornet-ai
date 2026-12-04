import test from "node:test";
import assert from "node:assert/strict";
import { planRowPreview, NEW_HIDDEN_NOTE, ENTERS_ESHOP } from "./supplier-import-preview";
import type { PlanRow } from "./supplier-import";
import { WEB_FLAG_OFF } from "@/lib/softone/web-price-core";

// Ψεύτικα δεδομένα: όνομα, βάρος, web κατηγορία = πεδία· «Χωρητικότητα» = χαρακτηριστικό της ομάδας
const FIELD_LABELS = new Set(["Όνομα", "Βάρος (kg)", "Web κατηγορία", "Περιγραφή για Web"]);
const base: PlanRow = { key: "Πλυντήρια#4", sheet: "Πλυντήρια", rowNo: 4, groupS1Id: 12, group: "Πλυντήρια ρούχων", action: "fill", title: "Δοκιμαστικό πλυντήριο 9kg", changes: [], errors: [], warnings: [] };

test("planRowPreview: υπάρχον είδος — ομάδες, κατάσταση, σύνδεσμος, «Θα μπει στο eshop»", () => {
  const r: PlanRow = {
    ...base, mtrl: 900001, code: "TST-9", productId: "p1", matchedBy: "ean", entersEshop: true,
    eshopFill: [{ level: "fields", label: "Πεδία eshop" }, { level: "webPrice", label: "Τιμή web", pending: true, note: "αναμένει δοκιμή" }],
    changes: [
      { label: "Περιγραφή για Web", from: "—", to: "Πλυντήριο 9 kg" },
      { label: "Βάρος (kg)", from: "60", to: "64" },
      { label: "Χωρητικότητα", from: "—", to: "9 kg", source: "icecat" },
      { label: "Πίνακας χαρακτηριστικών eshop", from: "—", to: "συμπλήρωση" },
      { label: "Φωτογραφίες (Icecat)", from: "—", to: "6", source: "icecat" },
      { label: "Εξαίρεση Web", from: "Ναι", to: "Όχι" },
    ],
    notes: ["Icecat: 1 χαρακτηριστικό, 6 φωτογραφίες"], warnings: ["Προσοχή Χ"],
  };
  const p = planRowPreview(r, FIELD_LABELS, true);
  assert.equal(p.key, "Πλυντήρια#4"); assert.equal(p.rowNo, 4); assert.equal(p.status, "fill");
  assert.deepEqual(p.ref, { label: "MTRL 900001", href: "/admin/catalog/p1" });
  assert.equal(p.matchedBy, "EAN");
  assert.equal(p.highlight, ENTERS_ESHOP);
  assert.deepEqual(p.category, { label: "Πλυντήρια ρούχων", source: "φύλλο του αρχείου" });
  assert.deepEqual(p.groups.map((g) => g.title), ["Πεδία eshop", "Τιμή web", "Χαρακτηριστικά", "Εξαίρεση Web", "Μόνο στο eshop"]);
  const [fields, price, specs, flag, shop] = p.groups;
  assert.equal(fields.state, "fill");
  assert.deepEqual(fields.diffs.map((d) => [d.label, d.before, d.after, d.reason]), [["Περιγραφή για Web", "", "Πλυντήριο 9 kg", "blank"], ["Βάρος (kg)", "60", "64", "changed"]]);
  assert.deepEqual(fields.diffs[0].targets, ["SoftOne", "eshop"]);
  // ετικέτα «Τιμή web» σε αναμονή χωρίς αλλαγή: η ομάδα φαίνεται κενή με την εξήγηση
  assert.equal(price.state, "pending"); assert.equal(price.stateNote, "αναμένει δοκιμή"); assert.equal(price.diffs.length, 0);
  assert.deepEqual(specs.diffs.map((d) => [d.label, d.source]), [["Χωρητικότητα", "Icecat"],["Πίνακας χαρακτηριστικών eshop", undefined]]);
  assert.deepEqual(flag.diffs[0].targets, ["SoftOne"]);
  assert.deepEqual(shop.diffs.map((d) => [d.label, d.targets, d.source]), [["Φωτογραφίες (Icecat)", ["eshop"], "Icecat"]]);
  assert.deepEqual(p.notes, ["Icecat: 1 χαρακτηριστικό, 6 φωτογραφίες"]);
  assert.deepEqual(p.warnings, ["Προσοχή Χ"]);
});

test("planRowPreview: νέο είδος — reason «new», σημείωση «κρυφό», χωρίς SoftOne = μόνο eshop", () => {
  const r: PlanRow = { ...base, action: "create", code: "TST-NEW", changes: [{ label: "Όνομα", from: "—", to: "Νέο" }, { label: "Χωρητικότητα", from: "—", to: "8 kg" }] };
  const p = planRowPreview(r, FIELD_LABELS, false);
  assert.equal(p.status, "create"); assert.equal(p.ref, undefined); assert.equal(p.highlight, undefined);
  assert.equal(p.subtitle, "Κωδικός TST-NEW");
  assert.deepEqual(p.groups.flatMap((g) => g.diffs.map((d) => [d.reason, d.targets])), [["new", ["eshop"]], ["new", ["eshop"]]]);
  assert.ok(p.notes.includes(NEW_HIDDEN_NOTE));
});

test("planRowPreview: σφάλμα → problem με τα errors", () => {
  const p = planRowPreview({ ...base, action: "error", errors: ["Λείπει το όνομα."] }, FIELD_LABELS, true);
  assert.equal(p.status, "problem"); assert.deepEqual(p.errors, ["Λείπει το όνομα."]); assert.deepEqual(p.groups, []);
});

test("planRowPreview: χωρίς ομάδα → χωρίς κατηγορία· κλειστή εγγραφή Εξαίρεσης Web → σε αναμονή", () => {
  const p = planRowPreview({ ...base, group: "", mtrl: 900004, action: "update", changes: [{ label: "Εξαίρεση Web", from: "Όχι", to: "Ναι" }] }, FIELD_LABELS, true, false);
  assert.equal(p.category, undefined);
  assert.deepEqual([p.groups[0].title, p.groups[0].state, p.groups[0].stateNote], ["Εξαίρεση Web", "pending", WEB_FLAG_OFF]);
  assert.equal(planRowPreview({ ...base, changes: [{ label: "Εξαίρεση Web", from: "Όχι", to: "Ναι" }] }, FIELD_LABELS, true).groups[0].state, undefined);
});

import { NEW_INACTIVE_NOTE } from "./supplier-import-preview";
test("planRowPreview: νέο με κλειστή εγγραφή Εξαίρεσης Web → «ανενεργό», όχι «Εξαίρεση Web»", () => {
  const p = planRowPreview({ ...base, action: "create", code: "TST-NEW", changes: [] }, FIELD_LABELS, true, false);
  assert.ok(p.notes.includes(NEW_INACTIVE_NOTE) && !p.notes.includes(NEW_HIDDEN_NOTE));
  assert.match(NEW_INACTIVE_NOTE, /ανενεργό/);
});
