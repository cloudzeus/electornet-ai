import assert from "node:assert/strict";
import { test } from "node:test";
import { applyAnswers, bestRows, cellName, checkTable, columnKey, columnTarget, decide, directImage, guessColumns, isStuck, ownValue, parseCell, previewRow, productRows, rememberColumns, singular, type Answer, type Columns, type Finding, type Links, type Proposal, type Ref } from "./check";

// Κωδικοί, μοντέλα και barcode είναι φτιαχτά (σωστά ψηφία ελέγχου, κανένα πραγματικό προϊόν).
const ean = (n: number) => { const b = String(520123456000 + n); const s = [...b].reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0); return b + ((10 - (s % 10)) % 10); };
const ref = (n: number, x: Partial<Ref> = {}): Ref => ({ code: `90${100 + n}`, barcode: ean(n), model: `MOD-${100 + n}`, title: `Δοκιμή Πλυντήριο MOD-${100 + n}`, brand: "Δοκιμή", price: 500, widthCm: 60, heightCm: 85, lengthCm: 55, weightKg: 70, ...x });
const REFS = [1, 2, 3, 4, 5, 6].map((n) => ref(n));
const HEAD = ["Barcode", "Μοντέλο", "Ονομασία", "Κατηγορία", "Πλάτος (cm)", "Λιανική με ΦΠΑ", "Χονδρική", "Φωτογραφία"];
const line = (n: number, x: Record<number, string> = {}) => [ean(n), `MOD-${100 + n}`, `Δοκιμή Πλυντήριο ρούχων MOD-${100 + n}`, "Πλυντήρια ρούχων", "60", "499", "350", `https://cdn.example.test/${n}.jpg`].map((v, i) => x[i] ?? v);
const sheet = (over: Record<number, Record<number, string>> = {}, n = 6, head = HEAD) => [head, ...Array.from({ length: n }, (_, i) => line(i + 1, over[i + 1]))];
function run(cells: string[][], opt: { refs?: Ref[]; answers?: Answer[]; links?: Links; proposals?: Proposal[]; columns?: Columns; hr?: number } = {}) {
  const refs = opt.refs ?? REFS, hr = opt.hr ?? 0, columns = opt.columns ?? guessColumns(cells, hr, refs).columns, p = applyAnswers(cells, columns, opt.answers ?? []);
  return { ...checkTable({ ...p, headerRow: hr, refs, links: opt.links, proposals: opt.proposals }), p };
}
const one = (r: { findings: Finding[] }, rule: string) => { const f = r.findings.filter((x) => x.rule === rule); assert.equal(f.length, 1, `${rule}: ${f.length} ευρήματα αντί για 1 (${r.findings.map((x) => x.id).join(", ")})`); return f[0]; };
const take = (f: Finding | Finding[], act: "take" | "keep" | "clear" | "skip" | "own" = "take", text?: string, old: Answer[] = []) => { const r = decide(old, [f].flat(), act, "Μαρία", "2026-12-16T10:00:00Z", text); if ("error" in r) throw new Error(r.error); return r.answers; };

test("καθαρό αρχείο: όλα έτοιμα, κανένα εύρημα", () => {
  const r = run(sheet());
  assert.deepEqual([r.total, r.ready, r.known, r.findings], [6, 6, 6, []]);
});

test("κελιά: όνομα και ανάγνωση", () => {
  assert.equal(cellName(6, 7), "H7"); assert.equal(cellName(0, 27), "AB1");
  assert.deepEqual(parseCell(" h7 "), { r: 6, c: 7 }); assert.deepEqual(parseCell("AB1"), { r: 0, c: 27 }); assert.equal(parseCell("7H"), null); assert.equal(parseCell("A0"), null);
});

