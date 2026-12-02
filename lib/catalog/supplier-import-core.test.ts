import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyRow, dupOfRows, lostEanWarning, withoutLostEan, retryDecision, afterTimeout, isTimeoutError } from "./supplier-import-core";
import type { FoundItem } from "./import-hub/resolve-core";

const item = (source: FoundItem["source"], onWeb = true): FoundItem => ({
  mtrl: 7, code: "C7", name: "N", barcode: null, factoryCode: null, brandId: null, active: source !== "inactive", onWeb,
  webExcluded: false, specGroupS1Id: null, webCat1: null, webCat2: null, source,
});

test("διπλή γραμμή → σφάλμα με τον αριθμό της πρώτης", () => {
  const d = classifyRow("new", undefined, null, 4);
  assert.equal(d.action, "error"); assert.equal(d.error, "Το ίδιο είδος υπάρχει και στη γραμμή 4");
});
test("ανενεργό δεν είναι σφάλμα: existing → update, new → fill, με σημείωση και χωρίς eshop", () => {
  const u = classifyRow("existing", "7", item("inactive", false), null);
  assert.equal(u.action, "update"); assert.equal(u.entersEshop, false); assert.match(u.note!, /Ανενεργό στο SoftOne \(MTRL 7\)/);
  const f = classifyRow("new", undefined, item("inactive", false), null);
  assert.equal(f.action, "fill"); assert.equal(f.policy, "blanks"); assert.equal(f.entersEshop, false); assert.match(f.note!, /μένει ανενεργό/);
});
test("existing με match → update, policy changed", () => {
  const d = classifyRow("existing", "7", item("mirror"), null);
  assert.deepEqual([d.action, d.policy, d.mtrl, d.entersEshop], ["update", "changed", 7, false]);
});
test("existing χωρίς match → σφάλμα", () => {
  assert.equal(classifyRow("existing", "9", null, null).error, "Δεν βρέθηκε στο SoftOne ούτε με κωδικό/EAN");
});
test("new με match → fill, policy blanks, note", () => {
  const d = classifyRow("new", undefined, item("mirror"), null);
  assert.deepEqual([d.action, d.policy, d.note], ["fill", "blanks", "Υπάρχει ήδη στο SoftOne (MTRL 7): συμπληρώνονται μόνο τα κενά"]);
});
test("new χωρίς match → create", () => {
  const d = classifyRow("new", undefined, null, null);
  assert.deepEqual([d.action, d.entersEshop], ["create", false]);
});
test("entersEshop όταν το είδος υπάρχει αλλά δεν είναι στο web", () => {
  assert.equal(classifyRow("new", undefined, item("live", false), null).entersEshop, true);
});

