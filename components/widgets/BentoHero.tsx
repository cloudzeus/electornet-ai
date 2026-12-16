import { sx } from "@/components/ui/sx";
import Image from "@/components/ui/Image";
import type { HeroSlide, Store } from "@/lib/data/types";
import { CinematicHero, HeroTileCanvas } from "./CinematicHero";
import { DealOfDayTile } from "./DealOfDayTile";
import { GuideTile } from "./GuideTile";
import { MediaDayTile } from "./MediaDayTile";
import type { HeroDayContent } from "@/lib/cms/hero-slides";
import type { ArticleInfo, HeroTileDesign } from "@/lib/cms/hero-slides-model";
import { StoreTile } from "./StoreTile";
import { ServicesTile } from "./ServicesTile";
import { ZoneBadge } from "@/components/site/ZoneBadge";
import { copyOf } from "@/lib/cms/copy";
import { zonePreviewActive } from "@/lib/promo/zone-preview";
import { Pencil } from "lucide-react";

/** Μόνο στη live προεπισκόπηση ζωνών της διαχείρισης: ετικέτα πάνω σε μία από τις 3 ζώνες του hero. */
function HeroZonePreviewBadge({ label, href }: { label: string; href: string }) {
  return <a href={href} target="_blank" rel="noopener" title={`Επεξεργασία: ${label}`} className="absolute z-20 top-2 left-2 inline-flex items-center gap-1 rounded-full bg-eu-blue text-white font-bold text-[11px] px-2 py-1 shadow-[var(--shadow-overlay)] hover:bg-eu-blue-dark"><Pencil className="size-3" aria-hidden />{label}</a>;
}

const c = copyOf("bento");

interface Props {
  slides: HeroSlide[];
  /** το περιεχόμενο της ημέρας στο πάνω δεξιά πλακίδιο (προσφορά/άρθρο/μέσο) · null: τίποτα για σήμερα */
  day: HeroDayContent | null;
  /** «Ο οδηγός της εβδομάδας»: μπαίνει στη θέση της προσφοράς ημέρας όταν δεν υπάρχει περιεχόμενο ημέρας */
  guide?: ArticleInfo | null;
  store: Store;
  geoCity?: string;
  geoSource?: "ip" | "fallback" | "gps" | "manual";
  services: { title: string; blurb?: string }[];
  /** κάτω δεξιά: σχεδιασμένο πλακίδιο στη θέση της λίστας υπηρεσιών */
  servicesDesign?: HeroTileDesign | null;
  intervalMs?: number;
  zoneNo?: number;
}

/**
 * Zone 4 — bento grid instead of a hero. Four messages in one screen:
 * the cinematic campaign (2/3 width), the deal of the day as a stage with
 * countdown, the nearest store as a radar (IP → GPS), rotating services. Inspiration, transaction and the
 * physical network together — what a marketplace cannot copy.
 *
 * Adaptive: 2fr/1fr grid on the canvas; on tablets the side tiles go
 * side by side under the campaign; on phones a single column in the
 * order campaign → deal → store → services.
 */
