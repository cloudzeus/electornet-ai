import { Plus } from "lucide-react";
import { requirePermission } from "@/lib/rbac/guard";
import { adminCategories, adminListPosts } from "@/lib/blog/store";
import { pathOf, postState, type BlogTemplate } from "@/lib/blog/model";
import { BlogTabs } from "@/components/admin/blog/BlogTabs";
import { PostList, type PostRow } from "@/components/admin/blog/PostList";
import { createPostAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Blog · Άρθρα" };

export default async function BlogPostsPage() {
  await requirePermission("cms.news.write");
  const [posts, cats] = await Promise.all([adminListPosts(), adminCategories()]);
  const now = new Date();
  const rows: PostRow[] = posts.map((p) => ({ id: p.id, slug: p.slug, title: p.title, cover: p.cover, template: (p.template === "sidebar" ? "sidebar" : "magazine") as BlogTemplate, state: postState(p, now), publishAt: p.publishAt?.toISOString() ?? null, category: p.category?.name ?? null, categoryId: p.categoryId, author: p.author?.name ?? null, minutes: p.minutes }));
  const count = (s: PostRow["state"]) => rows.filter((r) => r.state === s).length;
  const next = rows.filter((r) => r.state === "scheduled" && r.publishAt).sort((a, b) => a.publishAt!.localeCompare(b.publishAt!))[0];
  const stats: { label: string; n: number; note: string; tone?: string }[] = [
    { label: "Στο site τώρα", n: count("live"), note: count("live") ? "τα βλέπουν οι επισκέπτες" : "το blog είναι άδειο για τους επισκέπτες", tone: count("live") ? "text-eu-green" : "text-eu-amber" },
    { label: "Προγραμματισμένα", n: count("scheduled"), note: next ? `επόμενο: ${new Date(next.publishAt!).toLocaleDateString("el-GR", { day: "numeric", month: "long", timeZone: "Europe/Athens" })}` : "κανένα σε αναμονή", tone: count("scheduled") ? "text-eu-blue" : undefined },
    { label: "Πρόχειρα", n: count("draft"), note: count("draft") ? "δεν φαίνονται, θέλουν δημοσίευση" : "τίποτα σε εκκρεμότητα", tone: count("draft") ? "text-eu-amber" : undefined },
    { label: "Σύνολο άρθρων", n: rows.length, note: `σε ${cats.length} ${cats.length === 1 ? "κατηγορία" : "κατηγορίες"}` },
  ];
  return (
    <div className="@container grid gap-4 min-w-0">
      <BlogTabs current="posts" title="Blog" lead="Τα άρθρα του blog: σειρά εμφάνισης, από πότε φαίνεται το καθένα και με ποιο πρότυπο σελίδας."
        action={<form action={createPostAction}><button type="submit" className="inline-flex items-center gap-1.5 rounded-full bg-eu-yellow text-eu-navy font-extrabold text-[length:var(--fs-14)] px-5 min-h-11 hover:brightness-95"><Plus className="size-4" aria-hidden />Νέο άρθρο</button></form>} />
      <dl data-help="blog.posts.stats" className="m-0 grid grid-cols-4 rounded-xl border border-eu-line bg-white overflow-hidden [&>div]:px-4 [&>div]:py-2.5 [&>div:not(:last-child)]:border-r [&>div]:border-eu-line-2">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="text-eu-ink-3 text-[length:var(--fs-12)]">{s.label}</dt>
            <dd className={`m-0 font-heading font-extrabold text-[length:var(--fs-22)] tabular-nums ${s.tone ?? "text-eu-ink"}`}>{s.n}</dd>
            <dd className="m-0 text-eu-ink-3 text-[length:var(--fs-12)]">{s.note}</dd>
          </div>
        ))}
      </dl>
      <PostList posts={rows} cats={cats.map((c) => ({ id: c.id, label: pathOf(cats, c.id).map((x) => x.name).join(" › ") }))} />
    </div>
  );
}
