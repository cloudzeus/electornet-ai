import { test } from "node:test";
import assert from "node:assert/strict";
import { diffBrand, flattenBrand, rebuildBrand, revertBrandChange } from "./brand-diff";
import { withRegions, type BrandBlock, type BrandStore } from "./brand-store";

const blk = (id: string, zone: string): BrandBlock => ({ id, type: "text", zone, title: id } as unknown as BrandBlock);
const store = (blocks: BrandBlock[]): BrandStore => ({
  slug: "lg", name: "LG", wordmark: "LG", tagline: "Life's Good", theme: { mode: "light" } as BrandStore["theme"],
  hero: { kicker: "", title: ["a"], body: "", cta: { label: "", href: "" }, productId: "p1" }, blocks, seo: { title: "LG", description: "" },
});

const zones = (s: BrandStore) => s.blocks.map((b) => `${b.id}:${b.zone}`);

test("παλιά σελίδα (ζώνες top/main/bottom) → περιοχές με την ίδια σειρά και το ίδιο περιεχόμενο", () => {
  const s = withRegions(store([blk("a", "top"), blk("b", "main"), blk("x", undefined as unknown as string), blk("c", "bottom")]));
  assert.deepEqual(s.regions!.map((r) => r.id), ["top", "hero", "main", "bottom", "catalog"]);
  assert.deepEqual(zones(s), ["a:top-0", "b:main-0", "x:main-0", "c:bottom-0"]);
  // χωρίς components πάνω ή κάτω: μόνο η κύρια περιοχή ανάμεσα στα σταθερά κομμάτια
  assert.deepEqual(withRegions(store([])).regions!.map((r) => r.id), ["hero", "main", "catalog"]);
  // δεύτερο πέρασμα δεν αλλάζει τίποτα· τα σταθερά κομμάτια δεν χάνονται ούτε διπλασιάζονται
  assert.deepEqual(withRegions(s), s);
  const broken = withRegions({ ...s, regions: [{ id: "main", name: "Μ", layout: "1-1" }, { id: "hero", name: "x", layout: "1", fixed: "hero" }, { id: "h2", name: "x", layout: "1", fixed: "hero" }] });
  assert.deepEqual(broken.regions!.map((r) => r.fixed ?? r.id), ["main", "hero", "catalog"]);
  assert.deepEqual(zones(broken), ["b:main-0", "x:main-0"]);
});

test("λίστα ↔ σελίδα: κάθε περιοχή και μετά τα components της, στήλη προς στήλη", () => {
  const s = withRegions(store([blk("a", "top"), blk("b", "main"), blk("c", "bottom")]));
  s.regions = s.regions!.map((r) => (r.id === "main" ? { ...r, layout: "1-1" } : r));
  s.blocks.push(blk("d", "main-1"), blk("e", "main-0"));
  const keys = flattenBrand(s).map((x) => x.key);
  assert.deepEqual(keys, ["part:identity", "part:theme", "region:top", "blk:a", "part:hero", "region:main", "blk:b", "blk:e", "blk:d", "region:bottom", "blk:c", "region:catalog"]);
  const back = rebuildBrand(flattenBrand(s), s);
  assert.deepEqual(back.regions, s.regions);
  assert.deepEqual(zones(back).sort(), zones(s).sort());
  const l = flattenBrand(s); const [x] = l.splice(3, 1); l.splice(8, 0, x); // a → στο τέλος της κύριας περιοχής
  assert.deepEqual(zones(rebuildBrand(l, s)), ["b:main-0", "e:main-0", "d:main-1", "a:main-0", "c:bottom-0"]);
});

test("διαφορές και αναίρεση: ρυθμίσεις, hero, components, περιοχές, σειρά", () => {
  const pub = store([blk("a", "main"), blk("b", "main")]);
  const doc = withRegions({ ...structuredClone(pub), name: "LG Electronics", hero: { ...pub.hero, title: ["νέο"] } });
  doc.blocks = [doc.blocks[1], doc.blocks[0]];
  doc.regions = [...doc.regions!.slice(0, 2), { id: "rv", name: "Video", layout: "2-1" }, ...doc.regions!.slice(2)];
  doc.blocks.push(blk("n", "rv-1"));
  const c = diffBrand(doc, pub);
  assert.deepEqual(c.map((x) => `${x.type}:${x.key}`).sort(), ["added:blk:n", "added:region:rv", "changed:part:hero", "changed:part:identity", "order:order"]);
  const r = revertBrandChange(doc, pub, c.find((x) => x.key === "part:identity")!);
  assert.equal(r.name, "LG");
  assert.deepEqual(r.hero.title, ["νέο"]);
  const r2 = revertBrandChange(doc, pub, c.find((x) => x.type === "order")!);
  assert.deepEqual(r2.blocks.map((b) => b.id), ["a", "b", "n"]);
  // αναίρεση της νέας περιοχής: το component της δεν χάνεται, πάει στην περιοχή που προηγείται
  const r3 = revertBrandChange(doc, pub, c.find((x) => x.key === "region:rv")!);
  assert.deepEqual(r3.regions!.map((x) => x.id), ["hero", "main", "catalog"]);
  assert.equal(r3.blocks.find((b) => b.id === "n")?.zone, "main-0");
  // μόνο αλλαγή στήλης: φαίνεται ως αλλαγή «στήλη»
  const moved = withRegions(structuredClone(pub)); moved.regions = moved.regions!.map((x) => (x.id === "main" ? { ...x, layout: "1-1" } : x)); moved.blocks[1].zone = "main-1";
  assert.deepEqual(diffBrand(moved, pub).map((x) => `${x.key}:${x.type === "changed" ? x.what.join() : x.type}`).sort(), ["blk:b:στήλη", "region:main:στήλες"]);
  assert.deepEqual(diffBrand(pub, pub), []);
});
