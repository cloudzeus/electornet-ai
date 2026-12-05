import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac/guard";
import { adminAuthors, adminCategories, adminGetPost } from "@/lib/blog/store";
import { buildTree, flatTree, pathOf } from "@/lib/blog/model";
import { getProductsByIds } from "@/lib/data/repo";
import { PostEditor } from "@/components/admin/blog/PostEditor";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const p = await db.blogPost.findUnique({ where: { id: (await params).id }, select: { title: true } });
  return { title: `Blog · ${p?.title || "Νέο άρθρο"}` };
}

export default async function BlogPostEditPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("cms.news.write");
  const { id } = await params;
  const [post, cats, authors, order] = await Promise.all([
    adminGetPost(id), adminCategories(), adminAuthors(),
    db.blogPost.findMany({ select: { id: true }, orderBy: [{ sortNo: "asc" }, { publishAt: "desc" }, { createdAt: "desc" }] }),
  ]);
  if (!post) notFound();
  const ids = [...new Set(post.body.flatMap((b) => (b.type === "products" ? b.productIds : [])))];
  const list = ids.length ? await getProductsByIds(ids) : [];
  const info = Object.fromEntries(list.map((p) => [p.id, { id: p.id, title: `${p.brand} ${p.title}`, sku: p.sku ?? "", price: p.price ?? null, image: p.image ?? null }]));
  return (
    <PostEditor key={post.id} id={post.id} total={order.length} position={order.findIndex((o) => o.id === id) + 1} info={info}
      initial={{ title: post.title, slug: post.slug, excerpt: post.excerpt, template: post.template, header: post.header, body: post.body, categoryId: post.categoryId, authorId: post.authorId, publishAt: post.publishAt?.toISOString() ?? null, seoTitle: post.seoTitle ?? "", seoDescription: post.seoDescription ?? "", status: post.status, updatedAt: post.updatedAt.toISOString() }}
      cats={flatTree(buildTree(cats)).map((c) => ({ id: c.id, label: pathOf(cats, c.id).map((x) => x.name).join(" › "), off: !c.visible }))}
      authors={authors.map((a) => ({ id: a.id, label: a.role ? `${a.name} · ${a.role}` : a.name, off: !a.active }))} />
  );
}
