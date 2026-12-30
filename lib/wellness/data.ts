import "server-only";
import { db } from "@/lib/db";
import { getProductsByIds } from "@/lib/data/repo";
import type { Product } from "@/lib/data/types";
import { categoryPosts, postsBySlugs, type BlogCard } from "@/lib/blog/store";
import { getPublishedIssues } from "@/lib/katalogos/store";
import { getPublishedWellness, getWellnessDraft } from "./store";
import type { WellnessDoc } from "./model";

/** Κάρτα περιεχομένου της βιτρίνας: άρθρο Blog + chips των προϊόντων που αναφέρει. */
export type WlContentCard = {
  slug: string;
  title: string;
  tag: string;
  minutes: number | null;
  image: string | null;
  chips: { id: string; title: string; price: number }[];
};

/** Τα productIds από τα blocks «Προϊόντα» του σώματος ενός άρθρου. */
const bodyProductIds = (body: unknown): string[] =>
  (Array.isArray(body) ? body : [])
    .filter((b): b is { type: string; productIds: unknown } => !!b && typeof b === "object" && (b as { type?: unknown }).type === "products")
    .flatMap((b) => (Array.isArray(b.productIds) ? b.productIds.filter((x): x is string => typeof x === "string") : []));

async function contentCards(slugs: string[], take: number): Promise<WlContentCard[]> {
  if (!slugs.length) return [];
  const lists = await Promise.all(slugs.map((s) => categoryPosts(s, 4).catch(() => ({ slug: s, posts: [] as BlogCard[] }))));
  const seen = new Set<string>();
  const posts = lists.flatMap((l) => l.posts).filter((p) => !seen.has(p.id) && seen.add(p.id))
    .sort((a, b) => +(b.publishAt ?? b.createdAt) - +(a.publishAt ?? a.createdAt)).slice(0, take);
  return withChips(posts);
}

/** Χειροκίνητα επιλεγμένα άρθρα, με τη σειρά της διαχείρισης. */
async function pickedCards(slugs: string[]): Promise<WlContentCard[]> {
  const posts = await postsBySlugs(slugs);
  const by = new Map(posts.map((p) => [p.slug, p]));
  return withChips(slugs.flatMap((s) => { const p = by.get(s); return p ? [p] : []; }));
}

async function withChips(posts: BlogCard[]): Promise<WlContentCard[]> {
  if (!posts.length) return [];
  const bodies = await db.blogPost.findMany({ where: { id: { in: posts.map((p) => p.id) } }, select: { id: true, body: true } });
  const chipIds = new Map(bodies.map((b) => [b.id, bodyProductIds(b.body).slice(0, 2)]));
  const chipProducts = await getProductsByIds([...new Set([...chipIds.values()].flat())]);
  const byId = new Map(chipProducts.map((p) => [p.id, p]));
  return posts.map((p) => ({
    slug: p.slug,
    title: p.title,
    tag: p.category?.name ?? "Οδηγός",
    minutes: p.minutes ?? null,
    image: p.cover,
    chips: (chipIds.get(p.id) ?? []).flatMap((id) => { const pr = byId.get(id); return pr && !pr.noPrice ? [{ id, title: pr.title, price: pr.price }] : []; }),
  }));
}

export type WellnessLanding = {
  doc: WellnessDoc;
  products: Product[];
  cards: WlContentCard[];
  magazine: { key: string; title: string; cover: string | null; description: string | null; pdf: string | null } | null;
};

/** `draft`: το ΠΡΟΧΕΙΡΟ αντί για το δημοσιευμένο — ο έλεγχος ότι το ζητά προσωπικό με δικαίωμα γίνεται στη σελίδα. */
export async function wellnessLanding(draft = false): Promise<WellnessLanding | null> {
  const doc = draft ? await getWellnessDraft() : await getPublishedWellness();
  if (!doc) return null;
  const [products, cards, issues] = await Promise.all([
    getProductsByIds(doc.showcaseIds),
    doc.articles.length ? pickedCards(doc.articles) : contentCards(doc.blogCategories, 5),
    doc.magazineKey ? getPublishedIssues() : Promise.resolve([]),
  ]);
  const issue = issues.find((i) => i.key === doc.magazineKey) ?? null;
  return {
    doc,
    products,
    cards,
    magazine: issue ? { key: issue.key, title: issue.title, cover: issue.cover ?? null, description: issue.description ?? null, pdf: issue.pdf?.url ?? null } : null,
  };
}

/** Προτεινόμενα προϊόντα ανά υπολογιστή (σελίδα /wellness/ypologistes). */
export async function calcRecos(doc: WellnessDoc) {
  const [bmi, tdee, whtr] = await Promise.all([
    getProductsByIds(doc.calc.recos.bmi),
    getProductsByIds(doc.calc.recos.tdee),
    getProductsByIds(doc.calc.recos.whtr),
  ]);
  return { bmi, tdee, whtr };
}
