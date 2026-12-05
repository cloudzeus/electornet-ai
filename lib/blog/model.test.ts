import test from "node:test";
import assert from "node:assert/strict";
import { buildTree, canMove, checkPost, cleanBody, cleanDoc, cleanHeader, headings, postState, readMinutes, safeHref, youtubeId, type CatRow } from "./model";

const cats: CatRow[] = [
  { id: "a", parentId: null, sortNo: 0, name: "Οδηγοί" },
  { id: "b", parentId: "a", sortNo: 1, name: "Λευκές" },
  { id: "c", parentId: "b", sortNo: 0, name: "Πλυντήρια" },
  { id: "d", parentId: "a", sortNo: 0, name: "Κλιματισμός" },
  { id: "e", parentId: null, sortNo: 1, name: "Νέα" },
];

test("δέντρο: σειρά αδελφών και βάθος", () => {
  const t = buildTree(cats);
  assert.deepEqual(t.map((n) => n.id), ["a", "e"]);
  assert.deepEqual(t[0].children.map((n) => n.id), ["d", "b"]);
  assert.equal(t[0].children[1].children[0].depth, 3);
});

test("μετακίνηση: όχι μέσα στον εαυτό της, έως 3 επίπεδα", () => {
  assert.equal(canMove(cats, "a", "c").ok, false); // μέσα σε απόγονό της
  assert.equal(canMove(cats, "b", "b").ok, false);
  assert.equal(canMove(cats, "c", "d").ok, true); // Πλυντήρια κάτω από Κλιματισμός = επίπεδο 3
  assert.equal(canMove(cats, "b", "d").ok, false); // Λευκές (με παιδί) κάτω από επίπεδο 2 = 4 επίπεδα
  assert.equal(canMove(cats, "b", null).ok, true);
  assert.equal(canMove(cats, "e", "c").ok, false); // κάτω από επίπεδο 3
  assert.equal(canMove(cats, "e", "zzz").ok, false);
});

test("σύνδεσμοι: μόνο site, https, mailto, tel", () => {
  assert.equal(safeHref("/k/klimatismos"), "/k/klimatismos");
  assert.equal(safeHref("https://euronics.gr/a"), "https://euronics.gr/a");
  assert.equal(safeHref("tel:+302100000000"), "tel:+302100000000");
  for (const bad of ["javascript:alert(1)", "//evil.example", "data:text/html,x", "http://plain.example", " JaVaScRiPt:1"]) assert.equal(safeHref(bad), null, bad);
});

test("κείμενο: άγνωστοι κόμβοι και επικίνδυνοι σύνδεσμοι πετιούνται", () => {
  const doc = cleanDoc({ type: "doc", content: [
    { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Τίτλος" }] },
    { type: "paragraph", content: [{ type: "text", text: "κακό", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }, { type: "bold" }] }, { type: "image", attrs: { src: "x" } }] },
    { type: "script", content: [{ type: "text", text: "alert(1)" }] },
  ] });
  assert.equal(doc.content?.length, 2);
  assert.equal(doc.content?.[0].attrs?.level, 2);
  assert.deepEqual(doc.content?.[1].content?.[0].marks, [{ type: "bold" }]);
  assert.equal(doc.content?.[1].content?.length, 1);
  assert.equal(cleanDoc(null).content?.[0].type, "paragraph");
});

test("ενότητες: άγνωστος τύπος και ξένα αρχεία απορρίπτονται", () => {
  const body = cleanBody([
    { id: "1", type: "photos", layout: "nope", images: [{ src: "https://euronics.b-cdn.net/a.jpg", alt: "α" }, { src: "javascript:1", alt: "" }, { src: "//x.example/a.jpg" }] },
    { id: "2", type: "video", source: "youtube", src: "https://youtu.be/dQw4w9WgXcQ" },
    { id: "3", type: "video", source: "youtube", src: "https://example.com/v" },
    { id: "4", type: "iframe", src: "x" },
    { id: "5", type: "products", productIds: ["p1", 7, "p2"] },
  ]);
  assert.equal(body.length, 4);
  assert.deepEqual(body[0], { id: "1", type: "photos", layout: "single", images: [{ src: "https://euronics.b-cdn.net/a.jpg", alt: "α" }] });
  assert.equal(body[1].type === "video" && body[1].src, "https://youtu.be/dQw4w9WgXcQ");
  assert.equal(body[2].type === "video" && body[2].src, "");
  assert.deepEqual(body[3].type === "products" && body[3].productIds, ["p1", "p2"]);
  assert.equal(cleanHeader({ kind: "x", images: "no" }).kind, "photo");
});

test("youtube id από κάθε μορφή διεύθυνσης", () => {
  for (const u of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ?t=3", "https://www.youtube.com/shorts/dQw4w9WgXcQ", "https://www.youtube.com/watch?list=x&v=dQw4w9WgXcQ"]) assert.equal(youtubeId(u), "dQw4w9WgXcQ", u);
  assert.equal(youtubeId("https://vimeo.com/123"), null);
});

test("προβολή: δημοσιευμένο με μελλοντική ημερομηνία = προγραμματισμένο", () => {
  const now = new Date("2026-12-05T10:00:00Z");
  assert.equal(postState({ status: "draft", publishAt: new Date("2026-01-01") }, now), "draft");
  assert.equal(postState({ status: "published", publishAt: new Date("2026-12-12T09:00:00Z") }, now), "scheduled");
  assert.equal(postState({ status: "published", publishAt: new Date("2026-12-05T10:00:00Z") }, now), "live");
  assert.equal(postState({ status: "published", publishAt: null }, now), "live");
});

test("περιεχόμενα, λεπτά ανάγνωσης, έλεγχος δημοσίευσης", () => {
  const text = (level: number, t: string) => ({ type: "heading", attrs: { level }, content: [{ type: "text", text: t }] });
  const body = cleanBody([{ id: "t", type: "text", doc: { type: "doc", content: [text(2, "Πρώτο"), text(3, "Υπότιτλος"), { type: "paragraph", content: [{ type: "text", text: "λέξη ".repeat(450) }] }, text(2, "Δεύτερο")] } }]);
  assert.deepEqual(headings(body), [{ id: "enotita-1", text: "Πρώτο" }, { id: "enotita-2", text: "Δεύτερο" }]);
  assert.equal(readMinutes(body), 2);
  const base = { title: "Τ", excerpt: "Π", body, categoryId: "c", authorId: "a", seoDescription: "x" };
  assert.deepEqual(checkPost({ ...base, header: { kind: "photo", images: [{ src: "/a.jpg", alt: "α" }] } }), []);
  const bad = checkPost({ ...base, title: " ", categoryId: null, header: { kind: "photo", images: [] } });
  assert.equal(bad.filter((i) => i.level === "error").length, 2);
  assert.equal(bad.filter((i) => i.level === "warn").length, 1);
});
