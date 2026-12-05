import type { BlogCard } from "@/lib/blog/store";
import { ZoneBadge } from "@/components/site/ZoneBadge";
import { SectionHead } from "./SectionHead";
import { PostCard } from "@/components/blog/PostCard";
import { copyOf } from "@/lib/cms/copy";

const c = copyOf("newsBand");

/**
 * Ζώνη «Νέα & ανακοινώσεις» της αρχικής: τα πιο πρόσφατα άρθρα της κατηγορίας «Νέα» του Blog (Περιεχόμενο → Blog),
 * με την ίδια κάρτα που έχει η σελίδα /blog. Το πλήθος ορίζεται στις Ζώνες αρχικής. Οι στήλες ακολουθούν το πλάτος.
 */
export function NewsBand({ items, allHref, zoneNo }: { items: BlogCard[]; allHref: string; zoneNo?: number }) {
  if (items.length === 0) return null;
  return (
    <section className="relative bg-eu-surface eu-container" aria-labelledby="news-title">
      <ZoneBadge no={zoneNo} />
      <div className="eu-canvas eu-gutter py-8 @lg:py-10">
        <SectionHead id="news-title" kicker="Νέα & ανακοινώσεις" title={c.ti_ginetai_sti_euronics} link={{ label: "Όλα τα νέα →", href: allHref }} />
        <ul className="m-0 p-0 list-none grid grid-cols-1 @xl:grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-4">
          {items.map((n) => (
            <li key={n.id} className="min-w-0">
              <PostCard post={n} as="h3" />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