test("στήλες: ελληνικές, αγγλικές, κολλημένες λέξεις, SKU του προμηθευτή", () => {
  const keys = (head: string[], rows: string[][], refs = REFS) => { const g = guessColumns([head, ...rows], 0, refs); return { k: head.map((_, i) => columnKey(g.columns[i])), u: g.unsure }; };
  assert.deepEqual(keys(HEAD, sheet().slice(1)).k, ["field:barcode", "field:factoryCode", "field:name", "category", "field:widthCm", "rrp", "cost", "media:image"]);
  const en = keys(["EAN", "SKU", "Description", "NetProductWeight", "Width", "Remarks"], [1, 2, 3].map((n) => [ean(n), `MOD-${100 + n}`, `Washer model ${n}`, "70", "60", "ok"]));
  assert.deepEqual(en.k, ["field:barcode", "field:factoryCode", "field:name", "field:weightKg", "field:widthCm", "ignore"], "SKU = μοντέλο του, Description = όνομα, κολλημένες λέξεις");
  const ours = keys(["Κωδικός", "Μοντέλο", "Ονομασία"], [1, 2, 3].map((n) => [`90${100 + n}`, `MOD-${100 + n}`, "Πλυντήριο"]));
  assert.equal(ours.k[0], "field:code", "τιμές που είναι δικοί μας κωδικοί");
  const unknown = keys(["EAN", "Στροφές στυψίματος", "Διαστάσεις συσκευασίας"], [1, 2, 3].map((n) => [ean(n), "1400", "70x70x90"]));
  assert.equal(unknown.k[1], "spec"); assert.equal(unknown.k[2], "ignore", "η συσκευασία δεν είναι οι διαστάσεις του προϊόντος");
});

test("στήλες: θυμάται την επιλογή του και την επόμενη φορά, όποια σειρά κι αν έχουν", () => {
  const cells = [["EAN", "ABC"], ...[1, 2, 3].map((n) => [ean(n), "499"])], g = guessColumns(cells, 0, REFS);
  assert.deepEqual(g.unsure, [1]);
  const saved = rememberColumns({ ...g.columns, 1: { kind: "rrp" } }, cells[0]), next = guessColumns(cells.map((r) => [...r].reverse()), 0, REFS, saved);
  assert.deepEqual([columnKey(next.columns[0]), columnKey(next.columns[1]), next.unsure], ["rrp", "field:barcode", []]);
});

test("στήλες: η επιλογή έρχεται από τον browser", () => {
  assert.equal(columnTarget("<script>", "x", []), null);
  assert.deepEqual(columnTarget("spec", "Στροφές", []), { kind: "spec", label: "Στροφές" });
  assert.equal(columnKey(columnTarget("dims:whd", "Διαστάσεις", ["60x85x55"])!), "dims:whd");
});

test("χωρίς στήλη με barcode ή μοντέλο, ή χωρίς προϊόντα: το λέει, δεν βγάζει «0 λάθη»", () => {
  assert.equal(run([["Όνομα", "Τιμή"], ["Πλυντήριο", "499"], ["Ψυγείο", "599"]]).problem, "no-key");
  assert.equal(run([HEAD]).problem, "no-rows");
});

test("τίτλοι ενοτήτων και επαναλαμβανόμενη επικεφαλίδα δεν είναι προϊόντα", () => {
  const cells = sheet(); cells.splice(1, 0, ["ΠΛΥΝΤΗΡΙΑ ΡΟΥΧΩΝ"]); cells.splice(4, 0, [...HEAD], []);
  assert.deepEqual(productRows(cells, 0, guessColumns(cells, 0, REFS).columns), [2, 3, 6, 7, 8, 9]);
});

test("χωρίς barcode και μοντέλο: ρωτά, και μπορεί να γραφτεί ή να μείνει έξω", () => {
  const cells = sheet({ 2: { 0: "", 1: "-" } }), r = run(cells), f = one(r, "identity");
  assert.deepEqual([f.level, f.cell, r.ready, r.ask], ["ask", "A3", 5, 1]);
  assert.equal(run(cells, { answers: take(f, "own", ean(2)) }).ready, 6);
  const out = run(cells, { answers: take(f, "skip") }); assert.deepEqual([out.total, out.ready], [5, 5]);
});

