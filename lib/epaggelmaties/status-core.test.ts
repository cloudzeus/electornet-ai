import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { b2bBadge, b2bBlocksSignIn } from "./status-core";

test("εκκρεμής χωρίς κωδικό δεν μπαίνει", () => {
  assert.equal(b2bBlocksSignIn({ b2bStatus: "pending", passwordHash: null }), true);
});

test("εκκρεμής με κωδικό (ήταν ήδη πελάτης) μπαίνει κανονικά", () => {
  assert.equal(b2bBlocksSignIn({ b2bStatus: "pending", passwordHash: "$2a$..." }), false);
});

test("εγκεκριμένος και απλός πελάτης μπαίνουν", () => {
  assert.equal(b2bBlocksSignIn({ b2bStatus: "approved", passwordHash: null }), false);
  assert.equal(b2bBlocksSignIn({ b2bStatus: null, passwordHash: null }), false);
});

test("badge ανά κατάσταση", () => {
  assert.deepEqual(b2bBadge("approved"), { label: "B2B", tone: "b2b" });
  assert.deepEqual(b2bBadge("pending"), { label: "B2B · εκκρεμεί", tone: "pending" });
  assert.equal(b2bBadge(null), null);
});

test("απορριφθείσα αίτηση δεν μπλοκάρει τη σύνδεση", () => {
  assert.equal(b2bBlocksSignIn({ b2bStatus: "rejected", passwordHash: null }), false);
  assert.equal(b2bBlocksSignIn({ b2bStatus: "rejected", passwordHash: "$2a$..." }), false);
});

/**
 * Φρουρός: κάθε σημείο εισόδου πελάτη περνά από τον ΙΔΙΟ έλεγχο. Αν προστεθεί νέος τρόπος σύνδεσης
 * και ξεχαστεί ο έλεγχος, εκκρεμής αίτηση θα μπορούσε να μπει πριν την έγκριση.
 */
test("και τα τρία σημεία εισόδου καλούν τον έλεγχο B2B", () => {
  const root = join(import.meta.dirname, "..", "account");
  for (const f of ["session.ts", "password-reset.ts", "social.ts"]) {
    const src = readFileSync(join(root, f), "utf8");
    assert.match(src, /b2bBlocksSignIn/, `lib/account/${f}: δεν καλεί το b2bBlocksSignIn`);
  }
});

/** Εύρημα 5: όποιος ορίζει κωδικό από το «Ξέχασα τον κωδικό» πρέπει να ενεργοποιείται κανονικά. */
test("η επαναφορά κωδικού ενεργοποιεί τον επαγγελματικό λογαριασμό", () => {
  const src = readFileSync(join(import.meta.dirname, "..", "account", "password-reset.ts"), "utf8");
  assert.match(src, /activateB2b/, "lib/account/password-reset.ts: δεν ενεργοποιεί τον B2B μετά τον νέο κωδικό");
});

/** Εύρημα 4: η ανωνυμοποίηση καθαρίζει και το αντίγραφο της αίτησης στο ιστορικό. */
test("η ανωνυμοποίηση σβήνει τη σήμανση και τα στοιχεία της αίτησης", () => {
  const src = readFileSync(join(import.meta.dirname, "..", "..", "app", "admin", "(shell)", "customers", "actions.ts"), "utf8");
  const anon = src.slice(src.indexOf("export async function gdprAnonymise"));
  assert.match(anon, /b2bStatus: null/, "gdprAnonymise: δεν σβήνει τη σήμανση B2B");
  assert.match(anon, /customerEvent\.updateMany/, "gdprAnonymise: δεν καθαρίζει τα στοιχεία της αίτησης από το ιστορικό");
});
