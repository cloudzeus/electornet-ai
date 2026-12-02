import { test } from "node:test";
import assert from "node:assert/strict";
import { afterTimeout, isTimeoutError, tryLock, unlock } from "./item-create-core";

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
test("tryLock: δεύτερο κλείδωμα αποτυγχάνει ως τη λήξη ή το unlock· ο κωδικός κανονικοποιείται", () => {
  const m = new Map<string, number>();
  assert.equal(tryLock(m, " AB1 ", 0, 1000), true);
  assert.equal(tryLock(m, "ab1", 500, 1000), false);
  assert.equal(tryLock(m, "ab1", 1001, 1000), true);
  unlock(m, "AB1");
  assert.equal(tryLock(m, "ab1", 1002, 1000), true);
});
