import test from "node:test";
import assert from "node:assert/strict";
import { guessFromValues, guessStatus } from "./columns";

// Συνθετικά δείγματα στη μορφή των αρχείων του πελάτη (όχι πραγματικές τιμές)
test("στήλη «PartNumber» με EAN → barcode", () => {
  const r = guessFromValues(["4006381333931", "5901234123457", "0012345678905", "ABC-1", "4006381333931"]);
  assert.deepEqual(r, { guess: "barcode", share: 0.8 });
});
test("«Attributes» → spec-cell", () => {
  assert.equal(guessFromValues([" Χρώμα : Λευκό| Βάρος : 670 gr", " Ισχύς : 20 W | Τύπος : Ηχείο", ""]).guess, "spec-cell");
});
test("«10.6 x 9.4 x 15.8» → dims", () => assert.equal(guessFromValues(["10.6 x 9.4 x 15.8", "20 x 30 x 5"]).guess, "dims"));
test("«Obsolete/Active» → status (κενά δεν μετρούν)", () => {
  assert.deepEqual(guessFromValues(["Obsolete", "Active", "", "Obsolete"]), { guess: "status", share: 1 });
  assert.equal(guessStatus("Καταργημένο"), "obsolete");
  assert.equal(guessStatus("Ενεργό"), "active");
  assert.equal(guessStatus("Διαθέσιμο"), null);
});
test("0/1 → flag01, εικόνες → url-image, ποσά → price, αριθμοί → number, αλλιώς text", () => {
  assert.equal(guessFromValues(["0", "1", "1"]).guess, "flag01");
  assert.equal(guessFromValues(["https://x.gr/a.jpg", "https://x.gr/b.PNG?v=2"]).guess, "url-image");
  // σελίδες προϊόντων αντί για φωτογραφίες, και ανάμικτα· τα βίντεο δεν είναι σελίδες
  assert.equal(guessFromValues(["https://shop.example.test/proion/wm-800a", "https://shop.example.test/p/1234?ref=xls"]).guess, "url-page");
  assert.equal(guessFromValues(["https://shop.example.test/proion/wm-800a", "https://x.gr/a.jpg"]).guess, "url-page");
  assert.equal(guessFromValues(["https://youtu.be/abc", "https://vimeo.com/123"]).guess, "text");
  assert.equal(guessFromValues(["111,22", "80,00", "12,5"]).guess, "price");
  assert.equal(guessFromValues(["3", "12", "7.5"]).guess, "number");
  assert.deepEqual(guessFromValues(["GS-100", "Κάτι"]), { guess: "text", share: 1 });
  assert.deepEqual(guessFromValues(["", " "]), { guess: "text", share: 0 });
});

import { statusValues } from "./columns";
test("statusValues: διαφορετικές τιμές με πλήθος, πρόταση από τη λέξη, αποθηκευμένη επιλογή υπερισχύει, άγνωστη → null", () => {
  const v = statusValues([{ value: "Active", count: 981 }, { value: "Obsolete", count: 1409 }, { value: "Phase out", count: 12 }], { Active: "obsolete" });
  assert.deepEqual(v, [
    { value: "Obsolete", count: 1409, choice: "obsolete", known: true },
    { value: "Active", count: 981, choice: "obsolete", known: true },
    { value: "Phase out", count: 12, choice: null, known: false },
  ]);
});
