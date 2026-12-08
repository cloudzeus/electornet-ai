"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AlertTriangle, Loader2, PenLine, X } from "lucide-react";
import { DesignedBanner } from "@/components/promo/DesignedBanner";
import type { BannerDesign, BannerProduct } from "@/lib/promo/banner-design";
import { applyProps, type BannerProps } from "@/lib/promo/banner-props";
import { SLOTS } from "@/lib/promo/landing-blocks";
import type { StickerParams } from "@/lib/stickers/model";
import { placeBannerAction } from "@/app/admin/(shell)/prosfores/theseis/zone-actions";
import { Scaled } from "../design/ui";
import { ImageUrlField } from "../ImageUrlField";
import { zoneName } from "./ZoneBoard";

export interface PickDesign { key: string; name: string; design: BannerDesign; /** χωρά στο σχήμα αυτής της ζώνης */ fits: boolean }
export interface PickCampaign { id: string; title: string; /** «8–31 Δεκ» */ range: string; /** «31 Δεκ» */ lastDay: string; /** τρέχει ή έχει προγραμματιστεί: το banner της μπαίνει αμέσως ενεργό */ published: boolean; /** έχει ήδη ξεκινήσει */ started: boolean; promos: { id: string; label: string }[]; look: BannerProps }
/** τι έχει ήδη η ζώνη, για το «Στη ζώνη τώρα» */
export interface PickZone { campaignLive: string[]; permanentLive: string[]; hasPermanent: boolean; designKeys: string[] }

const tab = (on: boolean) => `-mb-px border-b-2 font-medium ${on ? "border-eu-blue text-eu-ink font-semibold" : "border-transparent text-eu-ink-3 hover:text-eu-ink"}`;
const input = "h-7 w-full min-w-0 rounded border border-transparent bg-eu-surface px-2 text-eu-ink text-[length:var(--fs-12)] hover:border-eu-line focus:border-eu-blue focus:bg-white outline-none";
const small = "inline-flex items-center gap-1.5 h-7 rounded border border-eu-line bg-white px-2.5 font-medium text-eu-ink text-[length:var(--fs-12)] whitespace-nowrap hover:bg-eu-surface disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-eu-blue";
const primary = "inline-flex items-center gap-1.5 h-7 rounded bg-eu-navy px-2.5 font-medium text-white text-[length:var(--fs-12)] whitespace-nowrap hover:bg-eu-blue disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eu-blue";
const h3 = "m-0 font-semibold text-eu-ink-3 text-[length:var(--fs-11)]";
const sec = "grid gap-1.5 border-b border-eu-line-2 px-2 pt-1.5 pb-2";
const tags = (d: BannerDesign) => [d.layout === "posts" ? (d.slider ? "Slider προϊόντων" : "Τετράγωνα προϊόντων") : "Λωρίδα", d.title && "Τίτλος", d.cta && "Κουμπί", d.stickerKey && "Sticker", d.canvas?.length ? `${d.canvas.length} ελεύθερα στοιχεία` : ""].filter(Boolean).join(" · ");
const showsProducts = (d: BannerDesign) => !d.noProducts;