test("barcode: όταν ο «Κωδικός» του είναι ο δικός μας, το βρίσκουμε και από εκεί· γνωστό barcode με μηδενικά δεν είναι χαλασμένο", () => {
  const head = ["Barcode", "Κωδικός", "Ονομασία", "Χρώμα", "Ενεργειακή κλάση"], body = REFS.slice(0, 5).map((r) => [r.barcode!, r.code, r.title, "Λευκό", "A"]);
  const g = guessColumns([head, ...body], 0, REFS); assert.deepEqual([columnKey(g.columns[1]), columnKey(g.columns[3]), g.unsure], ["field:code", "spec", []]);
  const bad = body.map((r) => [...r]); bad[2][0] = `${bad[2][0].slice(0, 12)}${(Number(bad[2][0][12]) + 3) % 10}`;
  const f = one(run([head, ...bad]), "barcode"); assert.deepEqual([f.level, f.after], ["fix", REFS[2].barcode]);
  const round = "5202881000000", refs = [{ ...REFS[0], barcode: round }, ...REFS.slice(1)], t = [head, [round, ...body[0].slice(1)], ...body.slice(1)];
  assert.equal(checkTable({ cells: t, headerRow: 0, columns: guessColumns(t, 0, refs).columns, refs }).ready, 5);
});

test("barcode που χάλασε το Excel: το βρίσκει από το μοντέλο, αλλιώς ρωτά", () => {
  const sci = `${ean(3)[0]},${ean(3).slice(1, 6)}E+12`, cells = sheet({ 3: { 0: sci } }), r = run(cells), f = one(r, "barcode");
  assert.deepEqual([f.level, f.after, f.sure, r.fix], ["fix", ean(3), true, 1]);
  const done = run(cells, { answers: take(f) }); assert.deepEqual([done.ready, done.p.changes.map((c) => [c.before, c.v, c.from])], [6, [[sci, ean(3), "tool"]]]);
  assert.equal(one(run(sheet({ 3: { 0: `${ean(3).slice(0, 6)}0000000` } })), "barcode").after, ean(3), "και όταν ξανασώθηκε ως αριθμός με μηδενικά");
  const lost = one(run(sheet({ 3: { 0: sci, 1: "ΑΓΝΩΣΤΟ-9" } })), "barcode"); assert.equal(lost.level, "ask"); assert.deepEqual(lost.can, ["clear", "skip"]);
});

test("barcode με λάθος ψηφίο ελέγχου", () => {
  const bad = ean(4).slice(0, 12) + ((Number(ean(4)[12]) + 1) % 10);
  const f = one(run(sheet({ 4: { 0: bad } })), "barcode"); assert.deepEqual([f.level, f.after], ["fix", ean(4)]);
  assert.equal(one(run(sheet({ 4: { 0: bad } }), { refs: [] }), "barcode").level, "ask");
});

test("ίδιο barcode σε δύο γραμμές, και διόρθωση που γεννά διπλό", () => {
  const f = one(run(sheet({ 5: { 0: ean(1) } })), "same-barcode"); assert.deepEqual([f.cell, f.title], ["A6", "Ίδιο barcode με τη γραμμή 2"]);
  const cells = sheet({ 5: { 0: "", 1: "" } }), miss = one(run(cells), "identity");
  assert.equal(one(run(cells, { answers: take(miss, "own", ean(1)) }), "same-barcode").level, "ask");
});

test("στήλη σε χιλιοστά: από τον τίτλο, από τα δικά μας, από τις ίδιες τις τιμές", () => {
  const mm = Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [n, { 4: String(590 + n) }])), head = (h: string) => HEAD.map((x, i) => (i === 4 ? h : x));
  const cells = sheet(mm, 6, head("Πλάτος (mm)")), f = one(run(cells), "unit");
  assert.deepEqual([f.sure, f.rows.length, f.cell], [true, 6, "E, 6 κελιά"]);
  const done = run(cells, { answers: take(f) }); assert.equal(done.ready, 6); assert.equal(done.p.cells[0][4], "Πλάτος (cm)"); assert.equal(done.p.cells[1][4], "59,1");
  for (const refs of [REFS, []]) { const c = sheet(mm, 6, head("Πλάτος")), u = run(c, { refs }); const g = one(u, "unit"); assert.equal(run(c, { refs, answers: take(g) }).findings.some((x) => x.rule === "unit"), false, "δεν ξαναπροτείνει το ίδιο"); }
});

