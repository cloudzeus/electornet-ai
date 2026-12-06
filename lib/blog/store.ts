import "server-only";
import { cache } from "react";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { Guide } from "@/lib/data/types";
import { BLOG_ALL, HOME_CATS, cleanBody, cleanHeader, subtreeIds, type BlogTemplate } from "./model";

/** Blog: αναγνώσεις από τη βάση. Ό,τι βλέπει ο επισκέπτης περνά από το `live()`: δημοσιευμένο ΚΑΙ με ημερομηνία προβολής που έφτασε. */
const live = (now = new Date()): Prisma.BlogPostWhereInput => ({ status: "published", OR: [{ publishAt: null }, { publishAt: { lte: now } }] });
/** σειρά εμφάνισης: πρώτα ό,τι όρισε ο διαχειριστής, μετά το πιο πρόσφατο */
const ORDER: Prisma.BlogPostOrderByWithRelationInput[] = [{ sortNo: "asc" }, { publishAt: "desc" }, { createdAt: "desc" }];
const CARD = {
  id: true, slug: true, title: true, excerpt: true, cover: true, minutes: true, publishAt: true, createdAt: true,
  category: { select: { id: true, name: true, slug: true } },
  author: { select: { name: true, slug: true, photo: true } },
} satisfies Prisma.BlogPostSelect;
export type BlogCard = Prisma.BlogPostGetPayload<{ select: typeof CARD }>;

export const getCategories = cache(async () =>
  db.blogCategory.findMany({ select: { id: true, slug: true, name: true, description: true, parentId: true, sortNo: true, visible: true }, orderBy: [{ sortNo: "asc" }, { name: "asc" }] }));
export type BlogCat = Awaited<ReturnType<typeof getCategories>>[number];

/** Η 1η σελίδα έχει 1 μεγάλο άρθρο + 12 κάρτες, οι επόμενες 12 κάρτες. */
export const FIRST_PAGE = 13, NEXT_PAGE = 12;
/** Άρθρα της λίστας. `categoryId`: η κατηγορία μαζί με τις υποκατηγορίες της. */
export async function listPosts({ categoryId, authorId, page = 1 }: { categoryId?: string; authorId?: string; page?: number } = {}) {
  const where: Prisma.BlogPostWhereInput = { ...live(), ...(authorId ? { authorId } : {}) };
  if (categoryId) where.categoryId = { in: subtreeIds(await getCategories(), categoryId) };
  const n = Math.max(1, Math.trunc(page) || 1);
  const [items, total] = await Promise.all([
    db.blogPost.findMany({ where, select: CARD, orderBy: ORDER, skip: n === 1 ? 0 : FIRST_PAGE + (n - 2) * NEXT_PAGE, take: n === 1 ? FIRST_PAGE : NEXT_PAGE }),
    db.blogPost.count({ where }),
  ]);
  return { items, total, page: n, pages: total <= FIRST_PAGE ? 1 : 1 + Math.ceil((total - FIRST_PAGE) / NEXT_PAGE) };
}

/** Πόσα ορατά άρθρα έχει κάθε κατηγορία (χωρίς τις υποκατηγορίες της). */
export const liveCounts = cache(async () => {
  const rows = await db.blogPost.groupBy({ by: ["categoryId"], where: live(), _count: { _all: true } });
  return new Map(rows.map((r) => [r.categoryId, r._count._all]));
});

const FULL = { category: true, author: true } satisfies Prisma.BlogPostInclude;
const shape = <T extends { header: Prisma.JsonValue; body: Prisma.JsonValue; template: string }>(p: T) =>
  ({ ...p, header: cleanHeader(p.header), body: cleanBody(p.body), template: (p.template === "sidebar" ? "sidebar" : "magazine") as BlogTemplate });

