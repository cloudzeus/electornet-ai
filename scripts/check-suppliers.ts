/**
 * Έλεγχος της Διαχείρισης Προμηθειών από άκρη σε άκρη, ΜΟΝΟ σε τοπική βάση, με ψεύτικο SMTP που κρατά τα emails.
 *   DATABASE_URL=postgresql://…@127.0.0.1:…/… npx tsx --conditions=react-server scripts/check-suppliers.ts
 * Με --keep αφήνει τα δοκιμαστικά δεδομένα, για να δει κανείς τις οθόνες.
 */
import assert from "node:assert/strict";
import net from "node:net";

const url = new URL(process.env.DATABASE_URL ?? "postgresql://x/x");
if (!["127.0.0.1", "localhost"].includes(url.hostname)) { console.error("Μόνο σε τοπική βάση (127.0.0.1)."); process.exit(1); }
process.env.DIRECT_URL = process.env.DATABASE_URL;

/** Ελάχιστος SMTP: δέχεται ό,τι του στείλουν· με `down` απορρίπτει, όπως ένας πάροχος με πρόβλημα. */
const mails: { to: string; raw: string }[] = [];
let down = false;
const smtp = net.createServer((s) => {
  let data = false, buf = "", to = "";
  s.write("220 test\r\n");
  s.on("data", (d) => {
    buf += d.toString("utf8");
    for (;;) {
      if (data) { const i = buf.indexOf("\r\n.\r\n"); if (i < 0) return; mails.push({ to, raw: buf.slice(0, i) }); buf = buf.slice(i + 5); data = false; s.write("250 ok\r\n"); continue; }
      const i = buf.indexOf("\r\n"); if (i < 0) return;
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (/^EHLO|^HELO/i.test(line)) s.write("250 test\r\n");
      else if (/^RCPT/i.test(line)) { to = /<([^>]+)>/.exec(line)?.[1] ?? ""; s.write(down ? "550 no\r\n" : "250 ok\r\n"); }
      else if (/^DATA/i.test(line)) { data = true; s.write("354 go\r\n"); }
      else if (/^QUIT/i.test(line)) { s.write("221 bye\r\n"); s.end(); } else s.write("250 ok\r\n");
    }
  });
  s.on("error", () => {});
});