test("ένα κελί σε άλλη μονάδα: με τη μονάδα γραμμένη ή από τη σύγκριση", () => {
  assert.equal(one(run(sheet({ 2: { 4: "595 mm" } })), "size").after, "59,5 εκ.");
  const alone = one(run(sheet({ 2: { 4: "595" } })), "size"); assert.deepEqual([alone.after, alone.sure], ["59,5 εκ.", true]);
  assert.equal(one(run(sheet({ 2: { 4: "0,6" } })), "size").after, "60 εκ.", "μέτρα");
  assert.equal(run(sheet({ 2: { 4: "90" } })).findings.length, 0, "ένα φαρδύτερο προϊόν δεν είναι λάθος");
});

test("βάρος σε γραμμάρια", () => {
  const cells = sheet().map((r, i) => r.map((v, c) => (c === 4 ? (i ? String(70000 + i) : "Weight (g)") : v)));
  const f = one(run(cells), "unit"); assert.match(f.title, /γραμμάρια/); assert.equal(run(cells, { answers: take(f) }).p.cells[1][4], "70,001");
});

test("τιμές: κείμενο, αμφίσημο, λιανική κάτω από χονδρική, στήλες ανάποδα", () => {
  assert.equal(one(run(sheet({ 1: { 5: "τηλεφωνήστε" } })), "amount").level, "ask");
  const zero = run(sheet({ 1: { 5: "0" } })); assert.deepEqual([one(zero, "no-price").level, zero.ready], ["tip", 6], "το μηδέν σημαίνει «χωρίς τιμή»: η εισαγωγή δεν το κάνει ποτέ τιμή");
  const cells = sheet({ 1: { 5: "1.299" } }), amb = run(cells); assert.equal(amb.findings.length, 0, "η τελεία διαβάζεται ήδη ως χιλιάδες, καμία πρόταση");
  const low = one(run(sheet({ 2: { 5: "300" } })), "price"); assert.deepEqual([low.level, low.cell], ["ask", "F3"]);
  assert.equal(run(sheet({ 2: { 5: "300" } }), { answers: take(low, "keep") }).ready, 6);
  const all = Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [n, { 5: "350", 6: "499" }])), inv = sheet(all), f = one(run(inv), "swap");
  const done = run(inv, { answers: take(f) }); assert.equal(done.findings.length, 0); assert.equal(columnKey(done.p.columns[5]), "cost");
});

test("τιμές χωρίς ΦΠΑ: από τον τίτλο ή από όσα έχει σήμερα το κατάστημα", () => {
  const net = Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [n, { 5: "403,23", 6: "300" }]));
  const guess = one(run(sheet(net)), "vat"); assert.equal(guess.sure, false); assert.equal(guess.edits![0].v, "500,01");
  const said = sheet({}, 6, HEAD.map((h, i) => (i === 5 ? "Λιανική χωρίς ΦΠΑ" : h))), f = one(run(said), "vat"); assert.equal(f.sure, true);
  const done = run(said, { answers: take(f) }); assert.equal(done.findings.length, 0); assert.equal(done.p.cells[0][5], "Λιανική με ΦΠΑ");
});

test("χωρίς λιανική: συμβουλή, δεν μπλοκάρει", () => {
  const r = run(sheet({ 2: { 5: "" } })), f = one(r, "no-price"); assert.deepEqual([f.level, f.before, r.ready], ["tip", "F3", 6]);
});

test("όνομα: μόνο σε νέα προϊόντα, με μάρκα, κατηγορία και μοντέλο", () => {
  const caps = { 2: "WASHER FRONT 9KG DLX" }, head = [...HEAD, "Μάρκα"], mk = (o: Record<number, Record<number, string>>) => [head, ...sheet(o).slice(1).map((r) => [...r, "Δοκιμή"])];
  assert.equal(run(mk({ 1: caps })).findings.length, 0, "το έχουμε ήδη: κρατάμε το δικό μας όνομα");
  const r = run(mk({ 1: caps }), { refs: REFS.slice(1) }), f = one(r, "name"); assert.deepEqual([f.after, f.sure], ["Δοκιμή Πλυντήριο ρούχων MOD-101, 9KG", true]);
  assert.equal(one(run(mk({ 1: { 2: "" } }), { refs: REFS.slice(1) }), "name").level, "ask");
  assert.equal(run(mk({ 1: { 2: "SAMSUNG GALAXY S25", 3: "Κινητά - Smartphones" } }), { refs: REFS.slice(1) }).findings.length, 0, "τα κινητά τα ψάχνουν με το αγγλικό τους όνομα");
  assert.equal(run(mk({ 1: { 2: "Bosch Series 4 washer" } }), { refs: REFS.slice(1) }).findings.length, 0);
});

