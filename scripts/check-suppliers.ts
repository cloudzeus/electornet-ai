/**
 * Έλεγχος της Διαχείρισης Προμηθειών από άκρη σε άκρη, ΜΟΝΟ σε τοπική βάση, με ψεύτικο SMTP που κρατά τα emails.
 *   DATABASE_URL=postgresql://…@127.0.0.1:…/… npx tsx --conditions=react-server scripts/check-suppliers.ts
 * Με --keep αφήνει τα δοκιμαστικά δεδομένα, για να δει κανείς τις οθόνες.
 */
import assert from "node:assert/strict";
import { SECTION_TITLE } from "@/lib/catalog/foreign-import/plan-core";
import { ignoreCols, ignoreRows, loadFileDetail, restoreRows } from "@/lib/suppliers/file-detail";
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
    await db.importJob.deleteMany({ where: { fileName: { contains: "dokimi-" } } }); await db.importDraft.deleteMany({ where: { fileName: { contains: "dokimi-" } } }); await db.importWrite.deleteMany({ where: { jobId: "tpl-dokimi" } });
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
  const closed = (await T.staffTrials(rz, false))[0], full = (await T.staffTrials(rz, true))[0]; { const j = JSON.stringify(closed), i = j.indexOf("300"); assert.ok(i < 0, j.slice(Math.max(0, i - 90), i + 40)); } assert.ok(closed.answers.some((a) => a.hidden)); assert.ok(JSON.stringify(full).includes("300")); step("χωρίς το δικαίωμα των τιμών: τα ευρήματα τιμών φαίνονται χωρίς ποσά");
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

  // ---------- φωτογραφίες (φάση 3) ----------
  const F = await import("../lib/suppliers/photos"), sharp = (await import("sharp")).default, netFetch = globalThis.fetch;
  let cdnDown = false; const cdn = new Set<string>(), feeds = new Map<string, () => Response>();
  globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
    const at = String(u);
    if (at.startsWith("https://storage.bunnycdn.com/")) { if (init?.method === "PUT" && !cdnDown) cdn.add(at); return new Response(null, { status: cdnDown ? 500 : 201 }); }
    if (at.startsWith("https://example.com/")) return feeds.get(at)?.() ?? new Response(null, { status: 404 });
    return netFetch(u, init);
  }) as typeof fetch;
  await saveSetting("bunny", { enabled: true, cdnUrl: "https://cdn.example.test", storageZone: "dokimi" }, { storagePassword: "dokimi" }, null);
  const H = await make(7, "Ήτα Συσκευές", "h@example.test", false, 5), uh = { name: "Επαφή 7", email: "h@example.test", supplierIds: [H.id] };
  const hItems = await db.s1Item.findMany({ where: { supplierTrdr: H.s1Trdr }, orderBy: { mtrl: "asc" } });
  for (const [i, x] of hItems.entries()) await db.s1Item.update({ where: { mtrl: x.mtrl }, data: { barcode: ean(50 + i), factoryCode: `HT${100 + i}X` } });
  const mh = await R.createRequests({ ...input, batchId: "batch-0007", supplierIds: [H.id], kinds: ["photos", "prices"] }, me); assert.ok(mh.ok && mh.results[0].id); const rh = mh.results[0].id!;
  /** Χρωματιστό σχήμα σε φόντο· άλλο `seed` = άλλη εικόνα. */
  const pic = async (seed: number, side = 1200, bg = "#ffffff") => { const w = Math.round(side / 4 + (seed * 37) % (side / 4)); return new Uint8Array(await sharp({ create: { width: side, height: side, channels: 3, background: bg } }).composite([{ input: { create: { width: w, height: side / 2, channels: 3, background: { r: (seed * 70) % 200, g: (seed * 30) % 200, b: 90 } } }, left: (seed % 4) * Math.round(side / 8), top: (seed % 3) * Math.round(side / 8) }]).jpeg().toBuffer()); };
  const add = (path: string, data: Uint8Array, u = uh) => F.addPhoto(u, { requestId: rh, path, data });
  const main0 = await pic(1), nope = { ok: false, error: "Το αίτημα δεν βρέθηκε." };
  assert.deepEqual(await add("HT100X_1.jpg", main0, ua), nope);
  const dbl = await Promise.all([add("HT100X_1.jpg", main0), add("HT100X_1.jpg", main0)]); assert.ok(dbl.every((x) => x.ok)); assert.equal(dbl.filter((x) => x.ok && x.dup).length, 1); assert.equal(await db.supplierPhoto.count({ where: { requestId: rh } }), 1); step("φωτογραφία δύο φορές μαζί: μπαίνει μία, ο Α δεν ανεβάζει στο αίτημα του Η");
  for (const [n, d] of [["HT100X_2.jpg", await pic(2, 1200, "#1d3a6e")], [`Φωτογραφίες/${ean(51)}/a.jpg`, await pic(3)], ["IMG_2043.jpg", await pic(4)], ["HT102X_1.png", await pic(5, 600)]] as [string, Uint8Array][]) assert.deepEqual(await add(n, d), { ok: true }, n);
  for (const [n, d, why] of [["HT103X.jpg", await pic(6, 300), /πολύ μικρή/], ["HT103X.jpg", new TextEncoder().encode("<html>όχι εικόνα"), /Δεν ανοίγει/], ["λίστα.pdf", main0, /JPG, PNG/]] as [string, Uint8Array, RegExp][]) { const r = await add(n, d); assert.ok(!r.ok && why.test(r.error), n); } step("μικρή, χαλασμένη ή άλλου τύπου: δεν μπαίνει, λέει γιατί");
  const pb = async () => (await F.portalPhotos(uh, rh))!; let b0 = await pb();
  const gid = (i: number) => String(hItems[i].mtrl), g0 = b0.groups.find((g) => g.item === gid(0))!;
  assert.deepEqual(g0.photos.map((x) => x.tag), ["main", "scene"]); assert.ok(b0.groups.some((g) => g.item === gid(1))); assert.deepEqual(b0.groups.find((g) => g.item === gid(2))!.photos.map((x) => x.tag), ["small"]); assert.deepEqual(b0.ask.map((x) => x.name), ["IMG_2043.jpg"]); step("αντιστοίχιση από μοντέλο, από barcode στον φάκελο, και ερώτηση για όσες δεν λένε τίποτα");
  const askId = b0.ask[0].id, zItem = String(own[0].mtrl);
  assert.equal(await F.portalPhotos(ua, rh), null); assert.equal(await F.portalPhotoBytes(ua, askId, true), null); assert.ok(await F.portalPhotoBytes(uh, askId, true)); assert.deepEqual(await F.removePhotos(ua, rh, [askId]), nope); assert.deepEqual(await F.submitPhotos(ua, rh, ""), nope); assert.deepEqual(await F.placePhotos(ua, rh, [askId], { item: gid(3) }), nope);
  assert.equal((await F.placePhotos(uh, rh, [askId], { item: zItem })).ok, false); assert.ok((await F.placePhotos(uh, rh, [askId], { item: gid(3) })).ok); step("ο Α δεν βλέπει, δεν σβήνει και δεν υποβάλλει φωτογραφίες του Η· προϊόν άλλου προμηθευτή δεν διαλέγεται");
  await add("DSC_9.jpg", await pic(7)); const nb = mails.length, sp = await Promise.all([F.submitPhotos(uh, rh, "Έρχονται κι άλλες"), F.submitPhotos(uh, rh, "")]);
  assert.equal(sp.filter((x) => x.ok).length, 1); assert.equal(mails.length, nb + 1); assert.equal((await db.supplierRequest.findUniqueOrThrow({ where: { id: rh } })).status, "submitted"); assert.deepEqual(await F.photoCounts(rh), { new: 1, sent: 5, used: 0, rejected: 0 }); step("υποβολή με διπλό πάτημα: μία ειδοποίηση, όσες δεν έχουν προϊόν μένουν στη σελίδα του");
  assert.equal((await F.removePhotos(uh, rh, [g0.photos[0].id])).ok, false);
  const sb = (await F.staffPhotos(rh, H.s1Trdr)).board!; assert.equal(sb.ask.length, 0); assert.equal(sb.groups.flatMap((g) => g.photos).length, 5);
  const ids0 = g0.photos.map((x) => x.id), p0 = await db.product.findUniqueOrThrow({ where: { erpCode: gid(0) } }), med = () => db.media.findMany({ where: { productId: p0.id, hidden: false }, orderBy: { sortNo: "asc" } }), was = (await med()).length;
  assert.equal((await F.attachPhotos(rh, zItem, ids0, true, me)).ok, false);
  cdnDown = true; const realErr = console.error; console.error = () => {}; assert.equal((await F.attachPhotos(rh, gid(0), ids0, true, me)).ok, false); console.error = realErr; cdnDown = false; assert.equal((await med()).length, was); assert.equal((await F.photoCounts(rh)).sent, 5); step("CDN που δεν απαντά: οι φωτογραφίες ξαναγυρνούν προς έγκριση, το προϊόν δεν αλλάζει");
  assert.equal(cdn.size, 0, "τίποτα στο CDN πριν την έγκριση"); const at2 = await Promise.all([F.attachPhotos(rh, gid(0), ids0, true, me), F.attachPhotos(rh, gid(0), ids0, true, me)]); assert.ok(at2.some((x) => x.ok)); const m0 = await med(); assert.equal(m0.length, was + 2); assert.ok(m0[0].url.startsWith("https://cdn.example.test/")); assert.equal(await db.supplierPhoto.count({ where: { requestId: rh, status: "used", data: null } }), 2); step("έγκριση από δύο μαζί: κάθε φωτογραφία μπαίνει μία φορά, πρώτη η κύρια");
  const small = b0.groups.find((g) => g.item === gid(2))!.photos[0].id; assert.ok((await F.rejectPhotos(rh, [small], "Είναι μικρή ή θολή", me)).ok); b0 = await pb(); assert.deepEqual(b0.rejected.map((x) => x.why), ["Είναι μικρή ή θολή"]); const re2 = await add("HT102X_1.png", await pic(5, 600)); assert.ok(!re2.ok && /Είναι μικρή ή θολή/.test(re2.error)); assert.ok((await F.rejectPhotos(rh, [small], null, me)).ok); assert.equal((await F.photoCounts(rh)).rejected, 0); step("απόρριψη: ο προμηθευτής βλέπει γιατί, η ίδια δεν ξαναμπαίνει, και αναιρείται");
  await db.supplierPhoto.update({ where: { id: small }, data: { status: "used", decidedAt: new Date(Date.now() - 3600_000) } }); await F.staffPhotos(rh, H.s1Trdr); assert.equal((await db.supplierPhoto.findUniqueOrThrow({ where: { id: small } })).status, "sent"); step("server που σταμάτησε στη μέση: η φωτογραφία ξαναγυρνά προς έγκριση");

  // ---------- XML (φάση 3) ----------
  const L = await import("../lib/suppliers/feed"), HOST = "https://example.com", key = "kleidi-dokimis"; // μόνο το όνομα ψάχνεται στο DNS, το fetch είναι ψεύτικο
  const item = (i: number, price: string, more = "") => `<product><id>${i}</id><name><![CDATA[Ήτα Πλυντήριο ρούχων HT${100 + i}X]]></name><ean>${ean(50 + i)}</ean><mpn>HT${100 + i}X</mpn><price_with_vat>${price}</price_with_vat><category><![CDATA[Πλυντήρια ρούχων]]></category><link>https://example.test/${i}</link><stock>Y</stock>${more}</product>`;
  const xml = `<?xml version="1.0" encoding="UTF-8"?><store><products>${item(0, "499,00")}${item(1, "τηλεφωνήστε")}${item(2, "520,00")}${item(3, "530,00")}</products></store>`;
  feeds.set(`${HOST}/feed.xml?key=${key}`, () => new Response(xml, { headers: { "content-type": "text/xml" } })); feeds.set(`${HOST}/fakelos`, () => new Response("<!doctype html><html><body>Φάκελος</body></html>", { headers: { "content-type": "text/html" } })); feeds.set(`${HOST}/kleidomeno.xml`, () => new Response("", { status: 401 })); feeds.set(`${HOST}/vomva.xml`, () => new Response(`<!DOCTYPE x [<!ENTITY a "aaaa">]><products><product><name>&a;</name></product></products>`, { headers: { "content-type": "text/xml" } }));
  const go = (url: string, u = uh) => L.startFromLink(u, { requestId: rh, kind: "prices", url });
  assert.deepEqual(await go(`${HOST}/feed.xml?key=${key}`, ua), nope); for (const [u, why] of [[`${HOST}/fakelos`, /κοινός φάκελος/], [`${HOST}/kleidomeno.xml`, /Ανεβάστε το ίδιο/], [`${HOST}/vomva.xml`, /./], ["http://127.0.0.1/x.xml", /./], ["ftp://x", /https/]] as [string, RegExp][]) { const r = await go(u); assert.ok(!r.ok && why.test(r.error), u); assert.ok(!/fetch failed|Error/.test(r.error), r.error); } step("σύνδεσμος: φάκελος, κωδικός, εσωτερική διεύθυνση και παγίδα στο XML δεν ανοίγουν, με λόγια που βοηθούν");
  const x1 = await go(`${HOST}/feed.xml?key=${key}`); assert.ok(x1.ok); const xv = (await T.loadTrial(uh, rh, x1.id))!; assert.deepEqual([xv.feed, xv.live, xv.total, xv.known, xv.ready], [true, true, 4, 4, 3]); assert.deepEqual(xv.columns.map((c) => c.key), ["ignore", "field:name", "field:barcode", "field:factoryCode", "rrp", "category", "ignore", "ignore"]); assert.match(xv.groups.find((g) => g.level === "ask")!.lines[0].cell, /^price_with_vat, προϊόν 2$/);
  assert.ok(!JSON.stringify([xv, await T.staffTrials(rh, true)]).includes(key)); assert.equal((await go(`${HOST}/feed.xml?key=${key}`) as { id: string }).id, x1.id); step("XML από σύνδεσμο: ίδιος έλεγχος, θέση με πεδίο και προϊόν, και το κλειδί της διεύθυνσης δεν βγαίνει σε καμία οθόνη");
  assert.equal((await T.setEvery(ua, x1.id, "week")).ok, false); assert.equal((await T.setEvery(uh, x1.id, "χ")).ok, false); assert.ok((await T.setEvery(uh, x1.id, "week")).ok); assert.equal((await T.propose(x1.id, { cell: "B2", after: "Χ", why: "Δοκιμή" }, me, true)).ok, false); assert.equal((await T.loadPreview(uh, rh, x1.id, 2))!.p.price?.cell, "price_with_vat");
  const up1 = await T.startTrial(uh, { requestId: rh, kind: "prices", name: "δικό μου.xml", data: new TextEncoder().encode(xml.replace("520,00", "525,00")) }); assert.ok(up1.ok); assert.equal((await T.loadTrial(uh, rh, up1.id))!.live, false);
  const xs = await T.submitTrial(uh, x1.id, ""); assert.equal(xs.count, 3); const xf = await db.supplierFile.findFirstOrThrow({ where: { requestId: rh, testId: x1.id } }); assert.match(xf.name, /\.xlsx$/); assert.ok(!xf.name.includes(key)); const xh = await T.openInHub(xf.id, staff.id); assert.ok(xh.ok);
  const xd = (await loadDraft(xh.id))!, xt = xd.state as typeof st, xdf = (await draftFile(xh.id))!, xm = (await readWorkbook(new Uint8Array(xdf.fileData).buffer as ArrayBuffer, xdf.fileName)).sheets[xt.sheetIdx].matrix, xr = toRows(xm, xt.headerRow, { columns: Object.fromEntries(Object.entries(xt.cols).map(([c, k]) => [c, decodeTarget(k, xt.labels[c])])), brandMap: {}, categoryMap: {} }).filter((r) => r.fields.barcode);
  assert.deepEqual(xr.map((r) => r.fields.factoryCode), ["HT100X", "HT102X", "HT103X"]); await db.importDraft.deleteMany({ where: { id: xh.id } }); step("XML: φεύγουν τα έτοιμα και ανοίγουν σωστά στο Κέντρο εισαγωγής");

  // ---------- «τα προϊόντα σας ενημερώθηκαν» (φάση 3) ----------
  const K = await import("../lib/suppliers/finish"), soon = addWorkingDays(today, 4), reqH = () => db.supplierRequest.findUniqueOrThrow({ where: { id: rh } }); let fx = await K.finishFacts(rh);
  assert.deepEqual([fx.count, fx.left, fx.what, fx.items.length], [3, 1, "τιμές και φωτογραφίες", 0 + fx.items.length]); assert.equal((await K.finishRequest(rh, { count: 0, keepUntil: null }, me)).ok, false);
  down = true; assert.equal((await K.finishRequest(rh, { count: 3, keepUntil: null }, me)).ok, false); down = false; assert.equal((await reqH()).status, "submitted"); assert.equal((await reqH()).closedAt, null); step("το email δεν έφυγε: το αίτημα μένει όπως ήταν");
  const nk = mails.length, kk = await Promise.all([K.finishRequest(rh, { count: 3, keepUntil: soon }, me), K.finishRequest(rh, { count: 3, keepUntil: soon }, me)]); assert.equal(kk.filter((x) => x.ok).length, 1); assert.equal(mails.length, nk + 1); assert.equal((await reqH()).status, "needs-fix");
  const after = (await T.loadTrial(uh, rh, x1.id))!; assert.deepEqual([after.sent, after.toSend, after.open], [3, 0, true]); step("«ενημερώθηκαν, μένουν κι άλλα»: ένα email, και δεν του ξαναζητάμε όσα έχει στείλει");
  assert.ok((await T.answerTrial(uh, x1.id, { ids: [after.groups.find((g) => g.level === "ask")!.lines[0].id] }, "own", "510")).ok); assert.equal((await T.submitTrial(uh, x1.id, "")).count, 1); fx = await K.finishFacts(rh); assert.deepEqual([fx.count, fx.left], [4, 0]); const prev = await K.previewFinish(rh, { count: 4, keepUntil: null }, me); assert.ok("html" in prev && prev.html.includes("4 προϊόντα")); assert.ok((await K.finishRequest(rh, { count: 4, keepUntil: null }, me)).ok); assert.equal((await reqH()).status, "done"); assert.deepEqual(await add("HT103X_2.jpg", await pic(8)), { ok: false, error: (await add("HT103X_2.jpg", main0) as { error: string }).error }); step("ολοκλήρωση: φεύγει το email και το αίτημα κλείνει");
  await F.prunePhotos(new Date(Date.now() + 91 * 864e5)); assert.deepEqual(await F.photoCounts(rh), { new: 0, sent: 3, used: 2, rejected: 0 }); assert.equal(await db.supplierPhoto.count({ where: { requestId: rh, data: { not: null } } }), 0); step("μετά από 90 ημέρες φεύγουν όσες δεν υποβλήθηκαν και τα μεγάλα αρχεία των κλειστών αιτημάτων");
  globalThis.fetch = netFetch; await db.setting.deleteMany({ where: { section: "bunny" } }); await db.mediaAsset.deleteMany({ where: { url: { startsWith: "https://cdn.example.test/" } } });

  // ---------- Excel ----------
  const ExcelJS = (await import("exceljs")).default, wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsx.buffer as ArrayBuffer);
  const ws = wb.worksheets[0], head = (ws.getRow(1).values as string[]).slice(1);
  assert.equal(ws.rowCount, 13); assert.equal(head[0], "Κωδικός είδους"); assert.ok(head.includes("Λιανική με ΦΠΑ (€)"));
  assert.ok(String(ws.getCell("B2").value).startsWith("0"), "το barcode κρατά το μηδέν μπροστά"); assert.equal(ws.getRow(2).getCell(head.indexOf("Χονδρική χωρίς ΦΠΑ (€)") + 1).value, null); step("Excel: όλα τα προϊόντα του, καμία δική μας τιμή, barcode ως κείμενο");

  // ---------- νέα προϊόντα, από προμηθευτή που δεν του λείπει τίποτα ----------
  const sentBefore = mails.length, mn = await R.createRequests({ ...input, batchId: "batch-0008", supplierIds: [D.id], kinds: ["photos", "new"] }, me); assert.ok(mn.ok && mn.results[0].id);
  const rn = mn.results[0].id!, ud = { name: "Επαφή 4", email: "d@example.test", supplierIds: [D.id] }, { hasPrices } = await import("../lib/suppliers/core");
  assert.deepEqual((await db.supplierRequest.findUniqueOrThrow({ where: { id: rn } })).needs, [{ kind: "new" }]); assert.equal(mails.length, sentBefore + 1);
  const tn = await T.startTrial(ud, { requestId: rn, kind: "new", name: "Νέα μοντέλα.xlsx", data: await book([["Barcode", "Μοντέλο", "Ονομασία", "Χονδρική"], [ean(700), "NEO-700", "Πλυντήριο ρούχων NEO-700", 310], [ean(701), "NEO-701", "Πλυντήριο ρούχων NEO-701", 330]]) }); assert.ok(tn.ok);
  const vn = (await T.loadTrial(ud, rn, tn.id))!; assert.deepEqual([vn.total, vn.known, vn.ready], [2, 0, 2]); assert.ok((await T.submitTrial(ud, tn.id, "")).ok);
  const fn = await db.supplierFile.findFirstOrThrow({ where: { requestId: rn } }); assert.deepEqual([fn.kind, fn.rows, hasPrices(fn.kind)], ["new", 2, true]);
  assert.equal((await K.finishFacts(rn)).what, ""); // όχι «με τις νέες τιμές» για προϊόντα που μόλις μπήκαν
  step("νέα προϊόντα: ζητιούνται και όταν δεν λείπει τίποτα, οι άγνωστοι κωδικοί περνούν, το αρχείο μένει κλειδωμένο όπως ο τιμοκατάλογος");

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

  // η σελίδα «Προμηθευτές» και το «Έλεγξε ξανά»: στάδια και επόμενο βήμα για όλους, και ο νέος έλεγχος δεν πειράζει ό,τι απάντησε ο προμηθευτής
  const { loadOverview } = await import("../lib/suppliers/overview"), { recheckFiles, recheckPhotos } = await import("../lib/suppliers/recheck"), { gapsCached } = await import("../lib/suppliers/board");
  gapsCached.reset();
  const overviewRows = (await loadOverview(true)).rows;
  assert.ok(overviewRows.length >= 6 && overviewRows.every((r) => r.flow.length === 6 && r.now && ["us", "them", "ok"].includes(r.state) && r.problems === r.probs.reduce((n, p) => n + p.n, 0)));
  if (process.env.SHOW) console.log(overviewRows.map((r) => [r.name, r.state, r.now, r.problems, r.flow.map((f) => f.kind).join(",")].join(" | ")).join("\n"));
  const kept = () => db.supplierTest.findMany({ where: { request: { supplierId: H.id } }, orderBy: { id: "asc" }, select: { id: true, answers: true, sentRows: true, columns: true } }), keptBefore = await kept();
  const rfiles = await recheckFiles(H.id, true); for (let i = 0, left = rfiles.left; left > 0 && i < 10; i++) left = (await recheckFiles(H.id, false)).left;
  assert.deepEqual(await kept(), keptBefore); assert.deepEqual(await recheckPhotos(H.id, me.id), { checked: 0, broken: 0 });
  assert.ok(overviewRows.some((r) => r.id === H.id) && (await loadOverview(true)).rows.find((r) => r.id === H.id)!.checked);
  step("σελίδα «Προμηθευτές»: στάδια και επόμενο βήμα για όλους· το «Έλεγξε ξανά» κρατά τις απαντήσεις του προμηθευτή");

  // εισαγωγές από αρχείο του Κέντρου εισαγωγής: δένονται με προμηθευτή από τα είδη τους, αλλιώς από τη μάρκα στο όνομα
  const hItem = (await db.s1Item.findFirstOrThrow({ where: { supplierTrdr: H.s1Trdr }, orderBy: { mtrl: "asc" } })).mtrl, bytes = Buffer.from("x");
  const planRow = (rowNo: number, status: string, more: object = {}) => ({ rowNo, title: `Γραμμή ${rowNo}`, code: `KOD-${rowNo}`, status, changes: [], media: 0, warnings: [], ...more });
  const job = (fileName: string, status: string, plan: object[], counts: object) => db.importJob.create({ data: { fileName, status, rows: { foreign: [], plan } as object, counts: counts as object, createdById: staff.id } });
  const half = await job("dokimi-ita.xlsx", "draft", [planRow(1, "update", { mtrl: hItem }), planRow(2, "update", { mtrl: hItem }), planRow(3, "problem", { problem: "Δεν βρέθηκε κατηγορία" })], { update: 2, new: 0, problem: 1 });
  await job("dokimi-perase.xlsx", "applied", [planRow(1, "update", { mtrl: hItem })], { update: 1, applied: { done: 1, waiting: 0, pending: 0, errors: 0 } });
  await job("XML · dokimi-feed", "applied", [planRow(1, "update", { mtrl: hItem })], { update: 1, applied: { done: 1 } });
  const draft = (fileName: string, step: number) => db.importDraft.create({ data: { fileName, fileType: "xlsx", fileSize: 1, fileHash: fileName, fileData: bytes, state: { v: 1, sheetIdx: 0, headerRow: 0 }, step, updatedById: staff.id } });
  await draft("dokimi-agnosto.csv", 2); const named = await draft("dokimi- Ήτα τιμοκατάλογος.xlsx", 3);
  await db.importWrite.create({ data: { jobId: "tpl-dokimi", mtrl: hItem, field: "name", before: "α", after: "β", staffId: staff.id, fileName: "dokimi-template.xlsx" } });
  const withFiles = await loadOverview(true), hRow = withFiles.rows.find((r) => r.id === H.id)!, fileOf = (n: string) => hRow.files.find((f) => f.name === n);
  assert.deepEqual([fileOf("dokimi-ita.xlsx")?.kind, fileOf("dokimi-ita.xlsx")?.act.href, fileOf("dokimi-ita.xlsx")?.jobId], ["stuck", `/admin/catalog/templates/import?job=${half.id}`, half.id]);
  assert.ok(hRow.probs.some((p) => p.n === 1 && p.text === "γραμμή του «dokimi-ita.xlsx» δεν περνά" && p.rows[0]?.[2] === "Δεν βρέθηκε κατηγορία"));
  assert.deepEqual([fileOf("dokimi-perase.xlsx")?.kind, fileOf("dokimi-perase.xlsx")?.text, fileOf("dokimi-template.xlsx")?.text], ["done", "πέρασε 1 είδος", "δικό μας αρχείο, άλλαξε 1 είδος"]);
  assert.deepEqual([fileOf(named.fileName)?.act.href, fileOf(named.fileName)?.meta.includes("όνομα του αρχείου")], [`/admin/catalog/templates/import?draft=${named.id}`, true]);
  assert.ok(!hRow.files.some((f) => f.name.startsWith("XML · ")) && hRow.under.includes("Αρχεία εισαγωγής: 4") && hRow.problems === hRow.probs.reduce((n, p) => n + p.n, 0));
  assert.deepEqual(withFiles.loose.filter((f) => f.name.includes("dokimi-")).map((f) => [f.name, f.ext, f.text]), [["dokimi-agnosto.csv", "CSV", "είναι στο βήμα 2 από 5 (Στήλες)"]]);
  if (process.env.SHOW) console.log(hRow.now, "|", hRow.files.map((f) => `${f.name}: ${f.text} [${f.bar.join(",")}] ${f.meta}`).join("\n"));
  step("σελίδα «Προμηθευτές»: οι εισαγωγές από αρχείο φαίνονται στον προμηθευτή τους, οι υπόλοιπες χωριστά, τα αυτόματα XML όχι");

  // ---- το παράθυρο ενός αρχείου: τι δίνει, τι το σταματά, «αγνόησέ το» και επαναφορά ----
  const csv = Buffer.from("Κωδικός;Ονομασία;Περιγραφή;Τιμή;Χρώμα;XREF;Σημείωση\nD-1;Δοκιμή ένα;Κείμενο;10,00;Λευκό;a;x\nD-2;Δοκιμή δύο;;12,00;;b;\n", "utf8");
  const dState = { v: 1, sheetIdx: 0, headerRow: 0, cols: { 0: "field:code", 1: "field:name", 2: "field:descText", 3: "rrp", 4: "spec", 5: "ignore", 6: "ignore" }, labels: { 4: "Χρώμα" }, unsure: [5, 6], decoded: [], pathOrder: [], sheetCategoryId: "x" };
  const halfFile = await db.importDraft.create({ data: { fileName: "dokimi-stiles.csv", fileType: "csv", fileSize: csv.length, fileHash: `dokimi-${Date.now()}`, fileData: csv, state: dState, step: 2 } });
  const dRef = { name: halfFile.fileName, jobId: null, draftId: halfFile.id };
  const d1 = await loadFileDetail(dRef);
  assert.deepEqual([d1.mode, d1.total, d1.open, d1.ready, d1.prods.length, d1.prods[0].title, d1.prods[0].price, d1.prods[1].missing], ["draft", 2, true, null, 2, "Δοκιμή ένα", 10, ["Περιγραφή", "Χαρακτηριστικά", "Φωτογραφίες"]]);
  assert.deepEqual(d1.needs.map((x) => x.have), [2, 1, 2, 2, 1, 0]); // η κατηγορία όλου του φύλλου μετρά για κάθε γραμμή
  assert.deepEqual(d1.stops.map((x) => [x.id, x.cols, x.pre, x.samples]), [["unknown", [5, 6], true, ["«XREF»", "«Σημείωση»"]]]);
  assert.deepEqual([(await ignoreCols(halfFile.id, [5, 6, 1], "dokimi")).n, (await loadFileDetail(dRef)).stops.length], [2, 0]);
  assert.deepEqual([(await ignoreCols(halfFile.id, [5], "dokimi")).n, ((await db.importDraft.findUnique({ where: { id: halfFile.id } }))!.state as { cols: Record<string, string> }).cols[1]], [0, "field:name"]);

  const fr = (rowNo: number, name: string, code?: string) => ({ rowNo, fields: { name, ...(code ? { code } : {}) }, specs: {}, media: { image: [], banner: [], video: [] }, brandId: null, categoryId: null, unitId: null, markId: null, cost: code ? "5" : null, rrp: null });
  const dupText = "Ο κωδικός «D-9» υπάρχει σε περισσότερες νέες γραμμές: 3, 4";
  const pr = (rowNo: number, problem?: string) => ({ rowNo, title: `Γραμμή ${rowNo}`, status: problem ? "problem" : "new", changes: [], media: 0, warnings: [], ...(problem ? { problem } : {}) });
  const run = await db.importJob.create({ data: { fileName: "dokimi-grammes.xlsx", status: "draft", counts: { new: 1, problem: 3 }, rows: { foreign: [fr(2, "ΤΙΤΛΟΣ"), fr(3, "Ένα", "D-9"), fr(4, "Ένα ξανά", "D-9"), fr(5, "Δύο", "D-5")], plan: [pr(2, SECTION_TITLE), pr(3, dupText), pr(4, dupText), pr(5)] } } });
  const jRef = { name: run.fileName, jobId: run.id, draftId: null }, stored = async () => (await db.importJob.findUnique({ where: { id: run.id } }))!.rows as { foreign: { rowNo: number }[]; ignored?: unknown[] };
  const j1 = await loadFileDetail(jRef);
  assert.deepEqual([j1.mode, j1.open, j1.ready, j1.total, j1.prods.map((x) => x.rowNo)], ["job", true, 1, 3, [3, 4, 5]]);
  assert.deepEqual(j1.stops.map((x) => [x.id, x.rows, x.pre]), [["titles", [2], true], ["dup", [4], true]]);
  // ο νέος υπολογισμός απέτυχε (π.χ. δεν απάντησε το SoftOne): η προσπάθεια μένει όπως ήταν
  assert.deepEqual([(await ignoreRows(run.id, [2, 4], "dokimi", async () => ({ error: "δεν απάντησε" }))).error, (await stored()).foreign.length, (await stored()).ignored], ["δεν απάντησε", 4, undefined]);
  assert.deepEqual([(await ignoreRows(run.id, [2, 4, 99], "dokimi", async () => ({}))).n, (await stored()).foreign.map((r) => r.rowNo), (await loadFileDetail(jRef)).ignored?.n], [2, [3, 5], 2]);
  assert.ok((await loadFileDetail(jRef)).history.some((h) => h.text === "Αγνοήθηκαν από εδώ 2 γραμμές"));
  assert.deepEqual([(await restoreRows(run.id, async () => ({}))).n, (await stored()).foreign.map((r) => r.rowNo), (await loadFileDetail(jRef)).ignored], [2, [2, 3, 4, 5], null]);
  // ό,τι εκτελέστηκε δεν αλλάζει από εδώ
  await db.importJob.update({ where: { id: run.id }, data: { status: "partial" } });
  assert.deepEqual([(await ignoreRows(run.id, [2], "dokimi", async () => ({}))).n, (await loadFileDetail(jRef)).open, (await loadFileDetail({ name: "dokimi-template.xlsx", jobId: null, draftId: null })).mode], [0, false, "own"]);
  step("παράθυρο αρχείου: τι δίνει για κάθε είδος, τι το σταματά, «αγνόησέ το» για στήλες και γραμμές, επαναφορά, και καμία αλλαγή σε ό,τι εκτελέστηκε");

  if (!process.argv.includes("--keep")) await wipe();
  await db.$disconnect(); smtp.close();
  console.log("\nΌλα σωστά.");
}
main().catch((e) => { console.error(e); process.exit(1); });
