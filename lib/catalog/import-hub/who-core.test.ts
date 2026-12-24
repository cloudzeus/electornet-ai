import { test } from "node:test";
import assert from "node:assert/strict";
import { pickSupplier, overwriteNotes } from "./who-core";

test("pickSupplier: κερδίζει η καθαρή πλειοψηφία, όχι η μοιρασιά", () => {
  // Τα 5 κινητά «TCL» του αρχείου δείχνουν όλα στη GLOBALSAT (1782).
  assert.deepEqual(pickSupplier([{ trdr: 1782, rows: 5 }], 5), { trdr: 1782, rows: 5, share: 1 });
  assert.deepEqual(pickSupplier([{ trdr: 1782, rows: 7 }, { trdr: 2360, rows: 3 }], 10)?.trdr, 1782);
  assert.equal(pickSupplier([{ trdr: 1, rows: 5 }, { trdr: 2, rows: 5 }], 10), null, "50/50: δεν μαντεύουμε");
  assert.equal(pickSupplier([{ trdr: 1, rows: 1 }], 1), null, "ένα προϊόν δεν είναι απόδειξη");
  assert.equal(pickSupplier([], 0), null);
});

test("overwriteNotes: τι πατάει, τι γεμίζει, τι μένει ως έχει", () => {
  const sources = {
    "ΤΙΜΗ ΛΙΑΝΙΚΗΣ": { file: "TCL-nea-v4.xlsx", at: "2026-12-23T10:57:00Z" },
    "Μνήμη Ram": { file: "TCL-nea-v4.xlsx", at: "2026-12-23T10:57:00Z" },
    Χρώμα: { file: "TCL smartphones Μόνο τιμές.xlsx", at: "2026-12-23T14:08:00Z" },
  };
  const r = overwriteNotes(["ΤΙΜΗ ΛΙΑΝΙΚΗΣ", "Χρώμα", "Εγγύηση"], sources, "TCL smartphones Μόνο τιμές.xlsx");
  assert.deepEqual(r.over.map((o) => o.header), ["ΤΙΜΗ ΛΙΑΝΙΚΗΣ"], "μόνο ό,τι έδωσε ΑΛΛΟ αρχείο");
  assert.deepEqual(r.fresh, ["Εγγύηση"], "στήλη που δεν είχε δώσει κανείς");
  assert.deepEqual(r.kept, ["Μνήμη Ram"], "δεν τη δίνει αυτό το αρχείο — μένει");
});

test("overwriteNotes: πρώτο αρχείο του προμηθευτή — όλα καινούργια", () => {
  const r = overwriteNotes(["Κωδικός", "Τιμή"], null, "a.xlsx");
  assert.deepEqual(r, { over: [], fresh: ["Κωδικός", "Τιμή"], kept: [] });
});
