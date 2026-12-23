import test from "node:test";
import assert from "node:assert/strict";
import { resolveKey, rowKeyOf } from "./keys-core";

const COLS = { code: 0, barcode: 1, mtrl: 2 };

test("rowKeyOf: ο κωδικός μας προηγείται", () => {
  assert.deepEqual(rowKeyOf(["TCL-55C6K", "5901234123457", "159091"], COLS), { sku: "TCL-55C6K" });
});

test("rowKeyOf: χωρίς κωδικό πέφτει στο barcode, μετά στο MTRL", () => {
  const b = rowKeyOf(["", "5901234123457", ""], COLS);
  assert.equal(b.sku.startsWith("b:"), true, b.sku);
  assert.equal(b.lookup?.kind, "barcode");
  // ίδιο EAN γραμμένο με μηδενικά μπροστά → ίδιο κλειδί
  assert.equal(rowKeyOf(["", "05901234123457", ""], COLS).sku, b.sku);

  const m = rowKeyOf(["", "", "159091"], COLS);
  assert.deepEqual(m, { sku: "m:159091", lookup: { kind: "mtrl", value: "159091" } });
});

test("rowKeyOf: τίποτα χρήσιμο → κενό κλειδί (η γραμμή σημειώνεται ως πρόβλημα)", () => {
  assert.deepEqual(rowKeyOf(["", "", "0"], COLS), { sku: "" }, "MTRL 0 δεν είναι κλειδί");
  assert.deepEqual(rowKeyOf([], { code: -1, barcode: -1, mtrl: -1 }), { sku: "" });
  // Προμηθευτής με δικό του κωδικό στη στήλη barcode: κρατιέται ως κλειδί, όπως και στον υπάρχοντα matcher
  assert.deepEqual(rowKeyOf(["", "ESK-9931", ""], COLS), { sku: "b:ESK-9931", lookup: { kind: "barcode", value: "ESK-9931" } });
});

test("resolveKey: δύο αρχεία με διαφορετικό κλειδί δίνουν μία γραμμή", () => {
  const fromPrices = rowKeyOf(["TCL-55C6K", "", ""], COLS);
  const fromPhotos = rowKeyOf(["", "5901234123457", ""], COLS);
  const found = new Map([[fromPhotos.sku, "TCL-55C6K"]]);
  assert.equal(resolveKey(fromPhotos, found), resolveKey(fromPrices, found));
  // άγνωστο στον καθρέφτη (νέο είδος): μένει το προσωρινό κλειδί, σταθερό
  assert.equal(resolveKey(fromPhotos, new Map()), fromPhotos.sku);
});
