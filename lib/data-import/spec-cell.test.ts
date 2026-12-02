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
test("απλή πρόταση", () => assert.deepEqual(parseSpecCell("Πολύ καλό προϊόν για το σπίτι."), { pairs: [], skipped: 1 }));
test("διπλή ετικέτα κρατά την πρώτη (χωρίς τόνους/πεζά)", () => {
  const p = parseSpecCell("Χρώμα: Λευκό\nΧΡΩΜΑ: Μαύρο").pairs;
  assert.equal(p.length, 1);
  assert.equal(p[0].value, "Λευκό");
});
test("Globalsat: ' : ' και ' | ', N/A αφαιρείται", () => {
  const r = parseSpecCell(" Brand : Samsung | Warranty : 2 years | Weight : N/A | Colour : Black ");
  assert.equal(r.pairs.length, 3);
  assert.equal(r.skipped, 1);
  assert.deepEqual(r.pairs[0], { label: "Brand", value: "Samsung" });
});
test("Braintrust: κεφαλαία tags, ετικέτα μέσα σε STRONG", () => {
  const r = parseSpecCell("<UL><LI><STRONG>Χρώμα:</STRONG> Μαύρο</LI><LI><STRONG>Weight / Βάρος:</STRONG> 1,2 kg</LI></UL>");
  assert.deepEqual(r.pairs, [{ label: "Χρώμα", value: "Μαύρο" }, { label: "Weight / Βάρος", value: "1,2 kg" }]);
});
test("entities", () => {
  assert.deepEqual(parseSpecCell("<p>Υλικό: Inox&nbsp;&amp;&nbsp;&quot;ABS&quot; &#8364;</p>").pairs[0], { label: "Υλικό", value: 'Inox & "ABS" €' });
});
