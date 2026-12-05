import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { pathOf, subtreeIds } from "@/lib/blog/model";
import { getCategories, liveCounts, type listPosts } from "@/lib/blog/store";
import { Breadcrumbs, type Crumb } from "@/components/site/Breadcrumbs";
import { PageIntro } from "@/components/site/PageIntro";
import { PageZone, ZonesPreviewBar } from "@/components/site/PageZone";
import { PostCard } from "./PostCard";

/** Φίλτρα κατηγοριών: μία σειρά ανά επίπεδο της διαδρομής (ρίζες, μετά τα παιδιά της επιλεγμένης κ.ο.κ.). Μόνο όσες έχουν ορατά άρθρα. */
async function Chips({ active }: { active?: string }) {
  const [cats, counts] = await Promise.all([getCategories(), liveCounts()]);
  const has = (id: string) => subtreeIds(cats, id).some((x) => counts.get(x));
  const shown = cats.filter((c) => c.visible && has(c.id));
  const path = pathOf(cats, active ?? null).map((c) => c.id);
  const rows = [null, ...path].map((parent) => shown.filter((c) => c.parentId === parent)).filter((r) => r.length);
  if (!rows.length) return null;
  const chip = (on: boolean) => `inline-flex items-center rounded-full px-4 min-h-11 font-bold text-[length:var(--fs-15)] border transition-colors ${on ? "bg-eu-navy border-eu-navy text-white" : "bg-white border-eu-line text-eu-ink-2 hover:border-eu-navy hover:text-eu-navy"}`;
  return (
    <nav aria-label="Κατηγορίες blog" className="eu-canvas eu-gutter pb-5 grid gap-2">
      {rows.map((row, i) => (
        <ul key={i} className="m-0 p-0 list-none flex flex-wrap gap-2">
          {i === 0 && <li><Link href="/blog" aria-current={!active ? "page" : undefined} className={chip(!active)}>Όλα τα άρθρα</Link></li>}
          {row.map((c) => <li key={c.id}><Link href={`/blog/k/${c.slug}`} aria-current={c.id === active ? "page" : undefined} className={i === 0 ? chip(path.includes(c.id)) : `${chip(path.includes(c.id))} min-h-10 text-[length:var(--fs-14)]`}>{c.name}</Link></li>)}
        </ul>
      ))}
    </nav>
  );
}

/** Κοινή σελίδα λίστας για /blog, /blog/k/…, /blog/syggrafeas/…: εισαγωγή, φίλτρα, ζώνες, μεγάλο πρώτο άρθρο, κάρτες, σελίδες. */
export async function BlogListView({ crumbs, kicker, title, lead, head, active, data, base, preview, empty }: { crumbs: Crumb[]; kicker?: string; title: string; lead?: ReactNode; head?: ReactNode; active?: string; data: Awaited<ReturnType<typeof listPosts>>; base: string; preview: boolean; empty: string }) {
  const { items, page, pages } = data;
  const feature = page === 1 && items.length > 1 ? items[0] : null;
  const rest = feature ? items.slice(1) : items;
  const url = (n: number) => (n <= 1 ? base : `${base}?p=${n}`);
  const pager = "inline-flex items-center gap-1 rounded-full border border-eu-line bg-white px-4 min-h-11 font-bold text-eu-navy text-[length:var(--fs-15)] hover:border-eu-navy";
  return (
    <div className="eu-container">
      <ZonesPreviewBar preview={preview} />
      <Breadcrumbs items={crumbs} />
      {head ?? <PageIntro kicker={kicker} title={title} lead={lead} />}
      <Chips active={active} />
      <PageZone page="blog" zone="top" preview={preview} />
      <div className="eu-canvas eu-gutter pb-12 grid grid-cols-1 gap-8">
        {!items.length && <p className="m-0 rounded-2xl bg-eu-surface px-6 py-12 text-center text-eu-ink-2 text-[length:var(--fs-17)]">{empty} <Link href="/blog" className="font-bold text-eu-blue underline">Δες όλα τα άρθρα</Link></p>}
        {feature && <PostCard post={feature} featured priority />}
        <PageZone page="blog" zone="after" preview={preview} />
        {rest.length > 0 && (
          <ul className="m-0 p-0 list-none grid grid-cols-1 @2xl:grid-cols-2 @5xl:grid-cols-3 gap-6">
            {rest.map((p, i) => <li key={p.id} className="min-w-0"><PostCard post={p} priority={!feature && i === 0} /></li>)}
          </ul>
        )}
        {pages > 1 && (
          <nav aria-label="Σελίδες" className="flex flex-wrap items-center justify-center gap-3">
            {page > 1 ? <Link href={url(page - 1)} rel="prev" className={pager}><ChevronLeft className="size-4" aria-hidden />Νεότερα</Link> : <span className={`${pager} opacity-40`} aria-hidden><ChevronLeft className="size-4" />Νεότερα</span>}
            <span className="text-eu-muted text-[length:var(--fs-15)] tabular-nums">Σελίδα {page} από {pages}</span>
            {page < pages ? <Link href={url(page + 1)} rel="next" className={pager}>Παλαιότερα<ChevronRight className="size-4" aria-hidden /></Link> : <span className={`${pager} opacity-40`} aria-hidden>Παλαιότερα<ChevronRight className="size-4" /></span>}
          </nav>
        )}
      </div>
      <PageZone page="blog" zone="bottom" preview={preview} />
    </div>
  );
}
