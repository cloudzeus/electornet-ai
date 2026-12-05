import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAuthorBySlug, listPosts } from "@/lib/blog/store";
import { BlogListView } from "@/components/blog/BlogListView";
import { AuthorFace } from "@/components/blog/Article";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ p?: string; preview?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await getAuthorBySlug((await params).slug);
  return a ? { title: `${a.name} · Blog`, description: a.bio ?? `Τα άρθρα που υπογράφει ${a.name} στο blog της Euronics.`, alternates: { canonical: `/blog/syggrafeas/${a.slug}` } } : {};
}

export default async function BlogAuthorPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const a = await getAuthorBySlug(slug);
  if (!a) notFound();
  const data = await listPosts({ authorId: a.id, page: Number(sp.p) || 1 });
  // συγγραφέας χωρίς ορατά άρθρα δεν έχει σελίδα
  if (!data.total || data.page > data.pages) notFound();
  return (
    <BlogListView data={data} base={`/blog/syggrafeas/${a.slug}`} preview={sp.preview === "1"} title={a.name} crumbs={[{ label: "Blog", href: "/blog" }, { label: a.name }]} empty=""
      head={
        <header className="eu-canvas eu-gutter py-6 @lg:py-8 flex flex-wrap items-center gap-5">
          <AuthorFace photo={a.photo} name={a.name} className="size-20 @lg:size-24 text-[length:var(--fs-32)]" />
          <div className="grid gap-1 max-w-[46em] min-w-0">
            <div className="font-bold text-eu-blue text-[length:var(--fs-14)]">Συγγραφέας · {data.total} {data.total === 1 ? "άρθρο" : "άρθρα"}</div>
            <h1 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-32)] leading-[1.1] tracking-[-0.02em]">{a.name}</h1>
            {a.role && <p className="m-0 text-eu-ink-2 font-bold text-[length:var(--fs-16)]">{a.role}</p>}
            {a.bio && <p className="m-0 text-eu-muted text-[length:var(--fs-16)] leading-relaxed">{a.bio}</p>}
          </div>
        </header>
      } />
  );
}
