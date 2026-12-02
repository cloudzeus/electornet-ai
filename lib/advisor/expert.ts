import "server-only";
import { db } from "@/lib/db";
import { swr } from "@/lib/cache/swr";
import { profilesOf, type Op } from "./spec-criteria";
export { profilesOf };

/**
 * Μνήμη του ειδικού ανά κατηγορία, από τα ΠΡΑΓΜΑΤΙΚΑ χαρακτηριστικά των προϊόντων της (expert-build.ts, νυχτερινή εργασία):
 * - glossary: τι σημαίνει κάθε χαρακτηριστικό στην πράξη και ποια τιμή είναι χαμηλή / καλή / κορυφαία·
 * - profiles: συνδυασμοί χαρακτηριστικών που κάνουν ένα προϊόν «κάτι» («αθόρυβο για οικογένεια» = ≥ 9 κιλά + ≤ 74 dB),
 *   με κριτήρια που ελέγχονται σε κώδικα πάνω σε κάθε προϊόν — όχι με «μου φαίνεται».
 * Ζει στο RAG (VectorDoc, kind "advisor-expert", refId = categoryId).
 */
export interface ExpertTerm { key: string; means: string; scale: string }
export type { ExpertCond, ExpertProfile } from "./spec-criteria";
import type { ExpertProfile } from "./spec-criteria";
export interface CategoryExpert { glossary: ExpertTerm[]; profiles: ExpertProfile[] }
export const EXPERT_KIND = "advisor-expert";

const all = swr(async (): Promise<Map<string, CategoryExpert>> => {
  const rows = await db.vectorDoc.findMany({ where: { kind: EXPERT_KIND }, select: { refId: true, meta: true } }).catch(() => []);
  const out = new Map<string, CategoryExpert>();
  for (const r of rows) { const m = r.meta as { expert?: CategoryExpert; slug?: string } | null; if (m?.expert) { out.set(r.refId, m.expert); if (m.slug) out.set(`slug:${m.slug}`, m.expert); } }
  return out;
}, 10 * 60_000);
export const resetExpert = () => all.reset();

export async function expertBySlug(slug: string | undefined): Promise<CategoryExpert | null> {
  return slug ? (await all()).get(`slug:${slug}`) ?? null : null;
}

/** Για τη σύνθεση: μόνο οι όροι των χαρακτηριστικών που έχουν τα δελτία (λίγα tokens) + τα προφίλ των κατηγοριών. */
export async function expertText(categoryIds: string[], specKeys: Set<string>): Promise<string> {
  const m = await all();
  return categoryIds.map((id) => m.get(id)).filter((x): x is CategoryExpert => !!x).map((e) => [
    ...e.glossary.filter((t) => specKeys.has(t.key)).slice(0, 14).map((t) => `- ${t.key}: ${t.means} (${t.scale})`),
    ...(e.profiles.length ? [`ΠΡΟΦΙΛ: ${e.profiles.map((p) => `«${p.label}» = ${p.meaning}`).join(" · ")}`] : []),
  ].join("\n")).filter(Boolean).join("\n");
}
