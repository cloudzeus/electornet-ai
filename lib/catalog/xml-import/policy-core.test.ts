import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_POLICY, improves, normPolicy, policyPrice, richer, splitByPolicy } from "./policy-core";

test("προεπιλογή: όλα «μόνο κενά» (όπως πριν)", () => {
  const r = splitByPolicy({ mtrl: "5", barcode: "520", shortDesc: "x" }, { Χρώμα: "Μαύρο" }, DEFAULT_POLICY);
  assert.deepEqual(r.blank, { fields: { mtrl: "5", barcode: "520", shortDesc: "x" }, specs: { Χρώμα: "Μαύρο" } });
  assert.equal(r.over, null);
});

test("ανά ομάδα: αντικατάσταση, μόνο κενά, καθόλου — τα κλειδιά πάνε και στα δύο", () => {
  const p = { ...DEFAULT_POLICY, content: "overwrite" as const, tech: "off" as const };
  const r = splitByPolicy({ mtrl: "5", code: "AB", name: "Νέο όνομα", shortDesc: "x", weightKg: "3" }, { Χρώμα: "Μαύρο" }, p);
  assert.deepEqual(r.over, { fields: { mtrl: "5", code: "AB", shortDesc: "x" }, specs: { Χρώμα: "Μαύρο" } });
  // το όνομα δεν αντικαθίσταται ποτέ
  assert.deepEqual(r.blank, { fields: { mtrl: "5", code: "AB", name: "Νέο όνομα" }, specs: {} });
});

test("όλα off → τίποτα", () => {
  const r = splitByPolicy({ mtrl: "5", barcode: "1" }, { a: "b" }, { price: "off", content: "off", tech: "off", vatIncluded: false, markupPercent: null });
  assert.deepEqual(r, { blank: null, over: null });
});

test("normPolicy: άγνωστες τιμές → προεπιλογή", () => {
  assert.deepEqual(normPolicy({ price: "x", tech: "overwrite", vatIncluded: "yes" }), { ...DEFAULT_POLICY, tech: "overwrite" });
  assert.deepEqual(normPolicy(null), DEFAULT_POLICY);
});

const rule = { percent: 25, rounding: "none" as const };
test("τιμή από κόστος: χωρίς ΦΠΑ στο feed = όπως πριν", () => {
  const r = policyPrice({ mode: "cost", cost: "100", rrp: null, rule, label: "κανόνας", vat: 24, vatIncluded: false });
  assert.equal(r.price?.price, 155); // 100 × 1,25 × 1,24
  assert.equal(r.price?.cost, 100);
});

test("τιμή από κόστος με ΦΠΑ: αφαιρείται πρώτα ο ΦΠΑ", () => {
  const r = policyPrice({ mode: "cost", cost: "124", rrp: null, rule, label: "κανόνας", vat: 24, vatIncluded: true });
  assert.equal(r.price?.cost, 100);
  assert.equal(r.price?.price, 155);
});

test("λιανική του feed: με ή χωρίς ΦΠΑ", () => {
  assert.equal(policyPrice({ mode: "retail", cost: null, rrp: "199,90", rule: null, label: "", vat: 24, vatIncluded: true }).price?.price, 199.9);
  assert.equal(policyPrice({ mode: "retail", cost: null, rrp: "100", rule: null, label: "", vat: 24, vatIncluded: false }).price?.price, 124);
  assert.match(policyPrice({ mode: "retail", cost: null, rrp: "abc", rule: null, label: "", vat: 24, vatIncluded: true }).warning!, /δεν είναι ποσό/);
});

test("χωρίς κανόνα στο κόστος: προειδοποίηση, όχι τιμή", () => {
  assert.match(policyPrice({ mode: "cost", cost: "10", rrp: null, rule: null, label: "", vat: 24, vatIncluded: false }).warning!, /κανόνας/);
});

test("markup του χρήστη: αντικαθιστά τον κανόνα και στέκει και χωρίς κανόνα", () => {
  // ο κανόνας λέει 25%, ο χρήστης 50% → κερδίζει ο χρήστης
  assert.equal(policyPrice({ mode: "cost", cost: "100", rrp: null, rule, label: "κανόνας", vat: 24, vatIncluded: false, markupPercent: 50 }).price?.price, 186);
  // χωρίς κανόνα τιμολόγησης, με markup → τιμή, όχι προειδοποίηση
  const r = policyPrice({ mode: "cost", cost: "100", rrp: null, rule: null, label: "", vat: 24, vatIncluded: false, markupPercent: 50 });
  assert.equal(r.price?.price, 186);
  assert.match(r.price!.rule, /50/);
});

test("markup πάνω στη λιανική του feed: πρώτα καθαρή, μετά markup, μετά ΦΠΑ", () => {
  assert.equal(policyPrice({ mode: "retail", cost: null, rrp: "124", rule: null, label: "", vat: 24, vatIncluded: true, markupPercent: 10 }).price?.price, 136.4);
  assert.equal(policyPrice({ mode: "retail", cost: null, rrp: "100", rule: null, label: "", vat: 24, vatIncluded: false, markupPercent: 10 }).price?.price, 136.4);
  // markup 0 = καμία αλλαγή
  assert.equal(policyPrice({ mode: "retail", cost: null, rrp: "100", rule: null, label: "", vat: 24, vatIncluded: false, markupPercent: 0 }).price?.price, 124);
});

test("normPolicy: markup μόνο αν είναι ποσοστό 0–1000", () => {
  assert.equal(normPolicy({ markupPercent: 35 }).markupPercent, 35);
  assert.equal(normPolicy({ markupPercent: "35" }).markupPercent, null);
  assert.equal(normPolicy({ markupPercent: -5 }).markupPercent, null);
  assert.equal(normPolicy({ markupPercent: 5000 }).markupPercent, null);
  assert.equal(normPolicy({}).markupPercent, null);
});

