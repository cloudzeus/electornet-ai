import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/rbac/guard";
import { BannerEditor } from "@/components/admin/promos/BannerEditor";
import { loadBannerEditor } from "../editor-data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Banner" };

/** Editor ενός banner: /theseis/new?slot=home-strip για νέο, /theseis/<id> για υπάρχον. */
export default async function BannerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ slot?: string; design?: string }> }) {
  await requirePermission("catalog.promos.write");
  const props = await loadBannerEditor((await params).id, await searchParams);
  if (!props) notFound();
  return <BannerEditor {...props} />;
}
