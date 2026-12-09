"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Check, ExternalLink, GalleryHorizontal, GripVertical, Package, PanelRightOpen, Scissors, Sparkles, Tag, X, Zap } from "lucide-react";
import { useOptions } from "./brand/BlockEditors";
import { ProductPickerDialog } from "./brand/ProductPicker";
import { DateTime } from "./brand/fields";
import { ProductCutoutDialog } from "./ProductCutout";
import { productCutoutsAction, zoneCutoutRowsAction, zoneCutoutsNowAction } from "@/app/admin/(shell)/cms/home/actions";
import { CutoutList } from "./CutoutList";
import type { PickProduct } from "@/app/admin/(shell)/cms/brand-stores/actions";
import { sx } from "@/components/ui/sx";
import { BANNER_TEMPLATES } from "@/lib/promo/banner-design";

/** Τι δείχνει σήμερα η αρχική (από τον server): «Προσφορά ημέρας», slides, αυτόματες προσφορές. */
export type HomeLive = { heroDeal: { title: string; image: string | null; manual: boolean } | null; slides: number; autoDeals: number; /** το πρώτο ζωντανό slide — μικρογραφία του hero στη λίστα ζωνών */ heroImage?: string | null };
export const HomeLiveInfo = createContext<HomeLive>({ heroDeal: null, slides: 0, autoDeals: 0 });
/** Ο editor ξαναδιαβάζει από τον server ό,τι αλλάζει έξω από το έγγραφο (π.χ. hero slides) και ανανεώνει την προεπισκόπηση. */
export const HomeRefresh = createContext<() => void>(() => {});
export const HomeProductInfo = createContext<{ info: Record<string, PickProduct>; onInfo: (p: PickProduct[]) => void }>({ info: {}, onInfo: () => {} });

/** Μικρογραφία ως background-image (το URL από δεδομένα → sx· το CSP δεν επιτρέπει style attributes). */
function Thumb({ url, className }: { url?: string | null; className: string }) {
  const t = sx(url ? { backgroundImage: `url("${url.replace(/"/g, "")}")` } : {});
  return <>{t.node}<span className={`${className} ${t.className}`} aria-hidden /></>;
}

/** Ενότητα slides: τι δείχνει σήμερα το πλακίδιο «Προσφορά ημέρας» και από πού αλλάζει. */
export function HeroInfoField() {
  const live = useContext(HomeLiveInfo);
  const refresh = useContext(HomeRefresh);
  const [open, setOpen] = useState(false);
  return (
    <div className="grid gap-2 rounded-xl border border-eu-line bg-eu-surface/60 p-3">
      <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Σήμερα στην αρχική</span>
      <span className="text-eu-ink-2 text-[length:var(--fs-14)]">{live.slides ? `${live.slides} ενεργά slides` : "Κανένα ενεργό slide"}</span>
      <div className="flex items-center gap-3">
        <Thumb url={live.heroDeal?.image} className="size-12 shrink-0 rounded-lg bg-white border border-eu-line bg-contain bg-center bg-no-repeat" />
        <span className="grid min-w-0 text-[length:var(--fs-14)]">
          <span className="font-bold text-eu-ink">Προσφορά ημέρας: {live.heroDeal ? live.heroDeal.title : "καμία"}</span>
          <span className="text-eu-muted text-[length:var(--fs-13)]">{live.heroDeal ? (live.heroDeal.manual ? "Ορίστηκε για σήμερα στα Hero slides." : "Αυτόματα: το προϊόν με τη μεγαλύτερη έκπτωση.") : "Δεν υπάρχουν προϊόντα σε έκπτωση· όρισε μία για σήμερα στα Hero slides."}</span>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-full bg-eu-navy text-white px-4 min-h-11 font-bold text-[length:var(--fs-14)] hover:bg-eu-blue"><PanelRightOpen className="size-4" aria-hidden /> Επεξεργασία slides εδώ</button>
        <Link href="/admin/cms/slides" className="inline-flex items-center gap-1 rounded-full px-3 min-h-11 font-bold text-eu-blue text-[length:var(--fs-13)] hover:bg-white">σε δική τους σελίδα <ExternalLink className="size-3.5" aria-hidden /></Link>
      </div>
      {open && <SlidesPanel onClose={() => { setOpen(false); refresh(); }} />}
    </div>
  );
}