test("ενικός: μόνο όπου είναι σίγουρος", () => {
  for (const [a, b] of [["Πλυντήρια ρούχων", "Πλυντήριο ρούχων"], ["Ψυγειοκαταψύκτες", "Ψυγειοκαταψύκτης"], ["Πλυντήρια-στεγνωτήρια", "Πλυντήριο-στεγνωτήριο"], ["Τηλεοράσεις", "Τηλεόραση"], ["Κλιματιστικά", "Κλιματιστικό"], ["Φούρνοι", "Φούρνος"], ["Εστίες αυτόνομες", null], ["Laptops", null]] as const) assert.equal(singular(a), b, a);
});

test("φωτογραφίες: σύνδεσμος που δεν ανοίγει, σελίδα με γνωστή εικόνα, όνομα αρχείου", () => {
  const u = "https://cdn.example.test/2.jpg";
  assert.equal(one(run(sheet(), { links: { [u]: { ok: false, why: "Δεν απαντά." } } }), "photo").level, "ask");
  const fix = one(run(sheet(), { links: { [u]: { ok: false, use: "https://cdn.example.test/raw/2.jpg" } } }), "photo"); assert.equal(fix.after, "https://cdn.example.test/raw/2.jpg");
  const r = run(sheet({ 1: { 7: "MOD-101.jpg" } })); assert.equal(one(r, "photo-name").level, "tip"); assert.equal(r.ready, 6);
});

test("μόνο μεγάλη περιγραφή, χωρίς όνομα: μπορεί να τα στείλει κι έτσι", () => {
  const cells = [["Μοντέλο", "GreekItemDescription", "Λιανική"], ...[1, 2, 3].map((n) => [`NEW-${n}`, "Λόγια ".repeat(60), "99"])], g = guessColumns(cells, 0, []);
  assert.equal(columnKey(g.columns[1]), "field:descText"); const f = one(run(cells, { refs: [] }), "name-col"); assert.deepEqual([f.level, f.rows.length, f.can], ["ask", 3, ["keep"]]);
  assert.equal(run(cells, { refs: [], answers: take(f, "keep") }).ready, 3);
});

test("κοινοί φάκελοι: διεύθυνση που δίνει την εικόνα", () => {
  assert.equal(directImage("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp_q/view?usp=sharing"), "https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOp_q");
  assert.equal(directImage("https://www.dropbox.com/s/x/1.jpg?dl=0"), "https://www.dropbox.com/s/x/1.jpg?raw=1");
  assert.equal(directImage("https://evilgoogle.com.example.test/d/1AbCdEfGhIjKlMnOp"), null); assert.equal(directImage("https://cdn.example.test/1.jpg"), null);
});

test("χρώματα με συντομογραφία", () => {
  const cells = sheet().map((r, i) => [...r, i ? (i === 1 ? "BLK" : "Λευκό") : "Χρώμα"]), f = one(run(cells), "color");
  assert.deepEqual([f.before, f.after, f.level], ["BLK", "Μαύρο", "tip"]);
});

test("δική μας πρόταση: φαίνεται, τη δέχεται, και στο Excel γράφει ποιος την έκανε", () => {
  const p: Proposal = { id: "p1", r: 1, c: 2, after: "Δοκιμή Πλυντήριο 9 κιλών", why: "Πιο καθαρό", by: "Νίκος" };
  const r = run(sheet(), { proposals: [p] }), f = one(r, "ours"); assert.deepEqual([f.by, f.cell, r.fix], ["Νίκος", "C2", 1]);
  const done = run(sheet(), { proposals: [p], answers: take(f) }); assert.deepEqual([done.ready, done.p.changes[0].from], [6, "Νίκος"]);
  assert.equal(run(sheet(), { proposals: [p], answers: take(f, "keep") }).ready, 6);
  // ίδιο κελί με εύρημα: φαίνεται μόνο η πρότασή μας, και το εύρημα γυρίζει αν δεν τη δεχτεί
  const bad = sheet({ 2: { 0: ean(1) } }), own = { id: "p9", r: 2, c: 0, after: ean(2), why: "Το γράφει η συσκευασία", by: "Νίκος" }, b = run(bad, { proposals: [own] });
  assert.deepEqual([b.findings.map((x) => x.rule), b.ask, b.fix], [["ours"], 0, 1]); const ours = one(b, "ours"); assert.equal(ours.input?.type, "barcode");
  assert.equal(run(bad, { proposals: [own], answers: take(ours) }).ready, 6); assert.equal(one(run(bad, { proposals: [own], answers: take(ours, "keep") }), "same-barcode").level, "ask");
});