export async function BentoHero({ slides, day, guide, store, geoCity, geoSource = "fallback", services, servicesDesign, intervalMs, zoneNo, theme, hideServices, bg, accent, emblem, titleColor, textColor }: Props & { /** χρώμα τίτλου και κειμένου των slides (ρυθμίσεις της αρχικής) */ titleColor?: string; textColor?: string; /** «night» = προβολέας πίσω από το hero */ theme?: string; hideServices?: boolean; /** χρώματα καμπάνιας αντί για μπλε / κίτρινο (ρυθμίσεις της αρχικής) */ bg?: string; accent?: string; /** σήμα καμπάνιας στα slides χωρίς προϊόν */ emblem?: string }) {
  const zonePreview = await zonePreviewActive();
  // αλλάζουν μόνο οι μεταβλητές χρώματος μέσα στο hero: slides και πλακίδια ακολουθούν χωρίς δικό τους κώδικα
  const hex = (v?: string) => (v && /^#[0-9a-f]{6}$/i.test(v) ? v : null);
  const B = hex(bg), A = hex(accent);
  const vars = sx({ ...(B ? { "--eu-navy": B, "--eu-navy-2": `color-mix(in srgb, ${B} 88%, white)`, "--eu-navy-line": `color-mix(in srgb, ${B} 70%, white)` } : {}), ...(A ? { "--eu-yellow": A, "--eu-yellow-dark": `color-mix(in srgb, ${A} 86%, black)` } : {}), ...(hex(titleColor) ? { "--hero-title": hex(titleColor)! } : {}), ...(hex(textColor) ? { "--hero-body": hex(textColor)! } : {}) });
  return (
    <section className={`relative isolate overflow-hidden bg-eu-navy eu-container ${vars.className}`} aria-label={c.proteinomena}>
      {vars.node}
      {theme === "night" && <div aria-hidden className="eu-spot -z-10" />}
      <ZoneBadge no={zoneNo} />
      {/* Το hero έχει αναλογία (5/3), όχι σταθερό ύψος: η σειρά παίρνει το ύψος του και η ΔΕΥΤΕΡΗ γραμμή της δεξιάς στήλης
            (φόρμα καταστημάτων — λίγα γραφικά, αντέχει να αυξομειώνεται) απορροφά τη διαφορά, ώστε το πάνω δεξιά εικαστικό
            να κρατά ακέραιη την αναλογία του. Πάνω από 1600 px το πλάτος κόβεται, αλλιώς το hero καταπίνει την οθόνη. */}
      <div className={`eu-full @5xl:max-w-[1600px] @5xl:aspect-[2.45] @5xl:min-h-[548px] p-3 @lg:p-3.5 grid grid-cols-1 @md:grid-cols-2 @5xl:grid-cols-[2fr_1fr] @5xl:grid-rows-[auto_minmax(0,1fr)] gap-3 @lg:gap-3.5`}>
        <div className="relative @md:col-span-2 @5xl:col-span-1 @5xl:row-span-2">
          {zonePreview && <HeroZonePreviewBadge label="κεντρική ζώνη" href="/admin/cms/slides" />}
          <CinematicHero slides={slides} intervalMs={intervalMs} emblem={emblem} />
        </div>

        {day || guide ? (
          <>
            {day?.kind === "deal" ? <DealOfDayTile product={day.product} endsAt={day.endsAt} zonePreview={zonePreview} />
              : day?.kind === "article" ? <GuideTile article={day.article} />
              : day?.kind === "media" ? <MediaDayTile media={day.media} zonePreview={zonePreview} />
              : day?.kind === "design" ? <div className="relative h-full">{zonePreview && <HeroZonePreviewBadge label="πάνω δεξιά ζώνη" href="/admin/cms/slides?section=deal" />}<HeroTileCanvas design={day.design} /></div>
              : <GuideTile article={guide!} />}
            <div className={`relative min-h-0 grid ${hideServices ? "" : "grid-rows-2"} gap-3 @lg:gap-3.5`}>
              {zonePreview && <HeroZonePreviewBadge label="κάτω δεξιά ζώνη" href="/admin/cms/slides?section=services" />}
              <StoreTile initial={{ id: store.id, slug: store.slug, name: store.name, city: store.city, distanceKm: store.distanceKm, openUntil: store.openUntil, lat: store.lat, lng: store.lng }} geoCity={geoCity} geoSource={geoSource} />
              {!hideServices && (servicesDesign ? <HeroTileCanvas design={servicesDesign} wide /> : <ServicesTile services={services} />)}
            </div>
          </>
        ) : (
          // Χωρίς προσφορά ημέρας: κατάστημα και υπηρεσίες γίνονται οι δύο σειρές δίπλα στο hero — παίρνουν το ύψος του
          // αντί να το φουσκώνουν (το εσωτερικό grid-rows-2 εξίσωνε τις σειρές και μεγάλωνε όλο το hero).
          <>
            <StoreTile initial={{ id: store.id, slug: store.slug, name: store.name, city: store.city, distanceKm: store.distanceKm, openUntil: store.openUntil, lat: store.lat, lng: store.lng }} geoCity={geoCity} geoSource={geoSource} />
            {/* desktop: όλη η λίστα δίπλα στο hero · tablet/κινητό: το μικρό πλακίδιο με εναλλαγή */}
            {!hideServices && servicesDesign && <HeroTileCanvas design={servicesDesign} wide />}
            {!hideServices && !servicesDesign && <>
              <ServicesTile services={services} className="@5xl:hidden" />
              <ServicesTile services={services} list className="hidden @5xl:grid" />
            </>}
          </>
        )}
      </div>
      <span className="sr-only">
        <Image src="/design/star.svg" alt="" width={1} height={1} />
      </span>
    </section>
  );
}
