import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { pathOf } from "@/lib/blog/model";
import { getCategories, getCategoryBySlug, listPosts } from "@/lib/blog/store";
import { BlogListView } from "@/components/blog/BlogListView";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ p?: string; preview?: string }> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const hit = await getCategoryBySlug((await params).slug);
  if (!hit || !("category" in hit)) return {};
  const c = hit.category!, n = Number((await searchParams).p) || 1;
  return { title: `${c.name} · Blog${n > 1 ? ` · σελίδα ${n}` : ""}`, description: c.description ?? `Άρθρα και οδηγοί της Euronics για: ${c.name}.`, alternates: { canonical: `/blog/k/${c.slug}${n > 1 ? `?p=${n}` : ""}` } };
}

export default async function BlogCategoryPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const hit = await getCategoryBySlug(slug);
  if (!hit) notFound();
  if ("moved" in hit && hit.moved) permanentRedirect(`/blog/k/${hit.moved}`);
  const c = hit.category!;
  const [data, cats] = await Promise.all([listPosts({ categoryId: c.id, page: Number(sp.p) || 1 }), getCategories()]);
  if (data.page > data.pages) notFound();
  const path = pathOf(cats, c.id);
  return (
    <BlogListView active={c.id} data={data} base={`/blog/k/${c.slug}`} preview={sp.preview === "1"} kicker="Blog" title={c.name} lead={c.description ?? undefined}
      crumbs={[{ label: "Blog", href: "/blog" }, ...path.map((x, i) => (i < path.length - 1 ? { label: x.name, href: `/blog/k/${x.slug}` } : { label: x.name }))]}
      empty="Αυτή η κατηγορία δεν έχει άρθρα ακόμη." />
  );
}
