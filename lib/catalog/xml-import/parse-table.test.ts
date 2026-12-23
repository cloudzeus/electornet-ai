import test from "node:test";
import assert from "node:assert/strict";
import { sheetsToFeed } from "./parse-table";

test("sheetsToFeed: επικεφαλίδες και γραμμές, όπως τις περιμένει το feed", () => {
  const p = sheetsToFeed([{ name: "Τηλεοράσεις", matrix: [
    ["Κωδικός", "Όνομα", "Τιμή web", "ImageURL"],
    ["TCL-55C6K", "TCL 55C6K", "599,00", "https://x/1.jpg"],
    ["TCL-65C6K", "TCL 65C6K", "899,00", ""],
  ] }]);
  assert.deepEqual(p.headers, ["Κωδικός", "Όνομα", "Τιμή web", "ImageURL"]);
  assert.equal(p.counts.products, 2);
  assert.equal(p.counts.images, 1, "η στήλη φωτογραφίας μετριέται");
  assert.deepEqual(p.matrix[0], p.headers, "matrix[0] = επικεφαλίδες, όπως στο parseFeed");
  assert.deepEqual(p.matrix[1], ["TCL-55C6K", "TCL 55C6K", "599,00", "https://x/1.jpg"]);
  assert.equal(p.matrix[2][3], "", "κενό κελί μένει κενό, όχι undefined");
});

test("sheetsToFeed: τίτλοι πάνω από τον πίνακα δεν γίνονται επικεφαλίδες", () => {
  const p = sheetsToFeed([{ name: "Φύλλο1", matrix: [
    ["ΤΙΜΟΚΑΤΑΛΟΓΟΣ ΔΕΚΕΜΒΡΙΟΥ"],
    [],
    ["Κωδικός", "Όνομα", "Τιμή"],
    ["A1", "Πλυντήριο", "399"],
  ] }]);
  assert.deepEqual(p.headers, ["Κωδικός", "Όνομα", "Τιμή"]);
  assert.equal(p.counts.products, 1);
});

test("sheetsToFeed: πολλά φύλλα = μία λίστα, ένωση στηλών", () => {
  const p = sheetsToFeed([
    { name: "Κινητά", matrix: [["Κωδικός", "Όνομα"], ["M1", "Τηλέφωνο"]] },
    { name: "Τηλεοράσεις", matrix: [["Κωδικός", "Όνομα", "Ίντσες"], ["T1", "TV", "55"]] },
    { name: "_meta", matrix: [["{\"kind\":\"template\"}"]] },
    { name: "Οδηγίες", matrix: [["Συμπληρώστε τα πεδία"], ["όπως στο παράδειγμα"]] },
  ]);
  assert.deepEqual(p.headers, ["Κωδικός", "Όνομα", "Ίντσες"]);
  assert.equal(p.counts.products, 2, "τα βοηθητικά φύλλα δεν φέρνουν προϊόντα");
  assert.deepEqual(p.matrix[1], ["M1", "Τηλέφωνο", ""]);
  assert.deepEqual(p.matrix[2], ["T1", "TV", "55"]);
});

test("sheetsToFeed: άδειο αρχείο δεν σκάει", () => {
  const p = sheetsToFeed([{ name: "Φύλλο1", matrix: [] }]);
  assert.equal(p.counts.products, 0);
  assert.deepEqual(p.headers, []);
});
