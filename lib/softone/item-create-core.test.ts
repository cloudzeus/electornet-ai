import { test } from "node:test";
import assert from "node:assert/strict";
import { afterTimeout, isTimeoutError, tryLock, unlock, ambiguousMessage, type LockMap } from "./item-create-core";

test("afterTimeout: καμία → absent· μία → created· πολλές ή κακό MTRL → ambiguous", () => {
  assert.deepEqual(afterTimeout([]), { state: "absent" });
  assert.deepEqual(afterTimeout([{ MTRL: "159600" }]), { state: "created", mtrl: 159600 });
  assert.deepEqual(afterTimeout([{ MTRL: "1" }, { MTRL: "2" }]), { state: "ambiguous", count: 2 });
  assert.deepEqual(afterTimeout([{ MTRL: "abc" }]), { state: "ambiguous", count: 1 });
  assert.deepEqual(afterTimeout([{ MTRL: "0" }]), { state: "ambiguous", count: 1 });
});
test("isTimeoutError: AbortError, TimeoutError, μήνυμα aborted/timeout· όχι άλλα", () => {
  assert.equal(isTimeoutError(new DOMException("x", "AbortError")), true);
  assert.equal(isTimeoutError(new DOMException("x", "TimeoutError")), true);
  assert.equal(isTimeoutError(new Error("The operation was aborted due to timeout")), true);
  assert.equal(isTimeoutError(new Error("ECONNREFUSED")), false);
  assert.equal(isTimeoutError(null), false);
});
test("tryLock: δεύτερο κλείδωμα αποτυγχάνει ως τη λήξη· ο κωδικός κανονικοποιείται· unlock μόνο με σωστό token", () => {
  const m: LockMap = new Map();
  const t1 = tryLock(m, " AB1 ", 0, 1000);
  assert.ok(t1);
  assert.equal(tryLock(m, "ab1", 500, 1000), null);
  const t2 = tryLock(m, "ab1", 1001, 1000); // έληξε: το παίρνει άλλος
  assert.ok(t2 && t2 !== t1);
  unlock(m, "AB1", t1!); // ο παλιός ιδιοκτήτης δεν αφαιρεί το νέο
  assert.equal(tryLock(m, "ab1", 1002, 1000), null);
  unlock(m, "AB1", t2!);
  assert.ok(tryLock(m, "ab1", 1003, 1000));
});
test("ambiguousMessage: ένα είδος με κακό MTRL → ειδικό μήνυμα", () => {
  assert.match(ambiguousMessage(1), /μη έγκυρο MTRL/);
  assert.match(ambiguousMessage(2), /Βρέθηκαν 2 είδη/);
});
