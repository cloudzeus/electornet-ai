import { requirePermission } from "@/lib/rbac/guard";
import { adminAuthors } from "@/lib/blog/store";
import { BlogTabs } from "@/components/admin/blog/BlogTabs";
import { AuthorBoard } from "@/components/admin/blog/AuthorBoard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Blog · Συγγραφείς" };

export default async function BlogAuthorsPage() {
  await requirePermission("cms.news.write");
  const authors = await adminAuthors();
  return (
    <div className="@container grid gap-4 min-w-0">
      <BlogTabs current="authors" title="Συγγραφείς blog" lead="Όσοι υπογράφουν άρθρα. Κάθε άρθρο έχει έναν συγγραφέα." />
      <AuthorBoard authors={authors} />
    </div>
  );
}
