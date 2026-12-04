"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { DesignedBanner } from "@/components/promo/DesignedBanner";
import type { BannerDesign, BannerProduct } from "@/lib/promo/banner-design";
import type { StickerParams } from "@/lib/stickers/model";

export const btn = "inline-flex items-center justify-center gap-1.5 rounded-full border border-eu-line bg-white px-3.5 min-h-10 font-bold text-[length:var(--fs-13)] text-eu-ink-2 hover:border-eu-navy hover:text-eu-navy cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eu-blue";
export const btnPrimary = "inline-flex items-center justify-center gap-1.5 rounded-full bg-eu-navy px-4 min-h-10 font-bold text-[length:var(--fs-13)] text-white hover:bg-eu-blue cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eu-blue";

/**
 * Το περιεχόμενο στημένο σε πλάτος πραγματικής συσκευής (`width` px) και μικρυμένο ώστε να χωρά στον χώρο του. Έτσι το banner
 * δείχνει τη διάταξη υπολογιστή / tablet / κινητού όπως στο site (οι κανόνες του μετρούν το πλάτος του, όχι της οθόνης),
 * όσο στενός κι αν είναι ο πίνακας. Δεν μεγεθύνει ποτέ. Τιμές που αλλάζουν συνέχεια → element.style (όχι style attribute).
 */
export function Scaled({ width, children, className = "" }: { width: number; children: ReactNode; className?: string }) {
  const outer = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const o = outer.current, i = inner.current;
    if (!o || !i) return;
    const fit = () => { const k = Math.min(1, o.clientWidth / width); i.style.width = `${width}px`; i.style.transform = `scale(${k})`; o.style.height = `${Math.ceil(i.offsetHeight * k)}px`; };
    const ro = new ResizeObserver(fit);
    ro.observe(o); ro.observe(i); fit();
    return () => ro.disconnect();
  }, [width]);
  return <div ref={outer} className={`relative overflow-hidden ${className}`}><div ref={inner} className="relative mx-auto origin-top-left">{children}</div></div>;
}

/** Μικρογραφία με το ΠΡΑΓΜΑΤΙΚΟ banner (ίδιο component με το site) σε διάταξη υπολογιστή· δεν πατιέται. */
export function BannerThumb({ d, products, sticker, width = 1100, className = "" }: { d: BannerDesign; products: BannerProduct[]; sticker: StickerParams | null; width?: number; className?: string }) {
  const empty = d.layout === "posts" && !products.length;
  return (
    <div inert aria-hidden className={`rounded-xl bg-eu-line-2 p-1.5 ${className}`}>
      {empty ? <div className="grid place-items-center min-h-16 text-eu-muted text-[length:var(--fs-12)]">Χωρίς προϊόντα τώρα</div>
        : <Scaled width={width} className="rounded-lg"><DesignedBanner d={d} products={products} shape="wide" href="#" sticker={d.stickerKey ? sticker : null} /></Scaled>}
    </div>
  );
}

/** Παράθυρο πάνω από τη σελίδα (native dialog): Esc και πάτημα έξω το κλείνουν, η εστίαση μένει μέσα. */
export function Modal({ open, onClose, title, lead, children, footer, wide }: { open: boolean; onClose: () => void; title: string; lead?: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }} aria-labelledby="bd-modal-title"
      className={`m-auto ${wide ? "w-[min(64rem,calc(100vw-3rem))]" : "w-[min(40rem,calc(100vw-3rem))]"} max-h-[calc(100dvh-3rem)] rounded-2xl p-0 bg-white backdrop:bg-eu-ink/55 shadow-[var(--shadow-overlay)]`}>
      {open && (
        <div className="grid grid-rows-[auto_minmax(0,1fr)_auto] max-h-[calc(100dvh-3rem)]">
          <header className="flex items-start gap-3 border-b border-eu-line px-5 py-4">
            <div className="min-w-0 grid gap-0.5"><h3 id="bd-modal-title" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-18)] leading-snug">{title}</h3>{lead && <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] leading-snug">{lead}</p>}</div>
            <button type="button" onClick={onClose} aria-label="Κλείσιμο" className="ml-auto shrink-0 grid place-items-center size-10 rounded-full text-eu-muted hover:bg-eu-surface cursor-pointer focus-visible:outline-2 focus-visible:outline-eu-blue"><X className="size-5" aria-hidden /></button>
          </header>
          <div className="overflow-y-auto px-5 py-4 grid gap-3 content-start">{children}</div>
          {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-eu-line bg-eu-surface px-5 py-3">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