/**
 * Ένα άρθρο από τη διεύθυνσή του. `draft`: και τα μη ορατά (μόνο για προσωπικό με δικαίωμα — το ελέγχει η σελίδα).
 * Αν η διεύθυνση άλλαξε, επιστρέφει `{ moved }` με τη νέα.
 */
export const getPost = cache(async (slug: string, draft = false) => {
  const p = await db.blogPost.findFirst({ where: { slug, ...(draft ? {} : live()) }, include: FULL });
  if (p) return { post: shape(p) };
  const old = await db.blogPost.findFirst({ where: { oldSlugs: { has: slug }, ...live() }, select: { slug: true } });
  return old ? { moved: old.slug } : null;
});
export type BlogPostFull = NonNullable<NonNullable<Awaited<ReturnType<typeof getPost>>>["post"]>;

/** «Διάβασε ακόμη»: πρώτα από την ίδια κατηγορία, μετά τα πιο πρόσφατα. */
export async function relatedPosts(post: { id: string; categoryId: string | null }, take = 3): Promise<BlogCard[]> {
  const same = post.categoryId ? await db.blogPost.findMany({ where: { ...live(), categoryId: post.categoryId, id: { not: post.id } }, select: CARD, orderBy: ORDER, take }) : [];
  if (same.length >= take) return same;
  const more = await db.blogPost.findMany({ where: { ...live(), id: { notIn: [post.id, ...same.map((s) => s.id)] } }, select: CARD, orderBy: ORDER, take: take - same.length });
  return [...same, ...more];
}

export const getCategoryBySlug = cache(async (slug: string) => {
  const cats = await getCategories();
  const c = cats.find((x) => x.slug === slug && x.visible);
  if (c) return { category: c };
  const old = await db.blogCategory.findFirst({ where: { oldSlugs: { has: slug }, visible: true }, select: { slug: true } });
  return old ? { moved: old.slug } : null;
});

/**
 * Τα ορατά άρθρα μιας κατηγορίας (μαζί με τις υποκατηγορίες της), για τις ζώνες της αρχικής και τα components.
 * `slug`: η τωρινή διεύθυνση της κατηγορίας, όπως ισχύει μετά από τυχόν αλλαγή της στη διαχείριση (για το «Όλα →»).
 */
export async function categoryPosts(catSlug: string, take = 24): Promise<{ slug: string; posts: BlogCard[] }> {
  const hit = await getCategoryBySlug(catSlug);
  const cats = await getCategories();
  const cat = hit?.category ?? cats.find((c) => c.slug === hit?.moved);
  if (!cat) return { slug: catSlug, posts: [] };
  return { slug: cat.slug, posts: await db.blogPost.findMany({ where: { ...live(), categoryId: { in: subtreeIds(cats, cat.id) } }, select: CARD, orderBy: ORDER, take }) };
}
/** Άρθρα με συγκεκριμένα slugs (μόνο ζωντανά) — π.χ. οι επιλεγμένες κάρτες της βιτρίνας Wellness. */
export const postsBySlugs = (slugs: string[]): Promise<BlogCard[]> =>
  slugs.length ? db.blogPost.findMany({ where: { ...live(), slug: { in: slugs } }, select: CARD }) : Promise.resolve([]);
/** Τα νεότερα ζωντανά άρθρα όλου του Blog — π.χ. για επιλογείς άρθρων στη διαχείριση. */
export const recentPosts = (take = 40): Promise<BlogCard[]> => db.blogPost.findMany({ where: live(), select: CARD, orderBy: ORDER, take });
/** Άρθρο blog στο σχήμα «οδηγού αγοράς» που περιμένουν η ζώνη της αρχικής και το component «Οδηγοί αγοράς». */
export const asGuide = (p: BlogCard): Guide => ({ slug: p.slug, href: `/blog/${p.slug}`, kicker: p.category?.name ?? "Οδηγός", minutes: p.minutes, title: p.title, excerpt: p.excerpt, cta: "Διάβασε τον οδηγό →", image: p.cover ?? undefined, tone: "blue" });
/** Οι «οδηγοί αγοράς» = τα ορατά άρθρα της κατηγορίας οδηγών του Blog, με τη σειρά της λίστας άρθρων. Χωρίς Blog: κανένας. */
export const blogGuides = async (): Promise<Guide[]> => (await categoryPosts(HOME_CATS.guides).catch(() => ({ posts: [] as BlogCard[] }))).posts.map(asGuide);

