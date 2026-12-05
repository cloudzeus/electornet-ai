"use client";

import { useRef } from "react";
import { Images, X } from "lucide-react";
import type { BlogImage } from "@/lib/blog/model";

/** Κουμπί «+Ν φωτογραφίες» της κεφαλίδας: ανοίγει όλες τις φωτογραφίες σε παράθυρο, τη μία κάτω από την άλλη. */
export function GalleryMore({ images, from }: { images: BlogImage[]; from: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full bg-white text-eu-navy font-bold text-[length:var(--fs-14)] px-4 min-h-11 shadow-md hover:bg-eu-chip">
        <Images className="size-4" aria-hidden />{images.length > from ? `+${images.length - from} φωτογραφίες` : "Όλες οι φωτογραφίες"}
      </button>
      <dialog ref={ref} aria-label="Φωτογραφίες του άρθρου" onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }} className="blog-gallery m-auto w-[min(64rem,calc(100vw-1rem))] max-h-[calc(100dvh-1rem)] rounded-2xl p-0 backdrop:bg-eu-navy/70">
        <div className="grid grid-rows-[auto_minmax(0,1fr)] max-h-[calc(100dvh-1rem)] bg-white">
          <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-eu-line">
            <b className="font-heading text-eu-ink text-[length:var(--fs-16)]">{images.length} φωτογραφίες</b>
            <button type="button" aria-label="Κλείσιμο" onClick={() => ref.current?.close()} className="size-11 grid place-items-center rounded-full hover:bg-eu-surface"><X className="size-5" aria-hidden /></button>
          </div>
          <div className="overflow-y-auto p-3 @container grid gap-3">
            {images.map((im, i) => (
              <figure key={i} className="m-0 grid gap-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element -- πλήρης φωτογραφία μέσα στο παράθυρο, χωρίς κόψιμο */}
                <img src={im.src} alt={im.alt} loading="lazy" className="block w-full h-auto rounded-xl bg-eu-surface" />
                {im.caption && <figcaption className="text-eu-muted text-[length:var(--fs-14)]">{im.caption}</figcaption>}
              </figure>
            ))}
          </div>
        </div>
      </dialog>
    </>
  );
}
