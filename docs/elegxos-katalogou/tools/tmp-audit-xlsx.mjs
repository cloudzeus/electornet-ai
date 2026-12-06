import ExcelJS from "exceljs";
import { readFileSync } from "node:fs";
const [src, before, out] = process.argv.slice(2);
const { rows, sets, oldonly } = JSON.parse(readFileSync(src, "utf8"));
const b = JSON.parse(readFileSync(before, "utf8"));
const wb = new ExcelJS.Workbook(); wb.creator = "Euronics eshop"; wb.created = new Date();
const NAVY = "FF1B2A4A";
const FILL = { "OK": "FFE3F4E8", "Διαφορά διαθεσιμότητας": "FFFFF1D6", "Διαφορά τιμής": "FFFFF1D6", "Μόνο στο νέο eshop": "FFE0ECFF", "Μόνο στο παλιό eshop": "FFFDE2E1", "Σε κανένα": "FFF2F2F2" };
const cnt = (rs, f) => rs.filter(f).length;

// ---- Σύνοψη
const s = wb.addWorksheet("Σύνοψη", { views: [{ showGridLines: false }] });
s.columns = [{ width: 62 }, { width: 18 }, { width: 18 }, { width: 70 }];
s.addRow(["Αντιπαραβολή καταλόγου: SoftOne ↔ νέο eshop ↔ παλιό euronics.gr"]).font = { bold: true, size: 15, color: { argb: NAVY } };
s.addRow([`Στιγμιότυπο 21/11/2026. Νέο eshop: euronics.dgsoft.gr · Παλιό: 2.180 σελίδες προϊόντων από το sitemap του euronics.gr.`]).font = { color: { argb: "FF555555" } };
s.addRow([]);
const h = s.addRow(["Μέτρηση", "Πριν τη διόρθωση", "Μετά τη διόρθωση", "Τι σημαίνει"]);
h.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } }; });
const web = (r) => r["Για web (SoftOne)"] === "Ναι";
const lines = [
  ["Είδη στο SoftOne (καθρέφτης)", rows.length, rows.length, "Όλα τα είδη με τιμή web ή σήμανση web στο ERP"],
  ["…από αυτά «για web» (ενεργά, χωρίς «Εξαίρεση Web»)", cnt(b.rows, web), cnt(rows, web), "Αυτά πρέπει να φαίνονται"],
  ["Φαίνονται στο νέο eshop ενώ ΔΕΝ είναι για web", cnt(b.rows, (r) => !web(r) && r["Νέο eshop: εμφανίζεται"] === "Ναι"), cnt(rows, (r) => !web(r) && r["Νέο eshop: εμφανίζεται"] === "Ναι"), "Ερώτημα 1 — έπρεπε 0. Ήταν μέσω «Set ειδών» του SoftOne"],
  ["Για web αλλά δεν φαίνονται στο νέο eshop", cnt(b.rows, (r) => web(r) && r["Νέο eshop: εμφανίζεται"] === "Όχι"), cnt(rows, (r) => web(r) && r["Νέο eshop: εμφανίζεται"] === "Όχι"), "Ερώτημα 2 — ο λόγος για το καθένα στη στήλη «Νέο: γιατί δεν εμφανίζεται»"],
  ["Ίδια εικόνα και στα δύο eshop (OK)", cnt(b.rows, (r) => r["Αποτέλεσμα"] === "OK"), cnt(rows, (r) => r["Αποτέλεσμα"] === "OK"), "Φαίνεται και στα δύο, ίδια διαθεσιμότητα και τιμή"],
  ["Διαφορά διαθεσιμότητας", cnt(b.rows, (r) => r["Αποτέλεσμα"] === "Διαφορά διαθεσιμότητας"), cnt(rows, (r) => r["Αποτέλεσμα"] === "Διαφορά διαθεσιμότητας"), "Ερώτημα 3 — οι περισσότερες: 1–5 τεμάχια (βλ. PDF, ανοιχτή απόφαση)"],
  ["Διαφορά τιμής", cnt(b.rows, (r) => r["Αποτέλεσμα"] === "Διαφορά τιμής"), cnt(rows, (r) => r["Αποτέλεσμα"] === "Διαφορά τιμής"), "Τιμή Web (NUM04) ≠ τιμή του παλιού site"],
  ["Μόνο στο νέο eshop", cnt(b.rows, (r) => r["Αποτέλεσμα"] === "Μόνο στο νέο eshop"), cnt(rows, (r) => r["Αποτέλεσμα"] === "Μόνο στο νέο eshop"), "Για web στο SoftOne, δεν υπάρχει σελίδα στο παλιό"],
  ["Μόνο στο παλιό eshop", cnt(b.rows, (r) => r["Αποτέλεσμα"] === "Μόνο στο παλιό eshop"), cnt(rows, (r) => r["Αποτέλεσμα"] === "Μόνο στο παλιό eshop"), "Ο λόγος στη στήλη «Νέο: γιατί δεν εμφανίζεται»"],
  ["Προϊόντα-σετ στη βιτρίνα", cnt(b.sets, (x) => x["Νέο eshop: εμφανίζεται"] === "Ναι"), cnt(sets, (x) => x["Νέο eshop: εμφανίζεται"] === "Ναι"), "Από τα «Set ειδών» του SoftOne (φύλλο «Σετ ειδών»)"],
  ["Σελίδες του παλιού χωρίς είδος στον καθρέφτη", oldonly.length, oldonly.length, "Φύλλο «Παλιό χωρίς είδος»"],
];
for (const l of lines) { const r = s.addRow(l); r.getCell(2).numFmt = r.getCell(3).numFmt = "#,##0"; r.getCell(3).font = { bold: true }; r.getCell(4).alignment = { wrapText: true }; }
s.addRow([]);
s.addRow(["Πώς διαβάζεται το φύλλο «Όλα τα είδη SoftOne»"]).font = { bold: true, color: { argb: NAVY } };
for (const [k, v] of Object.entries({ "OK": "ίδια εικόνα και στα δύο", "Διαφορά διαθεσιμότητας": "φαίνεται και στα δύο, άλλη διαθεσιμότητα", "Διαφορά τιμής": "φαίνεται και στα δύο, άλλη τιμή", "Μόνο στο νέο eshop": "μόνο στο νέο", "Μόνο στο παλιό eshop": "μόνο στο παλιό", "Σε κανένα": "δεν φαίνεται πουθενά (συνήθως «Εξαίρεση Web»)" })) {
  const r = s.addRow([k, "", "", v]); r.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: FILL[k] } };
}

