import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { WellnessNav } from "@/components/wellness/WellnessNav";
import { Calculators } from "@/components/wellness/Calculators";
import { getPublishedWellness } from "@/lib/wellness/store";
import { calcRecos } from "@/lib/wellness/data";
import type { Product } from "@/lib/data/types";

export const metadata: Metadata = {
  title: "Υπολογιστές Wellness — BMI, θερμίδες, αναλογία μέσης",
  description: "Υπολόγισε δείκτη μάζας σώματος, μεταβολισμό, ημερήσιες θερμίδες και αναλογία μέσης/ύψους. Χωρίς εγγραφή — τίποτα δεν αποθηκεύεται.",
};
export const revalidate = 60;

/** Μικρές προτάσεις προϊόντων κάτω από κάθε υπολογιστή (τις ορίζει η διαχείριση). */
function Recos({ products }: { products: Product[] }) {
  if (!products.length) return null;
  return (
    <div className="grid gap-1.5 border-t border-[var(--wl-sand)] pt-3">
      <span className="font-bold text-[var(--wl-mut)] text-[length:var(--fs-13)]">Σου ταιριάζουν</span>
      {products.map((p) => (
        <Link key={p.id} href={`/proion/${p.slug}`} className="flex items-center gap-2.5 rounded-xl bg-[var(--wl-bg)] p-2 no-underline hover:bg-[var(--wl-sand)]">
          <span className="size-11 shrink-0 rounded-lg bg-white grid place-items-center overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element -- μικρογραφία προϊόντος */}
            {p.image && <img src={p.image} alt="" className="max-w-full max-h-full object-contain" />}
          </span>
          <span className="min-w-0 flex-1 grid">
            <span className="font-semibold text-[var(--wl-ink)] text-[length:var(--fs-14)] leading-snug line-clamp-2">{p.title}</span>
            <span className="text-[var(--wl-mut)] text-[length:var(--fs-13)]">{p.brand}</span>
          </span>
          {!p.noPrice && <b className="shrink-0 tabular-nums text-[var(--wl-ink)] text-[length:var(--fs-15)]">{p.price.toLocaleString("el-GR", { minimumFractionDigits: 2 })} €</b>}
        </Link>
      ))}
    </div>
  );
}

export default async function WellnessCalculatorsPage() {
  const doc = await getPublishedWellness();
  if (!doc) notFound();
  const recos = await calcRecos(doc);
  return (
    <div className="eu-container eu-wellness bg-[var(--wl-bg)]">
      <Breadcrumbs items={[{ label: "Wellness", href: "/wellness" }, { label: "Υπολογιστές" }]} />
      <div className="eu-canvas eu-gutter grid gap-4 pb-10">
        <WellnessNav />
        <header className="grid gap-1">
          <h1 className="m-0 font-heading font-bold text-[var(--wl-ink)] text-[length:var(--fs-30)]">Υπολογιστές</h1>
          <p className="m-0 text-[var(--wl-mut)] text-[length:var(--fs-15)] max-w-[70ch]">Όλα υπολογίζονται ζωντανά στη σελίδα, χωρίς εγγραφή. Τίποτα δεν αποθηκεύεται και τίποτα δεν φεύγει από τη συσκευή σου.</p>
        </header>
        <Calculators recos={{ bmi: <Recos products={recos.bmi} />, tdee: <Recos products={recos.tdee} />, whtr: <Recos products={recos.whtr} /> }} />
      </div>
    </div>
  );
}
