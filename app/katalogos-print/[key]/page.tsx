import { notFound } from "next/navigation";
import { getIssueDoc, getPublishedIssue } from "@/lib/katalogos/store";
import { printTokenOk } from "@/lib/katalogos/pdf";
import { catProducts } from "@/lib/katalogos/products";
import { productIdsOf } from "@/lib/katalogos/model";
import { CatalogPageView } from "@/lib/katalogos/render";
import { sx } from "@/components/ui/sx";

/**
 * Σελίδα εκτύπωσης για το PDF του καταλόγου (έξω από το layout του shop — καθαρές σελίδες, χωρίς μενού).
 * Δημόσια δείχνει ΜΟΝΟ δημοσιευμένα τεύχη· το πρόχειρο μόνο με το HMAC token της δημοσίευσης (?draft=1&token=).
 */
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Εκτύπωση καταλόγου" };

export default async function KatalogosPrintPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ draft?: string; token?: string }> }) {
  const { key: raw } = await params;
  const key = decodeURIComponent(raw);
  const sp = await searchParams;
  const doc = sp.draft === "1" && printTokenOk(key, sp.token) ? (await getIssueDoc(key))?.draft ?? null : await getPublishedIssue(key);
  if (!doc) notFound();
  const products = await catProducts(productIdsOf(doc));
  const wrap = sx({ breakAfter: "page", breakInside: "avoid" });
  return (
    <main className="grid justify-items-center">
      {doc.pages.map((p) => (
        <div key={p.id} className={wrap.className}>
          {wrap.node}
          <CatalogPageView page={p} size={doc.size} products={products} />
        </div>
      ))}
    </main>
  );
}
