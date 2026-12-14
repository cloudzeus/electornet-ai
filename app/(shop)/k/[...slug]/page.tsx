import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { CategoryOpener } from "@/components/catalog/CategoryOpener";
import { Facets } from "@/components/catalog/FacetsServer";
import { SortBar } from "@/components/catalog/SortBarServer";
import { hideCounts } from "@/lib/catalog/hide-counts";
import { AdSlot } from "@/components/promo/AdSlot";
import { fitMattersFor } from "@/lib/data/dims";
import { Pagination } from "@/components/catalog/Pagination";
import { ProductGrid } from "@/components/catalog/ProductGrid";
import { CategoryFaq } from "@/components/catalog/CategoryFaq";
import { filterFromParams, getL1, getL2, listProducts, resolveCategory } from "@/lib/data/repo";
import { getCategories } from "@/lib/data/catalog";
import { getSettings } from "@/lib/cms/settings-server";
import { Compass } from "lucide-react";
import { AskAris } from "@/components/advisor/AskAris";
import { isEnergyQuestion } from "@/lib/catalog/energy-types";
import { isFitQuestion } from "@/lib/catalog/fit-types";
import { categoryMeta } from "@/lib/seo/pages";

const GUIDE_FOR: Record<string, { kind: string; t: string }> = { tileoraseis: { kind: "tileoraseis", t: "Ποια τηλεόραση σού ταιριάζει; 5 ερωτήσεις, αιτιολογημένη πρόταση." }, laptops: { kind: "ypologistes", t: "Ποιος υπολογιστής σού ταιριάζει; 5 ερωτήσεις, αιτιολογημένη πρόταση." }, tablets: { kind: "ypologistes", t: "Laptop ή tablet; Ο έξυπνος οδηγός αποφασίζει μαζί σου." }, "air-condition": { kind: "klimatistika", t: "Πόσα BTU χρειάζεσαι; Ο έξυπνος οδηγός τα υπολογίζει από τα τετραγωνικά." } };

type Params = { slug: string[] };
type SP = Record<string, string | undefined>;

export async function generateMetadata({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<SP> }): Promise<Metadata> {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const cat = await resolveCategory(slug);
  let path: { name: string; slug: string }[] | undefined = cat?.path;
  if (!path) {
    const l1 = await getL1(slug[0]);
    if (!l1) return {};
    const l2 = slug[1] ? l1.children.find((c) => c.slug === slug[1]) : null;
    path = [{ name: l1.label, slug: l1.slug }, ...(l2 ? [{ name: l2.name, slug: l2.slug }] : [])];
  }
  const meta = categoryMeta(path);
  // η σελίδα 2+ έχει άλλα προϊόντα: canonical στον εαυτό της (φίλτρα και ταξινόμηση μένουν στη βασική διεύθυνση)
  const page = Math.floor(Number(sp.page));
  return page > 1 ? { ...meta, alternates: { canonical: `${meta.alternates?.canonical}?page=${page}` } } : meta;
}

/**
 * Κατάλογος της βάσης: /k/{master} και /k/{master}/{main} = προθήκη με τα παιδιά τους ως πλακίδια ·
 * /k/{master}/{main}/{τύπος} = λίστα με τα φίλτρα που ορίζει το ERP για τον τύπο. Παλιοί ή μισοί σύνδεσμοι
 * (/k/eikona-ixos/tileoraseis, /k/tileoraseis) ανακατευθύνονται μόνιμα στη σωστή διαδρομή.
 */
/** Ερωτήσεις προς τον Ερμή όταν η κατηγορία δεν έχει δικές της: για ΛΙΣΤΑ προϊόντων (οι ερωτήσεις προϊόντος, π.χ. «τι διαφορά έχει από το επόμενο μοντέλο», δεν έχουν νόημα χωρίς προϊόν). */
const CATEGORY_QUESTIONS = ["Βοήθησέ με να διαλέξω", "Ποιο αξίζει περισσότερο τα λεφτά του;"];

