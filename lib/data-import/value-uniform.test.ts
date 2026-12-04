import { test } from "node:test";
import assert from "node:assert/strict";
import { uniformValue, valueChanges, specWrite, ENUM_MAX, isYesNoTarget, SPEC_VALUE_IGNORE } from "./value-uniform";
import { canonValue, presenceValue } from "./value-canon";
import { valueNorm } from "./value-match";

const ex = (...xs: [string, number][]) => xs.map(([value, count]) => ({ value, count }));
const COLOUR = ex(["Μαύρο", 120], ["Black", 30], ["Λευκό", 64], ["White", 9]);
const CLASS = ex(["E", 64], ["Ε", 9], ["F", 21]);
const COOL = ex(["Συμβατικός", 12], ["Στατικός", 11], ["Total No Frost", 10]);

test("γράφεται η συχνότερη δική μας μορφή της ίδιας τιμής", () => {
  assert.deepEqual(uniformValue("Χρώμα", "BLACK", COLOUR), { value: "Μαύρο", changed: true, isNew: false, ours: 150 });
  assert.equal(uniformValue("Ενεργειακή Κλάση", "Ε", CLASS).value, "E");
  assert.equal(uniformValue("Τύπος Ψύξης", "TOTAL NO FROST", COOL).value, "Total No Frost");
  assert.equal(uniformValue("Dual Sim", "Yes", ex(["Ναι", 300], ["ΝΑΙ", 2])).value, "Ναι");
  assert.equal(uniformValue("Χρώμα", "Μαύρο", COLOUR).changed, false);
});

test("ζεύγος ίντσες / εκατοστά σε χαρακτηριστικό με ίντσες: το πρώτο μέρος με τη δική μας κατάληξη", () => {
  const SIZE = ex(["55″", 30], ["75″", 12]);
  assert.deepEqual(uniformValue("Εύρος Οθόνης", "75 / 190", SIZE), { value: "75″", changed: true, isNew: false, ours: 12 });
  assert.equal(uniformValue("Εύρος Οθόνης", "115 / 292", SIZE).value, "115″");
  assert.equal(uniformValue("Βάρος", "99,8 / 229,3", ex(["10 kg", 3])).value, "99,8 / 229,3"); // όχι ίντσες: όπως είναι
  assert.equal(uniformValue("Εύρος Οθόνης", "99,8 / 229,3", SIZE).value, "99,8 / 229,3"); // λόγος ≠ 2,54: όχι ίντσες
  // μία μόνο τιμή σε ίντσες ανάμεσα σε εκατοστά: δεν αρκεί
  assert.equal(uniformValue("Πλάτος", "55 / 139", ex(["120 cm", 30], ["90 cm", 20], ["40″", 1])).value, "55 / 139");
});

test("νέα τιμή: κανονική μορφή, σημαία «νέα», συνώνυμο που αποφάσισε ο χρήστης", () => {
  assert.deepEqual(uniformValue("Τεχνολογία Panel", "RGB-Mini LED", ex(["LED", 20], ["QLED", 9])), { value: "RGB-Mini LED", changed: false, isNew: true });
  assert.deepEqual(uniformValue("Ρυθμός", "50Hz", []), { value: "50 Hz", changed: true, isNew: true });
  assert.equal(uniformValue("Τύπος Ψύξης", "Συμβατική", COOL).value, "Στατικός"); // απόφαση χρήστη 4/12
});

test("απόφαση του χρήστη (μνήμη ή αυτό το αρχείο) μετρά πρώτη", () => {
  const u = uniformValue("Τεχνολογία Panel", "RGB-Mini LED", ex(["Mini LED", 4]), { [valueNorm("RGB-Mini LED")]: "Mini LED" });
  assert.deepEqual(u, { value: "Mini LED", changed: true, isNew: false, chosen: true });
});

test("πίνακας τιμών: μετατροπές με ομαδοποίηση και νέες τιμές μόνο σε απαριθμητά", () => {
  const r = valueChanges("Χρώμα", ["Black", "BLACK", "Μαύρο", "Fuchsia"], COLOUR, {}, 4);
  assert.deepEqual(r.conversions, [{ to: "Μαύρο", from: ["Black", "BLACK"], ours: 150 }]);
  assert.deepEqual(r.fresh, [{ value: "Fuchsia", norm: valueNorm("Fuchsia") }]);
  // πολλές διαφορετικές δικές μας τιμές (ελεύθερο κείμενο): μόνο μορφή, καμία ερώτηση
  assert.deepEqual(valueChanges("Χωρητικότητα", ["999 GB"], ex(["128 GB", 1]), {}, ENUM_MAX + 1).fresh, []);
  // καμία δική μας τιμή: καμία ερώτηση (άδειο «Σε υπάρχουσα…»)
  assert.deepEqual(valueChanges("Νέο", ["Κάτι"], [], {}, 0).fresh, []);
});

