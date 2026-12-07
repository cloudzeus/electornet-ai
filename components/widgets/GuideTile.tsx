import Link from "next/link";
import Image from "@/components/ui/Image";
import { ArrowRight, BookOpen } from "lucide-react";
import { readTime, type ArticleInfo } from "@/lib/cms/hero-slides-model";

/**
 * Bento tile «Ο οδηγός της εβδομάδας»: παίρνει τη θέση της «Προσφοράς ημέρας» όταν δεν τρέχει προσφορά, ώστε η ζώνη
 * του hero να κρατά το ίδιο πλέγμα και το ίδιο ύψος αντί να αδειάζει. Περιεχόμενο από το blog — τίποτα επινοημένο.
 */
export function GuideTile({ article }: { article: ArticleInfo }) {
  const { slug, title, excerpt, cover, minutes, category } = article;
  return (
    <Link
      href={`/blog/${slug}`}
      className="group/guide grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto_auto] overflow-hidden rounded-lg bg-white text-eu-ink shadow-[var(--shadow-card)]"
    >
      <div className="flex items-center justify-between gap-2 px-4 pt-3.5">
        <span className="inline-flex items-center gap-1.5 font-extrabold text-eu-blue text-[length:var(--fs-13)] tracking-wide uppercase">
          <BookOpen className="size-3.5" aria-hidden /> {category ?? "Από το blog"}
        </span>
        {minutes ? <span className="rounded-full bg-eu-surface-2 px-2.5 py-1 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">{readTime(minutes)}</span> : null}
      </div>
      <div className="relative mx-4 mt-3 min-h-[72px] overflow-hidden rounded-xl bg-eu-surface-2">
        {cover && <Image src={cover} alt="" fill sizes="360px" className="object-cover transition-transform duration-300 ease-out group-hover/guide:scale-[1.03] motion-reduce:transition-none" unoptimized={cover.startsWith("http")} />}
      </div>
      <div className="min-h-0 px-4 pt-2.5">
        <p className="m-0 line-clamp-2 font-bold text-eu-ink text-[length:var(--fs-16)] leading-[1.3]">{title}</p>
        {excerpt && <p className="m-0 mt-1 line-clamp-1 text-eu-muted text-[length:var(--fs-13-5)] leading-snug">{excerpt}</p>}
      </div>
      <div className="px-4 pt-2.5 pb-3.5">
        <span className="flex min-h-11 items-center justify-center gap-2 rounded-full bg-eu-navy font-extrabold text-white text-[length:var(--fs-15)] group-hover/guide:bg-eu-blue">
          Διάβασέ τον <ArrowRight className="size-4 transition-transform group-hover/guide:translate-x-1 motion-reduce:transition-none" aria-hidden />
        </span>
      </div>
    </Link>
  );
}