/** Άρθρα για το component «Άρθρα Blog»: μιας κατηγορίας (με τις υποκατηγορίες της) ή όλου του Blog, και πού οδηγεί το «όλα». */
export async function blogBlockPosts(key: string): Promise<{ href: string; posts: Guide[] }> {
  // shortcut: όλο το Blog = τα 100 πρώτα της σειράς· άρθρο διαλεγμένο με το χέρι πέρα από αυτά δεν βγαίνει — τότε φόρτωσε με slug
  if (key === BLOG_ALL) return { href: "/blog", posts: (await db.blogPost.findMany({ where: live(), select: CARD, orderBy: ORDER, take: 100 })).map(asGuide) };
  const r = await categoryPosts(key);
  return { href: `/blog/k/${r.slug}`, posts: r.posts.map(asGuide) };
}

export const getAuthorBySlug = cache(async (slug: string) => db.blogAuthor.findUnique({ where: { slug } }));

/** Διευθύνσεις για το sitemap και, με τους τίτλους τους, για τους επιλογείς συνδέσμων της διαχείρισης. */
export async function sitemapEntries() {
  const [posts, cats, authors] = await Promise.all([
    db.blogPost.findMany({ where: live(), select: { slug: true, title: true, updatedAt: true }, orderBy: ORDER }),
    db.blogCategory.findMany({ where: { visible: true }, select: { slug: true, name: true, updatedAt: true }, orderBy: { sortNo: "asc" } }),
    db.blogAuthor.findMany({ where: { posts: { some: live() } }, select: { slug: true, updatedAt: true } }),
  ]);
  return { posts, cats, authors };
}

/** Η διεύθυνση του πιο πρόσφατου ορατού άρθρου (προεπισκόπηση των ζωνών «Άρθρο blog»). */
export const latestPostSlug = async () => (await db.blogPost.findFirst({ where: live(), select: { slug: true }, orderBy: ORDER }))?.slug ?? null;

// ---------- διαχείριση ----------
// shortcut: η λίστα διαχείρισης φέρνει όλα τα άρθρα (χωρίς σώμα) για να σύρονται σε μία σειρά· πάνω από ~2.000 άρθρα θέλει σελιδοποίηση
export async function adminListPosts() {
  return db.blogPost.findMany({
    select: { id: true, slug: true, title: true, cover: true, template: true, status: true, publishAt: true, sortNo: true, minutes: true, updatedAt: true, categoryId: true, authorId: true, category: { select: { name: true } }, author: { select: { name: true } } },
    orderBy: ORDER,
  });
}
export type AdminPostRow = Awaited<ReturnType<typeof adminListPosts>>[number];

export async function adminGetPost(id: string) {
  const p = await db.blogPost.findUnique({ where: { id } });
  return p ? shape(p) : null;
}

export async function adminCategories() {
  return db.blogCategory.findMany({ select: { id: true, slug: true, name: true, description: true, parentId: true, sortNo: true, visible: true, _count: { select: { posts: true } } }, orderBy: [{ sortNo: "asc" }, { name: "asc" }] });
}
export type AdminCat = Awaited<ReturnType<typeof adminCategories>>[number];

export async function adminAuthors() {
  return db.blogAuthor.findMany({ select: { id: true, slug: true, name: true, role: true, bio: true, photo: true, active: true, _count: { select: { posts: true } } }, orderBy: [{ active: "desc" }, { name: "asc" }] });
}
export type AdminAuthor = Awaited<ReturnType<typeof adminAuthors>>[number];
