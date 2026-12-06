import { requirePermission } from "@/lib/rbac/guard";
import { SoftonePanel } from "@/components/admin/orders/chain/OrderTabs";
// ΠΡΟΣΩΡΙΝΟ (εκτός git): προβολή της καρτέλας με πραγματική αλυσίδα — ?f=<FINDOC>
async function load(f: number) { "use server"; await requirePermission("orders.read"); const { chainFor } = await import("@/lib/softone/order-chain"); return chainFor(f); }
export default async function Page({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  await requirePermission("orders.read");
  return <SoftonePanel load={load.bind(null, Number((await searchParams).f) || 5618790)} number="TEST" />;
}
