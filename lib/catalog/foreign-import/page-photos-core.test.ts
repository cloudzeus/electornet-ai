import { test } from "node:test";
import assert from "node:assert/strict";
import { pagesOf, pageHints, pageIds, pageIsAbout, dropShared, withPagePhotos, withoutLabels, readPages, type PageAsk, type PageHit } from "./page-photos-core";
import type { ForeignRow } from "./core";

const row = (rowNo: number, image: string[], fields: ForeignRow["fields"] = {}): ForeignRow => ({ rowNo, fields, specs: {}, media: { image, banner: [], video: [] }, brandId: null, categoryId: null, unitId: null, markId: null, cost: null, rrp: null });
const PAGE = "https://shop.example.test/proion/wm-800a", JPG = "https://cdn.example.test/img/wm-800a-1.jpg";
const ask = (...rows: [number, string[]][]): PageAsk => ({ hints: [], rows: rows.map(([rowNo, ids]) => ({ rowNo, ids })) });

test("σελίδα προϊόντος → οι φωτογραφίες της στην ίδια θέση, χωρίς διπλές· οι φωτογραφίες του αρχείου μένουν", () => {
  const r = withPagePhotos(row(2, [JPG, PAGE]), new Map<string, PageHit>([[PAGE, { images: [JPG, "https://cdn.example.test/img/wm-800a-2.jpg"] }]]));
  assert.deepEqual(r.media.image, [JPG, "https://cdn.example.test/img/wm-800a-2.jpg"]);
  assert.equal(r.warnings, undefined);
});

test("η σελίδα δεν αναφέρει το μοντέλο / barcode της γραμμής → καμία φωτογραφία από εκεί (ποτέ φωτογραφία άλλου προϊόντος)", () => {
  const hits = new Map<string, PageHit>([[PAGE, { images: [JPG], notFor: [3] }]]);
  assert.deepEqual(withPagePhotos(row(2, [PAGE]), hits).media.image, [JPG]);
  const wrong = withPagePhotos(row(3, [PAGE]), hits);
  assert.deepEqual(wrong.media.image, []);
  assert.match(wrong.warnings![0], /δεν αναφέρει το μοντέλο ή το barcode της γραμμής.*φωτογραφία άλλου προϊόντος/);
});

test("pageIsAbout: μοντέλο με άλλη γραφή, barcode στα δεδομένα της σελίδας, μοντέλο στη διεύθυνση· χωρίς αναγνωριστικά δεν ελέγχεται", () => {
  const ids = pageIds(row(2, [], { factoryCode: "WM-800A", code: "17", barcode: "5201234500017" }));
  assert.deepEqual(ids, ["wm800a", "5201234500017"]); // ο κωδικός «17» είναι πολύ κοντός για τεκμήριο
  assert.equal(pageIsAbout("<h1>Πλυντήριο WM 800 A</h1>", "https://x.example.test/p/1", ids), true);
  assert.equal(pageIsAbout('<script type="application/ld+json">{"gtin13":"5201234500017"}</script>', "https://x.example.test/p/1", ids), true);
  assert.equal(pageIsAbout("<h1>Πλυντήριο</h1>", "https://x.example.test/proion/wm-800a", ids), true);
  assert.equal(pageIsAbout("<h1>Ηλιακός θερμοσίφωνας SOL-TECH 160</h1>", "https://x.example.test/p/9", ids), false);
  assert.equal(pageIsAbout("<h1>οτιδήποτε</h1>", "https://x.example.test/p/9", []), true);
});

test("διεύθυνση χωρίς κατάληξη που είναι φωτογραφία μένει όπως είναι· γραμμή χωρίς σελίδες επιστρέφει η ίδια", () => {
  const cdn = "https://cdn.example.test/getimage?id=5";
  assert.deepEqual(withPagePhotos(row(2, [cdn]), new Map<string, PageHit>([[cdn, { keep: true }]])).media.image, [cdn]);
  const plain = row(3, [JPG]);
  assert.equal(withPagePhotos(plain, new Map()), plain);
});

