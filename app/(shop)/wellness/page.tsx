import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BookOpen, Calculator, Download, Leaf } from "lucide-react";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { ProductCard } from "@/components/commerce/ProductCard";
import { ZonesPreviewBar } from "@/components/site/PageZone";
import { RegionsView } from "@/components/site/RegionsView";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac/permissions";
import { blockActive } from "@/lib/cms/brand-store";
import { resolveBlocks } from "@/lib/cms/blocks-render";
import { EURONICS_THEME } from "@/lib/cms/info-pages";
import { WellnessNav } from "@/components/wellness/WellnessNav";
import { wellnessLanding, type WlContentCard } from "@/lib/wellness/data";
import { getPublishedWellness } from "@/lib/wellness/store";
import type { WlSection } from "@/lib/wellness/model";

export async function generateMetadata(): Promise<Metadata> {
  const doc = await getPublishedWellness();
  if (!doc) return {};
  const title = doc.seo.title || `Euronics Wellness — ${doc.hero.title.replace(/\.$/, "")}`;
  const description = doc.seo.description || doc.hero.sub;
  return {
    title, description, alternates: { canonical: "/wellness" },
    openGraph: { type: "website", siteName: "Euronics", locale: "el_GR", url: "/wellness", title, description },
  };
}

/** Κάρτα περιεχομένου της βιτρίνας: φωτογραφία, είδος, τίτλος και chips προϊόντων του άρθρου. */
function ContentCard({ c, feat = false }: { c: WlContentCard; feat?: boolean }) {
  // μικρή κάρτα: 1 chip ώστε να αναπνέει ο τίτλος· μεγάλη: έως 2
  const chips = c.chips.slice(0, feat ? 2 : 1);
  return (
    <Link href={`/blog/${c.slug}`} className={`group relative grid content-end gap-2.5 overflow-hidden rounded-2xl bg-[var(--wl-deep)] p-4 no-underline h-full min-h-64 ${feat ? "col-span-2 row-span-2 @3xl:p-6" : ""}`}>
      {c.image && (
        // eslint-disable-next-line @next/next/no-img-element -- εξώφυλλο άρθρου από τη βιβλιοθήκη media
        <img src={c.image} alt="" className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.04]" />
      )}
      <span className="absolute inset-0 wl-card-overlay" aria-hidden />
      <span className="relative inline-flex items-center gap-1.5 justify-self-start rounded-full bg-white/15 px-2.5 py-1 font-bold text-white text-[length:var(--fs-12)] backdrop-blur-sm">
        <BookOpen className="size-3.5" aria-hidden /> {c.tag}{c.minutes ? ` · ${c.minutes}′ διάβασμα` : ""}
      </span>
      <span className={`relative font-heading font-bold text-white leading-snug ${feat ? "text-[length:var(--fs-24)] max-w-xl" : "text-[length:var(--fs-17)] line-clamp-3"}`}>{c.title}</span>
      {chips.length > 0 && (
        <span className="relative flex flex-wrap gap-1.5 min-w-0">
          {chips.map((p) => (
            <span key={p.id} className="inline-flex max-w-full items-baseline gap-1.5 rounded-full bg-white/92 px-2.5 py-1 text-[length:var(--fs-12)] text-[var(--wl-ink)]">
              <span className="truncate font-medium">{p.title}</span>
              <b className="shrink-0 tabular-nums">{p.price.toLocaleString("el-GR", { minimumFractionDigits: 2 })} €</b>
            </span>
          ))}
        </span>
      )}
    </Link>
  );
}

/**
 * Η σελίδα είναι περιοχές από πάνω προς τα κάτω (RegionsView, όπως κάθε άλλη σελίδα): τα σταθερά κομμάτια της (hero, θεματικές,
 * βιτρίνα, υπολογιστές) και ό,τι περιοχές με components πρόσθεσε ο διαχειριστής ανάμεσά τους. ?preview=1 = το ΠΡΟΧΕΙΡΟ και
 * &design=1 = ο καμβάς του editor — και τα δύο μόνο για προσωπικό με δικαίωμα.
 */
