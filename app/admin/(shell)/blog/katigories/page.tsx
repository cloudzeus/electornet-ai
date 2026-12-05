import { requirePermission } from "@/lib/rbac/guard";
import { adminCategories } from "@/lib/blog/store";
import { BlogTabs } from "@/components/admin/blog/BlogTabs";
import { CategoryBoard } from "@/components/admin/blog/CategoryBoard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Blog · Κατηγορίες" };

export default async function BlogCategoriesPage() {
  await requirePermission("cms.news.write");
  const cats = await adminCategories();
  return (
    <div className="@container grid gap-4 min-w-0">
      <BlogTabs current="cats" title="Κατηγορίες blog" lead="Οι κατηγορίες είναι τα φίλτρα της σελίδας του blog και έχουν η καθεμία τη δική της σελίδα. Στήνονται σε δέντρο: μια κατηγορία μπορεί να έχει υποκατηγορίες." />
      <CategoryBoard cats={cats} />
    </div>
  );
}
