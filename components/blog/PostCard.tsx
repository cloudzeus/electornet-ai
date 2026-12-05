import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { BlogCard } from "@/lib/blog/store";
import { Pic } from "./Pic";
import { fmtDate } from "./preview";

/**
 * Κάρτα άρθρου: σταθερό κάδρο εικόνας (οι σειρές μένουν ευθυγραμμισμένες), κατηγορία, τίτλος, περίληψη, συγγραφέας · ημερομηνία ·
 * λεπτά ανάγνωσης. Όλη η κάρτα οδηγεί στο άρθρο· η κατηγορία είναι δικός της σύνδεσμος. `featured`: το πρώτο άρθρο της λίστας.
 */
export function PostCard({ post: p, featured = false, priority = false, as: H = "h2" }: { post: BlogCard; featured?: boolean; priority?: boolean; as?: "h2" | "h3" }) {
  const href = `/blog/${p.slug}`;
  const meta = [p.author?.name, fmtDate(p.publishAt ?? p.createdAt), `${p.minutes}′ ανάγνωση`].filter(Boolean).join(" · ");
  return (
    <article className={`group relative bg-white rounded-2xl border border-eu-line overflow-hidden flex h-full transition-shadow hover:shadow-[var(--shadow-raised)] focus-within:shadow-[var(--shadow-raised)] ${featured ? "flex-col @3xl:flex-row" : "flex-col"}`}>
      <div className={`relative bg-eu-surface shrink-0 ${featured ? "aspect-[16/10] @3xl:aspect-auto @3xl:w-[56%] @3xl:min-h-[24rem]" : "aspect-[16/10]"}`}>
        {p.cover && <Pic src={p.cover} alt="" sizes={featured ? "(max-width: 768px) 100vw, 760px" : "(max-width: 640px) 100vw, 440px"} priority={priority} className="object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none" />}
      </div>
      <div className={`flex flex-col gap-2.5 flex-1 min-w-0 ${featured ? "p-5 @3xl:p-10 @3xl:justify-center" : "p-5"}`}>
        {p.category && <Link href={`/blog/k/${p.category.slug}`} className="relative z-10 self-start font-bold text-eu-blue text-[length:var(--fs-14)] hover:underline py-3 -my-3">{p.category.name}</Link>}
        <H className={`m-0 font-heading font-bold text-eu-ink leading-tight tracking-[-0.01em] group-hover:text-eu-blue ${featured ? "text-[length:var(--fs-34)]" : "text-[length:var(--fs-20)] line-clamp-3"}`}>
          <Link href={href} className="after:absolute after:inset-0 focus-visible:outline-none">{p.title}</Link>
        </H>
        <p className={`m-0 text-eu-ink-2 leading-relaxed ${featured ? "text-[length:var(--fs-17)] line-clamp-4" : "text-[length:var(--fs-15)] line-clamp-3"}`}>{p.excerpt}</p>
        <div className="mt-auto pt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="text-eu-muted text-[length:var(--fs-14)]">{meta}</span>
          {featured && <span aria-hidden className="inline-flex items-center gap-1 font-bold text-eu-blue text-[length:var(--fs-15)]">Διάβασέ το <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" /></span>}
        </div>
      </div>
    </article>
  );
}
