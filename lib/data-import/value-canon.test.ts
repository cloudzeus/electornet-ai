import { test } from "node:test";
import assert from "node:assert/strict";
import { canonValue, pickCanon, canonGroups, variantKey, isClassKey, decimalComma } from "./value-canon";

const cv = (k: string, v: string) => canonValue(k, v).value;

test("ενεργειακή/κλιματική κλάση: λατινικά γράμματα όπως η ετικέτα ΕΕ", () => {
  assert.equal(cv("Ενεργειακή Κλάση", "Ε"), "E");
  assert.equal(cv("Ενεργειακή κλάση", "Α++"), "A++");
  assert.equal(cv("Ενεργειακή Κλάση", "Πλύσης Β / Στύψιμο Β"), "Πλύσης B / Στύψιμο B");
  assert.equal(cv("Κλιματική κλάση", "Τ"), "T");
  assert.equal(cv("Κλιματική κλάση", "N"), "N"); // όχι «Όχι»
  assert.equal(cv("Ψύξη", "Α++"), "A++");
  assert.equal(cv("Χρώμα", "Ε"), "Ε"); // εκτός κλάσης δεν αγγίζεται
  assert.equal(isClassKey("Κλάση προστασίας"), false);
});

test("ενεργειακή κλάση με «-10%»: η κλάση της ετικέτας ΕΕ (όπως το EPREL)", () => {
  assert.equal(cv("Ενεργειακή Κλάση", "A-10%"), "A");
  assert.equal(cv("Ενεργειακή Κλάση", "Α -10%"), "A");
  assert.equal(cv("Ενεργειακή κλάση", "A+++ (-20%)"), "A+++");
  assert.equal(cv("Ενεργειακή Κλάση", "A+++-30%"), "A+++");
  assert.equal(cv("Ενεργειακή κλάση θέρμανσης", "A – 30 %"), "A");
  assert.equal(canonValue("Ενεργειακή Κλάση", "A-10%").why.includes("class-note"), true);
  assert.equal(cv("Εποχιακή ενεργειακή απόδοση ψύξης", "241,0 %"), "241,0 %"); // όχι κλάση
  assert.equal(cv("Κλάση ενεργειακής απόδοσης", "A+++-10% (σε κλίμακα A+++ έως D)"), "A+++-10% (σε κλίμακα A+++ έως D)"); // μόνο ολόκληρη τιμή
  assert.equal(cv("Χρώμα", "A-10%"), "A-10%");
});

test("συνώνυμα: Ναι/Όχι, χρώματα, ψύξη", () => {
  assert.equal(cv("Dual Sim", "ΝΑΙ"), "Ναι");
  assert.equal(cv("Dual Sim", "Οχι"), "Όχι");
  assert.equal(cv("Smart TV", "Yes"), "Ναι");
  assert.equal(cv("Χρώμα", "Black"), "Μαύρο");
  assert.equal(cv("Χρώμα", "ΛΕΥΚΟ"), "Λευκό");
  assert.equal(cv("Χρώμα συσκευής", "INOX"), "Inox");
  assert.equal(cv("Χρώμα", "Midnight Blue"), "Midnight Blue"); // μόνο ολόκληρη τιμή
  assert.equal(cv("Υλικό", "Black"), "Black"); // χρώμα μόνο σε χαρακτηριστικό χρώματος
  assert.equal(cv("Τύπος Ψύξης", "Static"), "Στατικός");
  assert.equal(cv("Τύπος Ψύξης", "Συμβατικός"), "Στατικός"); // απόφαση χρήστη 4/12
  assert.equal(cv("Χρώμα", "Ανοξείδωτο"), "Inox");
  assert.equal(cv("Υλικό", "Ανοξείδωτο"), "Ανοξείδωτο"); // μόνο σε χαρακτηριστικό χρώματος
});

test("μονάδες: κενό και γραφή, χωρίς να αλλάζει νόημα", () => {
  assert.equal(cv("Συχνότητα", "50Hz"), "50 Hz");
  assert.equal(cv("Ισχύς", "1000 w"), "1000 W");
  assert.equal(cv("Χωρητικότητα", "9 KG"), "9 kg");
  assert.equal(cv("Μήκος καλωδίου", "1,8 μ"), "1,8 m");
  assert.equal(cv("Τάση", "100 - 240V"), "100 - 240 V");
  assert.equal(cv("Επίπεδο θορύβου", "40db"), "40 dB");
  assert.equal(cv("Ανάλυση", "4K"), "4K"); // όχι «4 K»
  assert.equal(cv("Δίκτυο", "5G"), "5G");
  assert.equal(cv("Τροφοδοσία", "5V/3A"), "5 V/3 A");
  assert.equal(cv("Ψυκτικό", "R600a"), "R600a");
});

test("variantKey: ενώνει γραφές, όχι διαφορετικές τιμές", () => {
  assert.equal(variantKey("Advanced NoFrost"), variantKey("Advanced No Frost"));
  assert.equal(variantKey("Wi-Fi 6"), variantKey("WiFi 6"));
  assert.equal(variantKey("1.400 rpm"), variantKey("1400 RPM"));
  assert.notEqual(variantKey("2.0.2 κανάλια"), variantKey("2.2 κανάλια"));
  assert.notEqual(variantKey("5 mW"), variantKey("5 MW"));
  assert.notEqual(variantKey("100 Mb"), variantKey("100 MB"));
});

