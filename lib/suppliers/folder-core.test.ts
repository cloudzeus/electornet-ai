import { test } from "node:test";
import assert from "node:assert/strict";
import { countReady, pileOf, pickSend, mergeDelivery, needCols, noteSources, rowState, sourceFor, topMissing, valueOf, type FolderRow, type FolderLine, type NeedCols } from "./folder-core";

const HEADERS = ["Κωδικός", "Όνομα", "Τιμή web", "Κατηγορία", "Χρώμα", "Φωτογραφία"];
const COLUMNS = { 0: { kind: "field", key: "code" }, 1: { kind: "field", key: "name" }, 2: { kind: "webPrice" }, 3: { kind: "category" }, 4: { kind: "spec", label: "Χρώμα" }, 5: { kind: "media", type: "image" } } as const;
const cols: NeedCols = needCols(COLUMNS as never, HEADERS);
const row = (x: Partial<FolderRow>): FolderRow => ({ payload: {}, images: [], ...x });

test("needCols: κάθε ανάγκη παίρνει τις στήλες της, με εφεδρεία στην έτοιμη κατηγορία", () => {
  assert.deepEqual(cols, { category: ["Κατηγορία"], price: ["Τιμή web"], specs: ["Χρώμα"] });
  // χωρίς στήλη κατηγορίας μετρά η έτοιμη «Κατηγορία (πλήρης)» του XML, όπως και στο roles() του feed
  assert.deepEqual(needCols({ 0: { kind: "cost" } }, ["Κόστος", "Κατηγορία (πλήρης)"]), { category: ["Κατηγορία (πλήρης)"], price: ["Κόστος"], specs: [] });
  // κόστος, λιανική, τιμή web και αρχική τιμή είναι όλες «τιμή»
  assert.deepEqual(needCols({ 0: { kind: "cost" }, 1: { kind: "rrp" }, 2: { kind: "initialPrice" } }, ["α", "β", "γ"]).price, ["α", "β", "γ"]);
});

test("rowState: λείπει ό,τι δεν έφερε ούτε το αρχείο ούτε ο κατάλογος", () => {
  assert.deepEqual(rowState(row({}), cols).missing, ["category", "price", "specs", "photos"]);
  const full = row({ payload: { "Τιμή web": "299", Κατηγορία: "Ψυγεία", Χρώμα: "Λευκό" }, images: ["https://a/1.jpg"] });
  assert.deepEqual(rowState(full, cols), { ready: true, sent: false, missing: [], s1: null });
  // υπάρχον είδος: ό,τι έχει ήδη ο κατάλογος δεν λείπει — μόνο η νέα τιμή αρκεί
  const onlyPrice = row({ payload: { "Τιμή web": "299" }, has: { category: true, specs: true, photos: true } });
  assert.deepEqual(rowState(onlyPrice, cols), { ready: true, sent: false, missing: [], s1: null });
  // κενό κελί δεν είναι τιμή, και η διόρθωση του χρήστη μετρά σαν τιμή
  assert.deepEqual(rowState(row({ payload: { ...full.payload!, "Τιμή web": "  " }, images: ["x"] }), cols).missing, ["price"]);
  assert.deepEqual(rowState(row({ payload: { "Τιμή web": " " }, edits: { "Τιμή web": "199" }, has: { category: true, specs: true, photos: true } }), cols).missing, []);
  assert.equal(valueOf(row({ payload: { "Τιμή web": "299" }, edits: { "Τιμή web": "199" } }), "Τιμή web"), "199");
});

test("rowState: στάλθηκε, μπλοκαρισμένο και στην ουρά δεν είναι «έτοιμο»", () => {
  const full = { payload: { "Τιμή web": "299", Κατηγορία: "Ψυγεία", Χρώμα: "Λευκό" }, images: ["x"] };
  assert.deepEqual(rowState(row({ ...full, appliedAt: new Date("2026-12-23") }), cols), { ready: false, sent: true, missing: [], s1: null });
  assert.deepEqual(rowState(row({ ...full, status: "done" }), cols), { ready: false, sent: true, missing: [], s1: null });
  // …εκτός αν η νέα παράδοση άλλαξε κάτι: τότε ξαναμπαίνει στα έτοιμα
  assert.deepEqual(rowState(row({ ...full, appliedAt: new Date("2026-12-20"), pendingApply: true }), cols), { ready: true, sent: true, missing: [], s1: null });
  for (const status of ["queued", "importing", "error", "skipped"]) assert.equal(rowState(row({ ...full, status }), cols).ready, false, status);
  assert.equal(rowState(row({ ...full, problem: "Διπλό SKU" }), cols).ready, false);
  // «review» και «waiting» περιμένουν τον χειριστή, άρα μετρούν
  assert.equal(rowState(row({ ...full, status: "review" }), cols).ready, true);
  assert.equal(rowState(row({ ...full, status: "waiting" }), cols).ready, true);
});