test("#4 ίδιος κωδικός δύο φορές: η δεύτερη γραμμή είναι διπλή με παραπομπή· είδος που υπάρχει ήδη γίνεται fill, όχι σφάλμα", () => {
  const dups = dupOfRows([
    { rowNo: 2, sheet: "A", mtrl: null, code: "ABC-1" }, { rowNo: 3, sheet: "B", mtrl: null, code: "abc-1" },
    { rowNo: 4, sheet: "A", mtrl: 7 }, { rowNo: 5, sheet: "A", mtrl: 7 }, { rowNo: 6, sheet: "A", mtrl: null, barcode: "4006381333931" }, { rowNo: 7, sheet: "A", mtrl: null, barcode: "04006381333931" },
  ]);
  assert.deepEqual(dups, [null, { rowNo: 2, sheet: "A" }, null, { rowNo: 4, sheet: "A" }, null, { rowNo: 6, sheet: "A" }]);
  assert.equal(classifyRow("new", undefined, null, dups[1]).error, "Το ίδιο είδος υπάρχει και στη γραμμή 2 του φύλλου «A»");
  assert.equal(classifyRow("new", undefined, null, { rowNo: 2 }).error, "Το ίδιο είδος υπάρχει και στη γραμμή 2");
  assert.equal(classifyRow("new", undefined, item("mirror"), dups[0]).action, "fill");
});
test("createOnly: νέο που υπάρχει ήδη (και ανενεργό) είναι σφάλμα, όχι fill", () => {
  for (const src of ["mirror", "inactive"] as const) {
    const d = classifyRow("new", undefined, item(src), null, { createOnly: true });
    assert.equal(d.action, "error"); assert.equal(d.error, "Υπάρχει ήδη στο SoftOne (MTRL 7)");
  }
  assert.equal(classifyRow("new", undefined, null, null, { createOnly: true }).action, "create");
});
test("fill σε είδος άλλης μάρκας → σφάλμα· ίδια μάρκα ή άγνωστη → fill", () => {
  const other = { ...item("mirror"), manufacturerS1Id: 5 };
  assert.match(classifyRow("new", undefined, other, null, { brandS1Id: 9 }).error!, /άλλης μάρκας/);
  assert.equal(classifyRow("new", undefined, other, null, { brandS1Id: 5 }).action, "fill");
  assert.equal(classifyRow("new", undefined, other, null, { brandS1Id: null }).action, "fill");
  assert.equal(classifyRow("existing", "7", other, null, { brandS1Id: 9 }).action, "update");
});
test("withoutLostEan: χαλασμένο EAN φεύγει από τα πεδία, σωστό μένει", () => {
  assert.deepEqual(withoutLostEan({ barcode: "5.90123E+12", name: "x" } as { barcode?: string; name: string }), { name: "x" });
  assert.deepEqual(withoutLostEan({ barcode: "5901234123457" }), { barcode: "5901234123457" });
});
test("#5 ανενεργό (ISACTIVE=0) δεν αντιμετωπίζεται ως νέο", () => {
  assert.notEqual(classifyRow("new", undefined, item("inactive", false), null).action, "create");
});

test("EAN σε επιστημονική μορφή που έχασε ψηφία → προειδοποίηση· σωστό EAN ή σκέτο κείμενο → καμία", () => {
  assert.match(lostEanWarning("5.90123E+12")!, /χάλασε από το Excel/);
  assert.equal(lostEanWarning("5901234123457"), null);
  assert.equal(lostEanWarning("5.901234123457E+12"), null);
  assert.equal(lostEanWarning("ABC"), null);
});

test("retryDecision: τίποτα → create· βρέθηκε → fill του ίδιου MTRL (ανεξάρτητα από την πηγή)", () => {
  assert.equal(retryDecision(null), "create");
  assert.deepEqual(retryDecision({ ...item("inactive", false), mtrl: 9 }), { fill: 9 });
  assert.deepEqual(retryDecision({ ...item("mirror"), mtrl: 12 }), { fill: 12 });
});
test("afterTimeout: καμία γραμμή → όχι· μία → ok· πολλές ή μη έγκυρο MTRL → όχι", () => {
  assert.deepEqual(afterTimeout([]), { ok: false });
  assert.deepEqual(afterTimeout([{ MTRL: "159600" }]), { ok: true, mtrl: 159600 });
  assert.deepEqual(afterTimeout([{ MTRL: "1" }, { MTRL: "2" }]), { ok: false });
  assert.deepEqual(afterTimeout([{ MTRL: "abc" }]), { ok: false });
  assert.deepEqual(afterTimeout([{ MTRL: "0" }]), { ok: false });
});
test("isTimeoutError: AbortError, TimeoutError, μήνυμα aborted/timeout· όχι άλλα σφάλματα", () => {
  assert.equal(isTimeoutError(new DOMException("x", "AbortError")), true);
  assert.equal(isTimeoutError(AbortSignal.timeout(1).reason ?? new DOMException("x", "TimeoutError")), true);
  assert.equal(isTimeoutError(new Error("The operation was aborted due to timeout")), true);
  assert.equal(isTimeoutError(new Error("ECONNREFUSED")), false);
  assert.equal(isTimeoutError(null), false);
});
