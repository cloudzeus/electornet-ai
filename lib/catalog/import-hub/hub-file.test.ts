import { test } from "node:test";
import assert from "node:assert/strict";
import { hubFromParams } from "./hub-file";

test("hubFromParams: job + intent fill + enrich· άκυρο ή χωρίς job → null", () => {
  assert.deepEqual(hubFromParams({ job: "cmo8fdb7b000ksyd45780iwtr", intent: "fill", enrich: '{"icecat":false,"eprel":true}' }), { job: "cmo8fdb7b000ksyd45780iwtr", noCreate: true, enrich: '{"icecat":false,"eprel":true}' });
  assert.deepEqual(hubFromParams({ job: "cmo8fdb7b000ksyd45780iwtr", intent: "upsert" }), { job: "cmo8fdb7b000ksyd45780iwtr", noCreate: false });
  assert.equal(hubFromParams({}), null);
  assert.equal(hubFromParams({ job: "../x" }), null);
});