test("σελίδα που δεν διαβάζεται ή δεν πρόλαβε: φεύγει από τις φωτογραφίες και το λέει η γραμμή", () => {
  const refused = withPagePhotos(row(2, [PAGE]), new Map<string, PageHit>([[PAGE, { reason: "το robots.txt δεν το επιτρέπει" }]]));
  assert.deepEqual(refused.media.image, []);
  assert.match(refused.warnings![0], /shop\.example\.test\/proion\/wm-800a.*robots\.txt.*δεν πήραμε φωτογραφίες/);
  const late = withPagePhotos({ ...row(2, [PAGE]), warnings: ["άλλη"] }, new Map());
  assert.equal(late.warnings!.length, 2);
  assert.match(late.warnings![1], /δεν διαβάστηκε ακόμη \(όριο χρόνου\)/);
});

test("η ενεργειακή ετικέτα δεν μπαίνει στις φωτογραφίες", () => {
  assert.deepEqual(withoutLabels([JPG, "https://cdn.example.test/p/73cf-eprel-label-2085742.webp", "https://cdn.example.test/p/Energy_Label.png?v=2"]), [JPG]);
});

test("έως 10 φωτογραφίες ανά σελίδα", () => {
  const many = Array.from({ length: 14 }, (_, i) => `https://cdn.example.test/img/${i}.jpg`);
  assert.equal(withPagePhotos(row(2, [PAGE]), new Map<string, PageHit>([[PAGE, { images: many }]])).media.image.length, 10);
});

test("dropShared: η ίδια εικόνα σε 3+ σελίδες είναι λογότυπο / γενική εικόνα και φεύγει· σελίδα που μένει άδεια το λέει", () => {
  const logo = "https://shop.example.test/img/logo-share.jpg";
  const out = dropShared(new Map<string, PageHit>([["a", { images: [logo, "https://cdn.example.test/a.jpg"] }], ["b", { images: [logo] }], ["c", { images: [logo] }], ["d", { keep: true }]]));
  assert.deepEqual(out.get("a"), { images: ["https://cdn.example.test/a.jpg"] });
  assert.match((out.get("b") as { reason: string }).reason, /κοινές με άλλες σελίδες/);
  assert.deepEqual(out.get("d"), { keep: true });
  // δύο χρώματα του ίδιου προϊόντος με κοινή φωτογραφία δεν πειράζονται
  const two = new Map<string, PageHit>([["a", { images: [logo] }], ["b", { images: [logo] }]]);
  assert.equal(dropShared(two), two);
});

test("pagesOf: κάθε σελίδα μία φορά με τις γραμμές που τη δίνουν· φωτογραφίες και βίντεο δεν είναι σελίδες", () => {
  const pages = pagesOf([row(2, [PAGE, JPG], { factoryCode: "WM-800A", code: "NE-200" }), row(3, [PAGE, "https://youtu.be/abc"], { factoryCode: "DR-900H" })]);
  assert.deepEqual([...pages], [[PAGE, { hints: ["wm800a"], rows: [{ rowNo: 2, ids: ["wm800a", "ne200"] }, { rowNo: 3, ids: ["dr900h"] }] }]]);
  // κοντό μοντέλο: κανένα κομμάτι για τη σειρά των φωτογραφιών (το «20» θα έπιανε μικρογραφίες άλλων προϊόντων)
  assert.deepEqual(pageHints(row(4, [], { factoryCode: "X-20" })), []);
});

test("readPages: σταματά στο όριο χρόνου, σφάλμα ανάγνωσης γίνεται λόγος, σελίδα σε 3+ γραμμές δεν διαβάζεται καθόλου", async () => {
  let t = 0, calls = 0;
  const pages = new Map<string, PageAsk>([["https://a.example.test/all", ask([2, []], [3, []], [4, []])], ["https://a.example.test/1", ask([2, []])], ["https://a.example.test/2", ask([3, []])], ["https://a.example.test/3", ask([4, []])]]);
  const read = async (u: string): Promise<PageHit> => { calls++; t += 10; if (u.endsWith("/2")) throw new Error("timeout"); return { images: [`${u}.jpg`] }; };
  const got = await readPages(pages, read, { budgetMs: 15, parallel: 1, now: () => t });
  assert.deepEqual([...got.keys()], ["https://a.example.test/all", "https://a.example.test/1", "https://a.example.test/2"]);
  assert.match((got.get("https://a.example.test/all") as { reason: string }).reason, /σε 3 γραμμές/);
  assert.deepEqual(got.get("https://a.example.test/2"), { reason: "timeout" });
  assert.equal(calls, 2);
});
