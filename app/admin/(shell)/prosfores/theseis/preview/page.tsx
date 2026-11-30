import { requirePermission } from "@/lib/rbac/guard";
import { ZonePreviewTool } from "@/components/admin/promos/ZonePreviewTool";

export const metadata = { title: "Προεπισκόπηση ζωνών" };
export const dynamic = "force-dynamic";

export default async function ZonePreviewPage() {
  await requirePermission("catalog.promos.write");
  return <ZonePreviewTool />;
}
