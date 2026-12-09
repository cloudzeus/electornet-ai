import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanHref } from "./href";

test("cleanHref: «/» μπροστά σε ολόκληρη διεύθυνση δεν γίνεται διαδρομή (έβγαζε 404)", () => {
  assert.equal(cleanHref("/https://www.euronics.gr/proion/aeg-af6"), "/proion/aeg-af6");
  assert.equal(cleanHref("/https://www.promithefs.gr/x"), "https://www.promithefs.gr/x");
  assert.equal(cleanHref("/www.euronics.gr/prosfores"), "/prosfores");
});

test("cleanHref: δική μας διεύθυνση γίνεται εσωτερικός σύνδεσμος", () => {
  assert.equal(cleanHref("https://euronics.gr/prosfores"), "/prosfores");
  assert.equal(cleanHref("https://www.euronics.gr/"), "/");
  assert.equal(cleanHref("https://www.euronics.gr"), "/");
  assert.equal(cleanHref("http://euronics.gr/k/psygeia"), "/k/psygeia");
});

test("cleanHref: ό,τι είναι ήδη σωστό μένει ως έχει", () => {
  for (const h of ["", "/", "/k/psygeia", "/proion/x", "https://www.euronics.com/", "mailto:info@euronics.gr"]) assert.equal(cleanHref(h), h);
  assert.equal(cleanHref("  /prosfores  "), "/prosfores");
});
