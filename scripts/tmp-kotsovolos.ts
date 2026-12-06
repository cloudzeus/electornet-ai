// Δοκιμή: σύγκριση τιμών με kotsovolos.gr σε δείγμα (μόνο αναγνώσεις, τίποτα δεν γράφεται στη βάση).
// npx tsx scripts/tmp-kotsovolos.ts <λέξη κατηγορίας μας> <πρόθεμα διαδρομής kotsovolos> [πλήθος]
import "dotenv/config";
import assert from "node:assert";
import { db } from "../lib/db";

const [catWord = "τηλεόρ", kPrefix = "sound-vision/televisions", nArg = "50"] = process.argv.slice(2);
const UA = "Mozilla/5.0 (compatible; price-check-sample)";
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
// Ο Κωτσόβολος κόβει την κατάληξη περιοχής (QE65QN90DATXXH → qe65qn90da, F4WV912P2E.ABWQPHS → f4wv912p2ea):
// ταιριάζει όταν ένα κομμάτι του slug (ή δύο διαδοχικά) και το μοντέλο μας είναι το ένα αρχή του άλλου, με ≥6 χαρακτήρες και ψηφίο.
// shortcut: δεν πιάνει κινητά (εκεί το slug έχει όνομα, όχι κωδικό)· για αυτά θέλει ταίριασμα ονόματος + μνήμης + χρώματος
const tokens = (last: string) => { const t = last.split("-").map(norm); return [...t, ...t.slice(1).map((x, i) => t[i] + x)]; };
const matches = (last: string, brand: string, model: string) =>
  norm(last).includes(norm(brand)) &&
  tokens(last).some((t) => { const [a, b] = t.length <= model.length ? [t, model] : [model, t]; return a.length >= 6 && /\d/.test(a) && b.startsWith(a); });
assert(matches("320409-απορ-90cm-aeg-dve5962hb-black", "AEG", norm("DVE5962HB")));
assert(matches("300899-tv-led-65-samsung-qe65qn90da", "Samsung", norm("QE65QN90DATXXH")));
assert(matches("1-lg-f4wv912p2ea-12kg", "LG", norm("F4WV912P2E.ABWQPHS")));
assert(!matches("300899-tv-led-65-samsung-qe65qn90da", "Samsung", norm("QE65QN85DATXXH")));
assert(!matches("1-aeg-dve5962hb", "AEG", norm("DVE5"))); // πολύ κοντό μοντέλο = όχι

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const xml = await (await fetch("https://assets.kotsovolos.gr/feeds/productSiteMap.xml", { headers: { "user-agent": UA } })).text();
  const urls = [...xml.matchAll(/<loc>https:\/\/www\.kotsovolos\.gr\/([^<]+)<\/loc>/g)].map((m) => decodeURIComponent(m[1])).filter((u) => u.startsWith(kPrefix));
  const kot = urls.map((u) => { const last = u.split("/").pop()!; return { url: u, art: last.split("-")[0], last }; });
  console.log(`kotsovolos ${kPrefix}: ${kot.length} προϊόντα`);

  const prods = await db.product.findMany({
    where: { active: true, price: { gt: 0 }, category: { name: { contains: catWord, mode: "insensitive" } } },
    select: { title: true, sku: true, modelCode: true, price: true, brand: { select: { name: true } } },
    orderBy: { sku: "asc" },
    take: Number(nArg),
  });
  console.log(`δικά μας (ενεργά, με τιμή): ${prods.length}\n`);

  const rows: any[] = [];
  for (const p of prods) {
    const model = norm(p.modelCode ?? "");
    const hits = kot.filter((k) => matches(k.last, p.brand.name, model));
    if (hits.length !== 1) { rows.push({ title: p.title, our: p.price, status: hits.length ? `πολλά (${hits.length})` : "δεν βρέθηκε", model: p.modelCode }); continue; }
    await sleep(1500);
    const j: any = await (await fetch(`https://www.kotsovolos.gr/api/ext/getProductByArticleNumber?articleNumber=${hits[0].art}`, { headers: { "user-agent": UA } })).json().catch(() => null);
    const e = j?.catalogEntryView?.[0];
    const offer = Number(e?.price?.find((x: any) => x.usage === "Offer")?.value ?? e?.price?.[0]?.value);
    rows.push({ title: p.title, model: p.modelCode, kTitle: e?.name, our: p.price, kot: offer || null, diffPct: offer ? Math.round(((p.price! - offer) / offer) * 1000) / 10 : null, status: offer ? "ok" : "χωρίς τιμή" });
  }
  for (const r of rows) console.log(r.status === "ok" ? `${r.diffPct! > 0 ? "▲" : r.diffPct! < 0 ? "▼" : "="} ${String(r.diffPct).padStart(6)}%  εμείς ${r.our}€  κωτσ. ${r.kot}€  | ${r.title}  ⇄  ${r.kTitle}` : `·  ${r.status.padEnd(12)} | ${r.title} [${r.model ?? "χωρίς μοντέλο"}]`);
  const ok = rows.filter((r) => r.status === "ok");
  console.log(`\nταίριαξαν ${ok.length}/${rows.length} · ακριβότεροι σε ${ok.filter((r) => r.diffPct > 0).length}, φθηνότεροι σε ${ok.filter((r) => r.diffPct < 0).length}, ίδια ${ok.filter((r) => r.diffPct === 0).length}`);
  await import("node:fs").then((fs) => fs.writeFileSync(process.env.OUT ?? "/dev/null", JSON.stringify(rows, null, 1)));
  await db.$disconnect(); process.exit(0);
})();
