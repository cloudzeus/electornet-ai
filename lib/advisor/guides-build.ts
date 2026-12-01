/**
 * «Εκπαίδευση» του Ερμή ανά κατηγορία: γράφει τον οδηγό αγοράς (γενική γνώση + κανόνες πάνω στα ΠΡΑΓΜΑΤΙΚΑ κλειδιά
 * χαρακτηριστικών) στον πίνακα AdvisorGuide. Τα προϊόντα δεν «μαθαίνονται» — ο Ερμής τα διαβάζει ζωντανά από τη βάση
 * σε κάθε ερώτηση· εδώ μαθαίνει πώς να τα ΚΡΙΝΕΙ.
 *
 * Ξαναγράφει μια κατηγορία μόνο όταν είναι νέα ή άλλαξαν τα κλειδιά χαρακτηριστικών της (ή με force). Τρέχει από την
 * εργασία advisor-guides (lib/scheduler/jobs.ts) και από το `npm run advisor:guides`.
 */
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { chat, parseJson } from "@/lib/ai/openrouter";
import { SHOP_SOURCES } from "@/lib/data/db-catalog";
import { indexSpecs, type SpecKeyInfo } from "./spec-criteria";
import { resetGuides, type CategoryGuide, type GuideRule } from "./guides";

/** Ο οδηγός γράφεται σπάνια και κρίνει όλες τις απαντήσεις της κατηγορίας: ισχυρό μοντέλο, όχι το γρήγορο του Ερμή. */
const MODEL = process.env.ADVISOR_GUIDES_MODEL || "anthropic/claude-sonnet-5-5";
// ίδιο εύρος με τη σκηνή (WIDE στο engine): ο οδηγός ισχύει και για το site
const WHERE = { source: { in: SHOP_SOURCES }, active: true, media: { some: { kind: "image", hidden: false } } } as const;

async function write(name: string, parent: string, n: number, index: SpecKeyInfo[], titles: string[]): Promise<Pick<CategoryGuide, "guide" | "rules"> & { model: string } | null> {
  const r = await chat({
    feature: "advisor-guides", model: MODEL, json: true, maxTokens: 4000, temperature: 0.2, timeoutMs: 120000, reasoning: "medium",
    messages: [
      { role: "system", content: `Είσαι έμπειρος πωλητής και τεχνικός ηλεκτρικών/ηλεκτρονικών ειδών στην Ελλάδα. Γράφεις τον ΟΔΗΓΟ ΑΓΟΡΑΣ μιας κατηγορίας για τον σύμβουλο πωλήσεων του καταστήματος: τη γενική γνώση που χρειάζεται για να ΚΡΙΝΕΙ τα χαρακτηριστικά και να συμβουλέψει σε σύνθετες ερωτήσεις («πολύ φωτεινό δωμάτιο», «για μοντάζ», «για ηλικιωμένο», «για μικρό μπάνιο»). ΟΧΙ προϊόντα, μάρκες ή τιμές — μόνο κριτήρια.
Απαντάς ΜΟΝΟ με JSON {"guide": string, "rules": [{"when": string, "keys": string[], "op": "gte"|"lte"|"has", "value": number|string, "why": string}]}.
- "guide": ελληνικά, έως 200 λέξεις, γραμμές που ξεκινούν με «- ». Τι μετράει περισσότερο σε αυτή την κατηγορία, ποια νούμερα είναι χαμηλά / καλά / κορυφαία (με μονάδες), πώς διαλέγεις μέγεθος/ισχύ για την ανάγκη (άτομα, τ.μ., χρήση), οι βασικοί συμβιβασμοί (τι κερδίζεις πληρώνοντας παραπάνω), τεχνολογίες και τι σημαίνουν στην πράξη, συχνά λάθη αγοράς. Γράψε ό,τι ισχύει γενικά — ακόμα κι αν δεν υπάρχει στα χαρακτηριστικά.
- "rules": 4–12 συχνές καταστάσεις πελάτη → κριτήριο πάνω στα ΧΑΡΑΚΤΗΡΙΣΤΙΚΑ. "keys" ΑΚΡΙΒΩΣ όπως στη λίστα (όλα όσα σημαίνουν το ίδιο). Αριθμός στη μονάδα των δειγμάτων και ΜΕΣΑ στο εύρος [min–max] — ένα κριτήριο που δεν πληροί κανένα είδος ή που το πληρούν όλα δεν βοηθά. "has" μόνο με λέξη που υπάρχει στα δείγματα. "when" = η κατάσταση με τα λόγια του πελάτη (έως 8 λέξεις)· "why" = μία φράση. Αν η λίστα δεν έχει κατάλληλο κλειδί, rules=[].` },
      { role: "user", content: `ΚΑΤΗΓΟΡΙΑ: ${parent} › ${name} (${n} είδη)\nΠΑΡΑΔΕΙΓΜΑΤΑ ΤΙΤΛΩΝ: ${titles.join(" | ")}\n\nΧΑΡΑΚΤΗΡΙΣΤΙΚΑ (κλειδί | είδη | εύρος | δείγματα):\n${index.map((k) => `${k.key} | ${k.count} | ${k.min !== null ? `${k.min}–${k.max}` : "—"} | ${k.samples.join(" · ")}`).join("\n") || "(κανένα)"}` },
    ],
  });
  const j = parseJson<{ guide?: string; rules?: Partial<GuideRule>[] }>(r.text);
  if (!j?.guide || j.guide.length < 80) return null;
  const by = new Map(index.map((k) => [k.key, k]));
  const rules = (j.rules ?? []).flatMap((x): GuideRule[] => {
    const keys = (x.keys ?? []).filter((k) => by.has(k));
    if (!keys.length || !x.when || !x.op || !["gte", "lte", "has"].includes(x.op) || x.value === undefined || x.value === null || x.value === "") return [];
    if (x.op !== "has") {
      const v = Number(x.value), k = by.get(keys[0])!;
      if (!Number.isFinite(v) || k.min === null || v <= k.min || v >= k.max!) return []; // έξω από το εύρος ή το πληρούν/αποκλείουν όλα
      return [{ when: x.when, keys, op: x.op, value: v, why: x.why ?? "" }];
    }
    return [{ when: x.when, keys, op: "has", value: String(x.value), why: x.why ?? "" }];
  });
  return { guide: j.guide.trim(), rules, model: r.model };
}

