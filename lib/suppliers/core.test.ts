import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, addWorkingDays, checkFile, isWorkingDay, needsCall, needsFor, nextNumber, nextReminder, parseEmails, recipientsFor, reminderDue, turnOf, type ReminderState, fixText, itemMisses, missCount } from "./core";

test("parseEmails: πολλές διευθύνσεις και σκουπίδια στο ίδιο πεδίο του SoftOne", () => {
  assert.deepEqual(parseEmails("Sales@Alpha.example; marketing@alpha.example , sales@alpha.example"), ["sales@alpha.example", "marketing@alpha.example"]);
  assert.deepEqual(parseEmails("ΚΑ ΜΑΡΙΑ / info@beta.example"), ["info@beta.example"]);
  assert.deepEqual(parseEmails("δεν έχει"), []);
  assert.deepEqual(parseEmails("test@localhost"), []);
  assert.deepEqual(parseEmails(null), []);
});

test("nextNumber: συνεχίζει μέσα στη χρονιά, ξεκινά από 001 στη νέα", () => {
  assert.equal(nextNumber(["ΑΠ-2026-002", "ΑΠ-2026-010", "ΑΠ-2025-099"], 2026), "ΑΠ-2026-011");
  assert.equal(nextNumber(["ΑΠ-2026-010"], 2027), "ΑΠ-2027-001");
  assert.equal(nextNumber(["ΑΠ-2026-999"], 2026), "ΑΠ-2026-1000");
});

test("εργάσιμες: Σαββατοκύριακα, σταθερές και κινητές αργίες", () => {
  assert.equal(isWorkingDay("2026-12-16"), true);
  assert.equal(isWorkingDay("2026-12-19"), false); // Σάββατο
  assert.equal(isWorkingDay("2026-12-25"), false);
  assert.equal(isWorkingDay("2027-01-06"), false);
  // Ορθόδοξο Πάσχα 2027: 2 Μαΐου → Καθαρά Δευτέρα 15/3, Μ. Παρασκευή 30/4, Δευτέρα του Πάσχα 3/5, Αγ. Πνεύματος 21/6
  for (const d of ["2027-03-15", "2027-04-30", "2027-05-03", "2027-06-21"]) assert.equal(isWorkingDay(d), false, d);
  assert.equal(isWorkingDay("2027-04-29"), true);
  assert.equal(addWorkingDays("2026-12-23", 2), "2026-12-28"); // 24 εργάσιμη, 25 αργία, 26–27 ΣΚ
});

const base: ReminderState = { status: "sent", remindersOn: true, dueDay: "2026-12-18", askedDay: "2026-12-10", autoReminders: 0, lastReminderDay: null, uploadedSinceAsk: false };

test("υπενθυμίσεις: 3 πριν, την ημέρα, 3 μετά", () => {
  assert.equal(reminderDue(base, "2026-12-14"), null);
  assert.equal(reminderDue(base, "2026-12-15"), 1);
  assert.equal(reminderDue({ ...base, autoReminders: 1, lastReminderDay: "2026-12-15" }, "2026-12-16"), null);
  assert.equal(reminderDue({ ...base, autoReminders: 1, lastReminderDay: "2026-12-15" }, "2026-12-18"), 2);
  assert.equal(reminderDue({ ...base, autoReminders: 2, lastReminderDay: "2026-12-18" }, "2026-12-21"), 3);
  assert.equal(reminderDue({ ...base, autoReminders: 3, lastReminderDay: "2026-12-21" }, "2026-12-28"), null);
  assert.equal(nextReminder(base, "2026-12-14"), "2026-12-15");
});

test("υπενθυμίσεις: προθεσμία Σάββατο ή αργία πάει στην επόμενη εργάσιμη", () => {
  const s = { ...base, dueDay: "2026-12-26", askedDay: "2026-12-10", autoReminders: 1, lastReminderDay: "2026-12-23" };
  assert.equal(reminderDue(s, "2026-12-26"), null);
  assert.equal(reminderDue(s, "2026-12-28"), 2);
});

test("υπενθυμίσεις: ποτέ δύο σε 48 ώρες, καμία μετά από ανέβασμα, καμία κλειστή", () => {
  assert.equal(reminderDue({ ...base, lastReminderDay: "2026-12-14" }, "2026-12-15"), null); // χειροκίνητη χθες
  assert.equal(reminderDue({ ...base, lastReminderDay: "2026-12-14" }, "2026-12-16"), 1);
  assert.equal(reminderDue({ ...base, uploadedSinceAsk: true }, "2026-12-18"), null);
  assert.equal(reminderDue({ ...base, remindersOn: false }, "2026-12-18"), null);
  for (const status of ["draft", "submitted", "done", "cancelled"]) assert.equal(reminderDue({ ...base, status }, "2026-12-18"), null, status);
});

test("υπενθυμίσεις: αν χάθηκαν μέρες φεύγει μία, όχι όλες μαζί", () => {
  assert.equal(reminderDue(base, "2026-12-18"), 2); // η πρώτη χάθηκε → μετρά ως δεύτερη
  assert.equal(reminderDue({ ...base, autoReminders: 2, lastReminderDay: "2026-12-18" }, "2026-12-20"), null);
});

test("υπενθυμίσεις: αίτημα με κοντινή προθεσμία δεν ενοχλεί την επόμενη μέρα", () => {
  const s = { ...base, askedDay: "2026-12-17", dueDay: "2026-12-18" };
  assert.equal(reminderDue(s, "2026-12-18"), null);
  assert.equal(reminderDue(s, "2026-12-21"), 1);
});