test("pickCanon: συχνότερη, όχι ελληνικά κεφαλαία, με τόνους", () => {
  assert.equal(pickCanon("Ραδιόφωνο", [{ value: "Οχι", count: 120 }, { value: "Όχι", count: 30 }, { value: "ΟΧΙ", count: 12 }]), "Όχι");
  assert.equal(pickCanon("Τύπος", [{ value: "ΑΝΤΛΙΑ ΘΕΡΜΟΤΗΤΑΣ", count: 30 }, { value: "Αντλία θερμότητας", count: 10 }]), "Αντλία θερμότητας");
  assert.equal(pickCanon("Ενεργειακή Κλάση", [{ value: "E", count: 64 }, { value: "Ε", count: 9 }]), "E");
  assert.equal(pickCanon("Μέγιστη ταχύτητα περιστροφής", [{ value: "1400 RPM", count: 40 }, { value: "1.400 rpm", count: 6 }]), "1400 RPM");
});

test("canonGroups: ομάδες και κανονική μορφή", () => {
  const g = canonGroups("Χρώμα", [{ value: "Μαύρο", count: 120 }, { value: "Black", count: 30 }, { value: "ΜΑΥΡΟ", count: 4 }, { value: "Λευκό", count: 64 }]);
  assert.deepEqual(g, [{ canon: "Μαύρο", forms: [{ value: "Μαύρο", count: 120 }, { value: "Black", count: 30 }, { value: "ΜΑΥΡΟ", count: 4 }] }]);
});

test("όρια: κωδικοί, κλίμακες Icecat, υποδιαστολή ανά χαρακτηριστικό", () => {
  assert.equal(cv("Φορμά συμπίεσης", "MP4, M4V, 3GP"), "MP4, M4V, 3GP"); // όχι «M4 V»
  assert.equal(cv("Σειρά ενεργειακής απόδοσης", "Α έως Ζ"), "A έως G"); // ελληνική σειρά της ετικέτας ΕΕ, απόφαση χρήστη 4/12
  assert.equal(cv("Ενεργειακή κλάση", "ΣΤ"), "F");
  assert.equal(cv("Ενεργειακή κλάση", "Α έως Η"), "Α έως Η"); // Η δεν είναι κλάση → μένει όπως είναι
  assert.equal(cv("Χρώμα", "Ζ"), "Ζ"); // εκτός κλάσης δεν αγγίζεται
  assert.equal(cv("Σειρά ενεργειακής απόδοσης", "Α++ έως Ε"), "A++ έως E");
  assert.deepEqual(
    canonGroups("SEER", [{ value: "8.5", count: 60 }, { value: "8,5", count: 30 }, { value: "4,6", count: 12 }, { value: "4.6", count: 8 }]).map((g) => g.canon),
    ["8.5", "4.6"], // η πλειοψηφία του χαρακτηριστικού γράφει τελεία → και το 4,6 γίνεται 4.6
  );
  assert.equal(pickCanon("Οθόνη", [{ value: "Amoled - 120Hz", count: 19 }, { value: "AMOLED - 120Hz", count: 19 }]), "AMOLED - 120 Hz");
});

test("σκέτοι αριθμοί χωρίς μηδενικά στο τέλος", () => {
  assert.deepEqual(canonGroups("Καθαρό βάρος", [{ value: "10.0 kg", count: 7 }, { value: "10 kg", count: 6 }, { value: "12,5 kg", count: 9 }]).map((g) => g.canon), ["10 kg"]);
});

test("decimalComma: μόνο αριθμοί πριν από μονάδα ή σκέτοι", () => {
  assert.equal(decimalComma("19,0 bar"), "19 bar");
  assert.equal(decimalComma("6.5 bar"), "6,5 bar");
  assert.equal(decimalComma("8.5"), "8,5");
  assert.equal(decimalComma("1.200 W"), "1.200 W"); // χιλιάδες
  assert.equal(decimalComma("USB 3.0"), "USB 3.0");
  assert.equal(decimalComma("Wi-Fi 802.11ac"), "Wi-Fi 802.11ac");
});

test("No Frost / Low Frost: μία γραφή", () => {
  assert.equal(cv("Τύπος Ψύξης", "Advanced NoFrost"), "Advanced No Frost");
  assert.equal(cv("Τύπος Ψύξης", "Static low frost"), "Static Low Frost");
  assert.equal(cv("Τύπος Ψύξης", "Total No Frost"), "Total No Frost");
  assert.equal(cv("Τύπος Ψύξης", "NanoFrost"), "NanoFrost");
});

test("«-» / N/A: καμία τιμή (απόφαση χρήστη 4/12)", () => {
  for (const v of ["-", " – ", "—", "-/-", "N/A", "n/a", "NA", "n.a."]) assert.equal(cv("Ραδιόφωνο", v), "", v);
  for (const v of ["0", "Ναι", "NAS", "Nano", "A-", "5 - 10"]) assert.notEqual(cv("Χ", v), "", v);
});
