import Link from "next/link";
import { List, PenLine, Plus } from "lucide-react";
import { DesignedBanner } from "@/components/promo/DesignedBanner";
import type { BannerDesign, BannerProduct } from "@/lib/promo/banner-design";
import { SLOTS } from "@/lib/promo/landing-blocks";
import type { BoardRow, BoardState } from "@/lib/promo/zone-board";
import type { StickerParams } from "@/lib/stickers/model";
import { Scaled } from "../design/ui";

/** Οι σελίδες του site και τι έχει η καθεμία από πάνω προς τα κάτω: σταθερά μέρη (κείμενο) και ζώνες banner (`slot`). */
export const ZONE_PAGES: { key: string; label: string; parts: (string | { slot: string })[]; /** editor που προσθέτει νέα θέση banner στη σελίδα· χωρίς τιμή = το site δεν το υποστηρίζει */ addHref?: string }[] = [
  { key: "home", label: "Αρχική", parts: ["Κεφαλίδα και μενού", "Hero", "Κατηγορίες και προϊόντα", { slot: "home-strip" }, "Υποσέλιδο"], addHref: "/admin/cms/home" },
  { key: "offers", label: "Προσφορές", parts: ["Κεφαλίδα και μενού", { slot: "offers-top" }, "Προϊόντα σε προσφορά", "Υποσέλιδο"] },
  { key: "listing", label: "Κατηγορία", parts: ["Κεφαλίδα και μενού", "Τίτλος και φίλτρα", { slot: "listing-top" }, "Λίστα προϊόντων", "Υποσέλιδο"] },
  { key: "pdp", label: "Προϊόν", parts: ["Κεφαλίδα και μενού", "Φωτογραφία και αγορά", { slot: "pdp-below-buybox" }, "Χαρακτηριστικά", "Υποσέλιδο"] },
  { key: "cart", label: "Καλάθι", parts: ["Κεφαλίδα και μενού", { slot: "cart-top" }, "Προϊόντα καλαθιού", "Υποσέλιδο"] },
  { key: "info", label: "Πληροφοριακές", parts: ["Κεφαλίδα και μενού", { slot: "info-top" }, "Κείμενο σελίδας", { slot: "info-aside" }, "Υποσέλιδο"], addHref: "/admin/cms/pages" },
];
export const pageOfSlot = (slot: string) => ZONE_PAGES.find((p) => p.parts.some((x) => typeof x !== "string" && x.slot === slot)) ?? ZONE_PAGES[0];
const slotsOf = (p: (typeof ZONE_PAGES)[number]) => p.parts.flatMap((x) => (typeof x === "string" ? [] : [x.slot]));
/** σύντομο όνομα ζώνης: το κομμάτι μετά τη σελίδα στο label του SLOTS */
export const zoneName = (slot: string) => { const l = SLOTS.find((s) => s.key === slot)?.label ?? slot; const t = l.split(" · ").slice(1).join(" · "); return t ? t[0].toUpperCase() + t.slice(1) : l; };

export type ZoneCurrent = { design: BannerDesign; products: BannerProduct[]; sticker: StickerParams | null } | { image: string } | null;
const SHOWN: BoardState[] = ["now", "rotating"];
const DOT: Record<BoardState, string> = { now: "bg-eu-green", rotating: "bg-eu-green", scheduled: "bg-eu-blue", waiting: "bg-eu-muted", "offer-off": "bg-eu-amber", paused: "bg-eu-amber", draft: "bg-eu-muted", ended: "bg-eu-line" };
const small = "inline-flex items-center gap-1.5 h-7 rounded border border-eu-line bg-white px-2.5 font-medium text-eu-ink text-[length:var(--fs-12)] whitespace-nowrap hover:bg-eu-surface focus-visible:outline-2 focus-visible:outline-eu-blue";
const primary = "inline-flex items-center gap-1.5 h-7 rounded bg-eu-navy px-2.5 font-medium text-white text-[length:var(--fs-12)] whitespace-nowrap hover:bg-eu-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eu-blue";

