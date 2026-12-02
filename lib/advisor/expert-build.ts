/**
 * Γράφει τη μνήμη του ειδικού κάθε κατηγορίας (βλ. expert.ts) στο RAG: από τα ΠΡΑΓΜΑΤΙΚΑ κλειδιά χαρακτηριστικών
 * (εύρος, δείγματα) και τον οδηγό αγοράς, τι σημαίνει κάθε χαρακτηριστικό και ποιοι συνδυασμοί τους φτιάχνουν «προφίλ».
 * Ξαναγράφει μόνο νέες ή αλλαγμένες κατηγορίες (hash κλειδιών). Τρέχει από την εργασία advisor-guides και το `npm run advisor:expert`.
 */
import { createHash, randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { chat, parseJson } from "@/lib/ai/openrouter";
import { embedTexts, toVector } from "@/lib/vector/embed";
import { SHOP_SOURCES } from "@/lib/data/db-catalog";
import { indexSpecs, productPasses, type ExpertCond, type ExpertProfile, type SpecKeyInfo } from "./spec-criteria";
import { EXPERT_KIND, resetExpert, type CategoryExpert } from "./expert";

const MODEL = process.env.ADVISOR_EXPERT_MODEL || process.env.ADVISOR_GUIDES_MODEL || "anthropic/claude-sonnet-5-5";
const WHERE = { source: { in: SHOP_SOURCES }, active: true, media: { some: { kind: "image", hidden: false } } } as const;

/** Κρατά μόνο κριτήρια πάνω σε υπαρκτά κλειδιά, με αριθμό ΜΕΣΑ στο εύρος (αλλιώς το πληρούν όλα ή κανένα). */
export function cleanCond(x: Partial<ExpertCond>, by: Map<string, SpecKeyInfo>): ExpertCond | null {
  const keys = (x.keys ?? []).filter((k) => by.has(k));
  if (!keys.length || !x.op || !["gte", "lte", "has"].includes(x.op) || x.value === undefined || x.value === null || x.value === "") return null;
  if (x.op === "has") return { keys, op: "has", value: String(x.value) };
  const v = Number(x.value), k = by.get(keys[0])!;
  return Number.isFinite(v) && k.min !== null && v > k.min && v < k.max! ? { keys, op: x.op, value: v } : null;
}

async function write(name: string, parent: string, n: number, index: SpecKeyInfo[], guide: string): Promise<(CategoryExpert & { model: string }) | null> {
  const r = await chat({
    feature: "advisor-expert", model: MODEL, json: true, maxTokens: 4000, temperature: 0.2, timeoutMs: 120000, reasoning: "medium",
    messages: [
      { role: "system", content: `Είσαι ο πιο έμπειρος τεχνικός-πωλητής ηλεκτρικών στην Ελλάδα. Μαθαίνεις σε νέο πωλητή να ΔΙΑΒΑΖΕΙ τα χαρακτηριστικά μιας κατηγορίας. Απαντάς ΜΟΝΟ με JSON {"glossary": [{"key": string, "means": string, "scale": string}], "profiles": [{"label": string, "conds": [{"keys": string[], "op": "gte"|"lte"|"has", "value": number|string}], "meaning": string}]}.
- glossary: ένα για κάθε σημαντικό κλειδί της λίστας (έως 25, όχι κωδικοί/χρώματα/εγγυήσεις). "key" ΑΚΡΙΒΩΣ όπως στη λίστα. "means": τι σημαίνει για τον πελάτη στην πράξη, απλά ελληνικά, έως 14 λέξεις («πόσο στεγνά βγαίνουν τα ρούχα· λιγότερο άπλωμα»). "scale": χαμηλό / καλό / κορυφαίο με νούμερα και μονάδες από το εύρος της λίστας («1000 χαμηλό · 1400 καλό · 1600 κορυφαίο»)· για ναι/όχι, πότε αξίζει.
- profiles: 3–8 ΣΥΝΔΥΑΣΜΟΙ 2–3 χαρακτηριστικών που μαζί κάνουν το προϊόν κάτι συγκεκριμένο για τον πελάτη («Για μεγάλη οικογένεια», «Αθόρυβο για διαμέρισμα», «Οικονομικό στο ρεύμα», «Για gaming»). "label" έως 4 λέξεις. "conds": κριτήρια με "keys" ΑΚΡΙΒΩΣ από τη λίστα, αριθμός στη μονάδα των δειγμάτων και ΜΕΣΑ στο εύρος [min–max]· "has" μόνο με λέξη που υπάρχει στα δείγματα. "meaning": γιατί ο συνδυασμός μετράει, μία φράση έως 16 λέξεις.
- Μόνο γνώση — ΟΧΙ μάρκες, μοντέλα, τιμές.` },
      { role: "user", content: `ΚΑΤΗΓΟΡΙΑ: ${parent} › ${name} (${n} είδη)\n\nΧΑΡΑΚΤΗΡΙΣΤΙΚΑ (κλειδί | είδη | εύρος | δείγματα):\n${index.map((k) => `${k.key} | ${k.count} | ${k.min !== null ? `${k.min}–${k.max}` : "—"} | ${k.samples.join(" · ")}`).join("\n")}\n\nΟΔΗΓΟΣ ΑΓΟΡΑΣ:\n${guide || "—"}` },
    ],
  });
  const j = parseJson<{ glossary?: Partial<CategoryExpert["glossary"][number]>[]; profiles?: { label?: string; conds?: Partial<ExpertCond>[]; meaning?: string }[] }>(r.text);
  if (!j?.glossary?.length) return null;
  const by = new Map(index.map((k) => [k.key, k]));
  const glossary = j.glossary.filter((t) => t.key && by.has(t.key) && t.means?.trim()).slice(0, 25).map((t) => ({ key: t.key!, means: t.means!.trim().slice(0, 140), scale: (t.scale ?? "").trim().slice(0, 140) }));
  const profiles = (j.profiles ?? []).flatMap((p): ExpertProfile[] => {
    const conds = (p.conds ?? []).map((c) => cleanCond(c, by));
    // ένα κριτήριο που πέταξε = το προφίλ δεν ελέγχεται σωστά· όλο έξω
    return p.label?.trim() && conds.length >= 2 && conds.every(Boolean) ? [{ label: p.label.trim().slice(0, 40), conds: conds as ExpertCond[], meaning: (p.meaning ?? "").trim().slice(0, 160) }] : [];
  }).slice(0, 8);
  return glossary.length ? { glossary, profiles, model: r.model } : null;
}

export async function buildExpert(opts: { force?: boolean; only?: string | null; limit?: number; log?: (s: string) => void } = {}) {
  const log = opts.log ?? (() => {});
  const cats = await db.category.findMany({ where: { depth: 2, ...(opts.only ? { slug: opts.only } : {}) }, select: { id: true, slug: true, name: true, parent: { select: { name: true } } } });
  const counts = new Map((await db.product.groupBy({ by: ["categoryId"], where: WHERE, _count: true })).map((r) => [r.categoryId, r._count]));
  const have = new Map((await db.vectorDoc.findMany({ where: { kind: EXPERT_KIND }, select: { refId: true, hash: true } })).map((d) => [d.refId, d.hash]));
  const guides = new Map((await db.advisorGuide.findMany({ select: { categoryId: true, guide: true } }).catch(() => [])).map((g) => [g.categoryId, g.guide]));
  let made = 0, kept = 0, failed = 0, pending = 0;
  // ένα-ένα: η βάση είναι κοινή με το live site
  for (const c of cats.filter((x) => (counts.get(x.id) ?? 0) >= 3)) {
    const n = counts.get(c.id)!;
    const rows = await db.spec.findMany({ where: { product: { ...WHERE, categoryId: c.id } }, select: { key: true, value: true, productId: true } });
    const index = indexSpecs(rows, Math.min(Math.max(2, Math.ceil(n * 0.5)), Math.max(5, Math.round(n * 0.15)))).slice(0, 60);
    if (index.length < 3) continue; // χωρίς χαρακτηριστικά δεν έχει τι να μάθει
    const hash = createHash("sha1").update(index.map((k) => k.key).sort().join("|")).digest("hex").slice(0, 12);
    if (!opts.force && have.get(c.id) === hash) { kept++; continue; }
    if (opts.limit !== undefined && made + failed >= opts.limit) { pending++; continue; }
    const w = await write(c.name, c.parent?.name ?? "", n, index, guides.get(c.id) ?? "").catch((e) => { log(`  ${c.name}: ${e.message}`); return null; });
    if (!w) { failed++; log(`✗ ${c.name}`); continue; }
    // πόσα προϊόντα πληρούν κάθε προφίλ: ένα που δεν το πληροί κανένα δεν βοηθά
    const byProduct = new Map<string, { key: string; value: string }[]>();
    for (const r of rows) byProduct.set(r.productId, [...(byProduct.get(r.productId) ?? []), r]);
    const profiles = w.profiles.filter((p) => [...byProduct.values()].some((vals) => p.conds.every((cd) => productPasses(vals.filter((v) => cd.keys.includes(v.key)), { ...cd, need: "" }) === true)));
    const expert: CategoryExpert = { glossary: w.glossary, profiles };
    const text = `${c.name}: ${expert.glossary.map((t) => `${t.key} — ${t.means}`).join(" · ")}${profiles.length ? ` · Προφίλ: ${profiles.map((p) => p.label).join(", ")}` : ""}`;
    const vec = await embedTexts([text.slice(0, 6000)]).then((r) => r.vectors[0] ?? null).catch(() => null);
    await db.$executeRawUnsafe(
      `INSERT INTO "VectorDoc" (id, kind, "refId", title, text, meta, hash, model, dims, embedding, stale, "embeddedAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10::vector, false, now(), now())
       ON CONFLICT (kind, "refId") DO UPDATE SET title = EXCLUDED.title, text = EXCLUDED.text, meta = EXCLUDED.meta, hash = EXCLUDED.hash, model = EXCLUDED.model, dims = EXCLUDED.dims, embedding = EXCLUDED.embedding, "embeddedAt" = now(), "updatedAt" = now()`,
      randomUUID(), EXPERT_KIND, c.id, c.name, text, JSON.stringify({ expert, slug: c.slug }), hash, w.model, vec?.length ?? null, vec ? toVector(vec) : null,
    );
    made++; log(`✓ ${c.name}: ${expert.glossary.length} όροι · προφίλ ${profiles.map((p) => p.label).join(", ") || "—"}${w.profiles.length > profiles.length ? ` (${w.profiles.length - profiles.length} χωρίς προϊόν)` : ""}`);
    await new Promise((r) => setTimeout(r, 500));
  }
  if (made) resetExpert();
  return { made, kept, failed, pending };
}
