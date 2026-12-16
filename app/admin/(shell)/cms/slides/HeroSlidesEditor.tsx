"use client";

import { PaneResizer } from "@/components/admin/promos/design/PaneResizer";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import NextLink from "next/link";
import Image from "@/components/ui/Image";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, CalendarDays, Check, CircleAlert, Copy, ExternalLink, Film, GalleryHorizontal, GripVertical, ImagePlus, Info, Loader2, Maximize2, Monitor, Package, Plus, RotateCcw, Save, Scissors, Search, Send, Smartphone, BookOpen, Trash2, TriangleAlert, Type, Wand2, X, Zap, LayoutTemplate, Brush, List } from "lucide-react";
import { CinematicHero, HeroTileCanvas } from "@/components/widgets/CinematicHero";
import { SettingsProvider } from "@/components/site/SettingsProvider";
import { MediaPickerDialog } from "@/components/admin/media/MediaPicker";
import { ProductCutoutDialog } from "@/components/admin/cms/ProductCutout";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { HeroCanvasEditor } from "@/components/admin/cms/HeroCanvasEditor";
import { SiteLinkInput } from "@/components/admin/SiteLinkInput";
import { ResultBanner, StatusPill } from "@/components/admin/settings/ui";
import type { Settings } from "@/lib/cms/settings";
import { priceLong } from "@/lib/format";
import { DEFAULT_FALLBACK_CATEGORY, MAX_SLIDES, athensDay, emptySlide, normalizeDoc, slideStatus, toHeroSlide, validateDoc, withArticle, readTime, type ArticleInfo, type HeroDeal, type HeroDealMedia, type HeroDoc, type HeroSlideDoc, type ProductInfo, type SlideIssue, type SlideTone, type HeroTileDesign, templateLayout, tileWithStickers } from "@/lib/cms/hero-slides-model";
import type { StickerParams } from "@/lib/stickers/model";
import { stickerOptions } from "@/app/admin/(shell)/stickers/actions";
import { sx } from "@/components/ui/sx";
import { heroBlogCategoriesAction, heroPostsBySlugAction, publishHeroAction, revertHeroAction, saveHeroAction, heroProductListsAction, searchHeroPostsAction, searchHeroProductsAction } from "./actions";

/*
 * Hero slides (ui-ux-pro-max): λεπτή σταθερή κεφαλίδα με κατάσταση / έλεγχο / αποθήκευση / δημοσίευση, πυκνά πεδία
 * (36 px σε υπολογιστή, 44 px στο κινητό), σειρά slides με σύρσιμο, προεπισκόπηση υπολογιστή ή κινητού πάντα ορατή
 * δίπλα στη φόρμα, ζωντανός έλεγχος πριν τη δημοσίευση.
 */
const TONE: Record<SlideTone, string> = { live: "bg-eu-green/12 text-eu-green", soon: "bg-eu-blue/10 text-eu-blue", ended: "bg-eu-red/10 text-eu-red", permanent: "bg-eu-yellow/40 text-eu-navy", off: "bg-eu-surface text-eu-muted" };
const input = "w-full min-w-0 rounded-lg border border-eu-line px-2.5 min-h-11 md:min-h-9 text-[length:var(--fs-14)] bg-white outline-none focus:border-eu-blue disabled:bg-eu-surface disabled:text-eu-muted";
const chip = "inline-flex items-center justify-center gap-1 rounded-full border border-eu-line bg-white font-bold text-[length:var(--fs-13)] px-3 min-h-11 md:min-h-9 hover:border-eu-navy disabled:opacity-45";
const iconBtn = "size-11 md:size-8 shrink-0 grid place-items-center rounded-full text-eu-ink-3 hover:bg-eu-surface hover:text-eu-navy disabled:opacity-30 disabled:hover:bg-transparent";
const lbl = "font-bold text-eu-ink-2 text-[length:var(--fs-12)]";
const hint = "text-eu-muted text-[length:var(--fs-12)]";
const unopt = (u: string) => u.startsWith("http");
const stable = (v: unknown): string => (Array.isArray(v) ? `[${v.map(stable).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(",")}}` : JSON.stringify(v ?? null));
const titleOf = (s: HeroSlideDoc) => s.title.filter((t) => t.trim()).join(" ") || "Χωρίς τίτλο";
type Media = "image" | "imageMobile" | "video";
type Device = "desktop" | "mobile";

/** Πεδίο: ετικέτα, ορατή σύντομη εξήγηση, λάθος ακριβώς από κάτω. */
function Field({ label, help, error, children }: { label: string; help?: string; error?: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 min-w-0">
      <span className={lbl}>{label}</span>
      {children}
      {help && <span className={hint}>{help}</span>}
      {error && <span role="alert" className="text-eu-red font-bold text-[length:var(--fs-12)]">{error}</span>}
    </div>
  );
}

/** Κείμενο με μετρητή χαρακτήρων μέσα στο πεδίο (φαίνεται όταν πλησιάζει το όριο ή με την εστίαση). */
function Counted({ value, max, onChange, ...rest }: { value: string; max: number; onChange: (v: string) => void; "aria-label"?: string; placeholder?: string }) {
  const near = value.length >= max * 0.8;
  return (
    <span className="relative block min-w-0 group">
      <input {...rest} className={`${input} pr-12`} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} />
      <span aria-hidden className={`absolute right-2.5 top-1/2 -translate-y-1/2 tabular-nums text-[length:var(--fs-12)] ${near ? "text-eu-amber font-bold" : "text-eu-muted opacity-0 group-focus-within:opacity-100"}`}>{value.length}/{max}</span>
    </span>
  );
}

/** Διακόπτης με ετικέτα και εξήγηση (όλη η γραμμή πατιέται). */
function Toggle({ on, onChange, title, desc }: { on: boolean; onChange: (v: boolean) => void; title: string; desc?: string }) {
  return (
    <label className="flex items-start justify-between gap-3 min-h-11 py-1 cursor-pointer">
      <span className="grid gap-0.5"><span className="font-semibold text-eu-ink text-[length:var(--fs-13)]">{title}</span>{desc && <span className={hint}>{desc}</span>}</span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-eu-blue ${on ? "bg-eu-navy" : "bg-eu-line-2"}`}><span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-transform ${on ? "translate-x-[18px]" : "translate-x-0.5"}`} /></span>
    </label>
  );
}

function MediaRow({ title, help, url, video, onPick, onClear, error, children }: { title: string; help: string; url: string | null; video?: boolean; onPick: () => void; onClear?: () => void; error?: string; children?: ReactNode }) {
  return (
    <Field label={title} help={help} error={error}>
      <div className="flex items-center gap-2 min-w-0">
        <span className="relative h-12 w-20 shrink-0 rounded-lg overflow-hidden bg-eu-surface grid place-items-center">
          {url && !video && <Image src={url} alt="" fill sizes="80px" className="object-cover" unoptimized={unopt(url)} />}
          {url && video && <Film className="size-5 text-eu-navy" aria-hidden />}
          {!url && <ImagePlus className="size-5 text-eu-muted" aria-hidden />}
        </span>
        <button type="button" onClick={onPick} className={chip}><ImagePlus className="size-4" aria-hidden /> {url ? "Αλλαγή" : "Από τη βιβλιοθήκη"}</button>
        {url && onClear && <button type="button" onClick={onClear} aria-label={`${title}: αφαίρεση`} title="Αφαίρεση" className={iconBtn}><X className="size-4" aria-hidden /></button>}
      </div>
      {children}
    </Field>
  );
}