/** Οθόνη «Ζώνες»: σελίδα → ζώνη → τι φαίνεται τώρα και ό,τι άλλο περιμένει. Μόνο σύνδεσμοι (καμία κατάσταση στον browser). */
export function ZoneBoard({ slot, boards, current }: { slot: string; /** οι γραμμές κάθε ζώνης της επιλεγμένης σελίδας */ boards: Record<string, BoardRow[]>; current: ZoneCurrent }) {
  const page = pageOfSlot(slot), meta = SLOTS.find((s) => s.key === slot)!, rows = boards[slot] ?? [];
  const base = "/admin/prosfores/theseis";
  const shown = rows.filter((r) => SHOWN.includes(r.state));
  // όσα έληξαν δεν μπαίνουν στον πίνακα: δεν θα ξαναφανούν και μπερδεύουν· μένουν στη λίστα
  const open = rows.filter((r) => r.state !== "ended"), ended = rows.length - open.length;
  return (
    <div className="grid gap-2.5 min-w-0 text-[length:var(--fs-12)] text-eu-ink">
      <nav data-help="zones.pages" aria-label="Σελίδα του site" className="flex flex-wrap items-end gap-x-4 border-b border-eu-line">
        {ZONE_PAGES.map((p) => (
          <Link key={p.key} href={`${base}?slot=${slotsOf(p)[0]}`} aria-current={p.key === page.key ? "page" : undefined}
            className={`-mb-px border-b-2 py-1.5 font-medium ${p.key === page.key ? "border-eu-navy text-eu-ink font-semibold" : "border-transparent text-eu-ink-3 hover:text-eu-ink"}`}>{p.label}</Link>
        ))}
        <Link href={`${base}/lista`} className="ml-auto inline-flex items-center gap-1.5 py-1.5 font-medium text-eu-blue hover:underline"><List className="size-3.5" aria-hidden />Όλα τα banners σε λίστα</Link>
      </nav>
      <div className="grid gap-2.5 items-start grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
        <div data-help="zones.map" aria-label={`Η σελίδα «${page.label}» από πάνω προς τα κάτω`} className="grid gap-1 rounded border border-eu-line bg-white p-1.5">
          {page.parts.map((part) => {
            if (typeof part === "string") return <div key={part} className="rounded-sm bg-eu-surface px-1.5 py-0.5 text-eu-ink-3 text-[length:var(--fs-11)]">{part}</div>;
            const live = (boards[part.slot] ?? []).filter((r) => SHOWN.includes(r.state)), on = part.slot === slot;
            return (
              <Link key={part.slot} href={`${base}?slot=${part.slot}`} aria-current={on ? "true" : undefined}
                className={`grid gap-0.5 rounded-sm border px-1.5 py-1.5 ${live.length ? "border-eu-line bg-white" : "border-dashed border-eu-muted bg-white"} ${on ? "outline-2 -outline-offset-1 outline-eu-blue" : "hover:bg-eu-surface"}`}>
                <span className="font-semibold">{zoneName(part.slot)}</span>
                <span className="inline-flex items-center gap-1.5 text-eu-ink-3 text-[length:var(--fs-11)] min-w-0"><span aria-hidden className={`size-1.5 shrink-0 rounded-full ${live.length ? "bg-eu-green" : "bg-eu-muted"}`} /><span className="truncate">{live.length ? live.map((r) => r.ad.title).join(" · ") : "Άδεια"}</span></span>
              </Link>
            );
          })}
          {page.addHref && <Link href={page.addHref} className="justify-self-start inline-flex items-center gap-1.5 px-0.5 py-1 font-medium text-eu-blue hover:underline"><Plus className="size-3.5" aria-hidden />Νέα θέση banner στη σελίδα</Link>}
        </div>
        <section aria-labelledby="zone-title" className="grid gap-2 rounded border border-eu-line bg-white p-3 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><h2 id="zone-title" className="m-0 font-semibold text-eu-ink text-[length:var(--fs-15)]">{zoneName(slot)}</h2><p className="m-0 text-eu-ink-3 tabular-nums">{meta.size.replace(/×/g, " × ")} px</p></div>
            <Link data-help="zones.add" href={`${base}?slot=${slot}&add=1`} scroll={false} className={primary}><Plus className="size-3.5" aria-hidden />Βάλε banner</Link>
          </div>
          <div data-help="zones.now">
            {current === null ? <p className="m-0 rounded-sm border border-dashed border-eu-muted bg-eu-surface px-3 py-4 text-center text-eu-ink-2">Η ζώνη είναι άδεια. Δεν φαίνεται τίποτα στο site σε αυτό το σημείο.</p>
              : "image" in current ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={current.image} alt={`Το banner που φαίνεται τώρα: ${shown[0]?.ad.title ?? ""}`} className="block w-full h-auto rounded-sm" />
              : <div inert aria-label={`Το banner που φαίνεται τώρα: ${shown[0]?.ad.title ?? ""}`}><Scaled width={meta.w} className="rounded-sm"><DesignedBanner d={current.design} products={current.products} shape={meta.square ? "square" : "wide"} href="#" sticker={current.design.stickerKey ? current.sticker : null} /></Scaled></div>}
          </div>
          {open.length > 0 && (
            <table data-help="zones.table" className="w-full border-collapse">
              <thead><tr className="text-left text-eu-ink-3 text-[length:var(--fs-11)] [&>th]:font-medium [&>th]:py-1 [&>th]:pr-2 [&>th]:border-b [&>th]:border-eu-line"><th scope="col">Banner</th><th scope="col">Είδος</th><th scope="col">Πότε φαίνεται</th><th scope="col">Κατάσταση</th><th scope="col"><span className="sr-only">Ενέργεια</span></th></tr></thead>
              <tbody>
                {open.map((r) => (
                  <tr key={r.ad.id} className="[&>td]:py-1.5 [&>td]:pr-2 [&>td]:border-b [&>td]:border-eu-line-2 [&>td]:align-middle">
                    <td className="font-semibold">{r.ad.title}</td><td>{r.kind}</td><td className="tabular-nums">{r.when}</td>
                    <td><span className="inline-flex items-center gap-1.5"><span aria-hidden className={`size-1.5 rounded-full ${DOT[r.state]}`} />{r.stateLabel}</span></td>
                    {/* μέχρι να μπει ο editor σε παράθυρο (Μέρος Β), ανοίγει ο υπάρχων editor */}
                    <td className="!pr-0 text-right"><Link href={`${base}?slot=${slot}&edit=${r.ad.id}`} scroll={false} className={small}><PenLine className="size-3.5" aria-hidden />{r.ad.designed ? "Επεξεργασία" : "Αλλαγή"}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {ended > 0 && <p data-help="zones.ended" className="m-0 text-eu-ink-3">{ended === 1 ? "1 banner που έληξε δεν φαίνεται εδώ." : `${ended} banners που έληξαν δεν φαίνονται εδώ.`} <Link href={`${base}/lista`} className="font-medium text-eu-blue hover:underline">Δες τα στη λίστα</Link></p>}
        </section>
      </div>
    </div>
  );
}
