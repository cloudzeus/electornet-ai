"use client";

import Link from "next/link";
import Image from "@/components/ui/Image";
import { ArrowRight, BookOpen } from "lucide-react";
import { readTime } from "@/lib/cms/hero-slides-model";
import type { HeroSlide } from "@/lib/data/types";

/**
 * Το εικαστικό ενός slide «άρθρο του blog»: η κάρτα του άρθρου σαν ανοιγμένο έντυπο — δύο σελίδες ξεδιπλώνουν πίσω
 * της. Παίρνει τη θέση του προϊόντος στο hero, μέσα στο ίδιο `[data-product]` πλαίσιο, ώστε να κληρονομεί και την
 * είσοδο του slide. Οι σελίδες έχουν σταθερή θέση σε CSS (καμία κίνηση χωρίς αιτία): κινούνται μόνο με τον δείκτη, και
 * το `prefers-reduced-motion` τις ακινητοποιεί. Το ύψος το ορίζει το πλαίσιο — η κάρτα δεν βγαίνει ποτέ από τη ζώνη.
 */
export function HeroArticleCard({ article, alt }: { article: NonNullable<HeroSlide["article"]>; alt?: string }) {
  const { href, cover, minutes, category, title, excerpt } = article;
  return (
    <div data-product-inner className="group/art relative h-full w-full max-w-[26rem] mx-auto [perspective:1400px]">
      {/* οι δύο σελίδες πίσω από την κάρτα */}
      <span aria-hidden className="hidden @lg:block absolute inset-0 rounded-xl bg-[#e9eef7] shadow-[0_24px_60px_rgba(0,0,0,.42)] origin-[12%_50%] translate-x-[18px] rotate-[4.8deg] transition-transform duration-300 ease-out group-hover/art:translate-x-[26px] group-hover/art:rotate-[6.6deg] motion-reduce:transition-none" />
      <span aria-hidden className="hidden @lg:block absolute inset-0 rounded-xl bg-[#f4f7fc] shadow-[0_24px_60px_rgba(0,0,0,.42)] origin-[12%_50%] translate-x-[9px] rotate-[2.4deg] transition-transform duration-300 ease-out group-hover/art:translate-x-[14px] group-hover/art:rotate-[3.4deg] motion-reduce:transition-none" />
      <Link
        href={href}
        className="absolute inset-0 grid grid-cols-[40%_minmax(0,1fr)] @lg:grid-cols-1 @lg:grid-rows-[minmax(0,1fr)_auto] overflow-hidden rounded-xl bg-white text-eu-ink shadow-[0_30px_70px_rgba(0,0,0,.5)] origin-[12%_50%] @lg:-rotate-[1.8deg] transition-transform duration-300 ease-out @lg:group-hover/art:-rotate-[1deg] group-hover/art:-translate-y-[5px] motion-reduce:transition-none"
      >
        <div className="relative min-h-0 bg-eu-surface-2">
          {cover && <Image src={cover} alt={alt ?? ""} fill sizes="(max-width: 1024px) 70vw, 420px" className="object-cover" unoptimized={cover.startsWith("http")} />}
          {category && (
            <span className="hidden @lg:inline-flex absolute left-3 top-3 items-center gap-1.5 rounded-full bg-eu-navy px-2.5 py-1 font-extrabold text-white text-[length:var(--fs-13)]">
              <BookOpen className="size-3.5" aria-hidden />
              {category}
            </span>
          )}
        </div>
        <div className="self-center px-3.5 py-3 @lg:self-auto @lg:px-4 @lg:pt-3 @lg:pb-3.5">
          <p className="m-0 line-clamp-2 font-bold text-eu-ink text-[length:var(--fs-16)] leading-[1.3]">{title}</p>
          {excerpt && <p className="m-0 mt-1.5 hidden @lg:line-clamp-2 text-eu-muted text-[length:var(--fs-13-5)] leading-snug">{excerpt}</p>}
          <span className="mt-2.5 inline-flex items-center gap-1.5 font-bold text-eu-blue text-[length:var(--fs-13-5)]">
            {minutes ? `${readTime(minutes)} ανάγνωση` : "Διάβασέ το"}
            <ArrowRight className="size-4 transition-transform group-hover/art:translate-x-1 motion-reduce:transition-none" aria-hidden />
          </span>
        </div>
      </Link>
    </div>
  );
}
