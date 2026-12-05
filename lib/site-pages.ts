import { db } from "@/lib/db";
import { LISTED } from "@/lib/data/db-catalog";
import { getServicesFull, getStores } from "@/lib/data/repo";
import { sitemapEntries } from "@/lib/blog/store";
import { SITE_PAGES, type LinkPage } from "@/lib/promo/banner-wizard-core";

/**
 * Όλες οι εσωτερικές σελίδες του site για τους επιλογείς συνδέσμων της διαχείρισης (banners, newsletter): ίδιες πηγές με το
 * sitemap — βασικές σελίδες, κατηγορίες με προϊόντα (με όλη τη διαδρομή), μάρκες, καταστήματα, υπηρεσίες, κατηγορίες και άρθρα του blog και
 * δημοσιευμένες landing pages. Τα προϊόντα είναι χιλιάδες: βρίσκονται με αναζήτηση (`productPages`).
 */
let cache: { at: number; pages: Promise<LinkPage[]> } | null = null;
export function sitePages(): Promise<LinkPage[]> {
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.pages;
  const pages = load().catch((e) => { cache = null; throw e; });
  cache = { at: Date.now(), pages };
  return pages;
}

async function load(): Promise<LinkPage[]> {
  const now = new Date();
  const [cats, brands, landings] = await Promise.all([
    db.category.findMany({ where: { active: true, productCount: { gt: 0 } }, orderBy: [{ depth: "asc" }, { sortNo: "asc" }], select: { slug: true, name: true, parent: { select: { slug: true, name: true, parent: { select: { slug: true } } } } } }),
    db.brand.findMany({ where: { products: { some: LISTED } }, orderBy: { name: "asc" }, select: { slug: true, name: true } }),
    db.landingPage.findMany({ where: { status: "published", OR: [{ endsAt: null }, { endsAt: { gt: now } }] }, orderBy: { updatedAt: "desc" }, select: { slug: true, title: true } }),
  ]);
  // περιεχόμενο εκτός καταλόγου: αν λείψει ένα, οι υπόλοιπες σελίδες φαίνονται κανονικά
  const [stores, services, blog] = await Promise.all([getStores().catch(() => []), getServicesFull().catch(() => []), sitemapEntries().catch(() => ({ posts: [], cats: [] }))]);
  return [
    ...SITE_PAGES,
    ...landings.map((l) => ({ href: `/prosfores/${l.slug}`, label: l.title, kind: "Landing page" as const })),
    ...cats.map((c) => ({ href: `/k/${[c.parent?.parent?.slug, c.parent?.slug, c.slug].filter(Boolean).join("/")}`, label: c.parent ? `${c.parent.name} › ${c.name}` : c.name, kind: "Κατηγορία" as const })),
    ...brands.map((b) => ({ href: `/brands/${b.slug}`, label: b.name, kind: "Μάρκα" as const })),
    ...stores.map((x) => ({ href: `/katastimata/${x.slug}`, label: x.name, kind: "Κατάστημα" as const })),
    ...services.map((x) => ({ href: `/ypiresies/${x.slug}`, label: x.title, kind: "Υπηρεσία" as const })),
    ...blog.cats.map((x) => ({ href: `/blog/k/${x.slug}`, label: `Blog › ${x.name}`, kind: "Blog" as const })),
    ...blog.posts.map((x) => ({ href: `/blog/${x.slug}`, label: x.title, kind: "Blog" as const })),
  ];
}

/** Έως 8 προϊόντα που φαίνονται στο site, με όνομα ή κωδικό (για σύνδεσμο προς σελίδα προϊόντος). */
export async function productPages(q: string): Promise<LinkPage[]> {
  const t = q.trim().replace(/^\//, "");
  if (t.length < 2) return [];
  const rows = await db.product.findMany({ where: { AND: [LISTED, { OR: [{ title: { contains: t, mode: "insensitive" } }, { sku: { contains: t, mode: "insensitive" } }, { slug: { contains: t.toLowerCase() } }] }] }, take: 8, orderBy: { updatedAt: "desc" }, select: { slug: true, title: true } });
  return rows.map((p) => ({ href: `/proion/${p.slug}`, label: p.title, kind: "Προϊόν" as const }));
}
