import assert from "node:assert/strict";
import { test } from "node:test";
import iconv from "iconv-lite";
import { checkTable, columnKey, guessColumns, previewRow, productRows, type Ref } from "./check";
import { feedColumns, feedSheet, sniff } from "./xml";

// Προϊόντα φτιαχτά (σωστά ψηφία ελέγχου στα barcode, κανένα πραγματικό).
const ean = (n: number) => { const b = String(520123456000 + n), s = [...b].reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0); return b + ((10 - (s % 10)) % 10); };
const REFS: Ref[] = [1, 2, 3].map((n) => ({ id: String(n), code: `90${100 + n}`, barcode: ean(n), model: `MOD-${100 + n}`, title: `Δοκιμή Πλυντήριο MOD-${100 + n}`, brand: "Δοκιμή", price: 500, widthCm: 60, heightCm: 85, lengthCm: 55, weightKg: 70 }));
const read = (xml: string) => feedSheet(Buffer.from(xml)).matrix;
const guess = (m: string[][]) => guessColumns(m, 0, REFS, null, feedColumns(m[0]));
const keys = (m: string[][]) => { const c = guess(m).columns; return Object.fromEntries(m[0].map((h, i) => [h, columnKey(c[i])])); };

const SKROUTZ = `<?xml version="1.0" encoding="UTF-8"?><shop><created_at>2026-12-01</created_at><products>${[1, 2, 3].map((n) => `<product><id>${n}</id><name><![CDATA[Δοκιμή Πλυντήριο ρούχων MOD-${100 + n} 8 kg & ατμός]]></name><link>https://shop.example/p/${n}</link><image>https://shop.example/${n}.jpg</image><additionalimage>https://shop.example/${n}-2.jpg</additionalimage><additionalimage>https://shop.example/${n}-3.jpg</additionalimage><category>Πλυντήρια ρούχων</category><price_with_vat>${499 + n}.00</price_with_vat><manufacturer>Δοκιμή</manufacturer><mpn>MOD-${100 + n}</mpn><ean>${ean(n)}</ean><description>Πλυντήριο με δέκα προγράμματα και ήσυχο μοτέρ.</description></product>`).join("")}</products></shop>`;
test("τροφοδοσία τύπου Skroutz: τα πεδία αναγνωρίζονται και κάθε προϊόν είναι μία γραμμή", () => {
  const m = read(SKROUTZ), k = keys(m);
  assert.equal(m.length, 4); assert.equal(k.ean, "field:barcode"); assert.equal(k.mpn, "field:factoryCode"); assert.equal(k.name, "field:name"); assert.equal(k.price_with_vat, "rrp");
  assert.equal(k.image, "media:image"); assert.equal(k["additionalimage 2"], "media:image"); assert.equal(k.link, "ignore"); assert.equal(k.category, "category");
  const columns = guess(m).columns;
  assert.equal(productRows(m, 0, columns).length, 3);
  assert.equal(previewRow({ cells: m, headerRow: 0, columns, feed: true }, 1).price?.cell, "price_with_vat");
  assert.equal(previewRow({ cells: m, headerRow: 0, columns, feed: true }, 1).photos.length, 3);
});
test("τροφοδοσία Google: χωρίς τα «g:», και με περιγραφή σε HTML", () => {
  const m = read(`<rss xmlns:g="http://base.google.com/ns/1.0"><channel><title>Shop</title>${[1, 2].map((n) => `<item><g:id>${n}</g:id><g:title>Δοκιμή MOD-${100 + n}</g:title><g:description>&lt;p&gt;Ήσυχο.&lt;/p&gt;</g:description><g:image_link>https://shop.example/${n}.jpg</g:image_link><g:price>499.00 EUR</g:price><g:gtin>${ean(n)}</g:gtin><g:mpn>MOD-${100 + n}</g:mpn><g:brand>Δοκιμή</g:brand></item>`).join("")}</channel></rss>`), k = keys(m);
  assert.equal(k.gtin, "field:barcode"); assert.equal(k.title, "field:name"); assert.equal(k.image_link, "media:image"); assert.equal(k.brand, "brand"); assert.equal(k.price, "rrp"); assert.equal(k.description, "field:descText"); assert.equal(k.id, "ignore"); assert.equal(m[1][m[0].indexOf("description")], "<p>Ήσυχο.</p>");
});
test("εμφωλευμένα πεδία: φωτογραφίες σε λίστα και χαρακτηριστικά ως όνομα και τιμή", () => {
  const m = read(`<catalog>${[1, 2].map((n) => `<row><code>MOD-${100 + n}</code><barcode>${ean(n)}</barcode><images><image>https://shop.example/${n}.jpg</image><image>https://shop.example/${n}b.jpg</image></images><specs><spec><name>Χρώμα</name><value>Λευκό</value></spec><spec><name>Στροφές</name><value>1400</value></spec></specs></row>`).join("")}</catalog>`), k = keys(m);
  assert.deepEqual(m[0], ["code", "barcode", "images image 1", "images image 2", "Χρώμα", "Στροφές"]);
  assert.equal(k["images image 1"], "media:image"); assert.equal(k["Χρώμα"], "spec"); assert.equal(m[1][5], "1400");
});
test("στα ευρήματα η θέση λέει πεδίο και προϊόν, όχι κελί", () => {
  const m = read(SKROUTZ.replace(ean(2), ean(1))), f = checkTable({ cells: m, headerRow: 0, columns: guess(m).columns, refs: REFS, feed: true }).findings.find((x) => x.rule === "same-barcode")!;
  assert.equal(f.cell, "ean, προϊόν 2"); assert.match(f.title, /το προϊόν 1$/); assert.match(f.id, /^same-barcode:[A-Z]+3$/);
});
test("δύο τιμές: μετρά αυτή με ΦΠΑ, η χονδρική ξεχωρίζει, ημερομηνίες και απόθεμα δεν ρωτιούνται", () => {
  const g = guess(read(`<products>${[1, 2].map((n) => `<product><title>Δοκιμή ${n}</title><price>402,42</price><price_with_vat>499,00</price_with_vat><wholesale_price>350,10</wholesale_price><created_at>2026-01-01</created_at><stock>Y</stock><category_id>55</category_id><category_path>Συσκευές &gt; Πλυντήρια</category_path><ean>${ean(n)}</ean></product>`).join("")}</products>`));
  assert.deepEqual(Object.values(g.columns).map(columnKey), ["field:name", "ignore", "rrp", "cost", "ignore", "ignore", "ignore", "category", "field:barcode"]); assert.deepEqual(g.unsure, []);
});
test("ελληνικά Windows και ένα μόνο προϊόν", () => {
  const m = feedSheet(iconv.encode(`<?xml version="1.0" encoding="windows-1253"?><products><product><name>Ψυγείο</name><ean>${ean(1)}</ean></product></products>`, "win1253")).matrix;
  assert.equal(m[1][0], "Ψυγείο");
});
test("ό,τι δεν διαβάζεται λέει γιατί", () => {
  assert.throws(() => read(`<?xml version="1.0"?><!DOCTYPE l [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;&a;">]><products><product><name>&b;</name></product></products>`), /ENTITY/);
  assert.throws(() => feedSheet(Buffer.from("﻿<!DOCTYPE l [<!ENTITY a 'x'>]><a/>", "utf16le")), /ENTITY/);
  assert.throws(() => read("<shop><created>σήμερα</created></shop>"), /Δεν βρήκαμε προϊόντα/);
  assert.throws(() => read(`<products>${"<product><ean>1</ean></product>".repeat(10_001)}</products>`), /10\.000/);
  assert.throws(() => read(`<products><product>${Array.from({ length: 401 }, (_, i) => `<f${i}>1</f${i}>`).join("")}</product><product><a>1</a></product></products>`), /πεδία/);
});
test("τι κατέβηκε φαίνεται από τα bytes", () => {
  const b = (s: string) => Buffer.from(s);
  assert.equal(sniff(b("﻿\n<?xml version='1.0'?><a/>"), "text/html"), "xml"); assert.equal(sniff(b("<!DOCTYPE html><html>")), "html"); assert.equal(sniff(b("<div>Σύνδεση</div>"), "text/html"), "html");
  assert.equal(sniff(b("PK\u0003\u0004")), "xlsx"); assert.equal(sniff(b("a;b\n1;2"), "text/csv"), "csv"); assert.equal(sniff(b("{}"), "application/json"), null);
});