test("έξυπνη λειτουργία: περιγραφή μόνο όταν γίνεται αισθητά πληρέστερη, barcode μόνο όταν γίνεται έγκυρο EAN", () => {
  const short = "Ψυγειοκαταψύκτης Inox 293L.", long = "Ψυγειοκαταψύκτης Inox 293L με Total No Frost, ομοιόμορφη κατανομή ψύξης 360° και inverter συμπιεστή.";
  assert.equal(richer(short, long), true);
  assert.equal(richer(long, short), false);                       // ποτέ προς το φτωχότερο
  assert.equal(richer(short, `${short} Νέο.`), false);            // λίγες λέξεις παραπάνω δεν αρκούν
  assert.equal(richer("", long), false);                          // το κενό το καλύπτει το «μόνο κενά»
  assert.equal(richer("<p>abc</p>", "<div><p>abc</p></div>"), false); // το HTML δεν μετρά ως περιεχόμενο
  assert.equal(improves("barcode", "BC-12/2.1", "5901234123457"), true);        // δικό μας όχι EAN → έγκυρο EAN
  assert.equal(improves("barcode", "", "5901234123457"), false);                 // το κενό το καλύπτει το «μόνο κενά»
  assert.equal(improves("barcode", "5901234123457", "4006381333931"), false);  // έγκυρο δεν αλλάζει
  assert.equal(improves("weightKg", "8", "29.1"), false);
  assert.equal(improves("name", "Α", "Α πολύ πολύ πολύ πολύ πολύ πολύ πολύ μεγαλύτερο όνομα"), false);
  // μόνο το πεδίο που βελτιώνεται πάει για αντικατάσταση· τα υπόλοιπα μένουν «μόνο κενά»
  const r = splitByPolicy({ mtrl: "5", shortDesc: long, weightKg: "3" }, { Χρώμα: "Μαύρο" }, DEFAULT_POLICY, (k, v) => improves(k, k === "shortDesc" ? short : "9", v));
  assert.deepEqual(r.over, { fields: { mtrl: "5", shortDesc: long }, specs: {} });
  assert.deepEqual(r.blank, { fields: { mtrl: "5", weightKg: "3" }, specs: { Χρώμα: "Μαύρο" } });
});

test("Περιγραφή για Web / Κείμενο διαθεσιμότητας: πεδία «Site Info» στην ομάδα των περιγραφών", () => {
  const f = { mtrl: "5", webName: "Τίτλος site", availText: "Σε 3-5 ημέρες" };
  // προεπιλογή: μόνο όπου είναι κενά
  assert.deepEqual(splitByPolicy(f, {}, DEFAULT_POLICY).blank, { fields: f, specs: {} });
  assert.equal(splitByPolicy(f, {}, DEFAULT_POLICY).over, null);
  // «Αντικατάσταση»: ο τίτλος του site αλλάζει (σε αντίθεση με το όνομα του ERP)
  const over = splitByPolicy(f, {}, { ...DEFAULT_POLICY, content: "overwrite" }).over;
  assert.deepEqual(over, { fields: f, specs: {} });
  // ομάδα κλειστή → δεν γράφεται τίποτα (δεν πέφτουν σιωπηλά έξω ως άγνωστα πεδία)
  assert.equal(splitByPolicy(f, {}, { ...DEFAULT_POLICY, content: "off" }).blank, null);
});

test("Επέκταση εγγύησης: ναι/όχι στην ομάδα των περιγραφών (όχι άγνωστο πεδίο)", () => {
  const f = { extWarranty: "Ναι" };
  assert.deepEqual(splitByPolicy(f, {}, DEFAULT_POLICY).blank, { fields: f, specs: {} });
  assert.deepEqual(splitByPolicy(f, {}, { ...DEFAULT_POLICY, content: "overwrite" }).over, { fields: f, specs: {} });
  assert.equal(splitByPolicy(f, {}, { ...DEFAULT_POLICY, content: "off" }).blank, null);
});

test("policyPrice: στήλη «Τιμή web» = τελική τιμή του αρχείου, χωρίς κανόνα και χωρίς πλαφόν", () => {
  const base = { mode: "cost" as const, rule: { percent: 30, rounding: "none" as const }, label: "κανόνας", vat: 24, vatIncluded: false };
  // η τιμή μπαίνει αυτούσια· η λιανική του προμηθευτή ΔΕΝ την κόβει
  const p = policyPrice({ ...base, cost: "100", rrp: "150", webPrice: "189,90" }).price;
  assert.equal(p?.price, 189.9);
  assert.equal(p?.capped, false);
  assert.equal(p?.cost, 100);
  assert.equal(p?.margin, Math.round((189.9 / 1.24 - 100) * 100) / 100);
  // χωρίς στήλη τιμής web ισχύει ο κανόνας (δεν άλλαξε η παλιά συμπεριφορά)
  assert.equal(policyPrice({ ...base, cost: "100", rrp: "150" }).price?.price, 150);
  // κείμενο που δεν είναι ποσό: προειδοποίηση, καμία τιμή
  assert.match(policyPrice({ ...base, cost: "100", rrp: null, webPrice: "κατόπιν" }).warning ?? "", /δεν είναι ποσό/);
  // κόστος με ΦΠΑ: το περιθώριο μετρά με το καθαρό κόστος
  assert.equal(policyPrice({ ...base, vatIncluded: true, cost: "124", rrp: null, webPrice: "200" }).price?.cost, 100);
});