test("countReady + topMissing: το κουμπί μετρά, και όταν δείχνει 0 λέει τι λείπει από τα περισσότερα", () => {
  const ok = row({ payload: { "Τιμή web": "1", Κατηγορία: "κ", Χρώμα: "λ" }, images: ["x"] });
  const noPhoto = row({ payload: { "Τιμή web": "1", Κατηγορία: "κ", Χρώμα: "λ" } });
  const noPrice = row({ payload: { Κατηγορία: "κ", Χρώμα: "λ" }, images: ["x"] });
  // φωτογραφία που λείπει δεν κρατά το προϊόν πίσω· τιμή που λείπει, ναι
  assert.equal(countReady([ok, ok, noPhoto, noPrice], cols), 3);
  assert.deepEqual(topMissing([noPrice, noPrice, noPhoto], cols), { need: "price", items: 2 });
  // έτοιμες γραμμές και γραμμές που δεν περιμένουν τον χειριστή δεν μπαίνουν στη μέτρηση
  assert.equal(topMissing([ok, ok], cols), null);
  assert.equal(topMissing([{ ...noPrice, status: "done" }], cols), null);
});

test("rowState: ό,τι δεν θα δεχόταν η ουρά δεν είναι «έτοιμο»", () => {
  const full = { payload: { "Τιμή web": "1", Κατηγορία: "κ", Χρώμα: "λ" }, images: ["x"] };
  assert.equal(rowState(row({ ...full, s1Status: "problem" }), cols).ready, false);
  assert.equal(rowState(row({ ...full, s1Status: "problem" }), cols).s1, "problem");
  // νέο είδος: μπαίνει μόνο αφού εγκριθεί στα «Νέα είδη»
  assert.equal(rowState(row({ ...full, s1Status: "new" }), cols).ready, false);
  assert.equal(rowState(row({ ...full, s1Status: "new", softone: true }), cols).ready, true);
  assert.equal(rowState(row({ ...full, s1Status: "update" }), cols).ready, true);
});

test("rowState: κατηγορία του προμηθευτή που δεν δείχνει πουθενά δεν μετράει", () => {
  const base = { payload: { "Τιμή web": "1", Κατηγορία: "Θήκες Κινητού", Χρώμα: "λ" }, images: ["x"] };
  assert.deepEqual(rowState(row({ ...base, catMapped: false }), cols).missing, ["category"]);
  assert.equal(rowState(row({ ...base, catMapped: false }), cols).ready, false);
  assert.equal(rowState(row({ ...base, catMapped: true }), cols).ready, true);
  // ο παλιός έλεγχος έλεγε «δεν έχει web κατηγορία»· μόλις αντιστοιχιστεί, δεν κρατά άλλο τη γραμμή
  const old = { ...base, s1Status: "problem", s1Problem: "Το είδος δεν έχει web κατηγορία στο SoftOne — αντιστοίχισε την κατηγορία." };
  assert.equal(rowState(row({ ...old, catMapped: false }), cols).ready, false);
  assert.equal(rowState(row({ ...old, catMapped: true }), cols).ready, true);
  // άλλο πρόβλημα του ελέγχου μένει εμπόδιο
  assert.equal(rowState(row({ ...base, catMapped: true, s1Status: "problem", s1Problem: "Κάτι άλλο" }), cols).ready, false);
});