export default async function CategoryPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<SP> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const cat = await resolveCategory(slug);
  if (cat?.canonical) { const q = new URLSearchParams(Object.entries(sp).filter(([, v]) => v != null) as [string, string][]).toString(); permanentRedirect(q ? `${cat.canonical}?${q}` : cat.canonical); }
  const l1 = cat ? { slug: cat.path[0].slug, label: cat.path[0].name, children: [] as { name: string; slug: string }[] } : await getL1(slug[0]);
  if (!l1) notFound();
  const l2 = cat ? (cat.path[1] ? { slug: cat.path[1].slug, name: cat.path[1].name } : null) : slug[1] ? (await getL2(slug[0], slug[1]))?.l2 ?? null : null;
  if (!cat && slug[1] && !l2) notFound();
  const l3 = cat?.path[2] ?? null;
  const tiles = cat ? cat.children : l2 ? [] : l1.children.map((c) => ({ ...c, count: 0 }));
  const here = cat ? cat.path[cat.path.length - 1] : null;

  const [result, cats, settings, noCounts] = await Promise.all([listProducts(filterFromParams(sp, { l1: l1.slug, l2: l2?.slug, l3: l3?.slug, perPage: 24 })), getCategories(), getSettings(), hideCounts()]);
  const catNo = cats.find((c) => c.slug === l1.slug)?.no;
  // «Πόσο ρεύμα καίει;» μόνο σε κατηγορίες με ενεργειακή ετικέτα· «χωράει;» μόνο όπου ο χώρος είναι κριτήριο
  const questions = (settings.advisor.suggestions.byCategory[l2?.slug ?? l1.slug] ?? CATEGORY_QUESTIONS).filter((q) => !cat || ((cat.energy || !isEnergyQuestion(q)) && (cat.fit || !isFitQuestion(q))));
  const basePath = cat ? `/k/${cat.path.map((p) => p.slug).join("/")}` : l2 ? `/k/${l1.slug}/${l2.slug}` : `/k/${l1.slug}`;
  // Υποκατηγορίες στη στήλη των φίλτρων (σε στενή οθόνη μένουν και ως ετικέτες πάνω από τη λίστα)· στον τύπο: τα αδέλφια του
  const upPath = cat && cat.path.length > 1 ? `/k/${cat.path.slice(0, -1).map((p) => p.slug).join("/")}` : null;
  const nav = tiles.length
    ? { title: "Υποκατηγορίες", items: tiles.map((ch) => ({ name: ch.name, href: `${basePath}/${ch.slug}`, count: ch.count })) }
    : cat && cat.siblings.length > 1 && upPath
      ? { title: cat.path[cat.path.length - 2].name, up: { label: `Όλα: ${cat.path[cat.path.length - 2].name}`, href: upPath }, items: cat.siblings.map((s) => ({ name: s.name, href: `${upPath}/${s.slug}`, count: s.count, current: s.slug === here?.slug })) }
      : undefined;
  const title = here?.name ?? (l2 ? l2.name : l1.label);
  const crumbs = cat ? cat.path.map((p, i) => (i === cat.path.length - 1 ? { label: p.name } : { label: p.name, href: `/k/${cat.path.slice(0, i + 1).map((x) => x.slug).join("/")}` })) : [{ label: l1.label, href: `/k/${l1.slug}` }, ...(l2 ? [{ label: l2.name }] : [])];

  return (
    <div className="eu-container">
      <Breadcrumbs items={[{ label: "Προϊόντα", href: "/proionta" }, ...crumbs]} />
      <CategoryOpener title={title} no={catNo} count={result.total} lead="άτοκες δόσεις με κάρτα · παραλαβή σε 2 ώρες από το κατάστημα της περιοχής σου" products={result.items.slice(0, 3)} />

      {tiles.length > 0 && (
        <div className="eu-canvas eu-gutter pt-6 pb-6 @3xl:hidden">
          <ul className="m-0 p-0 list-none flex flex-wrap gap-2">
            {tiles.map((ch) => (
              <li key={ch.slug}>
                <Link href={`${basePath}/${ch.slug}`} className="inline-flex items-center gap-2 rounded-full border border-eu-line bg-white px-4 py-2.5 min-h-11 font-semibold text-eu-ink text-[length:var(--fs-15)] hover:border-eu-blue hover:text-eu-blue">
                  {ch.name}
                  {!noCounts && ch.count > 0 && <span className="text-eu-muted font-normal tabular-nums text-[length:var(--fs-14)]">{ch.count.toLocaleString("el-GR")}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="eu-canvas eu-gutter pb-12 flex flex-col @3xl:flex-row gap-5 @3xl:gap-6 items-stretch">
        <Facets result={result} nav={nav} />
        <div className="flex-1 min-w-0 eu-container">
          <AdSlot slot="listing-top" category={l1.slug} productsIn={{ cats: [here?.slug, l2?.slug, l1.slug] }} className="mt-5 mb-5" />
          <SortBar total={result.total} page={result.page} pages={result.pages} fit={cat ? cat.fit : result.items.some(fitMattersFor)} />
          <ProductGrid products={result.items} view={sp.view === "list" ? "list" : "grid"} />
          {l2 && GUIDE_FOR[l2.slug] && (
            <Link href={`/odigos-agoras/${GUIDE_FOR[l2.slug].kind}`} className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl bg-eu-blue text-white px-5 py-4 hover:bg-eu-blue-dark transition-colors">
              <Compass className="size-6 text-eu-yellow shrink-0" aria-hidden />
              <span className="flex-1 min-w-[16em] font-bold text-[length:var(--fs-16)]">{GUIDE_FOR[l2.slug].t}</span>
              <span className="rounded-full bg-eu-yellow text-eu-navy font-extrabold text-[length:var(--fs-15)] px-5 min-h-11 inline-flex items-center">Έξυπνος οδηγός αγοράς →</span>
            </Link>
          )}
          {settings.advisor.enabled && questions.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-1.5" aria-label="Ρώτα τον Ερμή">
              {questions.map((q) => (
                <AskAris key={q} q={q} />
              ))}
            </div>
          )}
          <Pagination page={result.page} pages={result.pages} basePath={basePath} params={Object.fromEntries(Object.entries(sp).filter(([, v]) => v != null)) as Record<string, string>} />
          <CategoryFaq name={title} />
        </div>
      </div>
    </div>
  );
}
