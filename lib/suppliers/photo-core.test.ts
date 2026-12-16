import assert from "node:assert/strict";
import { test } from "node:test";
import { arrange, folderOf, isJunk, isPhoto, matchPhoto, photoFinder, type PhotoRef, type Shot } from "./photo-core";

// Μοντέλα και barcode είναι φτιαχτά (σωστά ψηφία ελέγχου, κανένα πραγματικό προϊόν).
const ean = (n: number) => { const b = String(520123456000 + n), s = [...b].reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0); return b + ((10 - (s % 10)) % 10); };
const ref = (id: string, model: string, n: number, code = `90.${id}`): PhotoRef => ({ id, model, barcode: ean(n), code });
const REFS = [ref("1", "RX-645/N4B", 1), ref("2", "55T7", 2), ref("3", "55T7S", 3), ref("4", "WQ70", 4), ref("5", "WQ701", 5), ref("6", "2043", 6), ref("7", "TWIN-9", 7), ref("8", "TWIN-9", 8), ref("9", "WX5-KRT", 9, "10010009")];
const F = photoFinder(REFS), id = (p: string) => { const m = matchPhoto(p, F); return m && "id" in m ? m.id : m ? `;${m.ask.join(",")}` : null; }, order = (p: string) => { const m = matchPhoto(p, F); return m && "id" in m ? m.order : null; };

test("barcode, μοντέλο ή κωδικός μας στο όνομα, με ή χωρίς παύλες", () => {
  assert.equal(id(`${ean(1)}_2.jpg`), "1"); assert.equal(order(`${ean(1)}_2.jpg`), 2);
  for (const n of ["RX-645 N4B_1.jpg", "rx645n4b (3).png", "Alpha_RX645N4B_front.webp", "RX_645_N4B-01.JPG"]) assert.equal(id(n), "1", n);
  assert.equal(order("rx645n4b (3).png"), 3); assert.equal(order("RX645N4B_front.jpg"), 0); assert.equal(order("RX645N4B.jpg"), 500);
  assert.equal(id("10010009_1.jpg"), "9");
});
test("μακρύτερο μοντέλο κερδίζει, μισό μοντέλο δεν μετρά", () => {
  assert.equal(id("55T7S_1.jpg"), "3"); assert.equal(id("55T7_1.jpg"), "2");
  assert.equal(id("55T7X_1.jpg"), null); assert.equal(id("RX645_1.jpg"), null);
});
test("νούμερο της φωτογραφικής μηχανής δεν είναι κωδικός, ό,τι είναι διφορούμενο ρωτιέται", () => {
  assert.equal(id("IMG_2043.jpg"), null);
  assert.equal(id("WQ70-1.jpg"), ";5,4"); assert.equal(id("WQ70_2.jpg"), "4"); // WQ702 δεν υπάρχει
  assert.equal(id("TWIN-9_1.jpg"), ";7,8"); assert.equal(id(`TWIN-9 ${ean(8)}.jpg`), "8");
  assert.equal(id("55T7S and WX5-KRT.jpg"), ";9,3"); // πρώτα το πιο πιθανό
});
test("φάκελος ανά προϊόν: ο πιο κοντινός, με τη σειρά από το όνομα του αρχείου", () => {
  assert.equal(id("Φωτογραφίες 2027/55T7S/DSC_0045.jpg"), "3"); assert.equal(order("Φωτογραφίες 2027/55T7S/DSC_0045.jpg"), 45);
  assert.equal(id("55T7S/RX645N4B_1.jpg"), "1"); // το όνομα υπερισχύει του φακέλου
  assert.equal(id("WQ70/WQ70-1.jpg"), "4"); // ο φάκελος λύνει το διφορούμενο
  assert.equal(id("WX5-KRT/web/1.jpg"), "9"); assert.equal(folderOf("a/b/c.jpg"), "a/b");
});
test("τι αγνοούμε σιωπηλά και τι είναι φωτογραφία", () => {
  for (const j of ["__MACOSX/a/._x.jpg", "a/.DS_Store", "a/Thumbs.db", "._x.jpg"]) assert.ok(isJunk(j), j);
  assert.ok(!isJunk("a/x.jpg")); assert.ok(isPhoto("a/X.JPEG")); assert.ok(!isPhoto("a/x.pdf"));
});

const H = "0".repeat(64), G = "f".repeat(64);
const shot = (id: string, x: Partial<Shot> = {}): Shot => ({ id, path: `${id}.jpg`, order: 1, width: 1600, height: 1600, plainEdge: 1, phash: id.charCodeAt(0).toString(16).repeat(32), ...x });
test("κύρια είναι η πρώτη με λευκό φόντο και αρκετά pixel, σχέδια στο τέλος", () => {
  const r = arrange([shot("a", { order: 1, plainEdge: 0.1 }), shot("dimensions", { order: 2 }), shot("b", { order: 3 }), shot("c", { order: 4, width: 500, height: 500 })]);
  assert.deepEqual(r.map((x) => `${x.shot.id}:${x.tag}`), ["b:main", "a:scene", "c:small", "dimensions:drawing"]);
});
test("ίδια λήψη σε δύο μεγέθη: κρατάμε τη μεγάλη", () => {
  const r = arrange([shot("mikri", { order: 1, width: 900, height: 900, phash: H }), shot("megali", { order: 2, phash: H }), shot("alli", { order: 3, phash: G })]);
  assert.deepEqual(r.map((x) => `${x.shot.id}:${x.tag}`), ["megali:main", "alli:ok", "mikri:twin"]);
  assert.equal(r[2].twinOf, "megali.jpg");
});
test("χωρίς καμία κατάλληλη, δεν ορίζεται κύρια", () => assert.ok(!arrange([shot("a", { plainEdge: 0 }), shot("b", { width: 500, height: 400 })]).some((x) => x.tag === "main")));
