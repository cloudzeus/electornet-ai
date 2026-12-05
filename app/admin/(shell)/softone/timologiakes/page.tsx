import { requireSuperAdmin } from "@/lib/rbac/guard";
import { PricingPoliciesView } from "@/components/admin/softone/pricing/PricingPoliciesView";

export const metadata = { title: "Τιμολογιακές πολιτικές SoftOne" };
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Τιμολογιακές πολιτικές (Συμφωνίες) του SoftOne, μόνο Super Admin· όλο το περιεχόμενο στο PricingPoliciesView. */
export default async function PricingPoliciesPage({ searchParams }: { searchParams: Promise<{ c?: string; i?: string; refresh?: string }> }) {
  await requireSuperAdmin();
  return <PricingPoliciesView sp={await searchParams} />;
}