test("ποιος έχει σειρά και πότε παίρνουμε τηλέφωνο", () => {
  assert.equal(turnOf("submitted"), "us");
  assert.equal(turnOf("draft"), "us");
  assert.equal(turnOf("opened"), "supplier");
  assert.equal(turnOf("done"), "none");
  const s = { ...base, autoReminders: 3, lastReminderDay: "2026-12-21" };
  assert.equal(needsCall(s, "2026-12-21"), false);
  assert.equal(needsCall(s, "2026-12-22"), true);
  assert.equal(needsCall({ ...s, status: "submitted" }, "2026-12-22"), false);
});

test("needsFor: μόνο ό,τι λείπει, με αριθμούς", () => {
  const g = { products: 36, fewPhotos: 8, smallPhotos: 5, weakText: 4, fewSpecs: 0 };
  assert.deepEqual(needsFor(["prices", "photos", "content"], g), [{ kind: "prices", count: 36 }, { kind: "photos", count: 8 }, { kind: "content", count: 4 }]);
  assert.deepEqual(needsFor(["photos"], { ...g, fewPhotos: 0, smallPhotos: 0 }), []);
  assert.deepEqual(needsFor(["prices"], null), [{ kind: "prices" }]);
  // τα νέα προϊόντα δεν μετριούνται: ζητιούνται και από όποιον δεν του λείπει τίποτα
  assert.deepEqual(needsFor(["photos", "new"], { ...g, fewPhotos: 0, smallPhotos: 0 }), [{ kind: "new" }]);
});

test("recipientsFor: τιμές στις πωλήσεις, φωτογραφίες στο marketing, αλλιώς όλοι", () => {
  const c = [{ email: "a", sends: "prices", active: true }, { email: "b", sends: "photos", active: true }, { email: "c", sends: "all", active: false }];
  assert.deepEqual(recipientsFor(c, ["prices"]).map((x) => x.email), ["a"]);
  assert.deepEqual(recipientsFor(c, ["prices", "photos"]).map((x) => x.email), ["a", "b"]);
  assert.deepEqual(recipientsFor([c[1]], ["prices"]).map((x) => x.email), ["b"]);
  assert.deepEqual(recipientsFor(c, ["new"]).map((x) => x.email), ["a"]); // έχει τιμές μέσα
});

const bytes = (...b: number[]) => Uint8Array.from([...b, ...new Array(16).fill(0)]);
test("checkFile: τύπος από το περιεχόμενο, όχι μόνο από το όνομα", () => {
  const zip = bytes(0x50, 0x4b, 3, 4);
  assert.deepEqual(checkFile("Τιμές.XLSX", zip, 0), { ok: true, ext: "xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  assert.equal(checkFile("virus.exe", zip, 0).ok, false);
  assert.equal(checkFile("photo.jpg", zip, 0).ok, false);
  assert.equal(checkFile("feed.xml", new TextEncoder().encode("<?xml version='1.0'?><a/>"), 0).ok, true);
  assert.equal(checkFile("feed.csv", bytes(0x4d, 0x5a, 0x90), 0).ok, false); // εκτελέσιμο με άλλο όνομα
  assert.equal(checkFile("άδειο.xlsx", new Uint8Array(0), 0).ok, false);
  const over = checkFile("t.xlsx", zip, 40 * 1024 * 1024);
  assert.ok(!over.ok && /σύνδεσμο/.test(over.error));
});

test("addDays: αλλάζει σωστά μήνα και χρόνο", () => {
  assert.equal(addDays("2026-12-30", 3), "2027-01-02");
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
});

test("fixText: η διόρθωση που ζητήσαμε, όχι ό,τι γράψαμε μετά ή πριν", () => {
  const at = (n: number) => new Date(2026, 11, 16, 10, n), m = (n: number, text: string, fromSupplier = false) => ({ createdAt: at(n), text, fromSupplier });
  const talk = [m(1, "Καλημέρα"), m(5, "Λείπει η λιανική"), m(6, "Με ΦΠΑ;", true), m(7, "Ναι")];
  assert.equal(fixText("needs-fix", at(5), talk), "Λείπει η λιανική");
  assert.equal(fixText("sent", at(5), talk), null);
  assert.equal(fixText("needs-fix", at(9), talk), null);
});

test("itemMisses: τα όρια είναι ίδια με των συνόλων (2 φωτογραφίες, 800 px, 120 χαρακτήρες, 5 χαρακτηριστικά)", () => {
  const full = { code: "1", title: "A", brand: null, barcode: null, photos: 3, side: 1200, specs: 5, text: 120 };
  assert.equal(missCount(full), 0);
  assert.deepEqual(itemMisses({ ...full, photos: 2 }).photos, false); // δύο φωτογραφίες αρκούν
  assert.deepEqual(itemMisses({ ...full, photos: 1 }).photos, true);
  assert.deepEqual(itemMisses({ ...full, side: 640 }).photos, true);
  // φωτογραφία χωρίς γνωστή διάσταση δεν μετρά ως μικρή
  assert.deepEqual(itemMisses({ ...full, side: 0 }).photos, false);
  assert.deepEqual(itemMisses({ ...full, text: 119 }).text, true);
  assert.deepEqual(itemMisses({ ...full, specs: 4 }).specs, true);
  assert.equal(missCount({ ...full, photos: 0, text: 0 }), 2);
});
