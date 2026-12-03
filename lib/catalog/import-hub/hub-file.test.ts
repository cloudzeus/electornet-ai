import { test } from "node:test";
import assert from "node:assert/strict";
import { hubFromParams, handOff, take } from "./hub-file";

test("hubFromParams: hub + intent fill + enrich· άκυρο ή χωρίς hub → null", () => {
  const hub = "0123456789abcdef0123456789abcdef";
  assert.deepEqual(hubFromParams({ hub, intent: "fill", enrich: '{"icecat":false,"eprel":true}' }), { token: hub, noCreate: true, enrich: '{"icecat":false,"eprel":true}' });
  assert.deepEqual(hubFromParams({ hub, intent: "upsert" }), { token: hub, noCreate: false });
  assert.equal(hubFromParams({}), null);
  assert.equal(hubFromParams({ hub: "../x" }), null);
});

test("handOff / take: μία θέση στη μνήμη, αδειάζει με το take· λάθος token ή νέο handOff → null", () => {
  const a = new File(["a"], "a.xlsx"), b = new File(["b"], "b.csv");
  const ta = handOff(a);
  assert.ok(hubFromParams({ hub: ta }), "το token περνά τον έλεγχο του hubFromParams");
  assert.equal(take("0123456789abcdef0123456789abcdef"), null);
  assert.equal(take(ta), a);
  assert.equal(take(ta), null, "δεύτερο take (π.χ. ανανέωση σελίδας) → null");
  const tb = handOff(b);
  handOff(a);
  assert.equal(take(tb), null, "το νεότερο handOff αντικαθιστά το προηγούμενο");
});