test("specWrite: μετά την ενιαία μορφή, το ακριβές κείμενο της επιλογής του SoftOne· χωρίς ταίριασμα «unmatched»", () => {
  assert.equal(specWrite("Χρώμα", "BLACK", COLOUR, {}, ["Μαύρο ", "Λευκό"]).value, "Μαύρο ");
  assert.equal(specWrite("Χρώμα", "Fuchsia", COLOUR, {}, ["Μαύρο", "Λευκό"]).unmatched, true);
  // μνήμη τιμών (valueNorm → επιλογή) μετρά και στην προβολή, όπως στην εγγραφή
  assert.equal(specWrite("Χρώμα", "Fuchsia", COLOUR, { [valueNorm("Fuchsia")]: "Λευκό" }, ["Μαύρο", "Λευκό"]).value, "Λευκό");
  // επιλογή που ταιριάζει δεν ρωτιέται ως νέα τιμή
  assert.deepEqual(valueChanges("Χρώμα", ["Ροζ"], COLOUR, {}, 4, ["Ροζ"]).fresh, []);
});

test("χαρακτηριστικό Ναι/Όχι (≥ 80 % δικές μας): περιγραφή → «Ναι», αρνητικό → «Όχι», ποτέ νέα τιμή", () => {
  const SMART = ex(["Ναι", 40], ["Όχι", 9], ["ΝΑΙ", 2]);
  assert.deepEqual(uniformValue("Smart TV", "QuuxOS TV (12 languages)", SMART), { value: "Ναι", changed: true, isNew: false, ours: 42 });
  assert.equal(uniformValue("Smart TV", "Quux TV", SMART).value, "Ναι");
  assert.equal(uniformValue("Smart TV", "Δεν υποστηρίζεται", SMART).value, "Όχι");
  assert.equal(uniformValue("Smart TV", "No", SMART).value, "Όχι");
  // λιγότερο από 80 % Ναι/Όχι σε χαρακτηριστικό χωρίς όνομα «υπάρχει»: όπως πριν (νέα τιμή)
  assert.equal(uniformValue("Λειτουργικό", "Quux TV", ex(["Ναι", 5], ["Quux OS", 4])).isNew, true);
  // ο πίνακας «Τιμές»: μετατροπή «περιγραφή → Ναι», καμία ερώτηση νέας τιμής
  const vc = valueChanges("Smart TV", ["QuuxOS TV (12 languages)", "Quux TV", "Ναι"], SMART, {}, 3);
  assert.deepEqual(vc.conversions, [{ to: "Ναι", from: ["QuuxOS TV (12 languages)", "Quux TV"], ours: 42 }]);
  assert.deepEqual(vc.fresh, []);
});

test("Ναι/Όχι από το όνομα (κανόνας φίλτρων): ανακατεμένο «Smart TV» κάτω από 80 %, χωρίς να πειράζει εκδόσεις Bluetooth", () => {
  const MIX = ex(["QuuxOS (40 languages)", 4], ["ΝΑΙ", 3], ["ZetaOS Smart TV", 2], ["Ναι", 2], ["Yes", 1], ["ΟΧΙ", 1], ["Quux TV με φωνητικό έλεγχο", 1]);
  const yes = uniformValue("Smart TV", "ZetaOS (12 languages)", MIX);
  assert.equal(canonValue("Smart TV", yes.value).value, "Ναι");
  assert.equal(yes.isNew, false);
  assert.equal(canonValue("Smart TV", uniformValue("Smart TV", "Not supported", MIX).value).value, "Όχι");
  assert.equal(canonValue("Smart", uniformValue("Smart", "None", MIX).value).value, "Όχι");
  // καμία δική μας τιμή: πάλι Ναι/Όχι από το όνομα
  assert.deepEqual(uniformValue("Wi-Fi", "802.11ac", ex()), { value: "Ναι", changed: true, isNew: false, ours: 0 });
  // χωρίς δικές μας τιμές και όνομα που δεν είναι ακριβές: όχι Ναι/Όχι
  for (const k of ["Wi-Fi standard", "Bluetooth έκδοση", "Smart TV λειτουργικό"]) assert.equal(uniformValue(k, "802.11ac", ex()).value, "802.11ac", k);
  // Bluetooth με εκδόσεις στις δικές μας: δεν γίνεται «Ναι»
  assert.notEqual(uniformValue("Bluetooth", "5.3 LE", ex(["5.0", 4], ["5.3", 2])).value, "Ναι");
  // ούτε με λίγα Ναι ανάμεσα σε εκδόσεις: το όνομα αρκεί μόνο όταν ≥ μισές δικές μας τιμές είναι Ναι/Όχι
  assert.equal(isYesNoTarget("Bluetooth", ex(["Ναι", 1], ["5.0", 4], ["5.3", 2])), false);
  assert.equal(isYesNoTarget("Smart TV", MIX), true); // 7 από 14 = μισές
});