function sheet(name, data, widths = {}) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1, xSplit: 3 }] });
  const keys = Object.keys(data[0] ?? { "—": "" });
  ws.columns = keys.map((k) => ({ header: k, key: k, width: widths[k] ?? Math.min(48, Math.max(10, k.length + 2)) }));
  ws.addRows(data);
  const hr = ws.getRow(1); hr.height = 32;
  hr.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } }; c.alignment = { wrapText: true, vertical: "middle" }; });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: keys.length } };
  const ai = keys.indexOf("Αποτέλεσμα") + 1;
  keys.forEach((k, i) => { if (/^(Τιμή Web|Νέο: τιμή|Παλιό: τιμή)$/.test(k)) ws.getColumn(i + 1).numFmt = "#,##0.00 €"; if (/σύνδεσμος/.test(k)) ws.getColumn(i + 1).eachCell((c, n) => { if (n > 1 && c.value) c.value = { text: String(c.value), hyperlink: String(c.value) }; }); });
  if (ai > 0) ws.getColumn(ai).eachCell((c, n) => { if (n > 1 && FILL[c.value]) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: FILL[c.value] } }; });
  return ws;
}
const W = { "Όνομα SoftOne": 44, "Νέο: γιατί δεν εμφανίζεται": 44, "Νέο: κατηγορία": 40, "Νέο: σύνδεσμος": 40, "Παλιό: σύνδεσμος": 40, "Απόθεμα ανά αποθήκη": 22, "Αποτέλεσμα": 24, "Κατασκευαστής": 16, "Web κατηγορία": 20, "Νέο: διαθεσιμότητα": 26, "Παλιό: διαθεσιμότητα": 26 };
sheet("Για web — διαφορές", rows.filter((r) => web(r) && r["Αποτέλεσμα"] !== "OK"), W);
sheet("Όλα τα είδη SoftOne", rows, W);
sheet("Σετ ειδών", sets, { "Όνομα σετ (SoftOne)": 48, "Κύριο είδος": 40, "Μέλη": 60, "Νέο: γιατί όχι": 40, "Νέο: σύνδεσμος": 40, "Παλιό eshop: σελίδα κυρίου": 40 });
sheet("Παλιό χωρίς είδος", oldonly.map((o) => ({ "Σελίδα παλιού": o.name, "MTRL στη σελίδα": o.mtrl, "Barcode": o.barcode, "Διαθεσιμότητα": o.avail, "Τιμή": o.price, "Σύνδεσμος": o.url })), { "Σελίδα παλιού": 50, "Σύνδεσμος": 60 });
await wb.xlsx.writeFile(out);
console.log("ok", out);