test("αποφάσεις: αναίρεση, αλλαγή γνώμης, τιμές που έρχονται από τον browser", () => {
  const cells = sheet({ 2: { 4: "595" } }), f = one(run(cells), "size"), a = take(f);
  assert.equal(run(cells, { answers: a }).ready, 6); assert.equal(run(cells, { answers: [] }).fix, 1);
  const b = take(f, "own", "61", a); assert.equal(b.length, 1); assert.equal(run(cells, { answers: b }).p.cells[2][4], "61"); assert.equal(cells[2][4], "595", "το αρχείο του δεν αλλάζει ποτέ");
  assert.ok("error" in decide([], [f], "skip", "x", "t")); assert.ok("error" in decide([], [f], "own", "x", "t", "πολύ"));
  assert.ok("error" in ownValue("url", "javascript:alert(1)")); assert.ok("error" in ownValue("barcode", "123")); assert.deepEqual(ownValue("money", "1.299,50"), { v: "1299,5" });
});

test("προεπισκόπηση: κάθε στοιχείο με το κελί του, και τι λείπει", () => {
  const cells = [["EAN", "Μοντέλο", "Ονομασία", "Κατηγορία", "Διαστάσεις (ΠxΥxΒ)", "Λιανική", "Photo 1", "Photo 2", "Ενεργειακή κλάση"], ...[1, 2, 3].map((n) => [ean(n), `MOD-${100 + n}`, "Δοκιμή Πλυντήριο", "Πλυντήρια ρούχων", "60x85x55", "499", "https://a.example.test/1.jpg", n === 2 ? "https://a.example.test/2.jpg" : "", "A"])];
  const { columns } = guessColumns(cells, 0, []), p = previewRow({ cells, headerRow: 0, columns }, 2);
  assert.deepEqual([p.name?.cell, p.price?.cell, p.photos.map((x) => x.cell)], ["C3", "F3", ["G3", "H3"]]);
  assert.deepEqual(p.specs.slice(0, 3).map((s) => [s.label, s.value, s.cell]), [["Πλάτος", "60 εκ.", "E3"], ["Ύψος", "85 εκ.", "E3"], ["Βάθος", "55 εκ.", "E3"]]);
  assert.ok(p.miss.some((m) => m.startsWith("Περιγραφή"))); assert.ok(!p.miss.some((m) => m.startsWith("Ενεργειακή"))); assert.ok(p.have < p.of);
  assert.equal(bestRows({ cells, columns }, [1, 2, 3])[0], 2, "πρώτο το πιο γεμάτο");
  assert.equal(previewRow({ cells, headerRow: 0, columns: { 0: { kind: "field", key: "barcode" } } }, 1, REFS[0]).name?.value, REFS[0].title, "όνομα από το κατάστημα, όταν το αρχείο έχει μόνο τιμές");
});

test("κόλλησε: τρεις δοκιμές χωρίς βελτίωση", () => {
  const t = (ready: number, total = 36) => ({ total, ready });
  assert.equal(isStuck([t(5), t(5), t(5)]), true); assert.equal(isStuck([t(5), t(9), t(12)]), false); assert.equal(isStuck([t(36), t(36), t(36)]), false); assert.equal(isStuck([t(5), t(5)]), false);
});

test("10.000 γραμμές: κάτω από δύο δευτερόλεπτα", () => {
  const cells = sheet({}, 10_000), refs = Array.from({ length: 800 }, (_, i) => ref(i + 1)), t = performance.now(), r = run(cells, { refs });
  assert.equal(r.total, 10_000); assert.ok(performance.now() - t < 2000, `${Math.round(performance.now() - t)} ms`);
});
