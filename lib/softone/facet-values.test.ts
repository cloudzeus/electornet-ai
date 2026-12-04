import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveFacets, type FacetDef } from "./facet-values";

/**
 * Τα φίλτρα και τα χαρακτηριστικά είναι τα πραγματικά του είδους LAM021615 (action camera): το SoftOne ορίζει τα
 * φίλτρα του τύπου, οι τιμές τους όμως λέγονται αλλιώς στην περιγραφή και στις εξωτερικές πηγές.
 */
const f = (label: string): FacetDef => ({ id: label, label });
const p = (specs: { key: string; value: string }[]) => ({
  title: "LAMTECH 4K ACTION CAMERA DUO WITH Wi-Fi & 2.4G REMOTE CONTROL",
  summary: null, description: null, specs, typeName: "Action cameras",
});
const val = (facets: FacetDef[], specs: { key: string; value: string }[], label: string) =>
  resolveFacets(facets, p(specs)).find((v) => v.facetId === label)?.value ?? null;

test("Εταιρία: γεμίζει από «Κατασκευαστής» ή «Μάρκα»", () => {
  assert.equal(val([f("Εταιρία")], [{ key: "ΚΑΤΑΣΚΕΥΑΣΤΗΣ", value: "LAMTECH" }], "Εταιρία"), "LAMTECH");
  assert.equal(val([f("Εταιρία")], [{ key: "Μάρκα", value: "Lamtech" }], "Εταιρία"), "Lamtech");
});

test("Τύπος Σύνδεσης στον Η/Υ: γεμίζει από «Θύρες» ή «USB»", () => {
  const v = val([f("Τύπος Σύνδεσης στον Η/Υ")], [{ key: "Θύρες", value: "USB 2.0, HDMI" }], "Τύπος Σύνδεσης στον Η/Υ");
  assert.ok(v && /USB/i.test(v), `περίμενα USB, πήρα ${v}`);
  const u = val([f("Τύπος Σύνδεσης στον Η/Υ")], [{ key: "USB", value: "USB 2.0" }], "Τύπος Σύνδεσης στον Η/Υ");
  assert.ok(u && /USB/i.test(u), `περίμενα USB, πήρα ${u}`);
});

test("Φορμά εγγραφής: γεμίζει από «Μορφή βίντεο»", () => {
  assert.equal(val([f("Φορμά εγγραφής")], [{ key: "Μορφή βίντεο", value: "MP4 (H.264)" }], "Φορμά εγγραφής"), "MP4 (H.264)");
});

test("Χρώμα: δουλεύει ήδη με το ίδιο όνομα — δεν το χαλάμε", () => {
  assert.equal(val([f("Χρώμα")], [{ key: "Χρώμα", value: "Μαύρο" }], "Χρώμα"), "Μαύρο");
});

test("το χαρακτηριστικό του ERP προηγείται της εξωτερικής πηγής", () => {
  // Η σειρά των specs είναι η σειρά προτεραιότητας: πρώτα το s1-desc, μετά οι εξωτερικές.
  const v = val([f("Εταιρία")], [{ key: "ΚΑΤΑΣΚΕΥΑΣΤΗΣ", value: "LAMTECH" }, { key: "Μάρκα", value: "Άλλη" }], "Εταιρία");
  assert.equal(v, "LAMTECH");
});

const t = (label: string, specs: { key: string; value: string }[], text = "") =>
  resolveFacets([f(label)], { title: "Προϊόν", summary: text, description: null, specs, typeName: "Δοκιμή" }).find((v) => v.facetId === label) ?? null;

test("τιμή χωρίς κανόνα: ίδια γραφή, μία επιλογή στο φίλτρο", () => {
  assert.equal(t("Μέγιστη Ταχύτητα", [{ key: "Μέγιστη Ταχύτητα", value: "25km/h" }])?.value, "25 km/h");
  assert.equal(t("Πίεση (bar)", [{ key: "Πίεση", value: "19,0 bar" }])?.value, "19 bar");
  assert.equal(t("Πίεση", [{ key: "Πίεση", value: "6.5bar" }])?.value, "6,5 bar");
  assert.equal(t("Θερμική Ισχύς", [{ key: "Θερμική Ισχύς", value: "3,00 kW" }])?.value, "3 kW");
  assert.equal(t("Μνήμη (Ram)", [{ key: "Μνήμη (Ram)", value: "4GB" }])?.value, "4 GB");
  assert.equal(t("Τύπος Ψύξης", [{ key: "Τύπος Ψύξης", value: "Static" }])?.value, "Στατικός");
  assert.equal(t("Τύπος Ψύξης", [{ key: "Τύπος Ψύξης", value: "Στατικής Λειτουργίας" }])?.value, "Στατικός");
  assert.equal(t("Τύπος Ψύξης", [{ key: "Τύπος Ψύξης", value: "Συμβατικός" }])?.value, "Στατικός"); // απόφαση χρήστη 4/12
  assert.equal(t("Ισχύς", [{ key: "Ισχύς", value: "1.200 W" }])?.value, "1200 W");
});

