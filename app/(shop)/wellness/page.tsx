import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BookOpen, Calculator, Download, Leaf } from "lucide-react";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { ProductCard } from "@/components/commerce/ProductCard";
import { WellnessNav } from "@/components/wellness/WellnessNav";
import { wellnessLanding, type WlContentCard } from "@/lib/wellness/data";

export const metadata: Metadata = {
  title: "Euronics Wellness — ζήσε καλύτερα, κάθε μέρα",
  description: "Συσκευές, εργαλεία και ιδέες για πιο υγιεινή διατροφή, κίνηση και ξεκούραση. Υπολογιστές BMI και θερμίδων χωρίς εγγραφή — τίποτα δεν αποθηκεύεται.",
};
export const revalidate = 60;

/** Κάρτα περιεχομένου της βιτρίνας: φωτογραφία, είδος, τίτλος και chips προϊόντων του άρθρου. */
function ContentCard({ c, feat = false }: { c: WlContentCard; feat?: boolean }) {
  return (
    <Link href={`/blog/${c.slug}`} className={`group relative grid content-end gap-2 overflow-hidden rounded-2xl bg-[var(--wl-deep)] p-4 no-underline min-h-52 ${feat ? "col-span-2 row-span-2 @3xl:min-h-full" : ""}`}>
      {c.image && (
        // eslint-disable-next-line @next/next/no-img-element -- εξώφυλλο άρθρου από τη βιβλιοθήκη media
        <img src={c.image} alt="" className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.04]" />
      )}
      <span className="absolute inset-0 wl-card-overlay" aria-hidden />
      <span className="relative inline-flex items-center gap-1.5 justify-self-start rounded-full bg-white/15 px-2.5 py-1 font-bold text-white text-[length:var(--fs-12)] backdrop-blur-sm">
        <BookOpen className="size-3.5" aria-hidden /> {c.tag}{c.minutes ? ` · ${c.minutes}′ διάβασμα` : ""}
      </span>
      <span className={`relative font-heading font-bold text-white leading-snug ${feat ? "text-[length:var(--fs-24)]" : "text-[length:var(--fs-17)]"}`}>{c.title}</span>
      {c.chips.length > 0 && (
        <span className="relative flex flex-wrap gap-1.5">
          {c.chips.map((p) => (
            <span key={p.id} className="rounded-full bg-white/92 px-2.5 py-1 text-[length:var(--fs-12)] font-semibold text-[var(--wl-ink)] max-w-56 truncate">
              {p.title} <b>{p.price.toLocaleString("el-GR", { minimumFractionDigits: 2 })} €</b>
            </span>
          ))}
        </span>
      )}
    </Link>
  );
}

export default async function WellnessPage() {
  const data = await wellnessLanding();
  if (!data) notFound();
  const { doc, products, cards, magazine } = data;
  // βιτρίνα: η πρώτη κάρτα περιεχομένου μεγάλη, οι υπόλοιπες ανάμεσα στα προϊόντα (ανά 2)
  const [feat, ...restCards] = cards;
  const mixed: { key: string; node: React.ReactNode }[] = [];
  products.forEach((p, i) => {
    mixed.push({ key: p.id, node: <ProductCard product={p} /> });
    const c = restCards[Math.floor((i + 1) / 2) - 1];
    if ((i + 1) % 2 === 0 && c && !mixed.some((m) => m.key === c.slug)) mixed.push({ key: c.slug, node: <ContentCard c={c} /> });
  });
  restCards.forEach((c) => { if (!mixed.some((m) => m.key === c.slug)) mixed.push({ key: c.slug, node: <ContentCard c={c} /> }); });

  return (
    <div className="eu-container eu-wellness bg-[var(--wl-bg)]">
      <Breadcrumbs items={[{ label: "Wellness" }]} />
      <div className="eu-canvas eu-gutter grid gap-4 pb-10">
        <WellnessNav />

        {/* Hero */}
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

        {/* Θεματικές */}
        {doc.themes.length > 0 && (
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
        )}

        {/* Βιτρίνα: προϊόντα και ιδέες, μαζί */}
        {(mixed.length > 0 || feat) && (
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
        )}

        {/* Υπολογιστές + περιοδικό */}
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

        <p className="m-0 text-[var(--wl-mut)] text-[length:var(--fs-13)]">Οι υπολογιστές και το My Wellness δουλεύουν χωρίς εγγραφή — οι μετρήσεις σου μένουν μόνο στη συσκευή σου και δεν αποθηκεύονται στη Euronics.</p>
      </div>
    </div>
  );
}