async function main() {
  await new Promise<void>((r) => smtp.listen(Number(process.env.SMTP_PORT ?? 0), "127.0.0.1", () => r()));
  const port = (smtp.address() as net.AddressInfo).port;
  const { db } = await import("../lib/db");
  const { saveSetting } = await import("../lib/settings/store");
  const R = await import("../lib/suppliers/requests");
  const P = await import("../lib/suppliers/portal");
  const { addDays, addWorkingDays, dayOf, fixText } = await import("../lib/suppliers/core");
  const { supplierExcel } = await import("../lib/suppliers/excel");
  const step = (t: string) => console.log("✓", t);

  // ---------- δεδομένα ----------
  const wipe = async () => {
    await db.supplier.deleteMany({ where: { s1Trdr: { gte: 9_900_000 } } });
    await db.product.deleteMany({ where: { erpCode: { startsWith: "99" } } });
    await db.s1Item.deleteMany({ where: { mtrl: { gte: 9_900_000 } } });
    await db.brand.deleteMany({ where: { slug: { startsWith: "dokimi-" } } });
    await db.category.deleteMany({ where: { slug: "dokimi-cat" } });
    await db.auditLog.deleteMany({ where: { entity: { in: ["SupplierRequest", "Supplier"] } } });
    await db.staff.deleteMany({ where: { email: "agores@example.test" } });
  };
  await wipe();
  await saveSetting("email", { fromName: "Euronics", fromEmail: "test@example.test", transport: "smtp", smtpHost: "127.0.0.1", smtpPort: port }, {}, null);
  await saveSetting("suppliers", { testEmail: "dokimes@example.test", live: false, reminders: true }, {}, null);
  const staff = await db.staff.create({ data: { email: "agores@example.test", name: "Ελένη Δοκιμή" } });
  const me = { id: staff.id, name: staff.name };
  const cat = await db.category.create({ data: { slug: "dokimi-cat", name: "Δοκιμή" } });
  const make = async (n: number, name: string, email: string | null, full: boolean, count: number) => {
    const trdr = 9_900_000 + n, brand = await db.brand.create({ data: { slug: `dokimi-${n}`, name: name.split(" ")[0] } as never });
    for (let i = 0; i < count; i++) {
      const mtrl = trdr * 1 + 100 * n + i + 1000;
      await db.s1Item.create({ data: { mtrl, code: `KOD-${n}-${i}`, name: `${name} ${i}`, barcode: `0${5_200_000_000_000 + mtrl}`.slice(0, 13), supplierTrdr: trdr, ...(full ? { widthCm: 60, heightCm: 85, lengthCm: 55, weightKg: 70, guaranteeMonths: 24 } : {}) } });
      await db.product.create({ data: { erpCode: String(mtrl), slug: `dokimi-${mtrl}`, sku: String(mtrl), title: `${name} μοντέλο ${i}`, brandId: brand.id, categoryId: cat.id, description: full ? "Πλήρης περιγραφή. ".repeat(12) : null,
        media: { create: Array.from({ length: full ? 4 : i % 3 }, (_, k) => ({ kind: "image", url: `https://example.test/${mtrl}-${k}.jpg`, width: full ? 1500 : 500, height: full ? 1500 : 500 })) },
        specs: { create: Array.from({ length: full ? 8 : 2 }, (_, k) => ({ groupName: "Γενικά", key: `Χαρ. ${k}`, value: "1" })) } } });
    }
    return db.supplier.create({ data: { s1Trdr: trdr, code: `P${n}`, name, phone: "2100000000", contacts: email ? { create: { email, name: `Επαφή ${n}`, source: "softone" } } : undefined }, include: { contacts: true } });
  };
  const A = await make(1, "Αλφα Συσκευές", "a@example.test", false, 12), B = await make(2, "Βήτα Ηλεκτρονικά", "b@example.test", false, 5), C = await make(3, "Γάμα Κλιματισμός", null, false, 9), D = await make(4, "Δέλτα Πλήρης", "d@example.test", true, 3);
  const today = dayOf(new Date()), due = addWorkingDays(today, 5);
  const input = { batchId: "batch-0001", supplierIds: [A.id, B.id, C.id, D.id], kinds: ["photos", "content"], dueDay: due, message: "Θα θέλαμε και τα νέα μοντέλα.", remindersOn: true };

  // ---------- αποστολή ----------
  const [r1, r2] = await Promise.all([R.createRequests(input, me), R.createRequests(input, me)]); // διπλό πάτημα
  assert.ok(r1.ok && r2.ok);
  const all = [...r1.results, ...r2.results], of = (n: string) => all.filter((x) => x.supplier === n);
  assert.equal(await db.supplierRequest.count({ where: { supplierId: A.id } }), 1);
  assert.equal(mails.length, 2, "ένα email για τον Α και ένα για τον Β"); step("διπλό πάτημα: ένα αίτημα και ένα email ανά προμηθευτή");
  assert.ok(of(C.name).every((x) => x.error === "Λείπει email")); assert.ok(of(D.name).every((x) => /Δεν του λείπει/.test(x.error ?? ""))); step("χωρίς email ή χωρίς κενά: δεν φεύγει αίτημα, λέει γιατί");
  assert.ok(mails.every((m) => m.to === "dokimes@example.test")); step("δοκιμαστική λειτουργία: όλα στο email δοκιμών");
  const ra = await db.supplierRequest.findFirstOrThrow({ where: { supplierId: A.id } }), rb = await db.supplierRequest.findFirstOrThrow({ where: { supplierId: B.id } });
  assert.equal(ra.status, "sent"); assert.notEqual(ra.number, rb.number);
  const again = await R.createRequests({ ...input, batchId: "batch-0002", supplierIds: [A.id] }, me);
  assert.ok(again.ok && /ανοιχτό αίτημα/.test(again.results[0].error ?? "")); step("δεύτερο αίτημα ενώ υπάρχει ανοιχτό: όχι");

  // ---------- αποτυχία αποστολής ----------
  const E = await make(5, "Έψιλον Λευκές", "e@example.test", false, 4);
  down = true;
  const bad = await R.createRequests({ ...input, batchId: "batch-0003", supplierIds: [E.id] }, me);
  assert.ok(bad.ok && bad.results[0].error);
  const re = await db.supplierRequest.findFirstOrThrow({ where: { supplierId: E.id } });
  assert.equal(re.status, "draft"); assert.equal(re.sentAt, null);
  down = false;
  assert.ok((await R.sendInvite(re.id, me)).ok); assert.equal((await db.supplierRequest.findUniqueOrThrow({ where: { id: re.id } })).status, "sent"); step("email που δεν έφυγε: μένει «Δεν στάλθηκε», και ξαναστέλνεται");

  // ---------- ο προμηθευτής βλέπει μόνο τα δικά του ----------
  const ua = { name: "Επαφή 1", email: "a@example.test", supplierIds: [A.id] }, ub = { name: "Επαφή 2", email: "b@example.test", supplierIds: [B.id] };
  const xlsx = new Uint8Array(await supplierExcel(A.s1Trdr, ["photos", "content", "prices"]));
  assert.equal(await P.portalRequest(ua, rb.id), null);
  for (const r of [await P.addPortalFile(ua, { requestId: rb.id, kind: "prices", file: { name: "x.xlsx", data: xlsx } }), await P.submitPortal(ua, rb.id, "χ"), await P.messagePortal(ua, rb.id, "χ"), await P.suggestColleague(ua, rb.id, { name: "x", email: "x@example.test", sends: "all" })]) assert.deepEqual(r, { ok: false, error: "Το αίτημα δεν βρέθηκε." });
  assert.equal((await db.supplierRequest.findUniqueOrThrow({ where: { id: rb.id } })).status, "sent"); step("ο Α ζητά αίτημα του Β: «δεν βρέθηκε», τίποτα δεν αλλάζει");
  assert.ok(await P.portalRequest(ua, ra.id)); assert.equal((await db.supplierRequest.findUniqueOrThrow({ where: { id: ra.id } })).status, "opened");
  assert.equal((await P.submitPortal(ua, ra.id, "")).ok, false);
  assert.equal((await P.addPortalFile(ua, { requestId: ra.id, kind: "content", file: { name: "virus.exe", data: new Uint8Array([77, 90]) } })).ok, false);
  assert.ok((await P.addPortalFile(ua, { requestId: ra.id, kind: "content", file: { name: "Τιμές.xlsx", data: xlsx } })).ok);
  assert.equal((await P.addPortalFile(ua, { requestId: ra.id, kind: "content", file: { name: "Τιμές αντίγραφο.xlsx", data: xlsx } })).ok, false);
  const fa = await db.supplierFile.findFirstOrThrow({ where: { requestId: ra.id } });
  assert.equal((await P.removePortalFile(ub, fa.id)).ok, false); step("αρχεία: δέχεται Excel, όχι .exe, όχι δύο φορές το ίδιο· ο Β δεν σβήνει αρχείο του Α");
  const before = mails.length;
  assert.ok((await P.submitPortal(ua, ra.id, "Οι τιμές ισχύουν από 1/1")).ok); assert.equal((await P.submitPortal(ua, ra.id, "")).ok, false);
  assert.equal(mails.length, before + 1); step("υποβολή: μία φορά, ειδοποιείται ο υπεύθυνος");
  assert.ok((await P.addPortalFile(ua, { requestId: ra.id, kind: "photos", url: "https://example.test/photos.zip" })).ok);
  const twice = await Promise.all([P.submitPortal(ua, ra.id, ""), P.submitPortal(ua, ra.id, "")]);
  assert.equal(twice.filter((x) => x.ok).length, 1); assert.equal(mails.length, before + 2); step("δεύτερο αρχείο μετά την υποβολή: περνά, με μία ειδοποίηση");

  // ---------- διόρθωση, υπενθύμιση, κλείσιμο ----------
  assert.equal((await R.remind(ra.id, {}, me)).ok, false);
  assert.ok((await R.writeToSupplier(ra.id, "Λείπει η λιανική στη γραμμή 12.", addWorkingDays(today, 3), me)).ok);
  assert.equal((await db.supplierRequest.findUniqueOrThrow({ where: { id: ra.id } })).status, "needs-fix"); step("ζήτα διόρθωση: η σειρά ξαναπερνά στον προμηθευτή");
  assert.ok((await R.writeToSupplier(ra.id, "Ναι, με ΦΠΑ.", null, me)).ok);
  const fixing = (await P.portalRequest(ua, ra.id))!;
  assert.equal(fixText(fixing.status, fixing.askedAt, fixing.messages), "Λείπει η λιανική στη γραμμή 12."); step("η διόρθωση μένει στη σελίδα του και μετά από άλλο μήνυμά μας");
  const [m1, m2] = await Promise.all([R.remind(rb.id, {}, me), R.remind(rb.id, {}, me)]);
  assert.equal([m1, m2].filter((x) => x.ok).length, 1); step("δύο υπενθυμίσεις μαζί: φεύγει μία");
  await db.supplierRequest.update({ where: { id: rb.id }, data: { lastReminderAt: null } });
  let day = due, sent = 0;
  for (let i = 0; i < 12; i++, day = addDays(day, 1)) {
    const n = mails.length;
    await R.runSupplierReminders(new Date(`${day}T08:00:00Z`)); await R.runSupplierReminders(new Date(`${day}T08:05:00Z`));
    sent = mails.length - n; assert.ok(sent <= 3, "η εργασία δεν στέλνει δύο φορές την ίδια ημέρα");
    await db.supplierRequest.updateMany({ data: { lastReminderAt: null } });
  }
  step("αυτόματες υπενθυμίσεις: μία ανά ραντεβού, και με δεύτερο τρέξιμο");
  assert.ok((await R.closeRequest(ra.id, "done", me)).ok); assert.equal((await P.addPortalFile(ua, { requestId: ra.id, kind: "content", file: { name: "αργά.csv", data: new TextEncoder().encode("a;b\n1;2\n") } })).ok, false); step("κλειστό αίτημα: δεν δέχεται αρχεία");

  // ---------- δοκιμή αρχείου (φάση 2) ----------
  const T = await import("../lib/suppliers/trials"), ExcelJS2 = (await import("exceljs")).default, { columnKey } = await import("../lib/suppliers/check");
  const Z = await make(6, "Ζήτα Ηλεκτρικά", "z@example.test", false, 8), uz = { name: "Επαφή 6", email: "z@example.test", supplierIds: [Z.id] };
  const own = await db.s1Item.findMany({ where: { supplierTrdr: Z.s1Trdr }, orderBy: { mtrl: "asc" } }), ean = (n: number) => { const x = String(520199100000 + n); return x + ((10 - ([...x].reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0) % 10)) % 10); };
  for (const [i, x] of own.entries()) await db.s1Item.update({ where: { mtrl: x.mtrl }, data: { barcode: ean(i), factoryCode: `ZT-${100 + i}` } });
  const made = await R.createRequests({ ...input, batchId: "batch-0006", supplierIds: [Z.id], kinds: ["prices", "content"] }, me); assert.ok(made.ok && made.results[0].id);
  const rz = made.results[0].id!;
  const book = async (rows: (string | number | null)[][], name = "Τιμές", more: Record<string, (string | number)[][]> = {}) => { const w = new ExcelJS2.Workbook(); w.addWorksheet(name).addRows(rows); for (const [k, v] of Object.entries(more)) w.addWorksheet(k).addRows(v); return new Uint8Array(await w.xlsx.writeBuffer()); };
  const rowsOf = (n = 8) => Array.from({ length: n }, (_, i) => [ean(i), `ZT-${100 + i}`, `Ζήτα Πλυντήριο ρούχων ZT-${100 + i}`, "Πλυντήρια ρούχων", 60, 499 + i, 350 + i, null] as (string | number | null)[]);
  const HEADS = ["Barcode", "Μοντέλο", "Ονομασία", "Κατηγορία", "Πλάτος (cm)", "Λιανική με ΦΠΑ", "Χονδρική", "Φωτογραφία"], dirty = rowsOf();
  dirty[1][0] = Number(ean(1).slice(0, 6) + "0000000"); dirty[2][4] = 595; dirty[3][5] = 300; dirty[4][0] = ean(5); dirty[6][7] = "http://127.0.0.1/secret.jpg";
  const file1 = await book([HEADS, ...dirty], "Τιμές", { "Όροι πληρωμής": [["Παράδοση σε 5 ημέρες"]] });
  for (const x of [await T.startTrial(ub, { requestId: rz, kind: "prices", name: "x.xlsx", data: file1 })]) assert.deepEqual(x, { ok: false, error: "Το αίτημα δεν βρέθηκε." });
  const [s1a, s1b] = await Promise.all([T.startTrial(uz, { requestId: rz, kind: "prices", name: "Τιμές Δεκεμβρίου.xlsx", data: file1 }), T.startTrial(uz, { requestId: rz, kind: "prices", name: "Τιμές Δεκεμβρίου.xlsx", data: file1 })]);
  assert.ok(s1a.ok && s1b.ok && s1a.id === s1b.id); const tid = s1a.id; step("δοκιμή: διπλό ανέβασμα του ίδιου αρχείου ανοίγει μία δοκιμή, ο Β δεν ανοίγει στο αίτημα του Ζ");
  const view = async () => (await T.loadTrial(uz, rz, tid))!;
  const one = async (rule: string) => { const g = (await view()).groups.find((x) => x.rule === rule); assert.ok(g, `λείπει το εύρημα ${rule}`); return g; };
  let v = await view(); assert.deepEqual([v.sheet, v.total, v.known, v.sheets.length], ["Τιμές", 8, 8, 2]);
  assert.deepEqual(v.groups.map((g) => g.rule).sort(), ["barcode", "price", "same-barcode", "size"]); assert.equal(v.ready, 4); step("ευρήματα: αλλοιωμένο και διπλό barcode, χιλιοστά, λιανική κάτω από χονδρική");
  assert.equal(await T.loadTrial(ub, rz, tid), null); assert.equal(await T.loadPreview(ub, rz, tid, 2), null); assert.equal(await T.trialExcel(ub, tid), null); assert.equal(await T.loadTrial(uz, ra.id, tid), null);
  for (const x of [await T.answerTrial(ub, tid, { sure: true }, "take"), await T.undoAnswers(ub, tid, ["x"]), await T.setColumn(ub, tid, 0, "ignore"), await T.setHeader(ub, tid, 1), await T.submitTrial(ub, tid, ""), await T.openSheet(ub, tid, "Τιμές")]) assert.deepEqual(x, { ok: false, error: "Το αίτημα δεν βρέθηκε." });
  assert.equal((await T.checkPhotos(ub, tid)).left, 0); assert.equal((await view()).ready, 4); step("ο Β δεν βλέπει, δεν απαντά, δεν κατεβάζει και δεν υποβάλλει τη δοκιμή του Ζ");
  await T.checkPhotos(uz, tid); assert.equal((await one("photo")).level, "ask"); step("σύνδεσμος φωτογραφίας προς εσωτερική διεύθυνση: δεν τον ανοίγουμε");
  const [p1, p2] = await Promise.all([T.answerTrial(uz, tid, { sure: true }, "take"), T.answerTrial(uz, tid, { ids: [(await one("price")).lines[0].id] }, "own", "549,00")]);
  assert.ok(p1.ok && p2.ok); v = await view(); assert.equal(v.answered, 3); assert.equal(v.ready, 5 + 1); step("δύο συνάδελφοι απαντούν μαζί: δεν χάνεται απάντηση");
  assert.ok((await T.undoAnswers(uz, tid, [v.answers.find((a) => a.after === "549")!.id])).ok); assert.equal((await view()).ready, 5); assert.ok((await T.answerTrial(uz, tid, { ids: [(await one("price")).lines[0].id] }, "keep")).ok); step("αναίρεση, και «κρατήστε το δικό μου»");
  const xl = new ExcelJS2.Workbook(); await xl.xlsx.load((await T.trialExcel(uz, tid))!.data.slice().buffer as ArrayBuffer);
  assert.equal(xl.getWorksheet("Τιμές")!.getCell("A3").value, ean(1)); assert.equal(xl.getWorksheet("Τιμές")!.getCell("E4").value, 59.5); assert.ok(xl.getWorksheet("Τι άλλαξε")); assert.equal(xl.getWorksheet("Όροι πληρωμής")!.getCell("A1").value, "Παράδοση σε 5 ημέρες"); step("διορθωμένο Excel: το δικό του αρχείο με τις αλλαγές και φύλλο «Τι άλλαξε»");
  const before2 = mails.length, sub = await Promise.all([T.submitTrial(uz, tid, "Τα υπόλοιπα αύριο"), T.submitTrial(uz, tid, "")]);
  assert.equal(sub.filter((x) => x.ok).length, 1); assert.equal(mails.length, before2 + 1); const f1 = await db.supplierFile.findMany({ where: { requestId: rz } }); assert.deepEqual(f1.map((x) => [x.rows, x.testId]), [[6, tid]]); assert.equal((await db.supplierRequest.findUniqueOrThrow({ where: { id: rz } })).status, "submitted"); step("υποβολή μόνο των έτοιμων, με διπλό πάτημα: ένα αρχείο, μία ειδοποίηση");
  assert.ok((await T.answerTrial(uz, tid, { ids: [(await one("same-barcode")).lines[0].id] }, "own", ean(4))).ok); const sub2 = await T.submitTrial(uz, tid, ""); assert.ok(sub2.ok); assert.equal(sub2.count, 1); step("δεύτερη υποβολή: φεύγει μόνο ό,τι δεν είχε φύγει");
  // προσωπικό
  const closed = (await T.staffTrials(rz, false))[0], full = (await T.staffTrials(rz, true))[0]; assert.ok(!JSON.stringify(closed).includes("300")); assert.ok(closed.answers.some((a) => a.hidden)); assert.ok(JSON.stringify(full).includes("300")); step("χωρίς το δικαίωμα των τιμών: τα ευρήματα τιμών φαίνονται χωρίς ποσά");
  assert.equal((await T.propose(tid, { cell: "F2", after: "450", why: "Παλιά τιμή" }, me, false)).ok, false); assert.equal((await T.propose(tid, { cell: "A99", after: "x", why: "Δεν υπάρχει" }, me, true)).ok, false);
  assert.ok((await T.propose(tid, { cell: "c2", after: "Ζήτα Πλυντήριο ρούχων ZT-100, 9 κιλά", why: "Να φαίνονται τα κιλά" }, me, false)).ok); const mineG = await one("ours"); assert.equal(mineG.lines[0].by, me.name); assert.ok((await T.answerTrial(uz, tid, { ids: [mineG.lines[0].id] }, "take")).ok); const sub3 = await T.submitTrial(uz, tid, ""); assert.equal(sub3.count, 1); step("δική μας πρόταση: τη δέχεται, και η γραμμή ξαναφεύγει διορθωμένη");
  const last = await db.supplierFile.findFirstOrThrow({ where: { requestId: rz }, orderBy: { createdAt: "asc" } }), hub = await T.openInHub(last.id, staff.id), hub2 = await T.openInHub(last.id, staff.id); assert.ok(hub.ok && hub2.ok && hub.id === hub2.id);
  const { loadDraft, draftFile } = await import("../lib/catalog/import-hub/drafts"), { readWorkbook } = await import("../lib/catalog/foreign-import/read"), { decodeTarget } = await import("../lib/catalog/foreign-import/ui-core"), { toRows } = await import("../lib/catalog/foreign-import/core");
  const dr = (await loadDraft(hub.id))!, st = dr.state as { sheetIdx: number; headerRow: number; cols: Record<string, string>; labels: Record<string, string> }, df = (await draftFile(hub.id))!, m = (await readWorkbook(new Uint8Array(df.fileData).buffer as ArrayBuffer, df.fileName)).sheets[st.sheetIdx].matrix;
  const got = toRows(m, st.headerRow, { columns: Object.fromEntries(Object.entries(st.cols).map(([c, k]) => [c, decodeTarget(k, st.labels[c])])), brandMap: {}, categoryMap: {} }).filter((r) => r.fields.barcode);
  assert.equal(got.length, 6); assert.equal(got.find((r) => r.fields.factoryCode === "ZT-101")?.fields.barcode, ean(1)); assert.equal(got.find((r) => r.fields.factoryCode === "ZT-102")?.fields.widthCm, "59,5"); step("Κέντρο εισαγωγής: ανοίγει με τις στήλες έτοιμες και διαβάζει τις διορθωμένες τιμές, μία φορά ανά αρχείο");
  await db.importDraft.deleteMany({ where: { id: hub.id } });
  // στήλες που θυμάται, όρια, καθάρισμα
  const odd = (n: number) => book([["EAN", "Κωδ", "ABC"], ...rowsOf(n).map((r) => [r[0], r[1], r[5]])]), o1 = await T.startTrial(uz, { requestId: rz, kind: "prices", name: "άλλο.xlsx", data: await odd(7) }); assert.ok(o1.ok);
  assert.equal((await T.setColumn(uz, o1.id, 2, "<b>")).ok, false); assert.ok((await T.setColumn(uz, o1.id, 2, "rrp")).ok); const o2 = await T.startTrial(uz, { requestId: rz, kind: "prices", name: "άλλο 2.xlsx", data: await odd(6) }); assert.ok(o2.ok);
  const c2 = (await T.loadTrial(uz, rz, o2.id))!.columns[2]; assert.deepEqual([c2.key, c2.unsure], ["rrp", false]); assert.equal(await db.importMapping.count({ where: { headerSignature: { contains: "abc" } } }), 0); assert.equal(columnKey({ kind: "rrp" }), "rrp"); step("θυμάται τι είναι κάθε στήλη για αυτόν τον προμηθευτή, όχι για όλους");
  const bad1 = await T.startTrial(uz, { requestId: rz, kind: "prices", name: "χαλασμένο.xlsx", data: new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3]) }); assert.ok(!bad1.ok && bad1.plain); const bad2 = await T.startTrial(uz, { requestId: rz, kind: "prices", name: "παλιό.xls", data: new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]) }); assert.ok(!bad2.ok && bad2.plain); step("αρχείο που δεν διαβάζεται: το λέει, και μπορεί να σταλεί χωρίς έλεγχο");
  for (let i = 0; i < 2; i++) await T.startTrial(uz, { requestId: rz, kind: "prices", name: `μικρό ${i}.csv`, data: new TextEncoder().encode(`Barcode;Μοντέλο\n${ean(i)};ZT-${i}\n`) });
  assert.equal(await db.supplierTest.count({ where: { requestId: rz, data: { not: null } } }), 3); assert.ok(await T.trialExcel(uz, tid)); step("κρατάμε το αρχείο μόνο στις τρεις τελευταίες δοκιμές, το διορθωμένο Excel βγαίνει πάντα");
  await db.supplierTest.createMany({ data: Array.from({ length: 30 }, (_, i) => ({ requestId: rz, kind: "prices", name: "x", size: 1, hash: `h${i}`, sheet: "x", sheets: [], headerRow: 0, cells: [], columns: {}, byName: "x" })) }); const over = await T.startTrial(uz, { requestId: rz, kind: "prices", name: "n.csv", data: new TextEncoder().encode("Barcode;b\n1;2\n") }); assert.ok(!over.ok && /πολλές δοκιμές/.test(over.error)); step("έως 30 δοκιμές την ώρα");
  await db.supplierTest.deleteMany({ where: { requestId: rz, name: "x" } }); await T.pruneTrials(); assert.ok((await db.supplierTest.count({ where: { requestId: rz } })) > 0); await T.pruneTrials(new Date(Date.now() + 91 * 864e5)); assert.equal(await db.supplierTest.count({ where: { requestId: rz } }), 0); assert.ok((await db.supplierFile.count({ where: { requestId: rz } })) > 0); step("μετά από 90 ημέρες σβήνονται οι δοκιμές, όχι τα αρχεία που υπέβαλε");

  // ---------- Excel ----------
  const ExcelJS = (await import("exceljs")).default, wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsx.buffer as ArrayBuffer);
  const ws = wb.worksheets[0], head = (ws.getRow(1).values as string[]).slice(1);
  assert.equal(ws.rowCount, 13); assert.equal(head[0], "Κωδικός είδους"); assert.ok(head.includes("Λιανική με ΦΠΑ (€)"));
  assert.ok(String(ws.getCell("B2").value).startsWith("0"), "το barcode κρατά το μηδέν μπροστά"); assert.equal(ws.getRow(2).getCell(head.indexOf("Χονδρική χωρίς ΦΠΑ (€)") + 1).value, null); step("Excel: όλα τα προϊόντα του, καμία δική μας τιμή, barcode ως κείμενο");

  // ---------- συγχρονισμός SoftOne, με ψεύτικες απαντήσεις (Windows-1253, όπως οι πραγματικές) ----------
  Object.assign(process.env, { S1_URL: "http://s1.test/s1services", S1_APP_ID: "1", S1_USERNAME: "dokimi", S1_PASSWORD: "dokimi" });
  const iconv = (await import("iconv-lite")).default, realFetch = globalThis.fetch, asked: string[] = [];
  const moved = (await db.s1Item.findFirstOrThrow({ where: { supplierTrdr: A.s1Trdr } })).mtrl;
  let trdr = [[A.s1Trdr, "P1", A.name, "", "a@example.test; times@example.test", ""], [B.s1Trdr, "P2", B.name, "", "neo-b@example.test", "2109999999"], [D.s1Trdr, "P4", D.name, "", "d@example.test", ""], [9_900_009, "P9", "Ζήτα Νέος", "", "", ""]];
  globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
    if (!String(u).startsWith("http://s1.test/")) return realFetch(u, init);
    const b = JSON.parse(String(init?.body)), service = String(b.service ?? b.SERVICE); asked.push(service);
    const data = service !== "GetTable" ? { clientID: "x" } : b.TABLE === "TRDR" ? { data: trdr } : { data: (b.FILTER.match(/\d+/g) as string[]).map(Number).filter((m) => m >= 9_900_000).map((m) => [m, m === moved ? B.s1Trdr : owner.get(m)]) };
    return new Response(new Uint8Array(iconv.encode(JSON.stringify({ success: true, ...data }), "win1253")));
  }) as typeof fetch;
  const owner = new Map((await db.s1Item.findMany({ where: { mtrl: { gte: 9_900_000 } }, select: { mtrl: true, supplierTrdr: true } })).map((i) => [i.mtrl, i.supplierTrdr]));
  const { syncSupplierLinks } = await import("../lib/suppliers/softone");
  await db.supplierContact.updateMany({ where: { supplierId: D.id }, data: { email: "diko-mas@example.test", source: "staff", active: false } });
  const s1 = await syncSupplierLinks(), s2 = await syncSupplierLinks();
  const mails2 = async (id: string) => (await db.supplierContact.findMany({ where: { supplierId: id, active: true }, orderBy: { email: "asc" } })).map((c) => c.email);
  assert.ok((await mails2(A.id)).includes("times@example.test")); assert.ok((await mails2(B.id)).includes("neo-b@example.test")); assert.ok(!(await mails2(B.id)).includes("b@example.test"));
  assert.equal((await db.supplier.findFirstOrThrow({ where: { s1Trdr: 9_900_009 } })).name, "Ζήτα Νέος"); assert.equal((await db.s1Item.findUniqueOrThrow({ where: { mtrl: moved } })).supplierTrdr, B.s1Trdr);
  assert.equal(await db.supplierContact.count({ where: { supplierId: D.id, email: "diko-mas@example.test", source: "staff", active: false } }), 1);
  assert.equal(s1.newContacts, 3); assert.equal(s2.newContacts + s2.stale, 0); assert.ok(asked.every((x) => ["login", "authenticate", "gettable"].includes(x.toLowerCase())), "μόνο ανάγνωση");
  step("SoftOne: νέα και παλιά email, αλλαγή προμηθευτή σε προϊόν, δεύτερο τρέξιμο δεν αλλάζει τίποτα, καμία εγγραφή εκεί");
  trdr = []; await assert.rejects(syncSupplierLinks()); assert.ok((await mails2(A.id)).length > 0); step("SoftOne χωρίς απάντηση: σταματά, δεν χάνονται επαφές");
  globalThis.fetch = realFetch;
  await db.setting.deleteMany({ where: { section: "softone.session" } });

  if (!process.argv.includes("--keep")) await wipe();
  await db.$disconnect(); smtp.close();
  console.log("\nΌλα σωστά.");
}
main().catch((e) => { console.error(e); process.exit(1); });
