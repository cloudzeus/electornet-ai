import Link from "next/link";
import Image from "@/components/ui/Image";
import { ArrowRight, Pencil } from "lucide-react";
import type { HeroDealMedia } from "@/lib/cms/hero-slides-model";

/**
 * Bento tile «εικόνα/βίντεο ημέρας»: παίρνει τη θέση της «Προσφοράς ημέρας» όταν ο διαχειριστής όρισε μέσο για τη
 * σημερινή ημέρα (Hero slides → Πάνω δεξιά). Προαιρετικός τίτλος πάνω στο μέσο και προαιρετικός σύνδεσμος — χωρίς
 * σύνδεσμο το πλακίδιο δεν είναι κλικαμπλ. Βίντεο: σε βρόχο, χωρίς ήχο, με poster-βάρος μόνο metadata.
 */
export function MediaDayTile({ media, zonePreview }: { media: HeroDealMedia; zonePreview?: boolean }) {
  const inner = (
    <>
      {media.kind === "video" ? (
        <video src={media.url} muted loop playsInline autoPlay preload="metadata" aria-hidden className="absolute inset-0 size-full object-cover" />
      ) : (
        <Image src={media.url} alt={media.title ?? ""} fill sizes="480px" className="object-cover" unoptimized={media.url.startsWith("http")} />
      )}
      {media.title && <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-eu-navy/75 via-eu-navy/10 to-transparent" />}
      {(media.title || media.href) && (
        <span className="absolute left-4 right-4 bottom-3.5 grid gap-2 justify-items-start text-white">
          {media.title && <span className="font-heading font-bold text-[length:var(--fs-18)] leading-[1.25] [text-shadow:0_1px_8px_rgba(0,0,0,.35)]">{media.title}</span>}
          {media.href && <span className="inline-flex items-center gap-1.5 rounded-full bg-white text-eu-navy font-extrabold text-[length:var(--fs-13)] px-3.5 py-1.5 group-hover/mday:bg-eu-yellow">Δες περισσότερα <ArrowRight className="size-3.5 transition-transform group-hover/mday:translate-x-1 motion-reduce:transition-none" aria-hidden /></span>}
        </span>
      )}
    </>
  );
  const cls = "group/mday relative block h-full min-h-[14rem] overflow-hidden rounded-lg bg-eu-navy-2 shadow-[var(--shadow-card)]";
  return (
    <div className="relative h-full">
      {zonePreview && <a href="/admin/cms/slides?section=deal" target="_blank" rel="noopener" title="Επεξεργασία: Πάνω δεξιά ζώνη" className="absolute z-20 top-2 left-2 inline-flex items-center gap-1 rounded-full bg-eu-blue text-white font-bold text-[11px] px-2 py-1 shadow-[var(--shadow-card)] hover:bg-eu-blue-dark"><Pencil className="size-3" aria-hidden />πάνω δεξιά ζώνη</a>}
      {media.href ? <Link href={media.href} className={cls}>{inner}</Link> : <div className={cls}>{inner}</div>}
    </div>
  );
}