/** Τα Hero slides σε πλαϊνό πάνελ, χωρίς να φύγεις από τις Ζώνες αρχικής· στο κλείσιμο ανανεώνεται η προεπισκόπηση. */
function SlidesPanel({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  // χωρίς close() στο cleanup: στο StrictMode θα έκλεινε αμέσως (το event close → onClose)· στο unmount φεύγει μόνο του
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} onCancel={onClose} aria-label="Hero slides" className="m-0 ml-auto h-dvh max-h-dvh w-[min(72rem,100vw)] max-w-[100vw] p-0 bg-eu-surface backdrop:bg-black/40">
      <div className="grid grid-rows-[auto_minmax(0,1fr)] h-full">
        <div className="flex items-center gap-2 px-4 min-h-14 bg-white border-b border-eu-line">
          <GalleryHorizontal className="size-5 text-eu-blue" aria-hidden />
          <h2 className="m-0 flex-1 min-w-0 font-heading font-bold text-eu-ink text-[length:var(--fs-18)]">Hero slides & Προσφορά ημέρας</h2>
          <span className="hidden @md:inline text-eu-muted text-[length:var(--fs-13)]">Έχουν δική τους «Δημοσίευση» μέσα στο πάνελ.</span>
          <button type="button" onClick={onClose} className="inline-flex items-center gap-1.5 rounded-full bg-eu-navy text-white px-4 min-h-11 font-bold text-[length:var(--fs-14)] hover:bg-eu-blue"><ArrowLeft className="size-4" aria-hidden /> Ζώνες αρχικής</button>
        </div>
        <iframe title="Hero slides" src="/admin/embed/slides" className="block w-full h-full border-0 bg-eu-surface" />
      </div>
    </dialog>
  );
}

type Deals = { source?: "auto" | "promotion" | "products"; promotionId?: string; productIds?: string[]; endsAt?: string; /** σχέδιο banner («b:<id>» ή «t:<πρότυπο>»)· κενό = οι κανονικές κάρτες προϊόντων */ design?: string };
const SRC: { v: NonNullable<Deals["source"]>; t: string; d: string; I: typeof Zap; rec?: boolean }[] = [
  { v: "products", t: "Διαλέγω τα προϊόντα", d: "Εσύ αποφασίζεις ποια προϊόντα φαίνονται στην αρχική, με ποια σειρά και ως πότε.", I: Package, rec: true },
  { v: "promotion", t: "Από μια προσφορά", d: "Τα προϊόντα μιας προσφοράς από «Προσφορές & κουπόνια», με τη δική της λήξη.", I: Tag },
  { v: "auto", t: "Αυτόματα", d: "Τα προϊόντα με τη μεγαλύτερη έκπτωση αυτή τη στιγμή. Δεν χρειάζεται τίποτα άλλο.", I: Zap },
];