export default async function WellnessPage({ searchParams }: { searchParams: Promise<{ preview?: string; design?: string }> }) {
  const sp = await searchParams;
  const user = sp.preview === "1" ? (await auth())?.user : null;
  const preview = !!user && can(user.permissions, "cms.pages.write");
  const data = await wellnessLanding(preview);
  if (!data) notFound();
  const { doc, products, cards, magazine } = data;
  const active = doc.blocks.filter((b) => blockActive(b));
  const d = await resolveBlocks(active);
  // βιτρίνα: η πρώτη κάρτα περιεχομένου μεγάλη, οι υπόλοιπες ανάμεσα στα προϊόντα (ανά 2)
  const [feat, ...restCards] = cards;
  const mixed: { key: string; node: React.ReactNode }[] = [];
  products.forEach((p, i) => {
    mixed.push({ key: p.id, node: <ProductCard product={p} /> });
    const c = restCards[Math.floor((i + 1) / 2) - 1];
    if ((i + 1) % 2 === 0 && c && !mixed.some((m) => m.key === c.slug)) mixed.push({ key: c.slug, node: <ContentCard c={c} /> });
  });
  restCards.forEach((c) => { if (!mixed.some((m) => m.key === c.slug)) mixed.push({ key: c.slug, node: <ContentCard c={c} /> }); });


  // Τα σταθερά κομμάτια της σελίδας· τη θέση τους την ορίζουν οι περιοχές (doc.regions). Η σημείωση απορρήτου πάντα τελευταία.
  const sections: Record<WlSection, ReactNode> = {
    themes: doc.themes.length > 0 && (
      <section className="grid gap-3">
        <h2 className="m-0 font-heading font-bold text-[var(--wl-ink)] text-[length:var(--fs-24)]">Τέσσερις δρόμοι για να ξεκινήσεις</h2>
        <div className="grid grid-cols-1 @xl:grid-cols-2 @4xl:grid-cols-4 gap-3">
          {doc.themes.map((t) => {
            const inner = (
              <>
                <span className="block h-32 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element -- εικόνα θεματικής από τη διαχείριση */}
                  {t.image && <img src={t.image} alt="" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.05]" />}
                </span>
                <span className="grid gap-1 p-4">
                  <span className="font-heading font-bold text-[var(--wl-ink)] text-[length:var(--fs-17)]">{t.title}</span>
                  <span className="text-[var(--wl-mut)] text-[length:var(--fs-14)] leading-snug">{t.text}</span>
                </span>
              </>
            );
            const cls = "group grid overflow-hidden rounded-2xl bg-white border border-[var(--wl-sand-2)] no-underline hover:shadow-lg transition-shadow";
            return t.href ? <Link key={t.title} href={t.href} className={cls}>{inner}</Link> : <div key={t.title} className={cls}>{inner}</div>;
          })}
        </div>
      </section>
    ),
    showcase: (mixed.length > 0 || feat) && (
      <section id="vitrina" className="grid gap-3 scroll-mt-24">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="m-0 font-heading font-bold text-[var(--wl-ink)] text-[length:var(--fs-24)]">Προϊόντα και ιδέες, μαζί</h2>
          <Link href="/blog" className="inline-flex items-center gap-1.5 font-bold text-[var(--wl-green)] text-[length:var(--fs-14)] hover:underline">Όλο το περιεχόμενο <ArrowRight className="size-4" aria-hidden /></Link>
        </div>
        <div className="grid grid-cols-2 @4xl:grid-cols-4 gap-3 items-stretch">
          {feat && <ContentCard c={feat} feat />}
          {mixed.map((m) => <div key={m.key} className="min-w-0">{m.node}</div>)}
        </div>
      </section>
    ),
    calc: (
      <section className="grid @3xl:grid-cols-2 gap-3">
        <div className="grid content-center gap-3 rounded-3xl bg-[var(--wl-deep)] p-6 @3xl:p-8">
          <h2 className="m-0 font-heading font-bold text-white text-[length:var(--fs-26)] leading-snug">{doc.calc.title}</h2>
          <p className="m-0 text-white/80 text-[length:var(--fs-15)] leading-relaxed">{doc.calc.text}</p>
          <Link href="/wellness/ypologistes" className="justify-self-start inline-flex items-center gap-2 rounded-full bg-white text-[var(--wl-deep)] px-5 min-h-12 font-extrabold text-[length:var(--fs-15)] hover:bg-[var(--wl-soft)]"><Calculator className="size-4" aria-hidden /> Δοκίμασε τους υπολογιστές</Link>
        </div>
        {magazine && (
          <div className="flex gap-4 items-center rounded-3xl bg-white border border-[var(--wl-sand-2)] p-6">
            <Link href={`/katalogos/${encodeURIComponent(magazine.key)}`} className="relative block w-32 @xl:w-40 shrink-0 aspect-[3/4] overflow-hidden rounded-xl border border-[var(--wl-sand-2)] bg-[var(--wl-sand)]">
              {magazine.cover && (
                // eslint-disable-next-line @next/next/no-img-element -- εξώφυλλο τεύχους
                <img src={magazine.cover} alt="" className="absolute inset-0 size-full object-cover" />
              )}
            </Link>
            <div className="grid gap-2 min-w-0">
              <h2 className="m-0 font-heading font-bold text-[var(--wl-ink)] text-[length:var(--fs-20)]">Το περιοδικό Wellness</h2>
              <p className="m-0 text-[var(--wl-mut)] text-[length:var(--fs-14)] leading-snug">{magazine.description ?? "Συνταγές, προπονήσεις και οι προσφορές της εποχής, σε ψηφιακό τεύχος που ξεφυλλίζεις."}</p>
              <div className="flex flex-wrap gap-2">
                <Link href={`/katalogos/${encodeURIComponent(magazine.key)}`} className="inline-flex items-center rounded-full bg-[var(--wl-deep)] text-white px-4 min-h-11 font-bold text-[length:var(--fs-14)] whitespace-nowrap hover:bg-[var(--wl-green)]">Ξεφύλλισέ το</Link>
                {magazine.pdf && <a href={magazine.pdf} className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--wl-sand-2)] text-[var(--wl-ink-2)] px-4 min-h-11 font-bold text-[length:var(--fs-14)] whitespace-nowrap hover:border-[var(--wl-green)]"><Download className="size-4" aria-hidden /> Κατέβασε το PDF</a>}
              </div>
            </div>
          </div>
        )}
      </section>
    ),
  };

  const hero = (
    <section className="relative overflow-hidden rounded-3xl bg-[var(--wl-deep)] min-h-[22rem] grid items-center">
      {/* eslint-disable-next-line @next/next/no-img-element -- εικόνα hero από τη διαχείριση */}
      <img src={doc.hero.image} alt="" className="absolute inset-0 size-full object-cover" />
      <span className="absolute inset-0 wl-hero-overlay" aria-hidden />
      <div className="relative grid gap-4 p-6 @3xl:p-12 max-w-xl">
        <span className="inline-flex items-center gap-2 font-bold text-[#8fd4c8] text-[length:var(--fs-13)]"><Leaf className="size-4" aria-hidden /> Euronics Wellness</span>
        <h1 className="m-0 font-heading font-bold text-white leading-[1.1] tracking-tight text-[length:var(--fs-48)]">{doc.hero.title}</h1>
        <p className="m-0 text-white/85 text-[length:var(--fs-16)] leading-relaxed">{doc.hero.sub}</p>
        <div className="flex flex-wrap gap-2.5 mt-1">
          <Link href="/wellness/ypologistes" className="inline-flex items-center gap-2 rounded-full bg-white text-[var(--wl-deep)] px-5 min-h-12 font-extrabold text-[length:var(--fs-15)] hover:bg-[var(--wl-soft)]"><Calculator className="size-4" aria-hidden /> Υπολόγισε τον δείκτη σου</Link>
          <Link href="#vitrina" className="inline-flex items-center gap-2 rounded-full border-2 border-white/40 text-white px-5 min-h-12 font-bold text-[length:var(--fs-15)] hover:border-white">Δες τα προϊόντα</Link>
        </div>
      </div>
    </section>
  );
  // κάθε σταθερό κομμάτι στο πλάτος της σελίδας· οι δικές σου περιοχές φέρνουν το δικό τους (όπως σε κάθε άλλη σελίδα)
  const wide = (n: ReactNode) => n && <div className="eu-canvas eu-gutter">{n}</div>;

  return (
    <div className="eu-container eu-wellness bg-[var(--wl-bg)]">
      <ZonesPreviewBar preview={preview} />
      <Breadcrumbs items={[{ label: "Wellness" }]} />
      <div className="eu-canvas eu-gutter pb-4"><WellnessNav /></div>
      <div className="grid gap-4">
        <RegionsView regions={doc.regions} blocks={active} d={d} design={preview && sp.design === "1"} theme={EURONICS_THEME} brandName="Euronics"
          fixed={{ hero: wide(hero), themes: wide(sections.themes), showcase: wide(sections.showcase), calc: wide(sections.calc) }} />
      </div>
      <div className="eu-canvas eu-gutter pt-4 pb-10">
        <p className="m-0 text-[var(--wl-mut)] text-[length:var(--fs-13)]">Οι υπολογιστές και το My Wellness δουλεύουν χωρίς εγγραφή — οι μετρήσεις σου μένουν μόνο στη συσκευή σου και δεν αποθηκεύονται στη Euronics.</p>
      </div>
    </div>
  );
}
