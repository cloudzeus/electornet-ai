import { requirePermission } from "@/lib/rbac/guard";
import { ZonesScreen } from "@/components/admin/promos/zones/ZonesScreen";

export const metadata = { title: "Ζώνες" };
export const dynamic = "force-dynamic";

export default async function ZonesPage({ searchParams }: { searchParams: Promise<{ slot?: string; add?: string; campaign?: string; edit?: string }> }) {
  await requirePermission("catalog.promos.write");
  return <ZonesScreen q={await searchParams} />;
}