/** «Προσφορές της εβδομάδας»: από πού έρχονται τα προϊόντα — με απλές κάρτες και τον αντίστοιχο έλεγχο. */
export function DealsSourceField({ props, set }: { props: Record<string, unknown> | undefined; set: (patch: Record<string, unknown>) => void }) {
  const live = useContext(HomeLiveInfo);
  const refresh = useContext(HomeRefresh);
  const { info, onInfo } = useContext(HomeProductInfo);
  const o = useOptions();
  const [picking, setPicking] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const d = (props ?? {}) as Deals;
  const src = d.source ?? "auto";
  const ids = d.productIds ?? [];
  // φωτογραφίες χωρίς φόντο: μετρούν μόνο όταν η ενότητα παίζει με σχέδιο banner (οι κανονικές κάρτες έχουν το δικό τους πλαίσιο)
  const [cuts, setCuts] = useState<Record<string, string>>({});
  const [cutting, setCutting] = useState<string | null>(null);
  const cutKey = d.design && src === "products" ? ids.join(",") : "";
  useEffect(() => {
    if (!cutKey) return;
    let on = true;
    productCutoutsAction(cutKey.split(",")).then((r) => { if (on) setCuts(r); }, () => {});
    return () => { on = false; };
  }, [cutKey]);
  const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("el-GR", { day: "numeric", month: "short" }) : null);
  return (
    <div className="grid gap-3">
      <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Από πού έρχονται τα προϊόντα</span>
      <div role="radiogroup" aria-label="Πηγή προϊόντων" className="grid gap-2">
        {SRC.map((x) => (
          <label key={x.v} className={`flex items-start gap-3 rounded-xl border-2 px-3 py-2.5 min-h-14 cursor-pointer ${src === x.v ? "border-eu-navy bg-eu-chip" : "border-eu-line hover:border-eu-navy/50"}`}>
            <input type="radio" name="deals-src" checked={src === x.v} onChange={() => set({ source: x.v })} className="mt-1 size-4 accent-eu-navy" />
            <x.I className="size-5 mt-0.5 shrink-0 text-eu-blue" aria-hidden />
            <span className="grid"><span className="font-bold text-eu-ink text-[length:var(--fs-15)]">{x.t}{x.rec && <span className="ml-2 rounded-full bg-eu-green/15 text-eu-green px-2 py-0.5 text-[length:var(--fs-13)] font-extrabold align-middle">προτείνεται</span>}</span><span className="text-eu-muted text-[length:var(--fs-13)] leading-snug">{x.d}</span></span>
          </label>
        ))}
      </div>
      {src === "auto" && (
        <p className={`m-0 rounded-xl px-3 py-2 text-[length:var(--fs-14)] ${live.autoDeals ? "bg-eu-green/10 text-eu-ink-2" : "bg-eu-amber/15 text-eu-ink-2"}`}>
          {live.autoDeals ? <>Τώρα βρίσκονται <b>{live.autoDeals}</b> προϊόντα σε έκπτωση· η ενότητα δείχνει τα κορυφαία.</> : <><b>Δεν υπάρχουν προϊόντα σε έκπτωση αυτή τη στιγμή</b>, οπότε η ενότητα δεν εμφανίζεται. Φτιάξε μια προσφορά στο <Link href="/admin/prosfores" className="text-eu-blue underline font-bold">Προσφορές & κουπόνια</Link> ή διάλεξε «Προϊόντα που διαλέγω».</>}
        </p>
      )}
      {src === "promotion" && (
        <label className="grid gap-1">
          <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Προσφορά</span>
          <select value={d.promotionId ?? ""} onChange={(e) => set({ promotionId: e.target.value || undefined })} className="w-full rounded-xl border-2 border-eu-line px-3 min-h-12 text-[length:var(--fs-16)] bg-white">
            <option value="">{o ? (o.promos.length ? "Διάλεξε προσφορά…" : "Καμία ενεργή προσφορά") : "Φόρτωση…"}</option>
            {o?.promos.map((p) => <option key={p.id} value={p.id}>{p.name}{p.status === "scheduled" ? " · προγραμματισμένη" : ""}{p.endsAt ? ` · έως ${fmt(p.endsAt.toString())}` : ""}</option>)}
          </select>
          <span className="text-eu-muted text-[length:var(--fs-13)]">Νέα προσφορά φτιάχνεις στο <Link href="/admin/prosfores" className="text-eu-blue underline font-bold">Προσφορές & κουπόνια</Link>. Όταν λήξει, η ενότητα δείχνει αυτόματα τις μεγαλύτερες εκπτώσεις.</span>
        </label>
      )}
      {src === "products" && (
        <div className="grid gap-3">
          <button type="button" onClick={() => setPicking(true)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-eu-navy text-white px-4 min-h-12 font-extrabold text-[length:var(--fs-15)] hover:bg-eu-blue"><Sparkles className="size-5" aria-hidden /> {ids.length ? "Πρόσθεσε ή άλλαξε προϊόντα" : "Διάλεξε προϊόντα"}</button>
          {ids.length ? (
            <ol className="m-0 p-0 list-none grid gap-1.5" onDragOver={(e) => e.preventDefault()}>
              {ids.map((id, i) => { const p = info[id]; return (
                <li key={id} className={`flex items-center gap-2 rounded-xl border border-eu-line bg-white pr-1 ${drag === i ? "opacity-40" : ""}`}
                  onDragOver={(e) => { if (drag == null) return; e.preventDefault(); }}
                  onDrop={(e) => { e.preventDefault(); if (drag != null && drag !== i) { const l = [...ids]; const [x] = l.splice(drag, 1); l.splice(i, 0, x); set({ productIds: l }); } setDrag(null); }}>
                  <span draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; setDrag(i); }} onDragEnd={() => setDrag(null)} aria-hidden title="Σύρε για αλλαγή σειράς" className="grid place-items-center w-7 self-stretch cursor-grab text-eu-muted"><GripVertical className="size-4" /></span>
                  <span className="w-5 shrink-0 font-extrabold text-eu-muted text-[length:var(--fs-13)] tabular-nums">{i + 1}</span>
                  <Thumb url={p?.image} className="size-11 shrink-0 rounded-md bg-white border border-eu-line bg-contain bg-center bg-no-repeat" />
                  <span className="min-w-0 flex-1 grid py-1.5 text-[length:var(--fs-14)]"><span className="font-bold text-eu-ink leading-snug line-clamp-2">{p?.title ?? id}</span>{p?.price != null && <span className="text-eu-muted">{p.price.toLocaleString("el-GR", { style: "currency", currency: "EUR" })}</span>}
                    {cutKey && <button type="button" onClick={() => setCutting(id)} className={`justify-self-start inline-flex items-center gap-1.5 min-h-11 font-bold text-[length:var(--fs-13)] underline-offset-4 hover:underline cursor-pointer ${cuts[id] ? "text-eu-green" : "text-eu-blue"}`}>{cuts[id] ? <><Check className="size-4" aria-hidden />Χωρίς φόντο · δες ή άλλαξε</> : <><Scissors className="size-4" aria-hidden />Αφαίρεση φόντου</>}</button>}
                  </span>
                  <button type="button" disabled={i === 0} onClick={() => { const l = [...ids]; [l[i - 1], l[i]] = [l[i], l[i - 1]]; set({ productIds: l }); }} aria-label="Πιο πάνω" className="size-11 shrink-0 grid place-items-center rounded-full hover:bg-eu-surface disabled:opacity-30"><ArrowUp className="size-4" aria-hidden /></button>
                  <button type="button" disabled={i === ids.length - 1} onClick={() => { const l = [...ids]; [l[i + 1], l[i]] = [l[i], l[i + 1]]; set({ productIds: l }); }} aria-label="Πιο κάτω" className="size-11 shrink-0 grid place-items-center rounded-full hover:bg-eu-surface disabled:opacity-30"><ArrowDown className="size-4" aria-hidden /></button>
                  <button type="button" onClick={() => set({ productIds: ids.filter((x) => x !== id) })} aria-label={`Αφαίρεση: ${p?.title ?? id}`} className="size-11 shrink-0 grid place-items-center rounded-full text-eu-red hover:bg-eu-red/10"><X className="size-4" aria-hidden /></button>
                </li>
              ); })}
            </ol>
          ) : <p className="m-0 rounded-xl bg-eu-amber/15 px-3 py-2 text-eu-ink-2 text-[length:var(--fs-14)]">Δεν έχεις διαλέξει προϊόντα ακόμη — μέχρι τότε η ενότητα δείχνει αυτόματα τις μεγαλύτερες εκπτώσεις (αν υπάρχουν).</p>}
          {ids.length > 0 && <span className="text-eu-muted text-[length:var(--fs-13)] -mt-1">Φαίνονται τα πρώτα όσα ορίζει το «Πλήθος προϊόντων», με αυτή τη σειρά. Σύρε από τη λαβή ή άλλαξε σειρά με τα βέλη.</span>}
          {cutKey && <span data-help="home.deals-cutout" className="text-eu-muted text-[length:var(--fs-13)] -mt-1">Στο σχέδιο banner, όσα προϊόντα δεν γράφουν «Χωρίς φόντο» φαίνονται μέσα σε λευκό πλαίσιο. Πάτα «Αφαίρεση φόντου», δες το αποτέλεσμα και επιβεβαίωσε.</span>}
          {cutting && <ProductCutoutDialog id={cutting} title={info[cutting]?.title ?? "προϊόν"} photo={info[cutting]?.image ?? null} saved={cuts[cutting] ?? null} onClose={() => setCutting(null)} onDone={(url) => { setCuts((c) => { const n = { ...c }; if (url) n[cutting] = url; else delete n[cutting]; return n; }); setCutting(null); refresh(); }} />}
          <DateTime label="Λήξη (για την αντίστροφη μέτρηση)" value={d.endsAt} onChange={(v) => set({ endsAt: v })} help="Κενό = την Κυριακή στις 23:59. Μετά τη λήξη η ενότητα δείχνει αυτόματα τις μεγαλύτερες εκπτώσεις." />
          {picking && <ProductPickerDialog brandId={null} brandName="Euronics" selected={ids} max={12} onClose={() => setPicking(false)} onDone={(sel, list) => { onInfo(list); set({ productIds: sel }); setPicking(false); }} />}
        </div>
      )}
      {d.design && src !== "products" && (src === "auto" || d.promotionId) && <CutoutList what="αυτή η ενότητα" load={() => zoneCutoutRowsAction({ deals: { source: src, promotionId: d.promotionId, limit: 12 } })} cut={zoneCutoutsNowAction} depKey={`${src}|${d.promotionId ?? ""}`} onChanged={refresh} />}
      <label className="grid gap-1" data-help="home.deals-look">
        <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Εμφάνιση</span>
        <select value={d.design ?? ""} onChange={(e) => set({ design: e.target.value || undefined })} className="w-full rounded-xl border-2 border-eu-line px-3 min-h-12 text-[length:var(--fs-16)] bg-white">
          <option value="">Κάρτες προϊόντων (η κανονική εμφάνιση)</option>
          {(o?.ads.filter((a) => a.designed).length ?? 0) > 0 && <optgroup label="Banners που έχεις σχεδιάσει">{o!.ads.filter((a) => a.designed).map((a) => <option key={a.id} value={`b:${a.id}`}>{a.title}</option>)}</optgroup>}
          <optgroup label="Έτοιμα πρότυπα">{BANNER_TEMPLATES.map((t) => <option key={t.key} value={`t:${t.key}`}>{t.name}</option>)}</optgroup>
        </select>
        <span className="text-eu-muted text-[length:var(--fs-13)]">{d.design ? `Τα προϊόντα της ενότητας φαίνονται με αυτό το σχέδιο banner. Το σχέδιο το αλλάζεις στις Προσφορές → Διαφημιστικές θέσεις.${src === "products" ? " Για να φύγει το λευκό πλαίσιο μιας φωτογραφίας: «Αφαίρεση φόντου» κάτω από το προϊόν, στη λίστα πιο πάνω." : ""}` : "Τώρα η ενότητα δείχνει τις κανονικές κάρτες προϊόντων του site, όχι σχέδιο banner. Διάλεξε σχέδιο για να αλλάξει."}</span>
      </label>
    </div>
  );
}