/** Αναζήτηση προϊόντος του καταλόγου (όνομα ή κωδικός) — για slide ή για προσφορά ημέρας. */
/** η λίστα που διάλεξες τελευταία στο «Από ποια λίστα» — μένει όσο είναι ανοιχτή η σελίδα */
let lastProductList = "";
export function ProductSearch({ onPick, label = "Αναζήτηση προϊόντος", autoFocus, lists: withLists, campaignId }: { onPick: (id: string, p: ProductInfo) => void; label?: string; autoFocus?: boolean; /** δείχνει την επιλογή «Από ποια λίστα» (λίστες προσφορών)· προεπιλογή η προσφορά της καμπάνιας του slide */ lists?: boolean; campaignId?: string | null }) {
  const [campaigns, setLists] = useState<{ id: string; label: string; campaignId: string | null }[]>([]);
  const [camp, setCamp] = useState("");
  useEffect(() => { if (!withLists) return; let on = true; heroProductListsAction().then((l) => { if (!on) return; setLists(l); const own = l.find((x) => x.id === lastProductList) ?? (campaignId ? l.find((x) => x.campaignId === campaignId) : undefined); if (own) setCamp(own.id); }).catch(() => {}); return () => { on = false; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [q, setQ] = useState("");
  const [res, setRes] = useState<(ProductInfo & { id: string; sku: string })[]>([]);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const search = (v: string) => {
    setQ(v);
    if (timer.current) clearTimeout(timer.current);
    if (v.trim().length < 2 && !camp) { setRes([]); return; }
    timer.current = setTimeout(async () => { setBusy(true); try { setRes(await searchHeroProductsAction(v, camp || null)); } finally { setBusy(false); } }, 250);
  };
  // αλλαγή καμπάνιας: δείξε αμέσως τη λίστα της
  useEffect(() => { let on = true; if (!camp) { if (q.trim().length < 2) setRes([]); return; } setBusy(true); searchHeroProductsAction(q, camp).then((r) => { if (on) setRes(r); }).finally(() => { if (on) setBusy(false); }); return () => { on = false; }; }, [camp]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="grid gap-1 min-w-0">
      {campaigns.length > 0 && (
        <label data-help="slides.product-campaign" className="grid gap-0.5 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Από ποια λίστα
          <select value={camp} onChange={(e) => { lastProductList = e.target.value; setCamp(e.target.value); }} className={input}>
            <option value="">Όλος ο κατάλογος</option>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
      )}
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-eu-muted" aria-hidden />
        <input aria-label={label} autoFocus={autoFocus} value={q} onChange={(e) => search(e.target.value)} placeholder="Όνομα ή κωδικός προϊόντος…" className={`${input} pl-8`} />
        {busy && <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 size-4 animate-spin text-eu-muted" aria-hidden />}
      </div>
      {q.trim().length >= 2 && !busy && !res.length && <span className={hint}>Κανένα προϊόν με «{q.trim()}»{camp ? " σε αυτή τη λίστα" : ""}.</span>}
      {!!camp && q.trim().length < 2 && !busy && !res.length && <span className={hint}>Κανένα ενεργό προϊόν σε αυτή τη λίστα.</span>}
      {res.length > 0 && (
        <ul className="m-0 p-0 list-none max-h-60 overflow-y-auto rounded-lg border border-eu-line divide-y divide-eu-line-2 bg-white">
          {res.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => { onPick(p.id, { title: p.title, slug: p.slug, cutout: p.cutout, photo: p.photo, price: p.price }); setQ(""); if (!camp) setRes([]); }} className="w-full flex items-center gap-2 text-left px-2.5 py-1.5 min-h-11 hover:bg-eu-chip">
                <span className="relative size-8 shrink-0 rounded bg-eu-surface overflow-hidden">{p.cutout && <Image src={p.cutout} alt="" fill sizes="32px" className="object-contain" unoptimized={unopt(p.cutout)} />}</span>
                <span className="min-w-0"><span className="block font-bold text-eu-ink text-[length:var(--fs-13)] truncate">{p.title}</span><span className="block text-eu-muted text-[length:var(--fs-12)]">{p.sku}{p.price ? ` · ${priceLong(p.price)}` : ""}</span></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Αναζήτηση άρθρου του blog (τίτλος) — για slide «άρθρο» ή για την προεπιλεγμένη ζώνη. */
function PostSearch({ onPick, label = "Αναζήτηση άρθρου" }: { onPick: (a: ArticleInfo) => void; label?: string }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<ArticleInfo[]>([]);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const search = (v: string) => {
    setQ(v);
    if (timer.current) clearTimeout(timer.current);
    if (v.trim().length < 2) { setRes([]); return; }
    timer.current = setTimeout(async () => { setBusy(true); try { setRes(await searchHeroPostsAction(v)); } finally { setBusy(false); } }, 250);
  };
  return (
    <div className="grid gap-1 min-w-0">
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-eu-muted" aria-hidden />
        <input aria-label={label} value={q} onChange={(e) => search(e.target.value)} placeholder="Τίτλος άρθρου…" className={`${input} pl-8`} />
        {busy && <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 size-4 animate-spin text-eu-muted" aria-hidden />}
      </div>
      {q.trim().length >= 2 && !busy && !res.length && <span className={hint}>Κανένα δημοσιευμένο άρθρο με «{q.trim()}».</span>}
      {res.length > 0 && (
        <ul className="m-0 p-0 list-none max-h-60 overflow-y-auto rounded-lg border border-eu-line divide-y divide-eu-line-2 bg-white">
          {res.map((a) => (
            <li key={a.slug}>
              <button type="button" onClick={() => { onPick(a); setQ(""); setRes([]); }} className="w-full flex items-center gap-2 text-left px-2.5 py-1.5 min-h-11 hover:bg-eu-chip">
                <span className="relative size-8 shrink-0 rounded bg-eu-surface overflow-hidden">{a.cover && <Image src={a.cover} alt="" fill sizes="32px" className="object-cover" unoptimized={unopt(a.cover)} />}</span>
                <span className="min-w-0"><span className="block font-bold text-eu-ink text-[length:var(--fs-13)] truncate">{a.title}</span><span className="block text-eu-muted text-[length:var(--fs-12)] truncate">{[a.category, a.minutes ? `${a.minutes} λεπτά` : null].filter(Boolean).join(" · ")}</span></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Το slide γίνεται «άρθρο του blog»: τα κείμενα και η φωτογραφία έρχονται από το άρθρο. */
function PostField({ s, art, onPick, onClear }: { s: HeroSlideDoc; art: ArticleInfo | null; onPick: (a: ArticleInfo) => void; onClear: () => void }) {
  return (
    <Field label="Άρθρο του blog" help="Διάλεξε άρθρο και το slide γίνεται προβολή άρθρου: τίτλος, περίληψη, φωτογραφία, κατηγορία και λεπτά ανάγνωσης έρχονται από το ίδιο το άρθρο — αν το αλλάξεις στο blog, αλλάζει και εδώ. Ό,τι γράψεις εσύ στα πεδία υπερισχύει.">
      {s.postSlug ? (
        <div className="flex items-center gap-2 rounded-lg border border-eu-line bg-white px-2.5 py-1.5">
          <span className="relative size-9 shrink-0 rounded bg-eu-surface overflow-hidden">{art?.cover && <Image src={art.cover} alt="" fill sizes="36px" className="object-cover" unoptimized={unopt(art.cover)} />}</span>
          <span className="min-w-0 grid leading-tight">
            <span className="font-bold text-eu-ink text-[length:var(--fs-13)] truncate">{art?.title ?? s.postSlug}</span>
            <span className="text-eu-muted text-[length:var(--fs-12)] truncate">{art ? [art.category, art.minutes ? `${art.minutes} λεπτά` : null].filter(Boolean).join(" · ") : "Το άρθρο δεν βρέθηκε — το slide δεν θα εμφανιστεί."}</span>
          </span>
          <NextLink href={`/blog/${s.postSlug}`} target="_blank" rel="noopener" className={`${iconBtn} ml-auto`} title="Άνοιγμα άρθρου" aria-label="Άνοιγμα άρθρου"><ExternalLink className="size-4" aria-hidden /></NextLink>
          <button type="button" onClick={onClear} aria-label="Αφαίρεση άρθρου" title="Αφαίρεση" className={iconBtn}><X className="size-4" aria-hidden /></button>
        </div>
      ) : (
        <PostSearch onPick={onPick} />
      )}
    </Field>
  );
}

function ProductField({ s, info, onPick, onClear, onCutout }: { s: HeroSlideDoc; info: ProductInfo | null; onPick: (id: string, p: ProductInfo) => void; onClear: () => void; onCutout: (url: string | null) => void }) {
  const [cutting, setCutting] = useState(false);
  // η ίδια φωτογραφία με του καταλόγου = έχει ακόμη φόντο και στο slide μπαίνει σε λευκό κουτί
  const cut = !!info?.cutout && info.cutout !== info.photo;
  const current = info ? `${info.title}${info.price ? ` · ${priceLong(info.price)}` : ""}` : s.cutout ? "Το αρχικό προϊόν του slide (χωρίς σύνδεση με τον κατάλογο)" : null;
  return (
    <Field label="Προϊόν (προαιρετικό)" help="Η φωτογραφία του χωρίς φόντο «επιπλέει» στο slide, με σύνδεσμο στη σελίδα του και την τρέχουσα τιμή.">
      {current && (
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-eu-chip text-eu-navy font-bold px-2.5 py-1 text-[length:var(--fs-13)] min-w-0"><Package className="size-4 shrink-0" aria-hidden /><span className="truncate">{current}</span></span>
          <button type="button" onClick={onClear} aria-label="Αφαίρεση προϊόντος" title="Αφαίρεση" className={iconBtn}><X className="size-4" aria-hidden /></button>
        </div>
      )}
      {info && s.productId && (cut || info.photo) && (
        <div data-help="slides.cutout" className={`flex flex-wrap items-center gap-2 rounded-xl border p-1.5 ${cut ? "border-eu-line" : "border-eu-amber/50 bg-eu-amber/10"}`}>
          <img src={(info.cutout ?? info.photo)!} alt="" className={`size-11 shrink-0 rounded-md object-contain ${cut ? "bg-eu-navy" : "bg-white border border-eu-line"}`} />
          <span className="min-w-0 flex-1 basis-40 grid leading-tight">
            <span className={`inline-flex items-center gap-1 font-bold text-[length:var(--fs-13)] ${cut ? "text-eu-green" : "text-eu-amber"}`}>{cut ? <Check className="size-4 shrink-0" aria-hidden /> : <TriangleAlert className="size-4 shrink-0" aria-hidden />}{cut ? "Φωτογραφία χωρίς φόντο" : "Η φωτογραφία έχει φόντο"}</span>
            <span className="text-eu-ink-2 text-[length:var(--fs-12)]">{cut ? "Το προϊόν «επιπλέει» πάνω στο slide." : "Στο slide φαίνεται μέσα σε λευκό κουτί."}</span>
          </span>
          <button type="button" onClick={() => setCutting(true)} className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 min-h-11 font-bold text-[length:var(--fs-13)] cursor-pointer ${cut ? "border border-eu-line bg-white text-eu-ink-2 hover:border-eu-navy" : "bg-eu-navy text-white hover:bg-eu-blue"}`}>{cut ? "Δες ή άλλαξε" : <><Scissors className="size-4" aria-hidden />Αφαίρεση φόντου</>}</button>
        </div>
      )}
      {cutting && info && s.productId && <ProductCutoutDialog id={s.productId} title={info.title} photo={cut ? null : info.photo ?? null} saved={cut ? info.cutout : null} onClose={() => setCutting(false)} onDone={(url) => { setCutting(false); onCutout(url); }} />}
      <ProductSearch onPick={onPick} />
    </Field>
  );
}

/** Οι επόμενες n ημέρες (ώρα Ελλάδας) ως YYYY-MM-DD. */
function nextDays(n: number): string[] {
  const [y, m, d] = athensDay(new Date()).split("-").map(Number);
  return Array.from({ length: n }, (_, k) => new Date(Date.UTC(y, m - 1, d + k)).toISOString().slice(0, 10));
}
const dayLabel = (day: string, k: number) => {
  const dt = new Date(`${day}T12:00:00Z`);
  const wd = dt.toLocaleDateString("el-GR", { weekday: "short", timeZone: "UTC" });
  return { name: k === 0 ? "Σήμερα" : k === 1 ? "Αύριο" : wd.charAt(0).toUpperCase() + wd.slice(1), date: `${dt.getUTCDate()}/${dt.getUTCMonth() + 1}` };
};

/** Σχηματάκι του bento hero: κεντρική ζώνη (αριστερά, πλατιά) + πάνω/κάτω δεξιά — μπλε η ζώνη του κουμπιού, γκρι οι άλλες. */
function HeroZoneGlyph({ zone, active }: { zone: "slides" | "deal" | "services" | "fallback"; active: boolean }) {
  // «Προεπιλογή»: αφορά όλη τη ζώνη, άρα φωτίζονται και τα τρία κουτιά
  const cls = (z: "slides" | "deal" | "services") => (zone === z || zone === "fallback" ? (active ? "fill-white" : "fill-eu-blue") : active ? "fill-white/25" : "fill-eu-muted-3");
  return (
    <svg viewBox="0 0 32 20" className="size-5 shrink-0" role="img" aria-label={zone === "slides" ? "Κεντρική ζώνη" : zone === "deal" ? "Πάνω δεξιά ζώνη" : zone === "services" ? "Κάτω δεξιά ζώνη" : "Προεπιλεγμένη ζώνη"}>
      <rect x="1" y="1" width="20" height="18" rx="2" className={cls("slides")} />
      <rect x="23" y="1" width="8" height="8" rx="1.5" className={cls("deal")} />
      <rect x="23" y="11" width="8" height="8" rx="1.5" className={cls("services")} />
    </svg>
  );
}

/** «Πάνω δεξιά» ζώνη: λίστα 14 ημερών + πάνελ ημέρας. Κάθε μέρα παίζει αυτόματη προσφορά, προϊόν, άρθρο ή εικόνα/βίντεο. */
type DealKind = "auto" | "product" | "article" | "media" | "design";
type AutoToday = { title: string; image: string | null; manual: boolean; price: number | null; wasPrice: number | null };
const dealKind = (d: HeroDeal | null | undefined): DealKind => (d?.productId ? "product" : d?.postSlug ? "article" : d?.media ? "media" : d?.design ? "design" : "auto");
const KIND_META: Record<DealKind, { label: string; chip: string; Icon: typeof Zap }> = {
  auto: { label: "Αυτόματα", chip: "bg-eu-surface-2 text-eu-ink-3", Icon: Zap },
  product: { label: "Προϊόν", chip: "bg-eu-red/10 text-eu-red", Icon: Package },
  article: { label: "Άρθρο", chip: "bg-eu-green/12 text-eu-green", Icon: BookOpen },
  media: { label: "Εικόνα/Βίντεο", chip: "bg-eu-chip text-eu-blue", Icon: Film },
  design: { label: "Σχεδίαση", chip: "bg-eu-yellow/40 text-eu-navy", Icon: Brush },
};
const EMPTY_TILE: HeroTileDesign = { canvas: [] };

/** Σχεδιαστής πλακιδίου (πάνω ή κάτω δεξιά): ο ίδιος καμβάς και οι ίδιες ιδιότητες με τη «Σχεδίαση» των slides.
 *  Δύο κομμάτια (καμβάς που μένει στην οθόνη, εργαλεία)· ο γονιός αποφασίζει αν μπαίνουν δίπλα δίπλα ή το ένα κάτω από το άλλο. */
function TileDesigner({ design, onChange, canUpload, stickers, wide, where }: { design: HeroTileDesign; onChange: (d: HeroTileDesign) => void; canUpload: boolean; stickers: Record<string, StickerParams>; wide?: boolean; /** «πάνω δεξιά» / «κάτω δεξιά» */ where: string }) {
  const [selId, setSelId] = useState<string | null>(null);
  const badHref = !!design.href && !/^(\/(?!\/)|https:\/\/)/.test(design.href);
  return (
    <>
      <section data-help="tile.canvas" aria-label={`Καμβάς πλακιδίου ${where}`} className="sticky top-28 z-10 rounded-xl border border-eu-line bg-white p-3 grid gap-2 shadow-[var(--shadow-card)]">
        <span className="text-[length:var(--fs-12)] text-eu-ink-3"><b className="text-eu-ink-2">Έτσι ακριβώς θα φαίνεται</b> {where} στην αρχική. Σύρε τα στοιχεία, τράβα τις γωνίες για μέγεθος.</span>
        <HeroTileCanvas design={tileWithStickers(design, stickers)} wide={wide} edit={{ selectedId: selId, onSelect: setSelId, device: "desktop", onCommit: (next) => onChange({ ...design, canvas: design.canvas.map((e) => (e.id === next.id ? next : e)) }) }} />
        {design.canvas.length === 0 && <span className="text-[length:var(--fs-12)] text-eu-ink-3">Άδειο πλακίδιο. Πρόσθεσε εικόνα, κείμενο ή κουμπί από τα εργαλεία.</span>}
      </section>
      <div data-help="tile.tools" className="eu-studio @container grid gap-2 min-w-0">
        <HeroCanvasEditor bgColor={design.bgColor ?? null} onBgColor={(bgColor) => onChange({ ...design, bgColor })} elements={design.canvas} onChange={(canvas) => onChange({ ...design, canvas })} canUpload={canUpload} stickers={stickers} selId={selId} onSelectId={setSelId} device="desktop" />
        <div data-help="tile.href" className="rounded-xl border border-eu-line bg-white p-3">
          <Field label="Το κλικ στο πλακίδιο πάει" help="Προαιρετικό. Με σύνδεσμο εδώ, όλο το πλακίδιο γίνεται ένα κουμπί. Χωρίς, δουλεύουν τα κουμπιά που έβαλες μέσα." error={badHref ? "Ξεκίνα με / (π.χ. /prosfores) ή https://" : undefined}>
            <input className={input} value={design.href ?? ""} placeholder="/prosfores" onChange={(e) => onChange({ ...design, href: e.target.value || null })} />
          </Field>
        </div>
      </div>
    </>
  );
}
const seg = (on: boolean) => `inline-flex items-center justify-center gap-1 rounded-md min-h-11 md:min-h-9 px-1 font-bold text-[length:var(--fs-12)] min-w-0 ${on ? "bg-white text-eu-navy shadow-sm" : "text-eu-ink-3 hover:text-eu-navy"}`;

/** Μικρή ζωντανή εικόνα του πλακιδίου της επιλεγμένης ημέρας — ίδια λογική με τα πραγματικά πλακίδια του site. */
function DayTilePreview({ kind, prod, art, media, auto, isToday }: { kind: DealKind; prod: ProductInfo | null; art: ArticleInfo | null; media: HeroDealMedia | null; auto?: AutoToday | null; isToday: boolean }) {
  const p = kind === "product" ? prod : kind === "auto" && isToday && auto && !auto.manual ? { title: auto.title, cutout: auto.image, price: auto.price, wasPrice: auto.wasPrice } : null;
  if (kind === "media" && media) {
    return (
      <div className="relative aspect-[4/3.2] rounded-lg overflow-hidden bg-eu-navy shadow-[var(--shadow-card)]">
        {media.kind === "video" ? <video src={media.url} muted loop playsInline autoPlay preload="metadata" className="absolute inset-0 size-full object-cover" />
          : <Image src={media.url} alt="" fill sizes="400px" className="object-cover" unoptimized={unopt(media.url)} />}
        {media.title && <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-eu-navy/75 via-eu-navy/10 to-transparent" />}
        <span className="absolute left-3 right-3 bottom-2.5 grid gap-1.5 justify-items-start text-white">
          {media.title && <span className="font-bold text-[length:var(--fs-15)] leading-tight [text-shadow:0_1px_8px_rgba(0,0,0,.35)]">{media.title}</span>}
          {media.href && <span className="inline-flex items-center gap-1 rounded-full bg-white text-eu-navy font-bold text-[length:var(--fs-12)] px-2.5 py-1">Δες περισσότερα <ArrowRight className="size-3" aria-hidden /></span>}
        </span>
      </div>
    );
  }
  if (kind === "article" || (kind === "auto" && !p)) {
    const a = kind === "article" ? art : null;
    if (!a) return (
      <div className="aspect-[4/3.2] rounded-lg border border-dashed border-eu-line bg-eu-surface grid place-items-center p-4 text-center">
        <span className="text-eu-muted text-[length:var(--fs-12)]">{kind === "article" ? "Διάλεξε άρθρο για να δεις την προεπισκόπηση." : isToday ? "Καμία πραγματική προσφορά τώρα — το πλακίδιο δίνει τη θέση του στον «οδηγό της εβδομάδας»." : "Θα διαλεχτεί αυτόματα εκείνη τη μέρα η μεγαλύτερη πραγματική έκπτωση με απόθεμα."}</span>
      </div>
    );
    return (
      <div className="aspect-[4/3.2] rounded-lg bg-white border border-eu-line shadow-[var(--shadow-card)] grid grid-rows-[auto_minmax(0,1fr)_auto_auto] overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-3 pt-2.5">
          <span className="inline-flex items-center gap-1 font-extrabold text-eu-blue text-[length:var(--fs-12)] tracking-wide uppercase"><BookOpen className="size-3" aria-hidden />{a.category ?? "Από το blog"}</span>
          {a.minutes ? <span className="rounded-full bg-eu-surface-2 px-2 py-0.5 font-bold text-eu-ink-2 text-[length:var(--fs-12)]">{readTime(a.minutes)}</span> : null}
        </div>
        <div className="relative mx-3 mt-2 min-h-10 rounded-lg overflow-hidden bg-eu-surface-2">{a.cover && <Image src={a.cover} alt="" fill sizes="400px" className="object-cover" unoptimized={unopt(a.cover)} />}</div>
        <p className="m-0 px-3 pt-2 font-bold text-eu-ink text-[length:var(--fs-13-5)] leading-[1.3] line-clamp-2">{a.title}</p>
        <div className="px-3 pt-2 pb-2.5"><span className="flex min-h-9 items-center justify-center gap-1.5 rounded-full bg-eu-navy font-bold text-white text-[length:var(--fs-13)]">Διάβασέ τον <ArrowRight className="size-3.5" aria-hidden /></span></div>
      </div>
    );
  }
  if (!p) return (
    <div className="aspect-[4/3.2] rounded-lg border border-dashed border-eu-line bg-eu-surface grid place-items-center p-4 text-center">
      <span className="text-eu-muted text-[length:var(--fs-12)]">Διάλεξε προϊόν για να δεις την προεπισκόπηση.</span>
    </div>
  );
  return (
    <div className="aspect-[4/3.2] rounded-lg bg-white border border-eu-line shadow-[var(--shadow-card)] grid grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3 pt-2.5">
        <span className="inline-flex items-center gap-1 font-extrabold text-eu-red text-[length:var(--fs-12)] tracking-wide uppercase"><Zap className="size-3" aria-hidden />Προσφορά ημέρας</span>
        <span className="rounded-full bg-eu-surface-2 px-2 py-0.5 font-bold text-eu-ink-2 text-[length:var(--fs-12)] tabular-nums">έως 00:00</span>
      </div>
      <div className="relative mx-3 my-2 rounded-lg overflow-hidden bg-eu-surface grid place-items-center">{p.cutout && <Image src={p.cutout} alt="" fill sizes="400px" className="object-contain p-2" unoptimized={unopt(p.cutout)} />}</div>
      <div className="px-3 pb-2.5 grid gap-0.5">
        <span className="font-bold text-eu-ink text-[length:var(--fs-13-5)] leading-tight line-clamp-2">{p.title}</span>
        {p.price != null && <span className="flex items-baseline gap-1.5"><b className="font-heading text-eu-ink text-[length:var(--fs-18)] tabular-nums">{priceLong(p.price)}</b>{p.wasPrice ? <s className="text-eu-muted-2 text-[length:var(--fs-12)] tabular-nums">{priceLong(p.wasPrice)}</s> : null}</span>}
      </div>
    </div>
  );
}

function DealsPanel({ deals, products, posts, onSet, autoToday, canUpload, stickers }: { stickers: Record<string, StickerParams>; deals: HeroDeal[]; products: Record<string, ProductInfo>; posts: Record<string, ArticleInfo>; onSet: (day: string, e: Omit<HeroDeal, "day"> | null, extra?: { product?: ProductInfo & { id: string }; post?: ArticleInfo }) => void; autoToday?: AutoToday | null; canUpload: boolean }) {
  // ως το τέλος του μήνα (ποτέ λιγότερες από 14): το «ίδιο για όλο τον μήνα» δεν πρέπει να γράφει μέρες που δεν φαίνονται
  const days = useMemo(() => { const [y, m, d] = nextDays(1)[0].split("-").map(Number); return nextDays(Math.max(14, new Date(Date.UTC(y, m, 0)).getUTCDate() - d + 1)); }, []);
  const [selDay, setSelDay] = useState(days[0]);
  const [mode, setMode] = useState<DealKind | null>(null); // επιλογή είδους πριν διαλεχτεί περιεχόμενο· null = ό,τι έχει η μέρα
  const [picker, setPicker] = useState(false);
  const entry = deals.find((d) => d.day === selDay) ?? null;
  const kind: DealKind = mode ?? dealKind(entry);
  const k0 = days.indexOf(selDay);
  const dl0 = dayLabel(selDay, k0);
  const setCount = days.filter((d) => deals.some((x) => x.day === d)).length;
  const prod = entry?.productId ? products[entry.productId] ?? null : null;
  const art = entry?.postSlug ? posts[entry.postSlug] ?? null : null;
  const media = entry?.media ?? null;
  const badHref = !!media?.href && !/^(\/(?!\/)|https:\/\/)/.test(media.href);
  const pickDay = (d: string) => { setSelDay(d); setMode(null); };
  // ίδια επιλογή σε κάθε επόμενη μέρα του ίδιου μήνα· ξετσεκάρισμα τη βγάζει μόνο από όσες την έχουν αυτούσια
  const rest = days.filter((d) => d > selDay && d.slice(0, 7) === selDay.slice(0, 7));
  const bare = (e: HeroDeal | null | undefined) => (e ? JSON.stringify({ ...e, day: "" }) : null);
  const mine = bare(entry);
  const allMonth = !!entry && rest.length > 0 && rest.every((d) => bare(deals.find((x) => x.day === d)) === mine);
  const setMonth = (on: boolean) => { const e: Omit<HeroDeal, "day"> = { productId: entry!.productId, postSlug: entry!.postSlug, media: entry!.media, design: entry!.design }; rest.forEach((d) => { if (on) onSet(d, e); else if (bare(deals.find((x) => x.day === d)) === mine) onSet(d, null); }); };
  const monthName = new Date(`${selDay}T12:00:00Z`).toLocaleDateString("el-GR", { month: "long", timeZone: "UTC" });

  return (
    <div className="grid gap-3 items-start min-w-0 @4xl:grid-cols-[minmax(0,1fr)_minmax(20rem,25rem)]">
      {/* λίστα 14 ημερών: τι παίζει κάθε μέρα, με μια ματιά */}
      <div data-help="deals.list" className="rounded-xl border border-eu-line bg-white overflow-hidden">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-eu-surface/70 border-b border-eu-line text-[length:var(--fs-12)]">
          <span className="font-bold text-eu-ink-3 mr-auto">Επόμενες {days.length} ημέρες</span>
          <span className="text-eu-ink-3 tabular-nums"><b className="text-eu-ink">{setCount}</b> με επιλογή · {days.length - setCount} αυτόματα</span>
        </div>
        <ol className="m-0 p-0 list-none divide-y divide-eu-line-2">
          {days.map((day, k) => {
            const d = deals.find((x) => x.day === day) ?? null;
            const dk = dealKind(d);
            const dl = dayLabel(day, k);
            const { label, chip: chipCls, Icon } = KIND_META[dk];
            const p = d?.productId ? products[d.productId] ?? null : null;
            const a = d?.postSlug ? posts[d.postSlug] ?? null : null;
            const on = day === selDay;
            // μικρογραφία + τίτλος + δεύτερη γραμμή ανά είδος
            const thumb = dk === "product" ? p?.cutout ?? null : dk === "article" ? a?.cover ?? null : dk === "media" && d?.media?.kind === "image" ? d.media.url : null;
            const auto0 = dk === "auto" && k === 0 && autoToday && !autoToday.manual ? autoToday : null;
            const title = dk === "product" ? p?.title ?? "Επιλεγμένο προϊόν"
              : dk === "article" ? a?.title ?? d?.postSlug
              : dk === "media" ? d?.media?.title || (d?.media?.kind === "video" ? "Βίντεο" : "Εικόνα")
              : dk === "design" ? d?.design?.canvas.find((e) => e.kind === "text")?.content || "Δικό σου σχέδιο"
              : auto0 ? `Αυτόματα τώρα: ${auto0.title}` : k === 0 && !autoToday ? "Αυτόματα — καμία προσφορά τώρα, φαίνεται ο οδηγός της εβδομάδας" : "Αυτόματα";
            const meta = dk === "product" ? (p?.price != null ? priceLong(p.price) : null)
              : dk === "article" ? (a ? [a.category, readTime(a.minutes)].filter(Boolean).join(" · ") : "Το άρθρο δεν βρέθηκε — θα παίξει η αυτόματη προσφορά")
              : dk === "media" ? [d?.media?.kind === "video" ? "Βίντεο" : "Εικόνα", d?.media?.href ? "με σύνδεσμο" : "χωρίς σύνδεσμο"].join(" · ")
              : auto0?.price != null ? `${priceLong(auto0.price)}${auto0.wasPrice ? ` (ήταν ${priceLong(auto0.wasPrice)})` : ""}` : null;
            return (
              <li key={day}>
                <button type="button" onClick={() => pickDay(day)} aria-current={on}
                  className={`w-full text-left grid grid-cols-[4.2rem_2.25rem_minmax(0,1fr)_auto] items-center gap-x-2.5 px-3 py-1.5 min-h-12 ${on ? "bg-eu-chip shadow-[inset_3px_0_0_var(--eu-blue)]" : k === 0 ? "bg-eu-chip/40 hover:bg-eu-chip/60" : "hover:bg-eu-surface/60"}`}>
                  <span className="grid leading-tight"><span className={`font-bold text-[length:var(--fs-13)] ${k === 0 ? "text-eu-navy" : "text-eu-ink-2"}`}>{dl.name}</span><span className="text-eu-muted text-[length:var(--fs-12)] tabular-nums">{dl.date}</span></span>
                  <span className="relative size-9 rounded-md bg-eu-surface overflow-hidden grid place-items-center text-eu-muted-2">
                    {thumb || auto0?.image ? <Image src={(thumb ?? auto0!.image)!} alt="" fill sizes="36px" className={dk === "product" || auto0 ? "object-contain p-0.5" : "object-cover"} unoptimized={unopt((thumb ?? auto0!.image)!)} />
                      : dk === "media" ? <Film className="size-4" aria-hidden /> : null}
                  </span>
                  <span className="min-w-0 grid leading-tight">
                    <span className={`text-[length:var(--fs-13)] truncate ${dk === "auto" && !auto0 ? "text-eu-muted" : "font-bold text-eu-ink"}`}>{title}</span>
                    {meta && <span className="text-eu-muted text-[length:var(--fs-12)] truncate tabular-nums">{meta}</span>}
                  </span>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold text-[length:var(--fs-12)] whitespace-nowrap ${chipCls}`}><Icon className="size-3" aria-hidden />{label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {/* πάνελ της επιλεγμένης ημέρας: είδος, περιεχόμενο, προεπισκόπηση */}
      <div className={`grid gap-3 min-w-0 ${kind === "design" ? "" : "@4xl:sticky @4xl:top-28"}`}>
        <section data-help="deals.editor" aria-label={`Ρυθμίσεις για ${dl0.name} ${dl0.date}`} className="rounded-xl border border-eu-line bg-white p-3 grid gap-2.5">
          <h3 className="m-0 text-eu-ink text-[length:var(--fs-14)] font-bold">{dl0.name} {dl0.date} <span className="font-normal text-eu-muted text-[length:var(--fs-12)]">· τι παίζει στο πλακίδιο</span></h3>
          <div role="tablist" aria-label="Είδος περιεχομένου" className="grid grid-cols-5 gap-0.5 rounded-lg bg-eu-surface p-0.5">
            {(["auto", "product", "article", "media", "design"] as const).map((id) => {
              const { label, Icon } = KIND_META[id];
              return <button key={id} type="button" role="tab" aria-selected={kind === id} onClick={() => { if (id === "auto") { onSet(selDay, null); setMode(null); } else setMode(id); }} className={seg(kind === id)}><Icon className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{id === "media" ? "Μέσο" : label}</span></button>;
            })}
          </div>

          {kind === "auto" && (
            <p className={`m-0 ${hint}`}>Αυτόματα: η μεγαλύτερη <b>πραγματική</b> έκπτωση με απόθεμα, με countdown ως τα μεσάνυχτα. Αν δεν υπάρχει καμία, το πλακίδιο δίνει τη θέση του στον «οδηγό της εβδομάδας». Η ετικέτα και τα κουμπιά αλλάζουν στα <NextLink href="/admin/cms/copy?g=dealTile" className="text-eu-blue font-bold underline">Κείμενα UI</NextLink>.</p>
          )}

          {kind === "product" && (
            <div className="grid gap-2">
              {prod ? (
                <div className="flex items-center gap-2 rounded-lg border border-eu-line px-2.5 py-1.5">
                  <span className="relative size-9 shrink-0 rounded bg-eu-surface overflow-hidden">{prod.cutout && <Image src={prod.cutout} alt="" fill sizes="36px" className="object-contain" unoptimized={unopt(prod.cutout)} />}</span>
                  <span className="min-w-0 grid leading-tight"><span className="font-bold text-eu-ink text-[length:var(--fs-13)] truncate">{prod.title}</span>{prod.price != null && <span className="text-eu-muted text-[length:var(--fs-12)] tabular-nums">{priceLong(prod.price)}</span>}</span>
                  <button type="button" onClick={() => { onSet(selDay, null); setMode("product"); }} aria-label="Αφαίρεση προϊόντος" title="Αφαίρεση" className={`${iconBtn} ml-auto`}><X className="size-4" aria-hidden /></button>
                </div>
              ) : (
                <ProductSearch autoFocus label={`Προϊόν για ${dl0.name} ${dl0.date}`} onPick={(pid, p) => { onSet(selDay, { productId: pid }, { product: { ...p, id: pid } }); setMode(null); }} />
              )}
              <p className={`m-0 ${hint}`}>Τίτλος, τιμή, παλιά τιμή και έκπτωση έρχονται ζωντανά από το ίδιο το προϊόν — δεν αλλάζουν εδώ.</p>
            </div>
          )}

          {kind === "article" && (
            <div className="grid gap-2">
              {entry?.postSlug ? (
                <div className="flex items-center gap-2 rounded-lg border border-eu-line px-2.5 py-1.5">
                  <span className="relative size-9 shrink-0 rounded bg-eu-surface overflow-hidden">{art?.cover && <Image src={art.cover} alt="" fill sizes="36px" className="object-cover" unoptimized={unopt(art.cover)} />}</span>
                  <span className="min-w-0 grid leading-tight">
                    <span className="font-bold text-eu-ink text-[length:var(--fs-13)] truncate">{art?.title ?? entry.postSlug}</span>
                    <span className="text-eu-muted text-[length:var(--fs-12)] truncate">{art ? [art.category, readTime(art.minutes)].filter(Boolean).join(" · ") : "Το άρθρο δεν βρέθηκε — θα παίξει η αυτόματη προσφορά."}</span>
                  </span>
                  <NextLink href={`/blog/${entry.postSlug}`} target="_blank" rel="noopener" className={`${iconBtn} ml-auto`} title="Άνοιγμα άρθρου" aria-label="Άνοιγμα άρθρου"><ExternalLink className="size-4" aria-hidden /></NextLink>
                  <button type="button" onClick={() => { onSet(selDay, null); setMode("article"); }} aria-label="Αφαίρεση άρθρου" title="Αφαίρεση" className={iconBtn}><X className="size-4" aria-hidden /></button>
                </div>
              ) : (
                <PostSearch label={`Άρθρο για ${dl0.name} ${dl0.date}`} onPick={(a) => { onSet(selDay, { postSlug: a.slug }, { post: a }); setMode(null); }} />
              )}
              <p className={`m-0 ${hint}`}>Το πλακίδιο δείχνει κατηγορία, φωτογραφία, τίτλο και λεπτά ανάγνωσης από το ίδιο το άρθρο. Αν την ίδια μέρα το ίδιο άρθρο παίζει και στην κεντρική ζώνη, το πλακίδιο δείχνει τον «οδηγό της εβδομάδας» για να μη διπλασιαστεί.</p>
            </div>
          )}

          {kind === "media" && (
            <div className="grid gap-2">
              {media ? (
                <div className="flex items-center gap-2 rounded-lg border border-eu-line px-2.5 py-1.5">
                  <span className="relative size-9 shrink-0 rounded bg-eu-surface overflow-hidden grid place-items-center text-eu-navy">{media.kind === "image" ? <Image src={media.url} alt="" fill sizes="36px" className="object-cover" unoptimized={unopt(media.url)} /> : <Film className="size-4" aria-hidden />}</span>
                  <span className="min-w-0 grid leading-tight">
                    <span className="font-bold text-eu-ink text-[length:var(--fs-13)] truncate">{media.url.split("/").pop()}</span>
                    <span className="text-eu-muted text-[length:var(--fs-12)]">{media.kind === "video" ? "Βίντεο" : "Εικόνα"}</span>
                  </span>
                  <button type="button" onClick={() => setPicker(true)} className={`${chip} ml-auto`}>Αλλαγή</button>
                  <button type="button" onClick={() => { onSet(selDay, null); setMode("media"); }} aria-label="Αφαίρεση μέσου" title="Αφαίρεση" className={iconBtn}><X className="size-4" aria-hidden /></button>
                </div>
              ) : (
                <button type="button" onClick={() => setPicker(true)} className={`${chip} justify-self-start`}><ImagePlus className="size-4" aria-hidden /> Από τη βιβλιοθήκη</button>
              )}
              <p className={`m-0 ${hint}`}>Εικόνα ή σύντομο βίντεο (προτείνεται έως 15″, χωρίς ήχο — παίζει σε βρόχο). Χωρίς σύνδεσμο το πλακίδιο δεν είναι κλικαμπλ.</p>
              {media && <>
                <Field label="Τίτλος πάνω στο μέσο (προαιρετικός)">
                  <Counted aria-label="Τίτλος πάνω στο μέσο" value={media.title ?? ""} max={60} onChange={(v) => onSet(selDay, { media: { ...media, title: v || null } })} />
                </Field>
                <Field label="Σύνδεσμος (προαιρετικός)" help="Σελίδα του site (/…) ή https:// — κατηγορία, προσφορές, άρθρο." error={badHref ? "Ο σύνδεσμος ξεκινά με / ή https:// — αλλιώς δεν θα αποθηκευτεί." : undefined}>
                  <input aria-label="Σύνδεσμος" className={input} value={media.href ?? ""} onChange={(e) => onSet(selDay, { media: { ...media, href: e.target.value || null } })} placeholder="/prosfores" />
                </Field>
              </>}
            </div>
          )}

          {entry && rest.length > 0 && (
            <label data-help="deals.month" className="flex items-start gap-1.5 cursor-pointer text-[length:var(--fs-13)] border-t border-eu-line-2 pt-2.5">
              <input type="checkbox" checked={allMonth} onChange={(e) => setMonth(e.target.checked)} className="mt-0.5 size-4 accent-eu-navy cursor-pointer" />
              <span><b className="text-eu-ink-2">Το ίδιο για όλο τον μήνα</b> <span className="text-eu-muted">— η ίδια επιλογή και στις υπόλοιπες {rest.length} μέρες {monthName === "Δεκέμβριος" ? "του Δεκεμβρίου" : `(${monthName})`}. Ξετσεκάρισμα τις γυρίζει σε «Αυτόματα».</span></span>
            </label>
          )}
        </section>

        {kind === "design" && <>
          <p className={`m-0 -mt-1 ${hint}`}>Στήσε το πλακίδιο της {dl0.name} {dl0.date} όπως θέλεις: εικόνες, κείμενα, κουμπιά, stickers. Θέλεις το ίδιο και άλλες μέρες; Πάτα «Ίδιο και τις επόμενες μέρες».</p>
          <TileDesigner where="πάνω δεξιά" design={entry?.design ?? EMPTY_TILE} onChange={(design) => onSet(selDay, { design })} canUpload={canUpload} stickers={stickers} />
          {(entry?.design?.canvas.length ?? 0) > 0 && k0 < days.length - 1 && <button type="button" data-help="tile.copy-days" onClick={() => { if (window.confirm(`Το ίδιο σχέδιο θα μπει και στις ${days.length - 1 - k0} επόμενες μέρες της λίστας, πάνω από ό,τι έχουν τώρα. Συνέχεια;`)) days.slice(k0 + 1).forEach((d) => onSet(d, { design: entry!.design! })); }} className="justify-self-start inline-flex items-center gap-1.5 rounded-full border border-eu-navy text-eu-navy bg-white font-bold px-3 min-h-11 md:min-h-9 text-[length:var(--fs-13)] cursor-pointer hover:bg-eu-chip"><Copy className="size-4" aria-hidden />Ίδιο και τις επόμενες μέρες</button>}
        </>}
        {kind !== "design" && <section data-help="deals.preview" aria-label="Προεπισκόπηση πλακιδίου" className="rounded-xl border border-eu-line bg-white p-3 grid gap-2">
          <span className="text-[length:var(--fs-12)] text-eu-ink-3"><b className="text-eu-ink-2">Έτσι θα φαίνεται</b> {k0 === 0 ? "σήμερα" : `${dl0.name} ${dl0.date}`} πάνω δεξιά στην αρχική</span>
          <DayTilePreview kind={kind} prod={prod} art={art} media={media} auto={autoToday} isToday={k0 === 0} />
        </section>}
      </div>

      {picker && (
        <MediaPickerDialog accept={["image", "video"]} canWrite={canUpload} onClose={() => setPicker(false)}
          onSelect={(a) => {
            const x = a[0];
            if (x && (x.kind === "image" || x.kind === "video")) { onSet(selDay, { media: { url: x.url, kind: x.kind, title: media?.title ?? null, href: media?.href ?? null } }); setMode(null); }
            setPicker(false);
          }} />
      )}
    </div>
  );
}

/** Υπηρεσίες του πλακιδίου: ποιες και με ποια σειρά (καμία επιλογή = οι πρώτες 4). */
/**
 * Προεπιλεγμένη ζώνη: τι δείχνει το hero όταν καμία καμπάνια δεν τρέχει. Χωρίς αυτήν η αρχική έπεφτε στα δοκιμαστικά
 * slides του σχεδίου. Πρώτα το άρθρο που διαλέγει ο διαχειριστής· αν αποσυρθεί, το νεότερο της κατηγορίας.
 */
function FallbackPanel({ fallback, art, cats, onChange }: { fallback: HeroDoc["fallback"]; art: ArticleInfo | null; cats: { slug: string; name: string }[]; onChange: (f: NonNullable<HeroDoc["fallback"]>) => void }) {
  const cat = fallback?.categorySlug || DEFAULT_FALLBACK_CATEGORY;
  return (
    <section data-help="slides.fallback" aria-label="Προεπιλεγμένη ζώνη" className="grid gap-2.5 rounded-xl border border-eu-line bg-white p-3">
      <p className="m-0 inline-flex items-start gap-1.5 text-eu-ink-3 text-[length:var(--fs-12)] max-w-[80ch]">
        <Info className="size-3.5 mt-px shrink-0 text-eu-blue" aria-hidden />
        <span>Όταν δεν τρέχει κανένα slide καμπάνιας, η κεντρική ζώνη δείχνει <b>ένα άρθρο του blog</b> αντί να μείνει άδεια. Το ίδιο άρθρο μπαίνει και στο πλακίδιο «Ο οδηγός της εβδομάδας», πάνω δεξιά, όταν δεν υπάρχει προσφορά ημέρας.</span>
      </p>
      <Field label="Σταθερό άρθρο (προαιρετικό)" help="Αν το ορίσεις, αυτό παίζει πάντα στην προεπιλογή. Αν το αποσύρεις από το blog, πέφτει μόνο του στο νεότερο της κατηγορίας.">
        {fallback?.postSlug ? (
          <div className="flex items-center gap-2 rounded-lg border border-eu-line bg-white px-2.5 py-1.5">
            <span className="relative size-9 shrink-0 rounded bg-eu-surface overflow-hidden">{art?.cover && <Image src={art.cover} alt="" fill sizes="36px" className="object-cover" unoptimized={unopt(art.cover)} />}</span>
            <span className="min-w-0 grid leading-tight">
              <span className="font-bold text-eu-ink text-[length:var(--fs-13)] truncate">{art?.title ?? fallback.postSlug}</span>
              <span className="text-eu-muted text-[length:var(--fs-12)] truncate">{art ? [art.category, art.minutes ? `${art.minutes} λεπτά` : null].filter(Boolean).join(" · ") : "Δεν βρέθηκε — θα παίξει το νεότερο της κατηγορίας."}</span>
            </span>
            <button type="button" onClick={() => onChange({ ...fallback, postSlug: null })} aria-label="Αφαίρεση άρθρου" title="Αφαίρεση" className={`${iconBtn} ml-auto`}><X className="size-4" aria-hidden /></button>
          </div>
        ) : (
          <PostSearch onPick={(a) => onChange({ ...fallback, postSlug: a.slug })} />
        )}
      </Field>
      <Field label="Κατηγορία για το νεότερο άρθρο" help="Από εδώ τραβιέται το άρθρο όταν δεν έχεις ορίσει σταθερό — και πάντα το πλακίδιο «Ο οδηγός της εβδομάδας».">
        <select aria-label="Κατηγορία άρθρων" value={cat} onChange={(e) => onChange({ ...fallback, categorySlug: e.target.value })} className={input}>
          {!cats.some((c) => c.slug === cat) && <option value={cat}>{cat}</option>}
          {cats.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
      </Field>
    </section>
  );
}

function ServicesPanel({ all, chosen, onChange, design, onDesign, canUpload, stickers }: { /** σχεδιασμένο πλακίδιο στη θέση της λίστας· undefined = η λίστα */ design?: HeroTileDesign; onDesign: (d: HeroTileDesign | undefined) => void; canUpload: boolean; stickers: Record<string, StickerParams>; all: { slug: string; title: string; blurb: string }[]; chosen: string[]; onChange: (v: string[]) => void }) {
  const ordered = [...chosen.map((slug) => all.find((x) => x.slug === slug)).filter((x): x is (typeof all)[number] => !!x), ...all.filter((x) => !chosen.includes(x.slug))];
  const move = (slug: string, dir: -1 | 1) => { const i = chosen.indexOf(slug), j = i + dir; if (i < 0 || j < 0 || j >= chosen.length) return; const a = [...chosen]; [a[i], a[j]] = [a[j], a[i]]; onChange(a); };
  const [mode, setMode] = useState<"list" | "design">(design ? "design" : "list");
  const tabs = (
    <div data-help="services.mode" role="tablist" aria-label="Τι δείχνει το πλακίδιο κάτω δεξιά" className="justify-self-start grid grid-cols-2 gap-0.5 rounded-lg bg-eu-surface p-0.5">
      <button type="button" role="tab" aria-selected={mode === "list"} onClick={() => { if (design?.canvas.length && !window.confirm("Το πλακίδιο θα δείχνει ξανά τη λίστα υπηρεσιών και το σχέδιό σου θα σβηστεί. Συνέχεια;")) return; onDesign(undefined); setMode("list"); }} className={`${seg(mode === "list")} px-3 cursor-pointer`}><List className="size-3.5 shrink-0" aria-hidden />Λίστα υπηρεσιών</button>
      <button type="button" role="tab" aria-selected={mode === "design"} onClick={() => setMode("design")} className={`${seg(mode === "design")} px-3 cursor-pointer`}><Brush className="size-3.5 shrink-0" aria-hidden />Δικό σου σχέδιο</button>
    </div>
  );
  if (mode === "design") return (
    <div className="grid gap-2 min-w-0">
      {tabs}
      <p className={`m-0 ${hint} max-w-[80ch]`}>Το σχέδιό σου μπαίνει στη θέση της λίστας υπηρεσιών, κάτω από το πλακίδιο του καταστήματος. Όσο είναι άδειο, φαίνεται η λίστα.</p>
      <div className="grid gap-3 items-start min-w-0 @4xl:grid-cols-[minmax(0,1fr)_minmax(20rem,25rem)]">
        <TileDesigner wide where="κάτω δεξιά" design={design ?? EMPTY_TILE} onChange={onDesign} canUpload={canUpload} stickers={stickers} />
      </div>
    </div>
  );
  return (
    <div className="grid gap-2 min-w-0 max-w-4xl">
      {tabs}
      <p className="m-0 inline-flex items-start gap-1.5 text-eu-ink-3 text-[length:var(--fs-12)] max-w-[80ch]"><Info className="size-3.5 mt-px shrink-0 text-eu-blue" aria-hidden /><span>Τσέκαρε ποιες υπηρεσίες φαίνονται και με ποια σειρά — προτείνονται 3–4. Στον υπολογιστή φαίνονται οι 4 πρώτες σε λίστα· σε tablet και κινητό εναλλάσσονται μία-μία. Χωρίς επιλογή: οι πρώτες 4. Οι τίτλοι/περιγραφές των υπηρεσιών αλλάζουν στις <NextLink href="/admin/ypiresies" className="text-eu-blue font-bold underline">Υπηρεσίες</NextLink>· τα κείμενα του πλακιδίου καταστήματος («Καταστήματα σε όλη την Ελλάδα», «Ένα είναι δίπλα σου») αλλάζουν στα <NextLink href="/admin/cms/copy?g=storeTile" className="text-eu-blue font-bold underline">Κείμενα UI</NextLink>, ομάδα «Πλακίδιο καταστήματος»· ο τίτλος «Υπηρεσίες» πάνω στο πλακίδιο είναι στην ομάδα «Πλακίδιο υπηρεσιών» (ίδια σελίδα).</span></p>
      <div data-help="services.list" className="rounded-xl border border-eu-line bg-white overflow-hidden">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-eu-surface/70 border-b border-eu-line text-[length:var(--fs-12)]">
          <span className="font-bold text-eu-ink-3 mr-auto">Υπηρεσίες</span>
          <span className="text-eu-ink-3 tabular-nums">{chosen.length ? <><b className="text-eu-ink">{chosen.length}</b> επιλεγμένες</> : "Χωρίς επιλογή · οι πρώτες 4"}</span>
        </div>
        <ol className="m-0 p-0 list-none divide-y divide-eu-line-2">
          {ordered.map((x, pos) => {
            const on = chosen.includes(x.slug), idx = chosen.indexOf(x.slug), auto = !chosen.length && pos < 4;
            return (
              <li key={x.slug} className={`flex items-center gap-2 px-3 py-0.5 ${on || auto ? "" : "bg-eu-surface/30"}`}>
                <label className="flex flex-1 min-w-0 items-center gap-2.5 min-h-11 cursor-pointer">
                  <input type="checkbox" className="size-4 shrink-0 accent-eu-navy" checked={on} onChange={(e) => onChange(e.target.checked ? [...chosen, x.slug] : chosen.filter((y) => y !== x.slug))} />
                  <span title={auto ? "Μπαίνει αυτόματα (καμία επιλογή)" : undefined} className={`size-6 shrink-0 grid place-items-center rounded-full text-[length:var(--fs-12)] font-bold tabular-nums ${on ? "bg-eu-navy text-white" : auto ? "border border-dashed border-eu-navy/50 text-eu-navy" : "bg-eu-surface text-eu-muted"}`}>{on ? idx + 1 : auto ? pos + 1 : "–"}</span>
                  <span className="min-w-0 grid leading-tight"><span className={`font-bold text-[length:var(--fs-13)] ${on || auto ? "text-eu-ink" : "text-eu-ink-3"}`}>{x.title}</span><span className="text-eu-muted text-[length:var(--fs-12)] truncate">{x.blurb}</span></span>
                </label>
                {on && <>
                  <button type="button" aria-label={`${x.title}: πιο πάνω`} disabled={idx === 0} onClick={() => move(x.slug, -1)} className={iconBtn}><ArrowUp className="size-4" aria-hidden /></button>
                  <button type="button" aria-label={`${x.title}: πιο κάτω`} disabled={idx === chosen.length - 1} onClick={() => move(x.slug, 1)} className={iconBtn}><ArrowDown className="size-4" aria-hidden /></button>
                </>}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

/**
 * Προεπισκόπηση σε πραγματική κλίμακα: ο hero ζωγραφίζεται στο πλάτος που έχει στο site (880 px υπολογιστής, 390 px
 * κινητό) και μικραίνει ώστε να χωρά στη στήλη και στο ύψος της οθόνης — οι γραμμές του τίτλου σπάνε όπως στο site.
 * Το ύψος βγαίνει από την ΙΔΙΑ αναλογία με το site (5/3): το live hero δεν είναι πάντα 880 px φαρδύ, οπότε μόνο η κοινή
 * αναλογία κάνει την προεπισκόπηση να ταυτίζεται με αυτό που θα δει ο πελάτης σε κάθε οθόνη.
 */
function ScaledPreview({ width, children }: { width: number; children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  // η αρχική κατάσταση (πριν μετρηθεί) είναι με κλάσεις· οι μετρήσεις γράφονται απευθείας στο στοιχείο (CSSOM — το CSP δεν
  // επιτρέπει style attributes στο HTML)
  const w = sx({ width });
  useEffect(() => {
    const o = outer.current, i = inner.current;
    if (!o || !i) return;
    const fit = () => {
      const maxH = Math.max(260, window.innerHeight - 190);
      const scale = Math.min(1, o.clientWidth / width, maxH / Math.max(1, i.offsetHeight));
      const h = i.offsetHeight * scale, left = Math.max(0, (o.clientWidth - width * scale) / 2);
      o.style.height = h ? `${h}px` : "";
      o.style.aspectRatio = h ? "auto" : "";
      o.style.maxHeight = h ? "none" : "";
      i.style.left = `${left}px`;
      i.style.transform = `scale(${scale})`;
      i.style.visibility = h ? "visible" : "hidden";
    };
    const ro = new ResizeObserver(fit);
    ro.observe(o); ro.observe(i);
    window.addEventListener("resize", fit);
    return () => { ro.disconnect(); window.removeEventListener("resize", fit); };
  }, [width]);
  return (
    <div ref={outer} className={`relative w-full overflow-hidden max-h-[60vh] ${width === 880 ? "aspect-[5/3]" : "aspect-[390/640]"}`}>
      {w.node}
      <div ref={inner} className={`@container origin-top-left absolute top-0 left-0 invisible ${w.className}`}>{children}</div>
    </div>
  );
}

type Tab = "text" | "media" | "canvas" | "when";
const TABS: { id: Tab; label: string; icon: typeof Type; fields: SlideIssue["field"][] }[] = [
  { id: "text", label: "Κείμενα", icon: Type, fields: ["title", "primary", "secondary"] },
  { id: "media", label: "Εικόνα", icon: ImagePlus, fields: ["image"] },
  { id: "canvas", label: "Σχεδίαση", icon: Wand2, fields: [] },
  { id: "when", label: "Πότε", icon: CalendarDays, fields: ["dates"] },
];
const tabOf = (issues: SlideIssue[]) => TABS.find((t) => issues.some((i) => t.fields.includes(i.field)))?.id ?? "text";

/** Η φόρμα ενός slide: κεφαλίδα με σειρά / αντίγραφο / διαγραφή και τρεις σύντομες καρτέλες — ποτέ όλα τα πεδία μαζί. */
type SlideCampaign = { id: string; label: string; from: string; to: string };
function SlideForm({ slider, campaigns, s, k, total, issues, showErrors, info, art, tab, onTab, onChange, onMedia, onProduct, onPost, onCutout, onMove, onDuplicate, onRemove, canAdd, canUpload, stickers, canvasSelId, onCanvasSelectId, device, template, onTemplate }: { /** slider προϊόντων του καμβά: στοιχεία καταλόγου και ενημέρωσή τους */ slider: { infos: Record<string, ProductInfo>; onInfo: (id: string, p: ProductInfo) => void }; campaigns: SlideCampaign[]; /** το slide-πρότυπο (null = δεν έχει οριστεί) και ο ορισμός/η αφαίρεσή του */ template: HeroSlideDoc | null; onTemplate: (on: boolean) => void; s: HeroSlideDoc; k: number; total: number; issues: SlideIssue[]; showErrors: boolean; info: ProductInfo | null; art: ArticleInfo | null; onPost: (a: ArticleInfo | null) => void; tab: Tab; onTab: (t: Tab) => void; onChange: (p: Partial<HeroSlideDoc>) => void; onMedia: (m: Media) => void; onProduct: (id: string | null, p?: ProductInfo) => void; onCutout: (url: string | null) => void; onMove: (dir: -1 | 1) => void; onDuplicate: () => void; onRemove: () => void; canAdd: boolean; canUpload: boolean; stickers: Record<string, StickerParams>; canvasSelId: string | null; onCanvasSelectId: (id: string | null) => void; device: Device }) {
  const err = (f: SlideIssue["field"]) => (showErrors ? issues.filter((i) => i.field === f).map((i) => i.message).join(" ") || undefined : undefined);
  const lines = [0, 1, 2].map((j) => s.title[j] ?? "");
  const bullets = [0, 1, 2].map((j) => s.bullets[j] ?? "");
  const setLine = (j: number, v: string) => onChange({ title: lines.map((x, i) => (i === j ? v : x)) });
  const setBullet = (j: number, v: string) => onChange({ bullets: bullets.map((x, i) => (i === j ? v : x)) });
  // το προϊόν του slide ως έτοιμος σύνδεσμος: ένα πάτημα, χωρίς να το ψάξει ξανά στον κατάλογο.
  // Και όταν το προϊόν μπήκε στον καμβά (όχι στην καρτέλα «Εικόνα»), που είναι ο συνηθισμένος τρόπος.
  const canvasProduct = (s.canvas ?? []).map((e) => (e.productId ? slider.infos[e.productId] : null)).find(Boolean) ?? null;
  const prod = info ?? canvasProduct;
  const quick = prod ? { label: `Σελίδα του προϊόντος: ${prod.title.slice(0, 40)}`, href: `/proion/${prod.slug}` } : null;
  const setSecondary = (p: { label?: string; href?: string }) => { const next = { label: s.secondary?.label ?? "", href: s.secondary?.href ?? "", ...p }; onChange({ secondary: next.label || next.href ? next : null }); };
  const st = slideStatus(s, new Date());
  return (
    <div className="grid gap-2.5 min-w-0">
      <div className="flex items-center gap-1 min-w-0">
        <span className="size-6 shrink-0 grid place-items-center rounded-md bg-eu-navy text-white font-bold text-[length:var(--fs-12)] tabular-nums">{k + 1}</span>
        <span className="min-w-0 flex-1 grid leading-tight pl-1">
          <span className="font-bold text-eu-ink text-[length:var(--fs-14)] truncate">{titleOf(s)}</span>
          <span className={`justify-self-start rounded-full px-1.5 text-[length:var(--fs-12)] font-bold whitespace-nowrap ${TONE[st.tone]}`}>{st.label}</span>
        </span>
        <button type="button" aria-label="Νωρίτερα στη σειρά" title="Νωρίτερα στη σειρά" disabled={k <= 0} onClick={() => onMove(-1)} className={iconBtn}><ArrowLeft className="size-4" aria-hidden /></button>
        <button type="button" aria-label="Αργότερα στη σειρά" title="Αργότερα στη σειρά" disabled={k >= total - 1} onClick={() => onMove(1)} className={iconBtn}><ArrowRight className="size-4" aria-hidden /></button>
        <button type="button" aria-label="Αντίγραφο του slide" title={canAdd ? "Αντίγραφο του slide" : `Έως ${MAX_SLIDES} slides`} disabled={!canAdd} onClick={onDuplicate} className={iconBtn}><Copy className="size-4" aria-hidden /></button>
        <button type="button" aria-label="Διαγραφή του slide" title="Διαγραφή" onClick={onRemove} className={`${iconBtn} hover:!bg-eu-red/10 hover:!text-eu-red`}><Trash2 className="size-4" aria-hidden /></button>
      </div>

      <div role="tablist" aria-label="Στοιχεία του slide" className="grid grid-cols-4 gap-0.5 rounded-lg bg-eu-surface p-0.5">
        {TABS.map((t) => {
          const on = tab === t.id, bad = issues.some((i) => t.fields.includes(i.field));
          return (
            <button key={t.id} type="button" role="tab" aria-selected={on} onClick={() => onTab(t.id)} className={`inline-flex items-center justify-center gap-1.5 rounded-md min-h-11 md:min-h-8 font-bold text-[length:var(--fs-13)] ${on ? "bg-white text-eu-navy shadow-sm" : "text-eu-ink-3 hover:text-eu-navy"}`}>
              <t.icon className="size-4" aria-hidden /> {t.label}{bad && <span className="size-1.5 rounded-full bg-eu-red" aria-label="λείπουν στοιχεία" />}
            </button>
          );
        })}
      </div>

      {tab === "text" && (
        <div role="tabpanel" className="grid gap-2.5">
          <Field label="Μικρός τίτλος" help="Η ετικέτα, π.χ. «Φθινόπωρο 2026 · ψυγεία»."><Counted aria-label="Μικρός τίτλος" max={60} value={s.kicker} onChange={(v) => onChange({ kicker: v })} /></Field>
          <Field label="Χρώμα απόχρωσης" help="Το φόντο της ετικέτας και του κύριου κουμπιού. Χωρίς επιλογή: το κίτρινο branding.">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button type="button" onClick={() => onChange({ accentColor: null })} aria-label="Το κίτρινο branding" title="Το κίτρινο branding" className={`size-7 rounded-md border-2 grid place-items-center bg-eu-yellow ${!s.accentColor ? "border-eu-navy" : "border-white"}`}>{!s.accentColor && <Check className="size-4 text-eu-navy" aria-hidden />}</button>
              {["#122a58", "#de3220", "#1e7b3c", "#ffffff"].map((c) => {
                const sw = sx({ background: c });
                return <button key={c} type="button" onClick={() => onChange({ accentColor: c })} aria-label={c} className={`size-7 rounded-md border-2 ${sw.className} ${(s.accentColor ?? "").toLowerCase() === c ? "border-eu-navy" : "border-white"}`}>{sw.node}</button>;
              })}
              <input type="color" aria-label="Προσαρμοσμένη απόχρωση" value={s.accentColor ?? "#f1c400"} onChange={(e) => onChange({ accentColor: e.target.value })} className="size-7 rounded-md border border-eu-line p-0" />
            </div>
          </Field>
          <Field label="Μεγάλος τίτλος · έως 3 σύντομες γραμμές" error={err("title")}>
            <div className="grid gap-1">{lines.map((v, j) => <Counted key={j} aria-label={`Γραμμή ${j + 1}`} placeholder={`Γραμμή ${j + 1}`} max={40} value={v} onChange={(x) => setLine(j, x)} />)}</div>
            {s.hide?.includes("title") && <span data-help="slides.title-name" className={hint}>Ο τίτλος είναι κρυμμένος πάνω στο slide. Ό,τι γράψεις εδώ γίνεται μόνο το όνομα του slide στη λίστα (αντί για «Χωρίς τίτλο»).</span>}
          </Field>
          <Field label="Κείμενο">
            <span className="relative block group">
              <textarea aria-label="Κείμενο" rows={3} className={`${input} py-1.5 pr-14 leading-snug resize-y`} maxLength={300} value={s.body} onChange={(e) => onChange({ body: e.target.value })} />
              <span aria-hidden className={`absolute right-2.5 bottom-2 tabular-nums text-[length:var(--fs-12)] ${s.body.length >= 240 ? "text-eu-amber font-bold" : "text-eu-muted opacity-0 group-focus-within:opacity-100"}`}>{s.body.length}/300</span>
            </span>
          </Field>
          <Field label="Κουμπί" error={err("primary")}>
            <div className="grid gap-1"><Counted aria-label="Κείμενο κουμπιού" placeholder="Δες τα ψυγεία" max={60} value={s.primary.label} onChange={(v) => onChange({ primary: { ...s.primary, label: v } })} /><SiteLinkInput label="Σύνδεσμος" inputClass={`${input} font-mono`} value={s.primary.href} onChange={(v) => onChange({ primary: { ...s.primary, href: v } })} quick={quick} /></div>
          </Field>
          <details className="group rounded-lg border border-eu-line" open={!!s.secondary || bullets.some(Boolean) || !!err("secondary")}>
            <summary className="cursor-pointer list-none px-2.5 min-h-11 md:min-h-9 flex items-center gap-1.5 font-bold text-eu-ink-2 text-[length:var(--fs-13)]"><Plus className="size-3.5 group-open:rotate-45 transition-transform" aria-hidden /> Δεύτερο κουμπί, σημεία</summary>
            <div className="grid gap-2.5 px-2.5 pb-2.5">
              <Field label="Δεύτερο κουμπί" help="Κενό = χωρίς δεύτερο κουμπί." error={err("secondary")}>
                <div className="grid gap-1"><Counted aria-label="Κείμενο δεύτερου κουμπιού" placeholder="Οδηγός επιλογής" max={60} value={s.secondary?.label ?? ""} onChange={(v) => setSecondary({ label: v })} /><SiteLinkInput label="Σύνδεσμος" inputClass={`${input} font-mono`} value={s.secondary?.href ?? ""} onChange={(v) => setSecondary({ href: v })} quick={quick} /></div>
              </Field>
              <Field label="Σημεία κάτω από τα κουμπιά" help="Έως 3, π.χ. «Παραλαβή σε 2 ώρες».">
                <div className="grid gap-1">{bullets.map((v, j) => <Counted key={j} aria-label={`Σημείο ${j + 1}`} placeholder={`Σημείο ${j + 1}`} max={40} value={v} onChange={(x) => setBullet(j, x)} />)}</div>
              </Field>
            </div>
          </details>
        </div>
      )}

      {tab === "media" && (
        <div role="tabpanel" className="grid gap-3">
          <MediaRow title="Φωτογραφία φόντου" help="Οριζόντια, ≥ 1600 px πλάτος." url={s.image.url || null} onPick={() => onMedia("image")} error={err("image")}>
            <Counted aria-label="Τι δείχνει η φωτογραφία" placeholder="Τι δείχνει η φωτογραφία (για αναγνώστες οθόνης και Google)" max={160} value={s.image.alt} onChange={(v) => onChange({ image: { ...s.image, alt: v } })} />
          </MediaRow>
          <PostField s={s} art={art} onPick={onPost} onClear={() => onPost(null)} />
          {!s.postSlug && <ProductField s={s} info={info} onPick={(id, p) => onProduct(id, p)} onClear={() => onProduct(null)} onCutout={onCutout} />}
          <details className="group rounded-lg border border-eu-line" open={!!s.imageMobile || !!s.video}>
            <summary className="cursor-pointer list-none px-2.5 min-h-11 md:min-h-9 flex items-center gap-1.5 font-bold text-eu-ink-2 text-[length:var(--fs-13)]"><Plus className="size-3.5 group-open:rotate-45 transition-transform" aria-hidden /> Φωτογραφία κινητού, βίντεο</summary>
            <div className="grid gap-3 px-2.5 pb-2.5">
              <MediaRow title="Φωτογραφία για κινητά" help="Κάθετη. Χωρίς αυτήν το κινητό κόβει την οριζόντια — δες την προεπισκόπηση «Κινητό»." url={s.imageMobile?.url ?? null} onPick={() => onMedia("imageMobile")} onClear={() => onChange({ imageMobile: null })} />
              <MediaRow title="Βίντεο φόντου" help="Σύντομο mp4 χωρίς ήχο· η φωτογραφία μένει για αργές συνδέσεις." url={s.video?.url ?? null} video onPick={() => onMedia("video")} onClear={() => onChange({ video: null })} />
            </div>
          </details>
        </div>
      )}

      {tab === "canvas" && (
        <div data-help="slides.canvas" role="tabpanel" className="grid gap-2">
          <p className="m-0 inline-flex items-start gap-1.5 text-eu-ink-3 text-[length:var(--fs-12)] max-w-[80ch]"><Info className="size-3.5 mt-px shrink-0 text-eu-blue" aria-hidden /><span>Πρόσθεσε κείμενο, εικόνα, βίντεο, προϊόν ή sticker — εμφανίζονται πάνω στην ίδια την προεπισκόπηση από πάνω· κλίκαρε, σύρε, άλλαξε μέγεθος/πλαίσιο και περιστροφή απευθείας εκεί.</span></p>
          <div data-help="slides.canvas-template" className="flex flex-wrap items-center gap-2 rounded-xl border border-eu-line bg-white px-3 py-2">
            <LayoutTemplate className="size-4 shrink-0 text-eu-ink-3" aria-hidden />
            {template?.id === s.id ? <>
              <span className="font-bold text-eu-navy text-[length:var(--fs-13)]">Αυτό το slide είναι το πρότυπο</span>
              <button type="button" onClick={() => onTemplate(false)} className="rounded-full border border-eu-line px-3 min-h-11 md:min-h-8 font-bold text-eu-ink-2 text-[length:var(--fs-12)] hover:border-eu-navy cursor-pointer">Να μην είναι</button>
              <span className="basis-full text-eu-ink-3 text-[length:var(--fs-12)]">Κάθε νέο slide ξεκινά με τα ίδια στοιχεία στην ίδια θέση. Στα υπόλοιπα πάτα «Στήσ&apos; το όπως το πρότυπο».</span>
            </> : <>
              <button type="button" onClick={() => onTemplate(true)} className="rounded-full border border-eu-line px-3 min-h-11 md:min-h-8 font-bold text-eu-navy text-[length:var(--fs-12)] hover:border-eu-navy cursor-pointer">Όρισε ως πρότυπο</button>
              {template && <button type="button" onClick={() => { if (!s.canvas?.length || window.confirm("Τα στοιχεία που έχει τώρα αυτό το slide στη «Σχεδίαση» θα αντικατασταθούν με του προτύπου. Συνέχεια;")) { onCanvasSelectId(null); onChange(templateLayout(template)); } }} className="rounded-full bg-eu-navy px-3 min-h-11 md:min-h-8 font-bold text-white text-[length:var(--fs-12)] hover:bg-eu-blue cursor-pointer">Στήσ&apos; το όπως το πρότυπο</button>}
              <span className="basis-full text-eu-ink-3 text-[length:var(--fs-12)]">{template ? `Πρότυπο: «${template.title.filter(Boolean).join(" ") || "slide χωρίς τίτλο"}». Παίρνεις τα στοιχεία, τα σβησμένα μέρη και το φόντο του· τα κείμενα και η φωτογραφία αυτού του slide μένουν.` : "Με πρότυπο, τα νέα slides ξεκινούν με τα ίδια στοιχεία στην ίδια θέση."}</span>
            </>}
          </div>
          <HeroCanvasEditor quick={quick} slider={slider} campaign={{ id: s.campaignId ?? null }} part="tools" hide={s.hide ?? []} onHide={(hide) => onChange({ hide })} bgColor={s.bgColor ?? null} onBgColor={(bgColor) => onChange({ bgColor })} elements={s.canvas ?? []} onChange={(canvas) => onChange({ canvas })} canUpload={canUpload} stickers={stickers} selId={canvasSelId} onSelectId={onCanvasSelectId} device={device} />
        </div>
      )}

      {tab === "when" && (
        <div role="tabpanel" className="grid gap-2">
          <div data-help="slides.campaign">
            <Field label="Καμπάνια" help={(() => { const c = campaigns.find((x) => x.id === s.campaignId); return c ? `Ημέρες καμπάνιας: ${c.from.split("-").reverse().join("/")} – ${c.to.split("-").reverse().join("/")}. Το slide τις πήρε· άλλαξέ τες από κάτω αν θέλεις.` : "Διάλεξε καμπάνια και το slide παίρνει τις ημέρες της. Στη λίστα πάνω φιλτράρεις ανά καμπάνια."; })()}>
              <select className={input} value={s.campaignId ?? ""} onChange={(e) => { const c = campaigns.find((x) => x.id === e.target.value); onChange(c ? { campaignId: c.id, permanent: false, from: c.from, to: c.to } : { campaignId: null }); }}>
                <option value="">Καμία</option>
                {s.campaignId && !campaigns.some((c) => c.id === s.campaignId) && <option value={s.campaignId}>Καμπάνια που αρχειοθετήθηκε</option>}
                {campaigns.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid divide-y divide-eu-line-2 rounded-lg border border-eu-line px-2.5">
            <Toggle on={s.active} onChange={(v) => onChange({ active: v })} title="Ενεργό" desc="Ανενεργό = μένει εδώ, δεν φαίνεται στο site και δεν ελέγχεται." />
            <Toggle on={s.permanent} onChange={(v) => onChange({ permanent: v, ...(v ? { from: null, to: null } : {}) })} title="Μόνιμο (εφεδρικό)" desc="Χωρίς ημερομηνίες· βγαίνει μόνο όταν δεν υπάρχει άλλο ενεργό slide, ώστε η αρχική να μην είναι ποτέ άδεια." />
          </div>
          {!s.permanent && (
            <div className="grid gap-2 grid-cols-2">
              <Field label="Από" help="Κενό = από τώρα" error={err("dates")}><input type="date" className={input} value={s.from ?? ""} onChange={(e) => onChange({ from: e.target.value || null })} /></Field>
              <Field label="Έως (και)" help="Κενό = χωρίς λήξη"><input type="date" className={input} value={s.to ?? ""} onChange={(e) => onChange({ to: e.target.value || null })} /></Field>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function HeroSlidesEditor({ campaigns = [], initial, published: pub0, publishedAt: pubAt, products: p0, settings, canUpload, services: allServices, embedded = false, initialSection, autoToday }: { /** καμπάνιες για δέσιμο slide ↔ καμπάνια, με τις ημέρες τους */ campaigns?: SlideCampaign[]; embedded?: boolean; initial: HeroDoc; published: HeroDoc | null; publishedAt: string | null; products: Record<string, ProductInfo>; settings: Settings; canUpload: boolean; services: { slug: string; title: string; blurb: string }[]; /** άνοιγμα απευθείας σε καρτέλα, π.χ. από τη live προεπισκόπηση ζωνών */ initialSection?: "deal" | "services"; /** τι δείχνει ΤΩΡΑ η σημερινή αυτόματη επιλογή — για να φαίνεται στον πίνακα αντί για σκέτο «Αυτόματα» */ autoToday?: { title: string; image: string | null; manual: boolean; price: number | null; wasPrice: number | null } | null }) {
  const [section, setSection] = useState<"slides" | "deal" | "services" | "fallback">(initialSection ?? "slides");
  const [doc, setDoc] = useState<HeroDoc>(initial);
  const [savedJson, setSavedJson] = useState(() => stable(initial));
  const [pubJson, setPubJson] = useState(() => (pub0 ? stable(normalizeDoc(pub0)) : null));
  const [publishedAt, setPublishedAt] = useState(pubAt);
  const [products, setProducts] = useState(p0);
  // τα άρθρα που αναφέρουν τα slides και η προεπιλογή — μία ανάγνωση, για τίτλο/φωτογραφία στην προεπισκόπηση
  const [posts, setPosts] = useState<Record<string, ArticleInfo>>({});
  const [blogCats, setBlogCats] = useState<{ slug: string; name: string }[]>([]);
  const [stickers, setStickers] = useState<Record<string, StickerParams>>({});
  useEffect(() => { let on = true; void stickerOptions().then((opts) => { if (on) setStickers(Object.fromEntries(opts.map((o) => [o.key, o.params]))); }).catch(() => {}); return () => { on = false; }; }, []);
  useEffect(() => { let on = true; void heroBlogCategoriesAction().then((c) => { if (on) setBlogCats(c); }).catch(() => {}); return () => { on = false; }; }, []);
  const wanted = [...new Set([...doc.slides.map((x) => x.postSlug), doc.fallback?.postSlug, ...(doc.deals ?? []).map((d) => d.postSlug)].filter((x): x is string => !!x))].filter((sl) => !(sl in posts));
  useEffect(() => {
    if (!wanted.length) return;
    let on = true;
    void heroPostsBySlugAction(wanted).then((rows) => { if (on) setPosts((m) => ({ ...m, ...Object.fromEntries(wanted.map((sl) => [sl, rows.find((r) => r.slug === sl)])) as Record<string, ArticleInfo> })); }).catch(() => {});
    return () => { on = false; };
  }, [wanted.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const [selId, setSelId] = useState<string | null>(initial.slides[0]?.id ?? null);
  const [canvasSelId, setCanvasSelId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("text");
  const [tried, setTried] = useState(false);
  const [showIssues, setShowIssues] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [picker, setPicker] = useState<{ id: string; field: Media } | null>(null);
  const [device, setDevice] = useState<Device>("desktop");
  const [big, setBig] = useState(false);
  const [drag, setDrag] = useState<{ id: string; over: number | null } | null>(null);
  const [pending, start] = useTransition();
  const now = useMemo(() => new Date(), []);

  const dirty = stable(doc) !== savedJson;
  const published = pubJson != null;
  const draftDiffers = !published || stable(normalizeDoc(doc)) !== pubJson;
  const issues = useMemo(() => validateDoc(doc), [doc]);
  const issueList = doc.slides.flatMap((s, k) => (issues[s.id] ?? []).map((i) => ({ s, k, i })));
  const onSite = doc.slides.filter((s) => slideStatus(s, now).tone === "live");
  const fallback = onSite.length ? [] : doc.slides.filter((s) => slideStatus(s, now).tone === "permanent");

  // προειδοποίηση πριν φύγεις με μη αποθηκευμένες αλλαγές· ⌘/Ctrl+S = αποθήκευση πρόχειρου
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);
  const saveRef = useRef<() => void>(() => {});
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveRef.current(); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  useEffect(() => { if (!msg?.ok) return; const t = setTimeout(() => setMsg(null), 6000); return () => clearTimeout(t); }, [msg]);
  /** αλλαγή επιλεγμένου slide: η επιλογή στοιχείου του καμβά είναι ανά slide, δεν ακολουθεί */
  const selectSlide = (id: string | null) => { setSelId(id); setCanvasSelId(null); };

  const patch = (id: string, p: Partial<HeroSlideDoc>) => setDoc((d) => ({ ...d, slides: d.slides.map((s) => (s.id === id ? { ...s, ...p } : s)) }));
  const setDeal = (day: string, e: Omit<HeroDeal, "day"> | null, extra?: { product?: ProductInfo & { id: string }; post?: ArticleInfo }) => {
    if (extra?.product) setProducts((m) => ({ ...m, [extra.product!.id]: extra.product! }));
    if (extra?.post) setPosts((m) => ({ ...m, [extra.post!.slug]: extra.post! }));
    setDoc((d) => ({ ...d, deals: [...(d.deals ?? []).filter((x) => x.day !== day), ...(e ? [{ day, ...e }] : [])].sort((a, b) => a.day.localeCompare(b.day)) }));
  };
  const moveTo = (id: string, to: number) => setDoc((d) => {
    const i = d.slides.findIndex((s) => s.id === id);
    if (i < 0 || to < 0 || to >= d.slides.length || to === i) return d;
    const a = [...d.slides]; const [x] = a.splice(i, 1); a.splice(to, 0, x);
    return { ...d, slides: a };
  });
  const remove = (id: string) => {
    if (!confirm("Διαγραφή του slide; Φεύγει από το site με την επόμενη δημοσίευση.")) return;
    const i = doc.slides.findIndex((s) => s.id === id), rest = doc.slides.filter((s) => s.id !== id);
    setDoc((d) => ({ ...d, slides: rest })); selectSlide(rest[Math.min(i, rest.length - 1)]?.id ?? null);
  };
  const tpl = doc.slides.find((x) => x.id === doc.templateId) ?? null;
  const [showOld, setShowOld] = useState(false); // όσα έληξαν ή είναι ανενεργά δεν φαίνονται: τα βγάζει το κουμπί «Δείξε…» δίπλα
  /** φίλτρο λίστας: "" = όλες, "-" = χωρίς καμπάνια, αλλιώς id καμπάνιας */
  const [camp, setCamp] = useState("");
  const inCamp = (x: HeroSlideDoc) => !camp || (camp === "-" ? !x.campaignId : x.campaignId === camp);
  const usedCamps = campaigns.filter((c) => doc.slides.some((x) => x.campaignId === c.id));
  const isOld = (x: HeroSlideDoc) => ["off", "ended"].includes(slideStatus(x, now).tone);
  const oldCount = doc.slides.filter((x) => inCamp(x) && isOld(x)).length;
  const add = () => { const c = campaigns.find((x) => x.id === camp); const s: HeroSlideDoc = { ...emptySlide(), ...(tpl ? templateLayout(tpl) : {}), ...(c ? { campaignId: c.id, permanent: false, from: c.from, to: c.to } : {}) }; setDoc((d) => ({ ...d, slides: [...d.slides, s] })); selectSlide(s.id); setTab("text"); setSection("slides"); };
  const duplicate = (src: HeroSlideDoc) => {
    const c: HeroSlideDoc = { ...structuredClone(src), id: emptySlide().id };
    setDoc((d) => { const i = d.slides.findIndex((s) => s.id === src.id); const a = [...d.slides]; a.splice(i + 1, 0, c); return { ...d, slides: a }; });
    selectSlide(c.id);
    setShowOld(true); // αλλιώς αντίγραφο ανενεργού slide κρύβεται μόλις διαλέξεις άλλο και μοιάζει χαμένο
    setMsg({ ok: true, text: "Έγινε αντίγραφο, δίπλα στο αρχικό. Άλλαξέ το και πάτα «Δημοσίευση» για να βγει στο site." });
  };
  const loaded = (d: HeroDoc) => { setDoc(d); setSavedJson(stable(d)); };
  const goIssue = (id: string, list: SlideIssue[]) => { setSection("slides"); selectSlide(id); setTab(tabOf(list)); setTried(true); };

  const save = () => { if (!dirty || pending) return; start(async () => { const r = await saveHeroAction(doc); loaded(r.doc); setMsg({ ok: true, text: "Αποθηκεύτηκε ως πρόχειρο. Το site αλλάζει μόνο με «Δημοσίευση»." }); }); };
  saveRef.current = save;
  // αυτόματη αποθήκευση πρόχειρου 2″ μετά την τελευταία αλλαγή: αντίγραφο ή αλλαγή δεν χάνεται αν κλείσεις το πάνελ. Το site αλλάζει μόνο με «Δημοσίευση».
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => { const sent = doc; saveHeroAction(sent).then(() => setSavedJson(stable(sent))).catch(() => setMsg({ ok: false, text: "Η αυτόματη αποθήκευση απέτυχε. Πάτα «Αποθήκευση»." })); }, 2000);
    return () => clearTimeout(t);
  }, [doc, dirty]);
  const publish = () => {
    setTried(true);
    const first = Object.keys(issues)[0];
    if (first) { goIssue(first, issues[first]); setShowIssues(true); setMsg({ ok: false, text: `${issueList.length === 1 ? "Ένα στοιχείο θέλει" : `${issueList.length} στοιχεία θέλουν`} διόρθωση πριν τη δημοσίευση.` }); return; }
    if (!confirm(`Δημοσίευση; Οι επισκέπτες θα δουν αμέσως ${onSite.length === 1 ? "1 ενεργό slide" : `${onSite.length || fallback.length} slides`} στην αρχική.`)) return;
    start(async () => {
      const r = await publishHeroAction(doc);
      if (!r.ok) { const id = Object.keys(r.issues)[0]; if (id) goIssue(id, r.issues[id]); setMsg({ ok: false, text: "Κάποια στοιχεία θέλουν διόρθωση." }); return; }
      loaded(r.doc); setPubJson(stable(normalizeDoc(r.doc))); setPublishedAt(r.publishedAt); setTried(false); setShowIssues(false);
      setMsg({ ok: true, text: "Δημοσιεύτηκε — το βλέπουν τώρα οι επισκέπτες." });
    });
  };
  const revert = () => { if (confirm("Ακύρωση όλων των αλλαγών; Το πρόχειρο γυρίζει σε ό,τι δείχνει τώρα το site.")) start(async () => { const r = await revertHeroAction(); loaded(r.doc); setTried(false); selectSlide(r.doc.slides[0]?.id ?? null); setMsg({ ok: true, text: "Το πρόχειρο γύρισε στο δημοσιευμένο." }); }); };

  const sel = doc.slides.find((s) => s.id === selId) ?? null;
  const selIdx = sel ? doc.slides.indexOf(sel) : -1;
  const info = sel?.productId ? products[sel.productId] ?? null : null;
  const art = sel?.postSlug ? posts[sel.postSlug] ?? null : null;
  const preview = sel ? toHeroSlide(art ? withArticle(sel, art) : sel, info, stickers, art, products) : null;
  const shown = preview && device === "mobile" ? { ...preview, image: preview.imageMobile ?? preview.image, imageMobile: undefined } : preview;
  const when = publishedAt ? new Date(publishedAt).toLocaleString("el-GR", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : null;
  const status = dirty ? (["incomplete", "Μη αποθηκευμένες αλλαγές"] as const) : !published ? (["off", "Δεν έχει δημοσιευτεί"] as const) : draftDiffers ? (["incomplete", "Πρόχειρο με αλλαγές"] as const) : (["live", `Δημοσιευμένο${when ? ` · ${when}` : ""}`] as const);
  const dealsSet = (doc.deals ?? []).filter((d) => d.day >= athensDay(now)).length;
  const canAdd = doc.slides.length < MAX_SLIDES;

  const onDrop = (to: number) => { if (drag) moveTo(drag.id, to); setDrag(null); };

  return (
    <div className="@container grid gap-3 min-w-0">
      {/* λεπτή σταθερή κεφαλίδα: τι, κατάσταση, έλεγχος, αποθήκευση, δημοσίευση */}
      <div data-help="slides.header" className={`@md:sticky top-0 z-30 -mx-4 -mt-4 px-4 py-2 ${embedded ? "@md:-mx-5 @md:-mt-5 @md:px-5" : "@md:-mx-6 @md:-mt-6 @md:px-6"} bg-eu-surface/95 backdrop-blur border-b border-eu-line grid gap-2`}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {/* επιστροφή: τα slides είναι ζώνη της αρχικής, και από τη σελίδα τους δεν υπήρχε δρόμος πίσω (στο πάνελ τη δίνει το κουμπί «Ζώνες αρχικής») */}
          {!embedded && <NextLink href="/admin/cms/home" className="inline-flex items-center gap-1 rounded-full px-2.5 min-h-11 md:min-h-9 font-bold text-eu-ink-2 text-[length:var(--fs-13)] hover:bg-white hover:text-eu-navy"><ArrowLeft className="size-4" aria-hidden /> Ζώνες αρχικής</NextLink>}
          <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-20)] inline-flex items-center gap-2"><GalleryHorizontal className="size-5 text-eu-blue" aria-hidden /> Hero slides</h2>
          <span data-help="slides.autosave" className="contents"><StatusPill status={status[0]} text={status[1]} /></span>
          {published && <a href="/" target="_blank" rel="noopener noreferrer" aria-label="Η αρχική στο site" title="Στο site" className="inline-flex items-center gap-1 rounded-full px-2.5 min-h-11 md:min-h-9 font-bold text-eu-ink-3 text-[length:var(--fs-13)] hover:bg-white"><span className="hidden @md:inline">Στο site</span> <ExternalLink className="size-3.5" aria-hidden /></a>}
          <div className="w-full @3xl:w-auto @3xl:ml-auto grid grid-flow-col auto-cols-fr @3xl:flex items-center gap-1.5">
            {published && draftDiffers && <button type="button" onClick={revert} disabled={pending} title="Το πρόχειρο γυρίζει σε ό,τι δείχνει τώρα το site" className={chip}><RotateCcw className="size-4 hidden @sm:block" aria-hidden /> Ακύρωση</button>}
            <button data-help="slides.check" type="button" onClick={() => setShowIssues((x) => !x)} aria-expanded={showIssues} title="Έλεγχος πριν τη δημοσίευση" className={`${chip} ${issueList.length ? "!border-eu-red text-eu-red" : "!border-eu-green/50 text-eu-green"}`}>{issueList.length ? <CircleAlert className="size-4 shrink-0" aria-hidden /> : <Check className="size-4 shrink-0" aria-hidden />}<span className="truncate">{issueList.length ? `${issueList.length} για διόρθωση` : "Έτοιμο"}</span></button>
            <button type="button" onClick={save} disabled={pending || !dirty} title="Αποθήκευση πρόχειρου (⌘S)" className={`${chip} !border-eu-navy text-eu-navy`}>{pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4 hidden @sm:block" aria-hidden />} Αποθήκευση</button>
            <button data-help="slides.publish" type="button" onClick={publish} disabled={pending || (!dirty && !draftDiffers)} className="inline-flex items-center gap-1.5 rounded-full bg-eu-navy text-white font-bold text-[length:var(--fs-13)] px-4 min-h-11 md:min-h-9 hover:bg-eu-blue disabled:opacity-45 justify-center whitespace-nowrap"><Send className="size-4 hidden @sm:block" aria-hidden />{dirty || draftDiffers ? "Δημοσίευση" : <><span className="@md:hidden">Δημοσιευμένο</span><span className="hidden @md:inline">Χωρίς αλλαγές</span></>}</button>
          </div>
        </div>
        {msg && <div className="relative"><ResultBanner ok={msg.ok}><span role="status" className="block pr-8">{msg.text}</span></ResultBanner><button type="button" onClick={() => setMsg(null)} aria-label="Κλείσιμο" className="absolute top-1 right-1 size-10 grid place-items-center rounded-full text-eu-muted hover:bg-white/60"><X className="size-4" aria-hidden /></button></div>}
        {showIssues && (
          issueList.length ? (
            <ul className="m-0 p-0 list-none grid gap-0.5 max-h-[40vh] overflow-y-auto rounded-xl bg-white border border-eu-line p-1.5">
              {issueList.map(({ s, k, i }, n) => (
                <li key={n}><button type="button" onClick={() => goIssue(s.id, [i])} className="w-full text-left flex items-start gap-2 rounded-lg px-2 py-1.5 min-h-11 md:min-h-9 hover:bg-eu-surface"><CircleAlert className="size-4 mt-0.5 shrink-0 text-eu-red" aria-hidden /><span className="text-[length:var(--fs-13)]"><b>Slide {k + 1} · {titleOf(s)}:</b> {i.message}</span></button></li>
              ))}
            </ul>
          ) : <p className="m-0 rounded-xl bg-white border border-eu-line px-3 py-2 text-eu-green font-bold text-[length:var(--fs-13)] inline-flex items-center gap-1.5"><Check className="size-4" aria-hidden /> Όλα τα ενεργά slides έχουν τίτλο, φωτογραφία με περιγραφή και κουμπί με σωστό σύνδεσμο.</p>
        )}
        {/* τρεις ζώνες του hero (κεντρική, πάνω δεξιά, κάτω δεξιά) — το σχηματάκι δείχνει ποια */}
        <div data-help="slides.sections" role="tablist" aria-label="Ζώνες του hero" className="grid grid-cols-[auto_minmax(0,1fr)_auto] @md:flex gap-0.5 rounded-lg bg-white/70 border border-eu-line p-0.5 @md:justify-self-start">
          {([["slides", "Κεντρική ζώνη", `${doc.slides.length} slides`], ["deal", "Πάνω δεξιά", `${dealsSet}/14 μέρες`], ["services", "Κάτω δεξιά", doc.servicesDesign?.canvas.length ? "δικό σου σχέδιο" : `${(doc.services ?? []).length || 4} υπηρεσίες`], ["fallback", "Προεπιλογή", doc.fallback?.postSlug ? "σταθερό άρθρο" : "νεότερο άρθρο"]] as const).map(([id, label, n]) => (
            <button key={id} type="button" role="tab" aria-selected={section === id} onClick={() => setSection(id)} className={`inline-flex items-center justify-center gap-1.5 rounded-md min-h-11 md:min-h-8 px-1.5 @md:px-2.5 font-bold text-[length:var(--fs-13)] min-w-0 ${section === id ? "bg-eu-navy text-white" : "text-eu-ink-3 hover:text-eu-navy hover:bg-white"}`}>
              <HeroZoneGlyph zone={id} active={section === id} /><span className="truncate">{label}</span><span className={`hidden @sm:inline tabular-nums text-[length:var(--fs-12)] ${section === id ? "text-white/75" : "text-eu-muted"}`}>{n}</span>
            </button>
          ))}
        </div>
      </div>

      {section === "deal" && <DealsPanel stickers={stickers} deals={doc.deals ?? []} products={products} posts={posts} onSet={setDeal} autoToday={autoToday} canUpload={canUpload} />}
      {section === "services" && <ServicesPanel all={allServices} chosen={doc.services ?? []} onChange={(v) => setDoc((d) => ({ ...d, services: v }))} design={doc.servicesDesign} onDesign={(v) => setDoc((d) => ({ ...d, servicesDesign: v }))} canUpload={canUpload} stickers={stickers} />}
      {section === "fallback" && <FallbackPanel fallback={doc.fallback} art={doc.fallback?.postSlug ? posts[doc.fallback.postSlug] ?? null : null} cats={blogCats} onChange={(f) => setDoc((d) => ({ ...d, fallback: f }))} />}

      {section === "slides" && <>
        {/* σειρά προβολής: όλα με μια ματιά, σύρσιμο για αλλαγή σειράς */}
        <section data-help="slides.strip" aria-label="Slides με τη σειρά προβολής" className="grid gap-1.5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[length:var(--fs-12)]">
            <span className="font-bold text-eu-ink-2">Σειρά προβολής</span>
            <span className="text-eu-ink-3">{onSite.length ? <><b className="text-eu-green">{onSite.length}</b> στο site τώρα</> : fallback.length ? <>Κανένα με ημερομηνίες τώρα · φαίνεται το μόνιμο</> : <b className="text-eu-red">Κανένα ενεργό τώρα — η αρχική μένει χωρίς hero</b>}</span>
            <span className="hidden md:inline text-eu-muted">Σύρε μια κάρτα για να αλλάξεις σειρά.</span>
            {usedCamps.length > 0 && (
              <select data-help="slides.campaign-filter" aria-label="Δείξε slides καμπάνιας" value={camp} onChange={(e) => setCamp(e.target.value)} className="ml-auto rounded-full border border-eu-line bg-white px-3 min-h-11 md:min-h-8 font-bold text-eu-ink-2 text-[length:var(--fs-12)] cursor-pointer">
                <option value="">Όλες οι καμπάνιες</option>
                {usedCamps.map((c) => <option key={c.id} value={c.id}>{c.label} ({doc.slides.filter((x) => x.campaignId === c.id).length})</option>)}
                <option value="-">Χωρίς καμπάνια ({doc.slides.filter((x) => !x.campaignId).length})</option>
              </select>
            )}
            {!camp && oldCount > 0 && <button data-help="slides.old" type="button" aria-pressed={showOld} onClick={() => setShowOld(!showOld)} className={`${usedCamps.length ? "" : "ml-auto"} rounded-full border px-3 min-h-11 md:min-h-8 font-bold cursor-pointer text-[length:var(--fs-12)] ${showOld ? "border-eu-navy bg-eu-chip text-eu-navy" : "border-eu-line text-eu-ink-2 hover:border-eu-navy"}`}>{showOld ? "Κρύψε" : "Δείξε"} όσα έληξαν ή είναι ανενεργά ({oldCount})</button>}
          </div>
          <ol className="m-0 p-0 list-none grid gap-1.5 [grid-template-columns:repeat(auto-fill,minmax(min(100%,13rem),1fr))]">
            {doc.slides.map((s, k) => {
              const st = slideStatus(s, now), on = s.id === selId, bad = !!issues[s.id]?.length, over = drag?.over === k && drag.id !== s.id;
              // παλιές καμπάνιες και ανενεργά μένουν στο έγγραφο αλλά όχι μπροστά σου· το επιλεγμένο φαίνεται πάντα
              if (!on && (!inCamp(s) || (!showOld && !camp && isOld(s)))) return null;
              return (
                <li key={s.id} draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; setDrag({ id: s.id, over: null }); }} onDragEnd={() => setDrag(null)}
                  onDragOver={(e) => { if (!drag) return; e.preventDefault(); if (drag.over !== k) setDrag({ ...drag, over: k }); }} onDrop={(e) => { e.preventDefault(); onDrop(k); }}
                  className={`relative rounded-lg ${drag?.id === s.id ? "opacity-40" : ""} ${over ? "outline-2 outline-dashed outline-eu-blue outline-offset-2" : ""}`}>
                  <button type="button" onClick={() => selectSlide(s.id)} aria-current={on} className={`w-full text-left flex items-center gap-2 rounded-lg border bg-white p-1 pr-2 min-h-11 ${on ? "border-eu-navy ring-1 ring-eu-navy" : "border-eu-line hover:border-eu-navy/50"}`}>
                    <span className="relative h-10 w-16 shrink-0 rounded-md overflow-hidden bg-eu-navy">
                      {s.image.url && <Image src={s.image.url} alt="" fill sizes="64px" className="object-cover opacity-70" unoptimized={unopt(s.image.url)} />}
                      <span className="absolute left-0.5 top-0.5 rounded bg-white/90 px-1 text-[length:var(--fs-12)] leading-tight font-bold text-eu-navy tabular-nums">{k + 1}</span>
                    </span>
                    <span className="min-w-0 grid leading-tight gap-0.5">
                      <span className="font-bold text-eu-ink truncate text-[length:var(--fs-12)]">{titleOf(s)}</span>
                      <span className="flex items-center gap-1 min-w-0">
                        <span className={`rounded-full px-1.5 text-[length:var(--fs-12)] font-bold truncate ${TONE[st.tone]}`}>{st.label}</span>
                        {bad && <CircleAlert className="size-3.5 shrink-0 text-eu-red" aria-label="λείπουν στοιχεία" />}
                      </span>
                    </span>
                    <GripVertical className="hidden md:block size-4 ml-auto shrink-0 text-eu-muted cursor-grab" aria-hidden />
                  </button>
                </li>
              );
            })}
            {/* το κουμπί μένει πάντα εδώ: όταν γεμίσει το όριο λέει γιατί, αντί να εξαφανίζεται */}
            <li onDragOver={(e) => { if (drag) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); onDrop(doc.slides.length - 1); }}>
              <button type="button" onClick={add} disabled={!canAdd} title={canAdd ? "" : `Έχεις ${doc.slides.length} slides — το όριο είναι ${MAX_SLIDES}. Σβήσε ένα που έληξε για να προσθέσεις νέο.`} className="w-full h-full min-h-11 rounded-lg border border-dashed border-eu-line text-eu-navy font-bold inline-flex items-center justify-center gap-1.5 hover:border-eu-navy hover:bg-white disabled:opacity-60 disabled:hover:border-eu-line disabled:hover:bg-transparent disabled:cursor-not-allowed text-[length:var(--fs-13)]"><Plus className="size-4" aria-hidden /> {canAdd ? "Νέο slide" : `Γέμισε (${MAX_SLIDES})`}</button>
            </li>
          </ol>
        </section>

        {sel ? (
          <div className="eu-studio-frame eu-resizable [--pane-r:16rem] grid gap-3 items-start @5xl:grid-cols-[11rem_minmax(0,1fr)_16rem]">
            <PaneResizer id="hero" r={16} />
            {/* όπως ένα πρόγραμμα σχεδίασης: στοιχεία αριστερά, το slide στη μέση, ρυθμίσεις δεξιά */}
            <aside data-help="slides.layers" aria-label="Στοιχεία του slide" className="eu-studio eu-pane @container grid gap-1 content-start min-w-0 @5xl:sticky @5xl:top-28">
              <HeroCanvasEditor slider={{ infos: products, onInfo: (id, p) => setProducts((m) => ({ ...m, [id]: p })) }} campaign={{ id: sel.campaignId ?? null }} part="layers" hide={sel.hide ?? []} onHide={(hide) => patch(sel.id, { hide })} elements={sel.canvas ?? []} onChange={(canvas) => patch(sel.id, { canvas })} canUpload={canUpload} stickers={stickers} selId={canvasSelId} onSelectId={(id) => { setCanvasSelId(id); if (id) setTab("canvas"); }} device={device} />
              <p className="m-0 px-1 text-eu-muted text-[length:var(--fs-12)]">Ό,τι προσθέτεις μπαίνει στη μέση του slide: σύρε το εκεί που το θέλεις και πάτα «Αποθήκευση».</p>
            </aside>
            {/* προεπισκόπηση: πάντα ορατή δίπλα στις ιδιότητες, και στη «Σχεδίαση» — ό,τι προσθέτεις ή αλλάζεις φαίνεται χωρίς κύλιση */}
            <div data-help="slides.preview" className="eu-stage grid gap-1.5 min-w-0 rounded-xl border border-eu-line bg-white p-2 @5xl:sticky @5xl:top-28">
              <div className="eu-studio flex flex-wrap items-center gap-2">
                <span className="mr-auto text-[length:var(--fs-12)] text-eu-ink-3 min-w-0 truncate"><b className="text-eu-ink-2">Προεπισκόπηση</b> · ό,τι γράφεις φαίνεται αμέσως</span>
                <div role="radiogroup" aria-label="Συσκευή" className="flex gap-0.5 rounded-lg bg-eu-surface p-0.5">
                  {([["desktop", "Υπολογιστής", Monitor], ["mobile", "Κινητό", Smartphone]] as const).map(([id, label, Icon]) => (
                    <button key={id} type="button" role="radio" aria-checked={device === id} onClick={() => setDevice(id)} className={`inline-flex items-center gap-1 rounded-md px-2 min-h-11 md:min-h-8 font-bold text-[length:var(--fs-12)] ${device === id ? "bg-white text-eu-navy shadow-sm" : "text-eu-ink-3 hover:text-eu-navy"}`}><Icon className="size-4" aria-hidden />{label}</button>
                  ))}
                </div>
                <button data-help="slides.preview-big" type="button" onClick={() => setBig(true)} title="Το slide μόνο του, σε παράθυρο, στο μέγεθος που έχει στο site" className="inline-flex items-center gap-1.5 rounded-lg border border-eu-line px-2.5 min-h-8 font-bold text-[length:var(--fs-12)] text-eu-navy hover:bg-eu-chip"><Maximize2 className="size-4" aria-hidden />Σε παράθυρο</button>
              </div>
              {device === "mobile" && !sel.imageMobile && <p className="m-0 inline-flex items-start gap-1.5 text-eu-ink-3 text-[length:var(--fs-12)]"><Info className="size-3.5 mt-px shrink-0 text-eu-amber" aria-hidden /><span>Χωρίς φωτογραφία κινητού κόβεται η οριζόντια. <button type="button" onClick={() => setPicker({ id: sel.id, field: "imageMobile" })} className="font-bold text-eu-blue underline">Διάλεξε κάθετη φωτογραφία</button></span></p>}
              <p className="m-0 text-[length:var(--fs-12)] text-eu-blue font-bold">Κλικ σε στοιχείο για να το επιλέξεις, σύρε για να το μετακινήσεις, Delete ή Backspace για να το σβήσεις.{device === "mobile" && " Η θέση εδώ αλλάζει μόνο το κινητό — ο υπολογιστής δεν επηρεάζεται."}</p>
              {/* προεπισκόπηση, όχι το site: κανένας σύνδεσμος του slide δεν φεύγει από τον editor (θα χάνονταν οι αλλαγές) */}
              <div onClickCapture={(e) => { if ((e.target as HTMLElement).closest("a")) e.preventDefault(); }} className={`rounded-lg ${device === "mobile" ? "bg-eu-surface py-2" : ""}`}>
                <ScaledPreview width={device === "mobile" ? 390 : 880}>
                  <SettingsProvider settings={settings}><CinematicHero key={`${device}:${JSON.stringify(shown)}`} slides={[shown!]} editCanvas={{ selectedId: canvasSelId, onSelect: (id: string | null) => { setCanvasSelId(id); if (id) setTab("canvas"); }, device, onCommit: (next) => patch(sel.id, { canvas: (sel.canvas ?? []).map((e) => (e.id === next.id ? next : e)) }) }} /></SettingsProvider>
                </ScaledPreview>
              </div>
            </div>
            <div data-help="slides.form" className="eu-studio eu-pane @container rounded-xl border border-eu-line bg-white p-2.5 min-w-0">
              <SlideForm slider={{ infos: products, onInfo: (id, p) => setProducts((m) => ({ ...m, [id]: p })) }} campaigns={campaigns} template={tpl} onTemplate={(on) => setDoc((d) => ({ ...d, templateId: on ? sel.id : undefined }))} s={sel} k={selIdx} total={doc.slides.length} issues={issues[sel.id] ?? []} showErrors={tried} info={info} art={art} tab={tab} onTab={setTab} canAdd={canAdd} canUpload={canUpload} stickers={stickers} canvasSelId={canvasSelId} onCanvasSelectId={setCanvasSelId} device={device}
                onChange={(p) => patch(sel.id, p)} onMedia={(field) => setPicker({ id: sel.id, field })} onRemove={() => remove(sel.id)}
                onMove={(dir) => moveTo(sel.id, selIdx + dir)} onDuplicate={() => duplicate(sel)}
                onProduct={(id, p) => { if (id && p) setProducts((m) => ({ ...m, [id]: p })); patch(sel.id, { productId: id, cutout: null, productHref: null }); }}
                onPost={(a) => { if (a) setPosts((m) => ({ ...m, [a.slug]: a })); patch(sel.id, { postSlug: a?.slug ?? null }); }}
                onCutout={(url) => { const id = sel.productId; if (id) setProducts((m) => (m[id] ? { ...m, [id]: { ...m[id], cutout: url ?? m[id].photo ?? null } } : m)); }} />
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-eu-line bg-white p-6 grid justify-items-center gap-2 text-center">
            <GalleryHorizontal className="size-8 text-eu-muted" aria-hidden />
            <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">Δεν υπάρχει κανένα slide — η αρχική δείχνει μόνο την προσφορά ημέρας και τις υπηρεσίες.</p>
            <button type="button" onClick={add} className="inline-flex items-center gap-1.5 rounded-full bg-eu-navy text-white font-bold text-[length:var(--fs-13)] px-4 min-h-11 md:min-h-9 hover:bg-eu-blue"><Plus className="size-4" aria-hidden /> Νέο slide</button>
          </div>
        )}
      </>}

      {big && shown && (
        <Dialog open onOpenChange={(o) => !o && setBig(false)}>
          <DialogContent className="sm:max-w-[min(960px,calc(100vw-2rem))] gap-2">
            <DialogTitle className="text-[length:var(--fs-15)] font-extrabold text-eu-navy pr-8">Προεπισκόπηση · {device === "mobile" ? "Κινητό" : "Υπολογιστής"}</DialogTitle>
            <ScaledPreview width={device === "mobile" ? 390 : 880}>
              <SettingsProvider settings={settings}><CinematicHero key={`big:${device}`} slides={[shown]} /></SettingsProvider>
            </ScaledPreview>
          </DialogContent>
        </Dialog>
      )}
      {picker && (
        <MediaPickerDialog accept={[picker.field === "video" ? "video" : "image"]} canWrite={canUpload} onClose={() => setPicker(null)}
          onSelect={(a) => {
            const x = a[0];
            if (x) {
              const cur = doc.slides.find((y) => y.id === picker.id);
              if (picker.field === "image") patch(picker.id, { image: { url: x.url, alt: cur?.image.alt || x.alt || "" } });
              else if (picker.field === "imageMobile") patch(picker.id, { imageMobile: { url: x.url } });
              else patch(picker.id, { video: { url: x.url } });
            }
            setPicker(null);
          }} />
      )}
    </div>
  );
}
