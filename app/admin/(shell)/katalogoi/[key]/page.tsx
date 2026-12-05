import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { getIssueDoc } from "@/lib/katalogos/store";
import { catProducts } from "@/lib/katalogos/products";
import { productIdsOf } from "@/lib/katalogos/model";
import { CatalogEditor } from "@/components/admin/katalogoi/CatalogEditor";

export const metadata = { title: "Επεξεργασία καταλόγου" };
export const dynamic = "force-dynamic";

export default async function KatalogosEditPage({ params }: { params: Promise<{ key: string }> }) {
  const user = await requirePermission("cms.pages.write");
  const { key } = await params;
  const doc = await getIssueDoc(decodeURIComponent(key));
  if (!doc?.draft) notFound();
  const products = await catProducts(productIdsOf(doc.draft));
  return (
    <CatalogEditor
      initial={doc.draft}
      products={products}
      isPublished={!!doc.published}
      publishedAt={doc.publishedAt?.toISOString() ?? null}
      canPublish={can(user.permissions, "cms.publish")}
      canUpload={can(user.permissions, "cms.media.write")}
    />
  );
}