test("φίλτρα μέτρησης/είδους: χωρίς «Ναι/Όχι»", () => {
  assert.equal(t("Ενεργειακή Κλάση Φούρνου", [], "Ενεργειακή κλάση φούρνου Α"), null); // όχι «Ναι» από το κείμενο
  assert.equal(t("Ενεργειακή Κλάση Φούρνου", [{ key: "Ενεργειακή κλάση", value: "Α+" }])?.value, "A+");
  assert.equal(t("Μέγιστη Ταχύτητα", [], "μέγιστη ταχύτητα 25 χλμ"), null);
  assert.equal(t("Δυνατότητα Αφύγρανσης (lt/24h)", [], "δυνατότητα αφύγρανσης 20 λίτρα"), null);
  assert.equal(t("Τύπος Ψύξης", [{ key: "Τύπος Ψύξης", value: "Όχι" }]), null);
  // τα πραγματικά «έχει / δεν έχει» μένουν
  assert.equal(t("Αυτόματη Απενεργοποίηση", [], "με αυτόματη απενεργοποίηση")?.value, "Ναι");
  assert.equal(t("Dual Sim", [{ key: "Dual Sim", value: "ΝΑΙ" }])?.value, "Ναι");
});

test("φίλτρα-δυνατότητες: περιγραφή στο ίδιο χαρακτηριστικό = «Ναι»", () => {
  assert.equal(t("Οθόνη Ενδείξεων", [{ key: "Οθόνη Ενδείξεων", value: "Ψηφιακή οθόνη LED" }])?.value, "Ναι");
  assert.equal(t("Αποθήκευση Καλωδίου", [{ key: "Αποθήκευση Καλωδίου", value: "Διαχείριση καλωδίων με πλαστικό κλιπ" }])?.value, "Ναι");
  assert.equal(t("Αυτόματη Απενεργοποίηση", [{ key: "Αυτόματη Απενεργοποίηση", value: "8 λεπτά" }])?.value, "Ναι");
  assert.equal(t("Ασφάλεια κλειδώματος", [{ key: "Ασφάλεια κλειδώματος", value: "Μη διαθέσιμο" }])?.value, "Όχι");
  assert.equal(t("Οθόνη Αφής", [{ key: "Οθόνη", value: "2.4 inches TFT LCD" }]), null); // συγγενικό όνομα: δεν λέει αν είναι αφής
  assert.equal(t("Διακόπτες", [{ key: "Διακόπτες", value: "Αφής" }])?.value, "Αφής"); // λίστα τύπων, όχι δυνατότητα
});

test("No Frost: ένας τύπος ψύξης, ποτέ «Όχι»", () => {
  assert.equal(t("Τύπος Ψύξης", [{ key: "Τύπος Ψύξης", value: "No Frost" }])?.value, "No Frost");
  assert.equal(t("Τύπος Ψύξης", [{ key: "Τύπος Ψύξης", value: "Advanced NoFrost" }])?.value, "Advanced No Frost");
  assert.equal(t("Dual Sim", [{ key: "Dual Sim", value: "No" }])?.value, "Όχι");
});

test("δυνατότητα: και ο αριθμός λέει ότι το έχει· η μνήμη μένει τιμή", () => {
  assert.equal(t("Παραγωγή Ατμού", [{ key: "Παραγωγή Ατμού", value: "120" }])?.value, "Ναι");
  assert.equal(t("Ένδειξη υπολοίπου θερμότητας για κάθε εστία", [{ key: "Ένδειξη υπολοίπου θερμότητας για κάθε εστία", value: "OptiHeat" }])?.value, "Ναι");
  assert.equal(t("Μνήμη κάρτας γραφικών", [{ key: "Μνήμη κάρτας γραφικών", value: "8GB" }])?.value, "8 GB");
});

test("«υπάρχει» στα φίλτρα: αγγλικά αρνητικά και «0» = Όχι, περιγραφή = Ναι (ίδιος κανόνας με την εισαγωγή)", () => {
  for (const v of ["None", "Not supported", "0"]) assert.equal(val([f("Bluetooth")], [{ key: "Bluetooth", value: v }], "Bluetooth"), "Όχι", v);
  for (const v of ["N/A", "-"]) assert.equal(val([f("Bluetooth")], [{ key: "Bluetooth", value: v }], "Bluetooth"), null, v); // καμία τιμή, απόφαση χρήστη 4/12
  assert.equal(val([f("Bluetooth")], [{ key: "Bluetooth", value: "5.3 LE" }], "Bluetooth"), "Ναι");
});
