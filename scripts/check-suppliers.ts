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
