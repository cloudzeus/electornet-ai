import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSpecCell } from "./spec-cell";

test("ερωτηματικό με ετικέτες", () => {
  const r = parseSpecCell("Χρώμα: Λευκό; Ενεργειακή κλάση: A; Χωρητικότητα: 9 kg");
  assert.deepEqual(r.pairs.map((p) => p.value), ["Λευκό", "A", "9 kg"]);
});
test("η πρώτη εμφάνιση των ':' και τιμή με άνω-κάτω τελεία", () => {
  assert.deepEqual(parseSpecCell("Ανάλυση: 3840x2160 (16:9)").pairs[0], { label: "Ανάλυση", value: "3840x2160 (16:9)" });
});
test("τιμή «A; B» χωρίς ετικέτα μένει ενωμένη", () => {
  assert.equal(parseSpecCell("Χρώμα: Μαύρο; Λευκό").pairs[0].value, "Μαύρο; Λευκό");
});
test("HTML λίστα", () => {
  assert.equal(parseSpecCell("<ul><li>Βάρος: 2 kg</li><li>Χρώμα: Μαύρο</li></ul>").pairs.length, 2);
});
test("HTML πίνακας", () => {
  assert.deepEqual(parseSpecCell("<table><tr><td>Ισχύς</td><td>2000 W</td></tr></table>").pairs[0], { label: "Ισχύς", value: "2000 W" });
});
test("= και |", () => assert.equal(parseSpecCell("Ισχύς=2000W|Τάση=230V").pairs.length, 2));
test("απλή πρόταση", () => assert.deepEqual(parseSpecCell("Πολύ καλό προϊόν για το σπίτι."), { pairs: [], skipped: 1, text: [] }));
test("διπλή ετικέτα κρατά την πρώτη (χωρίς τόνους/πεζά)", () => {
  const p = parseSpecCell("Χρώμα: Λευκό\nΧΡΩΜΑ: Μαύρο").pairs;
  assert.equal(p.length, 1);
  assert.equal(p[0].value, "Λευκό");
  assert.equal(parseSpecCell("Χρώμα: Λευκό\nΧΡΩΜΑ: Μαύρο").skipped, 1);
});
test("Globalsat: ' : ' και ' | ', N/A αφαιρείται", () => {
  const r = parseSpecCell(" Brand : Samsung | Warranty : 2 years | Weight : N/A | Colour : Black ");
  assert.deepEqual(r.pairs, [{ label: "Brand", value: "Samsung" }, { label: "Warranty", value: "2 years" }, { label: "Colour", value: "Black" }]);
  assert.equal(r.skipped, 1);
});
test("Braintrust: κεφαλαία tags, ετικέτα μέσα σε STRONG", () => {
  const r = parseSpecCell("<UL><LI><STRONG>Χρώμα:</STRONG> Μαύρο</LI><LI><STRONG>Weight / Βάρος:</STRONG> 1,2 kg</LI></UL>");
  assert.deepEqual(r.pairs, [{ label: "Χρώμα", value: "Μαύρο" }, { label: "Weight / Βάρος", value: "1,2 kg" }]);
});
test("entities", () => {
  assert.deepEqual(parseSpecCell("<p>Υλικό: Inox&nbsp;&amp;&nbsp;&quot;ABS&quot; &#8364;</p>").pairs[0], { label: "Υλικό", value: 'Inox & "ABS" €' });
});
test("| μέσα σε td/li δεν σπάει την τιμή", () => {
  assert.deepEqual(parseSpecCell("<table><tr><th>A:</th><td>b|c</td></tr></table>").pairs, [{ label: "A", value: "b|c" }]);
  assert.deepEqual(parseSpecCell("<li><b>Μοντέλο:</b> A|B; C</li>").pairs, [{ label: "Μοντέλο", value: "A|B; C" }]);
});
test("| σε <p> ή χωρίς δομή σπάει", () => {
  assert.equal(parseSpecCell("<p>Χ: 1 | Ψ: 2</p>").pairs.length, 2);
});
test("«;» χωρίς γράμμα στην ετικέτα δεν σπάει", () => {
  assert.deepEqual(parseSpecCell("Ανάλυση: 3840x2160; 16:9").pairs, [{ label: "Ανάλυση", value: "3840x2160; 16:9" }]);
});
test("κενές τιμές: –, n.a., n/a.", () => assert.deepEqual(parseSpecCell("A: –|B: n.a.|C: n/a."), { pairs: [], skipped: 3, text: [] }));
test("entities σε απλό κείμενο", () => assert.equal(parseSpecCell("Υλικό: A &amp; B").pairs[0].value, "A & B"));
test("όριο 7/8 λέξεων στην ετικέτα", () => {
  assert.equal(parseSpecCell("α β γ δ ε ζ η: 1").pairs.length, 1);
  assert.equal(parseSpecCell("α β γ δ ε ζ η θ: 1").pairs.length, 0);
});
test("tab, URL και ώρα", () => {
  assert.deepEqual(parseSpecCell("Ισχύς\t2000 W").pairs[0], { label: "Ισχύς", value: "2000 W" });
  assert.equal(parseSpecCell("Site: https://x.gr/a").pairs[0].value, "https://x.gr/a");
  assert.deepEqual(parseSpecCell("Ώρα: 10:30").pairs[0], { label: "Ώρα", value: "10:30" });
});
test("Globalsat: « Χρώμα : Λευκό| Ραδιόφωνο : N/A | Βάρος : 670 gr» → 2 ζεύγη", () => {
  const r = parseSpecCell(" Χρώμα : Λευκό| Ραδιόφωνο : N/A | Βάρος : 670 gr");
  assert.deepEqual(r.pairs, [{ label: "Χρώμα", value: "Λευκό" }, { label: "Βάρος", value: "670 gr" }]);
  assert.equal(r.skipped, 1);
});
test("<LI> χωρίς STRONG → text (και χωρίς </LI>)", () => {
  const r = parseSpecCell("<UL><LI><STRONG>Χρώμα:</STRONG> Μαύρο</LI><LI>Ιδανικό για gaming</LI><LI>Αθόρυβη λειτουργία</UL>");
  assert.deepEqual(r.pairs, [{ label: "Χρώμα", value: "Μαύρο" }]);
  assert.deepEqual(r.text, ["Ιδανικό για gaming", "Αθόρυβη λειτουργία"]);
  assert.equal(r.skipped, 0);
});
test("<LI> με κενή τιμή μένει skipped, όχι text", () => assert.deepEqual(parseSpecCell("<li>Χρώμα: N/A</li>"), { pairs: [], skipped: 1, text: [] }));

test("«ετικέτα<TAB>τιμή» (δομημένη πηγή): μεγάλη ετικέτα δεν απορρίπτεται", () => {
  const r = parseSpecCell("Διαστάσεις Εσωτερικής Μονάδας (Π x Β x Υ) mm\t1055×231×330\nΚαθαρές Διαστάσεις Εσωτ. Μ\t10x20\nΧρώμα: Λευκό");
  assert.deepEqual(r.pairs.map((p) => p.label), ["Διαστάσεις Εσωτερικής Μονάδας (Π x Β x Υ) mm", "Καθαρές Διαστάσεις Εσωτ. Μ", "Χρώμα"]);
  assert.equal(r.pairs[0].value, "1055×231×330");
});
