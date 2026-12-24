import assert from "node:assert/strict";
import { test } from "node:test";
import { linksLine, publicUrl } from "./links-core";

test("δοκιμάζουμε μόνο δημόσιες διευθύνσεις", () => {
  assert.equal(publicUrl("https://franke-ks-data.mycontent.ch/a.jpg")?.hostname, "franke-ks-data.mycontent.ch");
  for (const bad of ["http://localhost/a.jpg", "http://127.0.0.1/a.jpg", "http://10.0.0.5/a.jpg", "http://192.168.1.4/x", "http://nas.local/a.jpg", "file:///etc/passwd", "όχι διεύθυνση", ""])
    assert.equal(publicUrl(bad), null, bad);
});

test("η αράδα για το μήνυμα λέει πόσες δοκιμάστηκαν και δίνει παραδείγματα", () => {
  assert.equal(linksLine({ tried: 20, bad: [] }), null, "όλες ανοίγουν: δεν μπαίνει αράδα");
  const l = linksLine({ tried: 20, bad: [{ url: "https://a/1.jpg", why: "404" }, { url: "https://a/2.jpg", why: "δεν απάντησε" }, { url: "https://a/3.jpg", why: "404" }] });
  assert.ok(l?.includes("δοκιμάσαμε 20 διευθύνσεις και 3 δεν ανοίγουν"));
  assert.ok(l?.includes("https://a/1.jpg (404)") && !l.includes("3.jpg"), "δύο παραδείγματα, όχι λίστα");
});