test("mergeDelivery: η νεότερη παράδοση νικά, ό,τι δεν φέρνει μένει", () => {
  const first = { Όνομα: "Ψυγείο", "Τιμή web": "299", Χρώμα: "Λευκό" };
  const prices = { "Τιμή web": "279" };
  assert.deepEqual(mergeDelivery(first, prices), { Όνομα: "Ψυγείο", "Τιμή web": "279", Χρώμα: "Λευκό" });
  // το payload δεν κρατά κενά, άρα στήλη που ήρθε κενή δεν σβήνει την παλιά τιμή
  assert.deepEqual(mergeDelivery(first, { Κατηγορία: "Ψυγεία" }), { ...first, Κατηγορία: "Ψυγεία" });
});

test("sourceFor: κάθε τιμή λέει από ποιο αρχείο ήρθε και πότε", () => {
  let from = noteSources(null, ["Όνομα", "Τιμή web"], "TCL-nea.xlsx", "2026-12-20T10:00:00.000Z");
  from = noteSources(from, ["Τιμή web"], "TCL-timokatalogos.xlsx", "2026-12-23T09:00:00.000Z");
  assert.deepEqual(from["Όνομα"], { file: "TCL-nea.xlsx", at: "2026-12-20T10:00:00.000Z" });
  const r = row({ payload: { Όνομα: "TV", "Τιμή web": "279" } });
  assert.deepEqual(sourceFor(r, cols.price, from), { file: "TCL-timokatalogos.xlsx", at: "2026-12-23T09:00:00.000Z" });
  // δική του τιμή ο χρήστης → καμία πηγή αρχείου
  assert.equal(sourceFor({ ...r, edits: { "Τιμή web": "259" } }, cols.price, from), null);
  // στήλη χωρίς τιμή δεν έχει πηγή
  assert.equal(sourceFor(row({}), cols.price, from), null);
});

test("pickSend: φεύγουν μόνο τα έτοιμα, ομαδοποιημένα ανά πηγή", () => {
  const ready = { payload: { "Τιμή web": "1", Κατηγορία: "κ", Χρώμα: "λ" }, images: ["x"] };
  const lines = [
    { ...ready, feedId: "f1", sku: "A1" },
    { ...ready, feedId: "f1", sku: "A1" }, // το ίδιο προϊόν δύο φορές μπαίνει μία
    { ...ready, feedId: "f2", sku: "B1" },
    { ...ready, feedId: "f1", sku: "  " }, // χωρίς κλειδί δεν στέλνεται
    { ...ready, feedId: "f3", sku: "C1" }, // πηγή χωρίς αντιστοίχιση δεν στέλνεται
    { payload: { "Τιμή web": "1" }, images: [], feedId: "f1", sku: "A2" }, // λείπουν κατηγορία/χαρακτηριστικά/φωτό
    { ...ready, feedId: "f1", sku: "A3", appliedAt: new Date("2026-12-20") }, // στάλθηκε ήδη
  ];
  assert.deepEqual(pickSend(lines, { f1: cols, f2: cols }), [{ feedId: "f1", skus: ["A1"] }, { feedId: "f2", skus: ["B1"] }]);
  assert.deepEqual(pickSend([], { f1: cols }), []);
});

test("κάθε γραμμή ανήκει σε έναν και μόνο σωρό", () => {
  const cols: NeedCols = { price: ["Τιμή"], category: ["Κατηγορία"], specs: [] };
  const line = (p: Record<string, string>, extra: Partial<FolderLine> = {}): FolderLine => ({ id: "x", feedId: "f1", sku: "1", payload: p, edits: null, status: "review", ...extra });
  const pile = (l: FolderLine) => pileOf(rowState(l, cols));
  assert.equal(pile(line({ "Τιμή": "10", "Κατηγορία": "Α" }, { catMapped: true })), "ready");
  assert.equal(pile(line({ "Τιμή": "10", "Κατηγορία": "Α" }, { catMapped: false })), "category");
  assert.equal(pile(line({ "Κατηγορία": "Α" }, { catMapped: true })), "price");
  assert.equal(pile(line({ "Τιμή": "10", "Κατηγορία": "Α" }, { catMapped: true, s1Status: "new" })), "new");
  assert.equal(pile(line({ "Τιμή": "10", "Κατηγορία": "Α" }, { catMapped: true, s1Status: "problem", s1Problem: "κάτι άλλο" })), "problem");
  assert.equal(pile(line({ "Τιμή": "10", "Κατηγορία": "Α" }, { catMapped: true, status: "queued" })), "busy");
});