/**
 * Κάθε κατηγορία με ≥ 1 ενεργό είδος με φωτογραφία. `limit` = έως τόσες νέες/αλλαγμένες ανά τρέξιμο (κόστος/χρόνος).
 * Επιστρέφει πόσες γράφτηκαν, έμειναν ίδιες, απέτυχαν και πόσες περιμένουν το επόμενο τρέξιμο.
 */
export async function buildGuides(opts: { force?: boolean; only?: string | null; limit?: number; log?: (s: string) => void } = {}) {
  const log = opts.log ?? (() => {});
  const cats = await db.category.findMany({ where: { depth: 2, ...(opts.only ? { slug: opts.only } : {}) }, select: { id: true, slug: true, name: true, parent: { select: { name: true } } } });
  const counts = new Map((await db.product.groupBy({ by: ["categoryId"], where: WHERE, _count: true })).map((r) => [r.categoryId, r._count]));
  const have = new Map((await db.advisorGuide.findMany({ select: { categoryId: true, keysHash: true } })).map((g) => [g.categoryId, g.keysHash]));
  let made = 0, kept = 0, failed = 0, pending = 0;
  const queue = cats.filter((c) => (counts.get(c.id) ?? 0) >= 1);
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      const n = counts.get(c.id)!, where = { ...WHERE, categoryId: c.id };
      const rows = await db.spec.findMany({ where: { product: where }, select: { key: true, value: true, productId: true } });
      // ίδιο κατώφλι με το specIndex του engine
      const index = indexSpecs(rows, Math.min(Math.max(2, Math.ceil(n * 0.5)), Math.max(5, Math.round(n * 0.15)))).slice(0, 80);
      const keysHash = createHash("sha1").update(index.map((k) => k.key).sort().join("|")).digest("hex").slice(0, 12);
      if (!opts.force && have.get(c.id) === keysHash) { kept++; continue; }
      if (opts.limit !== undefined && made + failed >= opts.limit) { pending++; continue; }
      const titles = (await db.product.findMany({ where, select: { title: true }, take: 8, orderBy: { price: "desc" } })).map((p) => p.title.slice(0, 70));
      const g = await write(c.name, c.parent?.name ?? "", n, index, titles).catch((e) => { log(`  ${c.name}: ${e.message}`); return null; });
      if (!g) { failed++; log(`✗ ${c.name}`); continue; }
      const data = { name: c.name, slug: c.slug, keysHash, guide: g.guide, rules: g.rules as object[], model: g.model };
      await db.advisorGuide.upsert({ where: { categoryId: c.id }, create: { categoryId: c.id, ...data }, update: data });
      made++; log(`✓ ${c.name} (${n} είδη, ${index.length} κλειδιά, ${g.rules.length} κανόνες)`);
    }
  }));
  if (made) resetGuides();
  return { made, kept, failed, pending };
}
