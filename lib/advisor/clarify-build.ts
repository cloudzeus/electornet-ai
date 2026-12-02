/**
 * Γράφει τις διευκρινιστικές ερωτήσεις κάθε κατηγορίας (βλ. clarify.ts) στο RAG. Δύο από AI πάνω στα ΠΡΑΓΜΑΤΙΚΑ φίλτρα
 * και τον οδηγό αγοράς της κατηγορίας (χρήση / μέγεθος / το πιο κρίσιμο χαρακτηριστικό), και μία για τον προϋπολογισμό
 * από τις πραγματικές τιμές (χωρίς AI). Ξαναγράφει μόνο νέες ή αλλαγμένες κατηγορίες (hash φίλτρων + ζωνών τιμής).
 * Τρέχει από την εργασία advisor-guides και από το `npm run advisor:clarify`.
 */
import { createHash, randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { chat, parseJson } from "@/lib/ai/openrouter";
import { embedTexts, toVector } from "@/lib/vector/embed";
import { SHOP_SOURCES } from "@/lib/data/db-catalog";
import { CLARIFY_KIND, resetClarify, type CategoryClarify, type ClarifyQuestion } from "./clarify";

// γράφεται μία φορά ανά κατηγορία: καλό μοντέλο, μικρή απάντηση (~0,005 $/κατηγορία)
const MODEL = process.env.ADVISOR_CLARIFY_MODEL || process.env.ADVISOR_GUIDES_MODEL || "anthropic/claude-sonnet-5-5";
const WHERE = { source: { in: SHOP_SOURCES }, active: true, media: { some: { kind: "image", hidden: false } } } as const;

const nice = (v: number) => (v < 100 ? Math.round(v / 10) * 10 : v < 1000 ? Math.round(v / 50) * 50 : Math.round(v / 100) * 100);
const eur = (v: number) => `${v.toLocaleString("el-GR")} €`;

/** Προϋπολογισμός από τα τριτημόρια των πραγματικών τιμών — ίδια λογική με τη γενική κατάταξη (φθηνά / μεσαία / ακριβά). */
export function budgetQuestion(prices: number[]): ClarifyQuestion | null {
  const p = prices.filter((x) => x > 0).sort((a, b) => a - b);
  if (p.length < 6) return null;
  const a = nice(p[Math.floor(p.length / 3)]), b = nice(p[Math.floor((2 * p.length) / 3)]);
  if (!(a > 0 && b > a)) return null;
  return { q: "Τι προϋπολογισμό έχεις;", options: [
    { label: `Έως ${eur(a)}`, say: `έως ${a} €` },
    { label: `${eur(a)} – ${eur(b)}`, say: `από ${a} έως ${b} €` },
    { label: `Πάνω από ${eur(b)}`, say: `πάνω από ${b} €` },
    { label: "Το φθηνότερο", say: "με το χαμηλότερο κόστος" },
  ] };
}

async function write(name: string, parent: string, n: number, facets: string, guide: string): Promise<{ noun: string; qs: ClarifyQuestion[]; model: string } | null> {
  const r = await chat({
    feature: "advisor-clarify", model: MODEL, json: true, maxTokens: 900, temperature: 0.2, timeoutMs: 60000, reasoning: "low",
    messages: [
      { role: "system", content: `Είσαι έμπειρος πωλητής ηλεκτρικών στην Ελλάδα. Όταν ένας πελάτης λέει μόνο «θέλω ${name.toLowerCase()}», ποιες 2 ερωτήσεις του κάνεις για να του δείξεις αμέσως το σωστό; Απαντάς ΜΟΝΟ με JSON {"noun": string, "qs": [{"q": string, "options": [{"label": string, "say": string}]}]}.
- "noun": το είδος στον ενικό, με μικρά, όπως το λέει ο πελάτης («πλυντήριο ρούχων», «τηλεόραση», «κλιματιστικό»).
- ΑΚΡΙΒΩΣ 2 ερωτήσεις, οι πιο κρίσιμες για να διαλέξει: πρώτα χρήση/μέγεθος (άτομα, τ.μ., απόσταση θέασης, χώρος), μετά το χαρακτηριστικό που ξεχωρίζει περισσότερο τα μοντέλα. ΟΧΙ τιμή/προϋπολογισμό, ΟΧΙ μάρκα (τα ρωτάμε αλλού).
- "q": έως 7 λέξεις, απλά ελληνικά, στον ενικό («Για πόσα άτομα;»).
- 3–4 options ανά ερώτηση, που καλύπτουν ΟΛΟ το εύρος των ΦΙΛΤΡΩΝ (όχι επιλογή χωρίς προϊόντα). "label": έως 4 λέξεις, όπως θα το έλεγε ο πελάτης («1–2 άτομα»). "say": η φράση που μπαίνει στην αναζήτηση, με το ΤΕΧΝΙΚΟ νούμερο από τα φίλτρα σε παρένθεση («για 1–2 άτομα (6–7 κιλά)», «για σαλόνι 25–35 τ.μ. (12.000 BTU)»)· έως 10 λέξεις.
- Αν η κατηγορία δεν έχει νόημα για ερωτήσεις (αξεσουάρ, ανταλλακτικά), qs=[].` },
      { role: "user", content: `ΚΑΤΗΓΟΡΙΑ: ${parent} › ${name} (${n} είδη)\n\nΦΙΛΤΡΑ (όνομα: τιμές με πλήθος ειδών):\n${facets || "(κανένα)"}\n\nΟΔΗΓΟΣ ΑΓΟΡΑΣ:\n${guide || "—"}` },
    ],
  });
  const j = parseJson<{ noun?: string; qs?: { q?: string; options?: { label?: string; say?: string }[] }[] }>(r.text);
  if (!j?.noun) return null;
  const qs = (j.qs ?? []).slice(0, 2).flatMap((q): ClarifyQuestion[] => {
    const options = (q.options ?? []).filter((o): o is { label: string; say: string } => !!o.label?.trim() && !!o.say?.trim()).slice(0, 4).map((o) => ({ label: o.label.trim().slice(0, 40), say: o.say.trim().slice(0, 90) }));
    return q.q?.trim() && options.length >= 2 ? [{ q: q.q.trim().slice(0, 60), options }] : [];
  });
  return { noun: j.noun.trim().toLowerCase().slice(0, 40), qs, model: r.model };
}

export async function buildClarify(opts: { force?: boolean; only?: string | null; limit?: number; log?: (s: string) => void } = {}) {
  const log = opts.log ?? (() => {});
  const cats = await db.category.findMany({ where: { depth: 2, ...(opts.only ? { slug: opts.only } : {}) }, select: { id: true, slug: true, name: true, parent: { select: { name: true } } } });
  const counts = new Map((await db.product.groupBy({ by: ["categoryId"], where: WHERE, _count: true })).map((r) => [r.categoryId, r._count]));
  const have = new Map((await db.vectorDoc.findMany({ where: { kind: CLARIFY_KIND }, select: { refId: true, hash: true } })).map((d) => [d.refId, d.hash]));
  const guides = new Map((await db.advisorGuide.findMany({ select: { categoryId: true, guide: true } }).catch(() => [])).map((g) => [g.categoryId, g.guide]));
  let made = 0, kept = 0, failed = 0, pending = 0;
  const queue = cats.filter((c) => (counts.get(c.id) ?? 0) >= 3);
  // ένα-ένα, με παύση: η βάση είναι κοινή με το live site (2/12: δύο επανεκκινήσεις Postgres στο πρώτο παράλληλο τρέξιμο)
  for (let c = queue.shift(); c; c = queue.shift()) {
    {
      const n = counts.get(c.id)!;
      // ίδια ελαφριά ερώτηση με το loadFacets του engine (τρέχει σε κάθε ερώτηση πελάτη)
      const facetRows = await db.facet.findMany({ where: { categoryId: c.id, productCount: { gt: 0 } }, orderBy: { sortNo: "asc" }, take: 14, select: { id: true, label: true } });
      const valueRows = facetRows.length ? await db.productFacetValue.groupBy({ by: ["facetId", "value"], where: { facetId: { in: facetRows.map((f) => f.id) }, product: { categoryId: c.id, active: true } }, _count: { _all: true } }) : [];
      const priceRows = await db.product.findMany({ where: { categoryId: c.id, active: true, source: { in: SHOP_SOURCES } }, select: { price: true } });
      const facets = facetRows.map((f) => `${f.label}: ${valueRows.filter((v) => v.facetId === f.id).sort((a, b) => b._count._all - a._count._all).slice(0, 14).map((v) => `${v.value} (${v._count._all})`).join(" | ")}`).filter((l) => !l.endsWith(": ")).join("\n");
      const budget = budgetQuestion(priceRows.map((p) => Number(p.price ?? 0)));
      const hash = createHash("sha1").update([facetRows.map((f) => f.label).sort().join("|"), budget?.options.map((o) => o.say).join("|") ?? ""].join("#")).digest("hex").slice(0, 12);
      if (!opts.force && have.get(c.id) === hash) { kept++; continue; }
      if (opts.limit !== undefined && made + failed >= opts.limit) { pending++; continue; }
      const w = await write(c.name, c.parent?.name ?? "", n, facets, guides.get(c.id) ?? "").catch((e) => { log(`  ${c.name}: ${e.message}`); return null; });
      if (!w) { failed++; log(`✗ ${c.name}`); continue; }
      const clarify: CategoryClarify = { noun: w.noun, qs: [...w.qs, ...(budget && w.qs.length ? [budget] : [])] };
      const text = `${c.name}: ${clarify.qs.map((q) => `${q.q} ${q.options.map((o) => o.label).join(" / ")}`).join(" · ")}`;
      const vec = await embedTexts([text]).then((r) => r.vectors[0] ?? null).catch(() => null);
      await db.$executeRawUnsafe(
        `INSERT INTO "VectorDoc" (id, kind, "refId", title, text, meta, hash, model, dims, embedding, stale, "embeddedAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10::vector, false, now(), now())
         ON CONFLICT (kind, "refId") DO UPDATE SET title = EXCLUDED.title, text = EXCLUDED.text, meta = EXCLUDED.meta, hash = EXCLUDED.hash, model = EXCLUDED.model, dims = EXCLUDED.dims, embedding = EXCLUDED.embedding, "embeddedAt" = now(), "updatedAt" = now()`,
        randomUUID(), CLARIFY_KIND, c.id, c.name, text, JSON.stringify({ clarify, slug: c.slug }), hash, w.model, vec?.length ?? null, vec ? toVector(vec) : null,
      );
      made++; log(`✓ ${c.name}: ${clarify.qs.map((q) => q.q).join(" · ") || "(χωρίς ερωτήσεις)"}`);
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  if (made) resetClarify();
  return { made, kept, failed, pending };
}