/** Το παράθυρο «Βάλε banner»: σχέδιο ή εικόνα αριστερά, καμπάνια / είδη / τι γίνεται με το σημερινό δεξιά. Το site αλλάζει μόνο στο «Τοποθέτηση». */
export function BannerPicker({ slot, designs, campaigns, sample, stickers, zone, closeHref, campaignId = null }: { slot: string; designs: PickDesign[]; campaigns: PickCampaign[]; sample: BannerProduct[]; stickers: Record<string, StickerParams | null>; zone: PickZone; closeHref: string; campaignId?: string | null }) {
  const router = useRouter();
  const meta = SLOTS.find((s) => s.key === slot)!;
  const ref = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<"design" | "image">("design");
  const [q, setQ] = useState("");
  const [onlyFit, setOnlyFit] = useState(true);
  const [key, setKey] = useState<string | null>(null);
  const [camp, setCamp] = useState(campaigns.some((c) => c.id === campaignId) ? campaignId! : campaigns[0]?.id ?? "");
  /** null = δεν διάλεξε ακόμη (παίρνει την πρώτη)· "" = «Καμία» */
  const [promo, setPromo] = useState<string | null>(null);
  const [mode, setMode] = useState<"replace" | "rotate">("replace");
  // πόσα τετράγωνα ανά σειρά σε κάθε συσκευή, για αυτή τη ζώνη· null = όπως το σχέδιο
  const [per, setPer] = useState<{ desktop: number; tablet: number | null; mobile: 1 | 2; rows: number } | null>(null);
  const [image, setImage] = useState("");
  const [imageMobile, setImageMobile] = useState("");
  const [alt, setAlt] = useState("");
  const [href, setHref] = useState("");
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const close = () => router.replace(closeHref, { scroll: false });
  useEffect(() => {
    const d = ref.current; if (d && !d.open) d.showModal();
    // όσο είναι ανοιχτό κυλά μόνο η λίστα σχεδίων, όχι και η σελίδα από πίσω
    const root = document.documentElement, was = root.style.overflow; root.style.overflow = "hidden";
    return () => { root.style.overflow = was; };
  }, []);

  const c = campaigns.find((x) => x.id === camp) ?? null;
  const look = c?.look ?? {};
  const list = useMemo(() => designs.filter((d) => (!onlyFit || d.fits) && d.name.toLowerCase().includes(q.trim().toLowerCase())), [designs, onlyFit, q]);
  const picked = designs.find((d) => d.key === key && d.fits) ?? null;
  const promos = c?.promos ?? [];
  const promoId = promo !== null && (promos.some((p) => p.id === promo) || (promo === "" && kind === "image")) ? promo : promos[0]?.id ?? "";
  const live = c ? zone.campaignLive : zone.permanentLive;
  const grid = kind === "design" && !!picked && picked.design.layout === "posts" && !picked.design.slider;
  const perNow = per ?? { desktop: picked?.design.products.perRow ?? 4, tablet: picked?.design.products.perRowTablet ?? null, mobile: picked?.design.products.perRowMobile ?? 2, rows: Math.max(1, Math.min(3, Math.ceil((picked?.design.products.max ?? 4) / (picked?.design.products.perRow ?? 4)))) };
  const ready = kind === "design" ? !!picked : !!image && (!!alt.trim() || !!c);
  const [zw, zh] = meta.size.match(/(\d+)×(\d+)/)!.slice(1).map(Number);
  const cropped = size && Math.abs(size.w / size.h - zw / zh) / (zw / zh) > 0.03;

  const thumb = (d: BannerDesign) => (
    <Scaled width={meta.w}><DesignedBanner d={applyProps(d, look)} products={showsProducts(d) && promoId ? sample : []} shape={meta.square ? "square" : "wide"} href="#" sticker={d.stickerKey ? stickers[d.stickerKey] ?? null : null} /></Scaled>
  );
  const place = (edit: boolean) => start(async () => {
    setError(null);
    const r = await placeBannerAction({ slot, kind, designKey: picked?.key, perRow: grid ? perNow : undefined, image, imageMobile: imageMobile || null, alt, href: href || null, campaignId: c?.id ?? null, promotionId: kind === "design" && picked && !showsProducts(picked.design) ? null : promoId || null, mode });
    if (!r.ok) return setError(r.error);
    router.replace(edit ? `${closeHref}&edit=${r.id}` : closeHref, { scroll: false });
    router.refresh();
  });

  return (
    <dialog ref={ref} onClose={close} onClick={(e) => { if (e.target === ref.current) close(); }} aria-labelledby="pick-title"
      className="m-auto w-[min(60rem,calc(100vw-1.5rem))] h-[min(38rem,calc(100dvh-1.5rem))] max-w-none max-h-none rounded-md p-0 bg-white text-eu-ink text-[length:var(--fs-12)] backdrop:bg-eu-ink/60 shadow-[var(--shadow-overlay)] overflow-hidden">
      <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto]">
        <header className="flex items-center gap-2 h-9 px-2 border-b border-eu-line">
          <h2 id="pick-title" className="m-0 font-semibold text-[length:var(--fs-13)]">Βάλε banner</h2>
          <span className="text-eu-ink-3 tabular-nums truncate">{zoneName(slot)} · {meta.size.replace(/×/g, " × ")}</span>
          <button type="button" onClick={close} aria-label="Κλείσιμο" title="Κλείσιμο (Esc)" className="ml-auto grid place-items-center size-7 rounded text-eu-ink-2 hover:bg-eu-surface focus-visible:outline-2 focus-visible:outline-eu-blue"><X className="size-3.5" aria-hidden /></button>
        </header>

        <div className="grid grid-cols-[minmax(0,1fr)_17rem] min-h-0">
          <div className="grid grid-rows-[auto_auto_minmax(0,1fr)] min-h-0 min-w-0">
            <div role="group" aria-label="Είδος banner" className="flex gap-3.5 h-8 px-2 border-b border-eu-line">
              <button type="button" data-help="picker.designs" aria-pressed={kind === "design"} onClick={() => setKind("design")} className={tab(kind === "design")}>Έτοιμα σχέδια</button>
              <button type="button" data-help="picker.image" aria-pressed={kind === "image"} onClick={() => setKind("image")} className={tab(kind === "image")}>Φωτογραφία ή video</button>
            </div>
            {kind === "design" ? (
              <>
                <div className="flex items-center gap-2.5 px-2 py-1.5 border-b border-eu-line-2">
                  <input autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Αναζήτηση σχεδίου" aria-label="Αναζήτηση σχεδίου" className={`${input} max-w-48`} />
                  <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" className="accent-eu-blue" checked={onlyFit} onChange={(e) => setOnlyFit(e.target.checked)} />Μόνο όσα χωράνε στη ζώνη</label>
                  <span className="ml-auto text-eu-ink-3 text-[length:var(--fs-11)] tabular-nums" aria-live="polite">{list.length} από {designs.length}</span>
                </div>
                <div className="overflow-x-hidden overflow-y-auto p-2 grid grid-cols-2 auto-rows-max gap-2 content-start">
                  {list.map((d) => (
                    <div key={d.key} className={`relative grid gap-0.5 min-w-0 rounded border bg-white pb-1.5 overflow-hidden ${d.fits ? "" : "opacity-60"} ${d.key === key ? "border-eu-blue ring-1 ring-eu-blue" : "border-eu-line hover:border-eu-muted"}`}>
                      {d.fits ? <span inert className="block">{thumb(d.design)}</span> : <span className="grid place-items-center h-14 bg-eu-surface text-eu-ink-3 text-[length:var(--fs-11)]">{meta.square ? "Για οριζόντιες ζώνες" : "Για τετράγωνες ζώνες"} · δεν χωρά εδώ</span>}
                      <span className="flex justify-between gap-2 px-1.5 pt-1 font-semibold min-w-0"><span className="truncate">{d.name}</span>{zone.designKeys.includes(d.key) && <em className="not-italic font-medium text-eu-green text-[length:var(--fs-11)] whitespace-nowrap">Στη ζώνη τώρα</em>}</span>
                      <span className="px-1.5 text-eu-ink-3 text-[length:var(--fs-11)] truncate">{tags(d.design)}</span>
                      {/* το banner έχει δικά του κουμπιά (slider): το πλακίδιο δεν γίνεται <button>, το πάτημα το πιάνει αυτό από πάνω */}
                      <button type="button" disabled={!d.fits} aria-pressed={d.key === key} aria-label={`${d.name}${d.fits ? "" : " (δεν χωρά εδώ)"}`} onClick={() => { setKey(d.key); setPer(null); }} className="absolute inset-0 rounded disabled:cursor-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-eu-blue" />
                    </div>
                  ))}
                  {!list.length && <p className="col-span-2 m-0 p-4 text-center text-eu-ink-3">{designs.length ? "Κανένα σχέδιο με αυτό το όνομα. Σβήσε την αναζήτηση για να τα δεις όλα." : "Δεν υπάρχει ακόμη κανένα σχέδιο. Φτιάξε το πρώτο στο «Banner Design»."}</p>}
                </div>
              </>
            ) : (
              <>
                <p className="m-0 px-2 py-1.5 border-b border-eu-line-2 text-eu-ink-3 text-[length:var(--fs-11)]">Μία έτοιμη εικόνα ανά συσκευή. Χωρίς προϊόντα και κείμενα από το σύστημα.</p>
                <div className="overflow-x-hidden overflow-y-auto p-2 grid gap-2.5 content-start">
                  <div className="grid gap-1"><span className="font-semibold tabular-nums">Υπολογιστής · {zw} × {zh}</span><ImageUrlField hideLabel label="Εικόνα για υπολογιστή" value={image} onChange={(v) => { setImage(v); setSize(null); }} /></div>
                  <div className="grid gap-1"><span className="font-semibold">Κινητό <span className="font-normal text-eu-ink-3">(προαιρετικό· αν λείπει, μικραίνει η εικόνα του υπολογιστή)</span></span><ImageUrlField hideLabel label="Εικόνα για κινητό" value={imageMobile} onChange={setImageMobile} /></div>
                  <label className="grid gap-1 font-semibold">Τι δείχνει η εικόνα <span className="font-normal text-eu-ink-3">το διαβάζουν όσοι δεν βλέπουν την εικόνα{c ? " · κενό = το όνομα της καμπάνιας" : ""}</span>
                    <input value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={140} className={input} /></label>
                  <label className="grid gap-1 font-semibold">Οδηγεί σε <span className="font-normal text-eu-ink-3">κενό = {c ? "η σελίδα της καμπάνιας" : "/prosfores"}</span>
                    <input value={href} onChange={(e) => setHref(e.target.value)} placeholder="/prosfores/…" className={input} /></label>
                </div>
              </>
            )}
          </div>

          <aside aria-label="Ρυθμίσεις τοποθέτησης" className="border-l border-eu-line overflow-x-hidden overflow-y-auto">
            <div className={sec}>
              <h3 className={h3}>Έτσι θα φαίνεται στη ζώνη</h3>
              {kind === "design"
                ? picked ? <div inert className="rounded-sm overflow-hidden">{thumb(picked.design)}</div> : <p className="m-0 grid place-items-center h-14 rounded-sm bg-eu-surface text-eu-ink-3 text-[length:var(--fs-11)]">Διάλεξε σχέδιο από αριστερά</p>
                : image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={image} alt="" onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} className="block w-full h-auto rounded-sm" /> : <p className="m-0 grid place-items-center h-14 rounded-sm bg-eu-surface text-eu-ink-3 text-[length:var(--fs-11)]">Δεν διάλεξες εικόνα ακόμη</p>}
              {kind === "design" && picked && <><b className="font-semibold">{picked.name}</b><span className="text-eu-ink-3 text-[length:var(--fs-11)]">Δυναμικό · {tags(picked.design)}</span></>}
              {kind === "image" && image && cropped && <p className="m-0 flex items-start gap-1.5 rounded bg-eu-amber/15 px-1.5 py-1 text-eu-ink text-[length:var(--fs-11)]"><AlertTriangle className="size-3.5 shrink-0 mt-px" aria-hidden />Η εικόνα είναι {size!.w} × {size!.h}. Η ζώνη θέλει {zw} × {zh}, άρα θα φαίνεται πιο {size!.w / size!.h > zw / zh ? "χαμηλή" : "ψηλή"} από τη ζώνη.</p>}
            </div>
            <div data-help="picker.campaign" className={sec}>
              <h3 className={h3}>Καμπάνια</h3>
              <select value={camp} onChange={(e) => { setCamp(e.target.value); setPromo(null); }} aria-label="Καμπάνια" className={input}>
                {campaigns.map((x) => <option key={x.id} value={x.id}>{x.title} · {x.range}</option>)}
                <option value="">Καμία · διαρκές banner</option>
              </select>
              {c && kind === "design" && picked && !showsProducts(picked.design) && <span className="text-eu-ink-3 text-[length:var(--fs-11)]">Το σχέδιο δεν δείχνει προϊόντα.</span>}
              {c && !(kind === "design" && picked && !showsProducts(picked.design)) && (promos.length
                ? <label className="grid grid-cols-[4.25rem_minmax(0,1fr)] items-center gap-1 text-eu-ink-2">{kind === "design" ? "Προϊόντα" : "Προσφορά"}
                    <select value={promoId} onChange={(e) => setPromo(e.target.value)} className={input}>{promos.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}{kind === "image" && <option value="">Καμία</option>}</select></label>
                : <span className="text-eu-ink-3 text-[length:var(--fs-11)]">Η καμπάνια δεν έχει ακόμη ανοιχτή προσφορά{kind === "design" ? ": το banner θα φανεί χωρίς προϊόντα." : "."}</span>)}
            </div>
            <div data-help="picker.when" className={sec}>
              <h3 className={h3}>Πότε φαίνεται</h3>
              {c ? <>
                <span className="tabular-nums">{c.published ? `${c.range}, όσο τρέχει η καμπάνια` : "Όταν δημοσιευτεί η καμπάνια και το ενεργοποιήσεις"}</span>
                {!c.published && <span className="text-eu-ink-3 text-[length:var(--fs-11)]">Η καμπάνια δεν τρέχει ακόμη (πρόχειρη ή σε παύση). Το banner μπαίνει πρόχειρο: μόλις δημοσιευτεί η καμπάνια, το ενεργοποιείς από τον πίνακα της ζώνης.</span>}
                {zone.hasPermanent ? <span className="text-eu-ink-3 text-[length:var(--fs-11)]">Μετά τις {c.lastDay} φεύγει μόνο του και επιστρέφει το διαρκές banner.</span>
                  : <span className="flex items-start gap-1.5 rounded bg-eu-amber/15 px-1.5 py-1 text-[length:var(--fs-11)]"><AlertTriangle className="size-3.5 shrink-0 mt-px" aria-hidden />Μετά τις {c.lastDay} φεύγει μόνο του και η ζώνη μένει άδεια: δεν έχει διαρκές banner.</span>}
              </> : <><span>Πάντα, όταν δεν τρέχει καμπάνια στη ζώνη</span><span className="text-eu-ink-3 text-[length:var(--fs-11)]">Δεν λήγει. Υποχωρεί όσο τρέχει banner καμπάνιας.{kind === "design" && picked && showsProducts(picked.design) ? " Χωρίς καμπάνια δεν δείχνει προϊόντα: τα διαλέγεις με «Τοποθέτηση και σχεδίαση»." : ""}</span></>}
            </div>
            {grid && (
              <div data-help="picker.per-device" className={sec}>
                <h3 className={h3}>Στήλες ανά συσκευή και γραμμές</h3>
                <div className="grid grid-cols-4 gap-1.5">
                  <label className="grid gap-0.5 text-eu-ink-3 text-[length:var(--fs-11)]">Υπολογιστής<select className={input} value={perNow.desktop} onChange={(e) => setPer({ ...perNow, desktop: +e.target.value })}>{[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
                  <label className="grid gap-0.5 text-eu-ink-3 text-[length:var(--fs-11)]">Tablet<select className={input} value={perNow.tablet ?? ""} onChange={(e) => setPer({ ...perNow, tablet: e.target.value ? +e.target.value : null })}><option value="">Αυτόματα</option>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
                  <label className="grid gap-0.5 text-eu-ink-3 text-[length:var(--fs-11)]">Κινητό<select className={input} value={perNow.mobile} onChange={(e) => setPer({ ...perNow, mobile: e.target.value === "1" ? 1 : 2 })}><option value={1}>1</option><option value={2}>2</option></select></label>
                  <label className="grid gap-0.5 text-eu-ink-3 text-[length:var(--fs-11)]">Γραμμές<select className={input} value={perNow.rows} onChange={(e) => setPer({ ...perNow, rows: +e.target.value })}>{[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
                </div>
                <span className="text-eu-ink-3 text-[length:var(--fs-11)]">Σε υπολογιστή: {Math.min(12, perNow.desktop * perNow.rows)} κάρτες συνολικά. Ισχύει μόνο για αυτή τη ζώνη· το σχέδιο μένει ένα.</span>
              </div>
            )}
            <div data-help="picker.mode" className={sec}>
              <h3 className={h3}>Στη ζώνη τώρα</h3>
              {live.length && c && (!c.published || !c.started) ? <span className="text-eu-ink-3">{live.map((t) => `«${t}»`).join(", ")}. Μένει στη ζώνη μέχρι να ξεκινήσει το νέο· από τότε εναλλάσσονται, εκτός αν το βάλεις σε παύση.</span> : live.length ? <>
                <span>{live.map((t) => `«${t}»`).join(", ")}</span>
                <div role="group" aria-label="Τι γίνεται με το σημερινό banner" className="flex h-7 rounded bg-eu-surface p-px">
                  {([["replace", "Παίρνει τη θέση του"], ["rotate", "Εναλλάσσονται"]] as const).map(([k, l]) => (
                    <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={`flex-1 min-w-0 rounded-[0.1875rem] px-1 text-[length:var(--fs-11)] ${mode === k ? "bg-white text-eu-ink ring-1 ring-eu-line" : "text-eu-ink-2"}`}>{l}</button>
                  ))}
                </div>
                <span className="text-eu-ink-3 text-[length:var(--fs-11)]">{mode === "replace" ? "Το σημερινό μπαίνει σε παύση. Το ξαναενεργοποιείς όποτε θέλεις." : "Φαίνονται εναλλάξ: αλλάζει περίπου κάθε 20 δευτερόλεπτα, στο επόμενο φόρτωμα σελίδας."}</span>
              </> : <span className="text-eu-ink-3">{c ? (zone.permanentLive.length ? `Το διαρκές «${zone.permanentLive[0]}». Υποχωρεί όσο τρέχει το νέο.` : "Κανένα banner.") : "Κανένα διαρκές banner."}</span>}
            </div>
          </aside>
        </div>

        <footer className="flex items-center gap-3 min-h-10 px-2 py-1 border-t border-eu-line">
          {error ? <p role="alert" className="m-0 flex items-center gap-1.5 text-eu-red font-medium min-w-0"><AlertTriangle className="size-3.5 shrink-0" aria-hidden />{error}</p>
            : <span className="text-eu-ink-3 text-[length:var(--fs-11)]">Το site αλλάζει μόνο όταν πατήσεις «Τοποθέτηση».</span>}
          <button type="button" onClick={close} className={`${small} ml-auto`}>Άκυρο</button>
          {kind === "design" && <button type="button" disabled={!ready || busy} onClick={() => place(true)} className={small}><PenLine className="size-3.5" aria-hidden />Τοποθέτηση και σχεδίαση</button>}
          <button type="button" disabled={!ready || busy} onClick={() => place(false)} className={primary}>{busy && <Loader2 className="size-3.5 animate-spin" aria-hidden />}Τοποθέτηση</button>
        </footer>
      </div>
    </dialog>
  );
}
