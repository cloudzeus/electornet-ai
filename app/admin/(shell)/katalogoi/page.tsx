import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { listIssueDocs } from "@/lib/katalogos/store";
import { IssueList, type IssueRow } from "@/components/admin/katalogoi/IssueList";

export const metadata = { title: "Ψηφιακοί κατάλογοι" };
export const dynamic = "force-dynamic";

const requestTime = () => Date.now();

export default async function KatalogoiPage() {
  const user = await requirePermission("cms.pages.write");
  const docs = await listIssueDocs();
  const now = requestTime();
  const rows: IssueRow[] = docs.filter((d) => d.draft).map((d) => {
    const doc = d.draft!;
    const expired = !!doc.validTo && Date.parse(doc.validTo) < now;
    const changed = !!d.published && JSON.stringify(d.published) !== JSON.stringify(doc);
    return {
      key: d.key,
      title: doc.title,
      pages: doc.pages.length,
      cover: doc.cover ?? null,
      coverBg: doc.pages[0]?.bg.color ?? "#122a58",
      coverBg2: doc.pages[0]?.bg.color2 ?? null,
      coverImage: doc.pages[0]?.bg.image ?? null,
      status: d.published ? (expired ? "archived" : changed ? "changed" : "live") : "draft",
      validFrom: doc.validFrom ?? null,
      validTo: doc.validTo ?? null,
      pdf: doc.pdf?.url ?? null,
      updatedAt: d.updatedAt.toISOString(),
      publishedAt: d.publishedAt?.toISOString() ?? null,
    };
  });
  return <IssueList rows={rows} canPublish={can(user.permissions, "cms.publish")} />;
}
