import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { pathOf, postState } from "@/lib/blog/model";
import { getCategories, getPost, relatedPosts } from "@/lib/blog/store";
import { getProductsByIds } from "@/lib/data/repo";
import { jsonLd } from "@/lib/security/json-ld";
import { SITE } from "@/lib/seo/product";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { ZonesPreviewBar } from "@/components/site/PageZone";
import { ArticleMagazine, ArticleSidebar } from "@/components/blog/Article";
import { BlogPreviewBar, canPreviewBlog, fmtDate } from "@/components/blog/preview";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ preview?: string; t?: string }> };
const abs = (u: string) => (u.startsWith("/") ? `${SITE}${u}` : u);

/** Το άρθρο όπως το βλέπει αυτός που ρωτά: οι επισκέπτες μόνο τα ορατά, το προσωπικό με ?preview=1 και τα πρόχειρα. */
async function load({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const staff = sp.preview === "1" && (await canPreviewBlog());
  return { hit: await getPost(slug, staff), staff, sp };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { hit, staff } = await load(props);
  const p = hit && "post" in hit ? hit.post : null;
  if (!p) return {};
  const title = p.seoTitle || p.title, description = p.seoDescription || p.excerpt;
  return {
    title, description, alternates: { canonical: `/blog/${p.slug}` }, ...(staff ? { robots: { index: false, follow: false } } : {}),
    openGraph: { type: "article", siteName: "Euronics", locale: "el_GR", url: `/blog/${p.slug}`, title, description, publishedTime: (p.publishAt ?? p.createdAt).toISOString(), modifiedTime: p.updatedAt.toISOString(), authors: p.author ? [p.author.name] : undefined, images: p.cover ? [{ url: abs(p.cover) }] : undefined },
  };
}

export default async function BlogArticlePage(props: Props) {
  const { hit, staff, sp } = await load(props);
  if (!hit) notFound();
  if ("moved" in hit && hit.moved) permanentRedirect(`/blog/${hit.moved}`);
  const post = hit.post!;
  const ids = [...new Set(post.body.flatMap((b) => (b.type === "products" ? b.productIds : [])))];
  const [cats, related, list] = await Promise.all([getCategories(), relatedPosts(post), ids.length ? getProductsByIds(ids) : []]);
  const products = new Map(list.map((p) => [p.id, p]));
  // το προσωπικό μπορεί να δει το άρθρο και με το άλλο πρότυπο πριν το αλλάξει (?t=sidebar | magazine)
  const template = staff && (sp.t === "sidebar" || sp.t === "magazine") ? sp.t : post.template;
  const state = postState(post);
  const path = pathOf(cats, post.categoryId).filter((c) => c.visible);
  const date = post.publishAt ?? post.createdAt;
  const ld = {
    "@context": "https://schema.org", "@type": "BlogPosting", headline: post.title, description: post.excerpt, datePublished: date.toISOString(), dateModified: post.updatedAt.toISOString(),
    image: post.cover ? [abs(post.cover)] : undefined, mainEntityOfPage: `${SITE}/blog/${post.slug}`, articleSection: path.at(-1)?.name,
    author: post.author ? { "@type": "Person", name: post.author.name, jobTitle: post.author.role ?? undefined, url: `${SITE}/blog/syggrafeas/${post.author.slug}` } : { "@type": "Organization", name: "Euronics", "@id": `${SITE}/#org` },
    publisher: { "@type": "Organization", name: "Euronics", "@id": `${SITE}/#org` },
  };
  const Template = template === "sidebar" ? ArticleSidebar : ArticleMagazine;
  return (
    <div className="eu-container">
      {staff
        ? <BlogPreviewBar text={`Προεπισκόπηση · ${state === "live" ? "το άρθρο είναι στο site" : state === "scheduled" ? `οι επισκέπτες θα το δουν από ${fmtDate(date)}` : "πρόχειρο, οι επισκέπτες δεν το βλέπουν"}${template !== post.template ? " · δοκιμή με άλλο πρότυπο" : ""}`} />
        : <ZonesPreviewBar preview={sp.preview === "1"} />}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <Breadcrumbs items={[{ label: "Blog", href: "/blog" }, ...path.map((c) => ({ label: c.name, href: `/blog/k/${c.slug}` })), { label: post.title }]} />
      <Template post={post} cats={cats} products={products} related={related} preview={sp.preview === "1"} />
    </div>
  );
}
