import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { getPublishedIssue, getPublishedIssues } from "@/lib/katalogos/store";
import { catProducts } from "@/lib/katalogos/products";
import { productIdsOf } from "@/lib/katalogos/model";
import { Flipbook } from "@/components/katalogos/Flipbook";

export const revalidate = 60;

type Props = { params: Promise<{ key: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { key } = await params;
  const doc = await getPublishedIssue(decodeURIComponent(key));
  if (!doc) return { title: "Κατάλογος" };
  return { title: `${doc.title} — ψηφιακός κατάλογος`, description: doc.description || `Ξεφύλλισε τον κατάλογο «${doc.title}» της Euronics με τις τρέχουσες τιμές, ή κατέβασέ τον σε PDF.` };
}

export default async function KatalogosViewPage({ params }: Props) {
  const { key } = await params;
  const doc = await getPublishedIssue(decodeURIComponent(key));
  if (!doc) notFound();
  const [products, others] = await Promise.all([catProducts(productIdsOf(doc)), getPublishedIssues()]);
  return (
    <div className="eu-container">
      <Breadcrumbs items={[{ label: "Κατάλογοι", href: "/katalogos" }, { label: doc.title }]} />
      <div className="eu-canvas eu-gutter pb-10">
        <Flipbook doc={doc} products={products} others={others.filter((o) => o.key !== doc.key).map((o) => ({ key: o.key, title: o.title }))} />
      </div>
    </div>
  );
}