test("αγγλικά αρνητικά και «0» = Όχι στον κανόνα «υπάρχει» (κοινός με τα φίλτρα)", () => {
  for (const v of ["None", "Not supported", "Without", "δ/υ", "0"]) assert.equal(presenceValue(v), "Όχι", v);
  for (const v of ["N/A", "n/a", "NA", "-", "–", "-/-", "n.a."]) assert.equal(presenceValue(v), null, v); // καμία τιμή, απόφαση χρήστη 4/12
  assert.equal(specWrite("Ραδιόφωνο", "-", ex(["Ναι", 5], ["Όχι", 5])).ignored, true); // η εισαγωγή δεν γράφει τίποτα
  for (const v of ["Note 10", "Nano Cell", "802.11ax", "Notifications", "10"]) assert.equal(presenceValue(v), "Ναι", v);
});

test("ανάλυση οθόνης χωρίς δικές μας γραφές pixels: πρόταση η λέξη της ίδιας κλάσης, οι γραφές του αρχείου γίνονται μία τιμή", () => {
  const WORDS = ex(["4K UHD", 6], ["Full HD", 3]);
  assert.deepEqual(uniformValue("Ανάλυση Οθόνης", "3840 x 2160", WORDS), { value: "3840x2160", changed: true, isNew: true, proposal: "4K UHD" });
  for (const v of ["FHD (1920 X 1080)", "1920*1080", "1920x1080"])
    assert.deepEqual(uniformValue("Ανάλυση Οθόνης", v, WORDS), { value: "1920x1080", changed: v !== "1920x1080", isNew: true, proposal: "Full HD" }, v);
  // καμία δική μας τιμή της ίδιας κλάσης: χωρίς πρόταση, ίδια ενιαία τιμή
  assert.deepEqual(uniformValue("Ανάλυση Οθόνης", "240 x 296", WORDS), { value: "240x296", changed: true, isNew: true });
});

test("ανάλυση οθόνης: ίδια pixels σε άλλη γραφή → η συχνότερη δική μας γραφή· σκέτο «4K» μόνο πρόταση", () => {
  const RES = ex(["4K UHD 3840 x 2160", 7], ["3840x2160", 2], ["1920 x 1080", 11], ["FHD (1920 X 1080)", 5]);
  for (const v of ["4K 3840x2160", "3840 x 2160", "3 840 x 2 160 pixels", "4K Ultra HD (3.840 x 2.160)", "2160×3840"])
    assert.deepEqual(uniformValue("Ανάλυση Οθόνης", v, RES), { value: "4K UHD 3840 x 2160", changed: true, isNew: false, ours: 9 }, v);
  assert.equal(uniformValue("Ανάλυση οθόνης", "FHD 1920×1080", RES).value, "1920 x 1080");
  assert.equal(uniformValue("Ανάλυση Οθόνης", "1920 x 1080", RES).changed, false);
  // χωρίς pixels: δεν είναι μόνο γραφή — νέα τιμή με πρόταση, όχι βέβαιη μετατροπή
  assert.deepEqual(uniformValue("Ανάλυση Οθόνης", "4K", RES), { value: "4K", changed: false, isNew: true, proposal: "4K UHD 3840 x 2160" });
  assert.equal(uniformValue("Ανάλυση Οθόνης", "FHD+ (2400×1080)", RES).isNew, true); // FHD+ ≠ FHD
  // άλλο χαρακτηριστικό: τίποτα από αυτά
  assert.equal(uniformValue("Μέγεθος", "4K 3840x2160", RES).value, "4K 3840x2160");
});

test("14f «υπάρχει τιμή → Ναι»: η τιμή ετικέτας λεπτομέρειας γράφεται Ναι/Όχι στον στόχο (ίδια specWrite σε οθόνη και εγγραφή)", () => {
  const YN = ex(["Ναι", 30], ["Όχι", 4]);
  assert.equal(specWrite("WiFi", "Wi-Fi 6 (802.11ax)", YN).value, "Ναι");
  assert.equal(specWrite("WiFi", "Διπλής ζώνης (2.4 GHz / 5 GHz)", YN).value, "Ναι");
  assert.equal(specWrite("Bluetooth Music Player", "5.4", YN).value, "Ναι");
  assert.equal(specWrite("NFC", "Not supported", YN).value, "Όχι");
});

test("«Αγνόηση»: η τιμή δεν γράφεται και μένει στις νέες τιμές για να αλλάξει γνώμη ο χρήστης", () => {
  const ex = [{ value: "Αλκαλικές", count: 20 }, { value: "Λιθίου", count: 5 }];
  const choice = { [valueNorm("Νικελίου")]: SPEC_VALUE_IGNORE };
  const w = specWrite("Τύπος Μπαταρίας", "Νικελίου", ex, choice);
  assert.equal(w.value, "");
  assert.equal(w.ignored, true);
  const vc = valueChanges("Τύπος Μπαταρίας", ["Νικελίου", "Αλκαλικές"], ex, choice, ex.length);
  assert.deepEqual(vc.fresh, [{ value: "Νικελίου", norm: valueNorm("Νικελίου"), ignored: true }]);
  assert.ok(!vc.conversions.some((c) => c.to === "" || c.to === SPEC_VALUE_IGNORE));
});
