import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { ProductPreview } from "@/components/promitheftes/ProductPreview";
import { Shell } from "@/components/promitheftes/Shell";
import { focusRing, PageHead } from "@/components/synergaton/ui";
import { requireSupplierUser, supplierBase } from "@/lib/suppliers/session";
import { loadPreview } from "@/lib/suppliers/trials";

export const metadata = { title: "Πώς θα φαίνεται το προϊόν" };
export const dynamic = "force-dynamic";

export default async function SupplierPreviewPage({ params, searchParams }: { params: Promise<{ id: string; test: string }>; searchParams: Promise<{ r?: string | string[] }> }) {
  const [u, base, { id, test }, { r }] = await Promise.all([requireSupplierUser(), supplierBase(), params, searchParams]);
  const v = await loadPreview(u, id, test, typeof r === "string" && /^\d{1,5}$/.test(r) ? Number(r) : null);
  if (!v) notFound();
  return (
    <Shell on="aitimata">
      <div className="grid gap-2">
        <Link href={`${base}/aitima/${id}/dokimi/${test}`} className={`inline-flex min-h-11 items-center gap-1 justify-self-start rounded-lg font-bold text-eu-blue text-[length:var(--fs-15)] ${focusRing}`}><ChevronLeft className="size-4" aria-hidden />Στον έλεγχο του αρχείου</Link>
        <PageHead title="Πώς θα φαίνεται στο euronics.gr" sub={`Πατήστε ένα στοιχείο για να δείτε από ποιο ${v.feed ? "πεδίο του XML" : "κελί του αρχείου"} σας ήρθε.`} />
      </div>
      <ProductPreview key={v.row} v={v} base={base} />
    </Shell>
  );
}
