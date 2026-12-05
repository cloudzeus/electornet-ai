"use client";

import { useState } from "react";
import { Play } from "lucide-react";
import { youtubeId, type BlogVideo } from "@/lib/blog/model";

/**
 * Video άρθρου. Αρχείο της βιβλιοθήκης: <video> με χειριστήρια, φορτώνει μόνο όταν πατηθεί. YouTube: το iframe
 * (youtube-nocookie.com) μπαίνει στη σελίδα μόνο μετά το πάτημα — πριν από αυτό δεν γίνεται καμία κλήση στη Google.
 */
export function BlogVideoPlayer({ video, title }: { video: BlogVideo; title: string }) {
  const [on, setOn] = useState(false);
  if (video.source === "library")
    return <video controls playsInline preload="none" poster={video.poster} aria-label={title} className="block w-full aspect-video rounded-2xl bg-eu-navy"><source src={video.src} /></video>;
  const id = youtubeId(video.src);
  if (!id) return null;
  return (
    <div className="relative aspect-video rounded-2xl overflow-hidden bg-eu-navy">
      {on ? (
        <iframe src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen className="absolute inset-0 size-full border-0" />
      ) : (
        <button type="button" onClick={() => setOn(true)} aria-label={`Αναπαραγωγή video: ${title}`} className="group absolute inset-0 grid place-items-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- εικόνα προεπισκόπησης που διάλεξε ο διαχειριστής */}
          {video.poster && <img src={video.poster} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />}
          <span aria-hidden className="absolute inset-0 bg-eu-navy/25 group-hover:bg-eu-navy/10 transition-colors" />
          <span aria-hidden className="relative size-16 @xl:size-20 rounded-full bg-white text-eu-navy grid place-items-center shadow-lg transition-transform group-hover:scale-105 group-active:scale-95"><Play className="size-7 @xl:size-8 translate-x-0.5 fill-current" /></span>
          <span className="absolute left-3 bottom-3 rounded-full bg-eu-navy/80 text-white text-[length:var(--fs-13)] px-3 py-1">Παίζει από το YouTube</span>
        </button>
      )}
    </div>
  );
}
