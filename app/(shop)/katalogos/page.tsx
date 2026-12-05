import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { PageIntro } from "@/components/site/PageIntro";
import { getPublishedIssues } from "@/lib/katalogos/store";
import { CATALOG_SIZES } from "@/lib/katalogos/model";
import { sx } from "@/components/ui/sx";

export const metadata: Metadata = {
  title: "Ψηφιακοί κατάλογοι & φυλλάδια προσφορών",
  description: "Ξεφύλλισε τους ψηφιακούς καταλόγους της Euronics: προσφορές και προϊόντα με τρέχουσες τιμές, και κατέβασε κάθε τεύχος σε PDF.",
};
export const revalidate = 60;

const dateEl = (v: string) => new Date(v).toLocaleDateString("el-GR", { day: "numeric", month: "short", timeZone: "Europe/Athens" });

export default async function KatalogoiPublicPage() {
  const issues = await getPublishedIssues();
  return (
    <div className="eu-container">
      <Breadcrumbs items={[{ label: "Κατάλογοι" }]} />
      <PageIntro
        tone="dark"
        kicker="Φυλλάδια & κατάλογοι"
        title="Ψηφιακοί κατάλογοι"
        lead="Ξεφύλλισέ τους στην οθόνη σαν έντυπο — οι τιμές είναι οι τρέχουσες του eshop και κάθε προϊόν σε πάει στη σελίδα του. Κάθε τεύχος κατεβαίνει και σε PDF."
      />
      <div className="eu-canvas eu-gutter py-8">
        {issues.length === 0 ? (
          <p className="m-0 rounded-2xl bg-eu-surface px-5 py-8 text-center text-eu-ink-2 text-[length:var(--fs-16)]">
            Δεν υπάρχει κατάλογος αυτή τη στιγμή — δες τις <Link href="/prosfores" className="font-bold text-eu-blue underline">τρέχουσες προσφορές</Link>.
          </p>
        ) : (
          <ul className="m-0 p-0 list-none grid gap-5 grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]">
            {issues.map((doc) => {
              const S = CATALOG_SIZES[doc.size];
              const p1 = doc.pages[0];
              const coverBg = sx({ background: p1?.bg.color2 ? `linear-gradient(165deg, ${p1.bg.color ?? "#122a58"}, ${p1.bg.color2})` : p1?.bg.color ?? "#122a58", aspectRatio: `${S.w} / ${S.h}` });
              const valid = doc.validFrom || doc.validTo
                ? [doc.validFrom ? `από ${dateEl(doc.validFrom)}` : null, doc.validTo ? `έως ${dateEl(doc.validTo)}` : null].filter(Boolean).join(" ")
                : null;
              return (
                <li key={doc.key}>
                  <Link href={`/katalogos/${encodeURIComponent(doc.key)}`} className="group grid gap-2.5 no-underline">
                    <span className={`relative block overflow-hidden rounded-2xl border border-eu-line shadow-sm group-hover:shadow-lg transition-shadow ${coverBg.className}`}>
                      {coverBg.node}
                      {doc.cover ? (
                        // eslint-disable-next-line @next/next/no-img-element -- εξώφυλλο από τη βιβλιοθήκη media
                        <img src={doc.cover} alt="" className="absolute inset-0 size-full object-cover" />
                      ) : (
                        <span className="absolute inset-0 grid content-end gap-1 p-4">
                          <span className="font-heading font-extrabold text-white text-[length:var(--fs-22)] leading-tight">{doc.title}</span>
                          <span className="text-white/75 font-bold text-[length:var(--fs-13)]">euronics.gr</span>
                        </span>
                      )}
                      <span className="absolute top-3 left-3 rounded-full bg-eu-yellow text-eu-navy font-extrabold text-[length:var(--fs-12)] px-2.5 py-1">{Math.max(0, doc.pages.length - 2)} σελίδες</span>
                    </span>
                    <span className="grid gap-0.5">
                      <span className="font-heading font-bold text-eu-ink text-[length:var(--fs-16)] group-hover:text-eu-blue">{doc.title}</span>
                      {valid && <span className="text-eu-muted text-[length:var(--fs-13)]">Ισχύει {valid}</span>}
                      {doc.description && <span className="text-eu-ink-3 text-[length:var(--fs-14)] line-clamp-2">{doc.description}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
