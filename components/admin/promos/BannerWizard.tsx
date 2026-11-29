"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, ListTree, Plus, Replace, Search, CheckCircle2, ChevronDown, Copy, ExternalLink, FileSpreadsheet, Image as ImageIcon, Loader2, PaintBucket, Scissors, ShoppingBag, Sticker, Type, Wand2, X } from "lucide-react";
import { sx } from "@/components/ui/sx";
import { SLOTS } from "@/lib/promo/landing-blocks";
import { MAX_BANNER_PRODUCTS, PER_ROW, type BannerDesign, type BannerProduct } from "@/lib/promo/banner-design";
import { BANNER_TEXTS, SCOPE_LABEL, VISUAL_LABEL, bannerTodo, countTexts, matchPages, replaceTexts, type LinkPage, sharedVisuals, staleYears, swapList, swapVisuals, visualOf, type VisualSwap, type WizardBanner, type WizardData, type WizardScope, type WizardSource } from "@/lib/promo/banner-wizard-core";
import { fitWidth } from "@/lib/stickers/art";
import type { StickerParams } from "@/lib/stickers/model";
import { StickerSvg } from "@/components/stickers/StickerSvg";
import { StickerPicker } from "@/components/admin/stickers/StickerPicker";
import { ProductCutoutDialog } from "@/components/admin/cms/ProductCutout";
import { DesignedBanner } from "@/components/promo/DesignedBanner";
import { promoCodesAction, savePlacementAction, searchTargetsAction, type CodeMatch } from "@/app/admin/(shell)/prosfores/actions";
import { bannerCutoutsNowAction, bannerPreviewProductsAction, bannerSampleProductsAction } from "@/app/admin/(shell)/prosfores/theseis/actions";
import { applyVisualsAction, copyBannersAction, copyCampaignAction, linkPagesAction, wizardDataAction, wizardPromosAction, wizardSourcesAction } from "@/app/admin/(shell)/prosfores/kampanies/wizard-actions";
import { Choice, Color, F } from "./BannerEditor";
import { ImageUrlField } from "./ImageUrlField";
import { MediaPickerDialog } from "@/components/admin/media/MediaPicker";
import { ProductBrowser, type BrowseProduct } from "./ProductBrowser";

export type WizardTarget = WizardScope & { title: string; code: string; /** πόσα banners έχει ήδη */ ads: number };
type Target = WizardTarget;
const keyOf = (s: WizardScope) => `${s.kind}:${s.id}`;
const scopeOf = (t: WizardScope): WizardScope => ({ kind: t.kind, id: t.id });
/** «η καμπάνια» / «η προσφορά», για τα κείμενα */
const noun = (t: WizardScope | null) => (t?.kind === "promotion" ? "προσφορά" : "καμπάνια");
const STEPS = ["Πηγή", "Διανομή", "Εικαστικά", "Banners", "Λεκτικά", "Έλεγχος"];
/** το τελευταίο βήμα («Έλεγχος») */
const LAST = STEPS.length - 1;
const input = "w-full rounded-xl border-2 border-eu-line px-3 min-h-11 text-[length:var(--fs-15)] bg-white focus-visible:border-eu-blue outline-none font-normal";
const btn = "inline-flex items-center justify-center gap-1.5 rounded-full font-bold text-[length:var(--fs-14)] px-4 min-h-11 disabled:opacity-45 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eu-blue";
const ghost = `${btn} border-2 border-eu-line bg-white text-eu-ink-2 hover:border-eu-navy`;
const sub = "text-eu-ink-3 text-[length:var(--fs-13)]";
const day = (s: string) => new Date(s).toLocaleDateString("el-GR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Athens" });
const slotLabel = (k: string) => SLOTS.find((s) => s.key === k)?.label ?? k;
/** Το όνομα αρχείου μιας εικόνας της βιβλιοθήκης, χωρίς το τυχαίο πρόθεμα (π.χ. «bf26-key-visual.jpg»). */
const fileName = (u: string) => (u.split("/").pop() ?? u).replace(/^[0-9a-f]{12,}-/, "");
const slotSize = (k: string) => SLOTS.find((s) => s.key === k)?.size ?? "";
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
const openBtn = "inline-flex items-center gap-1.5 rounded-full border border-eu-line bg-white text-eu-ink font-bold text-[length:var(--fs-13)] px-3.5 min-h-11 md:min-h-9 hover:border-eu-navy cursor-pointer";
const same = (a: unknown, b: string | undefined) => JSON.stringify(a) === b;

/** Τα προϊόντα του τελευταίου Excel που φορτώθηκε: μένουν για όλα τα banners του wizard, μέχρι να κλείσει η σελίδα. */
let excelList: CodeMatch[] = [];
const EXCEL_PAGE = 10;
/** χωρίς τόνους, πεζά: «ψυγεια» βρίσκει «Ψυγεία» */
const plain = (t: string) => t.toLocaleLowerCase("el-GR").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Το κουμπί που ανοίγει τον wizard: «Banner Wizard» μέσα σε καμπάνια, «Αντιγραφή καμπάνιας» στη λίστα (χωρίς `target`). */
export function BannerWizardButton({ target, defaultOpen = false }: { target: Target | null; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(false);
  // ?wizard=1: ανοίγει μετά το mount — το παράθυρο μπαίνει με portal στο document.body, που δεν υπάρχει στον server
  useEffect(() => { if (!defaultOpen) return; const t = setTimeout(() => setOpen(true), 0); return () => clearTimeout(t); }, [defaultOpen]);
  const I = target ? Wand2 : Copy;
  return (
    <>
      {target ? <button type="button" data-help="campaign.banner-wizard" onClick={() => setOpen(true)} className={openBtn}><I className="size-4 text-eu-blue" aria-hidden />Banner Wizard</button>
        : <button type="button" data-help="campaigns.copy" onClick={() => setOpen(true)} className={openBtn}><I className="size-4 text-eu-blue" aria-hidden />Αντιγραφή καμπάνιας</button>}
      {open && <BannerWizard target={target} onClose={() => setOpen(false)} />}
    </>
  );
}

function Thumb({ color, image, round }: { color?: string | null; image?: string | null; round?: boolean }) {
  const s = sx({ backgroundColor: color ?? "#e8ebf2", ...(image ? { backgroundImage: `url("${image}")` } : {}) });
  return <>{s.node}<span aria-hidden className={`size-11 shrink-0 border border-eu-line bg-center bg-cover ${round ? "rounded-full" : "rounded-lg"} ${s.className}`} /></>;
}
function StickerThumb({ k, p }: { k: string; p?: StickerParams }) {
  return <span className="grid place-items-center size-11 shrink-0" title={k}>{p ? <StickerSvg p={{ ...p, size: p.art ? fitWidth(p.art, 44) : 44, rotate: 0, animation: "none" }} id={`bw-${k}`} /> : <Sticker className="size-6 text-eu-muted" aria-hidden />}</span>;
}
function Pill({ tone, children }: { tone: "ok" | "warn" | "plain"; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold text-[length:var(--fs-12)] ${tone === "ok" ? "bg-eu-green/10 text-eu-green" : tone === "warn" ? "bg-eu-amber/15 text-eu-ink" : "bg-eu-surface text-eu-ink-3"}`}>{tone === "ok" ? <Check className="size-3.5" aria-hidden /> : tone === "warn" ? <AlertTriangle className="size-3.5 text-eu-amber" aria-hidden /> : null}{children}</span>;
}
function Head({ t, lead }: { t: string; lead: string }) {
  return <header className="grid gap-1"><h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-18)]">{t}</h3><p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] max-w-[75ch]">{lead}</p></header>;
}

/**
 * Banner Wizard: παίρνει τη διανομή banners μιας παλιάς καμπάνιας (ίδιες ζώνες, ίδια εμφάνιση) ως πρόχειρα στη νέα, αλλάζει
 * μία φορά τα κοινά εικαστικά (sticker, φόντο, σήμα) και μετά περνά τα banners ένα-ένα: sticker, προϊόντα, αφαίρεση φόντου,
 * κείμενα. Χωρίς `target` φτιάχνει πρώτα τη νέα καμπάνια από την παλιά.
 */
export function BannerWizard({ target: target0, from, onClose }: { target: Target | null; /** προεπιλεγμένη πηγή («είδος:id») */ from?: string; onClose: () => void }) {
  const router = useRouter();
  const dlg = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState(target0);
  const [step, setStep] = useState(0);
  const [sources, setSources] = useState<WizardSource[] | null>(null);
  const [srcId, setSrcId] = useState("");
  const [form, setForm] = useState({ title: "", startsAt: "", endsAt: "", promotionId: "" });
  const [freePromos, setFreePromos] = useState<{ id: string; label: string }[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [data, setData] = useState<WizardData | null>(null);
  const [docs, setDocs] = useState<WizardBanner[]>([]);
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [idx, setIdx] = useState(0);
  // «όπου υπάρχει αυτό το εικαστικό βάλε εκείνο»: κλειδί «είδος|παλιά τιμή» → νέα τιμή
  const [swaps, setSwaps] = useState<Record<string, string | null>>({});
  const [stickers, setStickers] = useState<Record<string, StickerParams>>({});
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [info, setInfo] = useState<Record<string, { total: number; withBg: number }>>({});
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const src = sources?.find((s) => keyOf(s) === srcId) ?? null;
  const year = data?.target.year ?? new Date().getFullYear();
  const what = noun(target);

  useEffect(() => {
    const d = dlg.current; if (d && !d.open) d.showModal();
    const html = document.documentElement, prev = html.style.overflow; html.style.overflow = "hidden"; // μία μόνο κύλιση: του παραθύρου
    return () => { html.style.overflow = prev; };
  }, []);
  useEffect(() => {
    // νέα καμπάνια: πηγή μόνο άλλη καμπάνια (από εκεί έρχονται στόχος και budget)
    if (!target0) void wizardPromosAction().then(setFreePromos).catch(() => {});
    void wizardSourcesAction(target0 && scopeOf(target0)).then((all) => { const s = target0 ? all : all.filter((x) => x.kind === "campaign"); setSources(s); setSrcId(from && s.some((x) => keyOf(x) === from) ? from : target0?.ads ? "own" : s[0] ? keyOf(s[0]) : ""); }).catch(() => { setSources([]); setErr("Οι καμπάνιες δεν φορτώθηκαν. Κλείσε και άνοιξε ξανά το παράθυρο."); });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- μία φορά στο άνοιγμα (κάθε αποθήκευση ξαναφορτώνει τη σελίδα από πίσω)
  }, []);
  useEffect(() => { body.current?.scrollTo({ top: 0 }); if (step > 0) body.current?.focus({ preventScroll: true }); }, [step, idx]);
  // «Έλεγχος»: πόσα προϊόντα κάθε banner έχουν ακόμη τη φωτογραφία με το φόντο της
  useEffect(() => {
    if (step !== LAST) return;
    let on = true;
    void Promise.all(docs.map(async (b) => {
      const g = b.design;
      if (!g || g.products.source === "none" || !g.products.cutout) return [b.id, { total: 0, withBg: 0 }] as const;
      const p = await bannerPreviewProductsAction(g, b.promotionId).catch(() => []);
      return [b.id, { total: p.length, withBg: p.filter((x) => x.image && !x.cutout).length }] as const;
    })).then((r) => { if (on) setInfo(Object.fromEntries(r)); });
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- μία φορά όταν ανοίγει το βήμα
  }, [step]);

  const load = async (t: WizardScope) => {
    const d = await wizardDataAction(scopeOf(t));
    if (!d) throw new Error("no campaign");
    setData(d); setDocs(d.banners); setSaved(Object.fromEntries(d.banners.map((b) => [b.id, JSON.stringify(b)]))); setStickers((s) => ({ ...d.stickers, ...s }));
    return d;
  };
  /** Αποθηκεύει όσα banners έχουν αλλαγές (στο βήμα «Banners» είναι το τρέχον, στα «Λεκτικά» όσα πειράχτηκαν). */
  const saveCur = async () => {
    for (const b of docs) {
      if (same(b, saved[b.id])) continue;
      const r = await savePlacementAction({ ...b, title: b.title.trim() || b.design?.title || "Banner" });
      if (!r.ok) { setErr(`${b.title}: ${r.error}`); return false; }
      setSaved((m) => ({ ...m, [b.id]: JSON.stringify(b) }));
    }
    return true;
  };
  const run = (fn: () => Promise<void>) => start(async () => { setErr(null); try { await fn(); } catch { setErr("Κάτι δεν πήγε καλά. Δοκίμασε ξανά."); } });

  const next = () => run(async () => {
    if (step === 0) {
      if (srcId === "own" && target) { const d = await load(target); setIdx(0); setStep(d.banners.length ? 2 : LAST); return; }
      if (!src) { setErr("Διάλεξε από ποια καμπάνια θα πάρω τα banners."); return; }
      if (!target) {
        if (form.title.trim().length < 3) { setErr("Δώσε όνομα στη νέα καμπάνια (τουλάχιστον 3 χαρακτήρες)."); return; }
        if (!form.startsAt || !form.endsAt) { setErr("Βάλε έναρξη και λήξη για τη νέα καμπάνια."); return; }
        if (form.endsAt < form.startsAt) { setErr("Η λήξη είναι πριν την έναρξη."); return; }
      }
      setPicked(new Set(src.ads.map((a) => a.id))); setStep(1); return;
    }
    if (step === 1) {
      if (!src || !picked.size) { setErr("Διάλεξε τουλάχιστον ένα banner."); return; }
      let t = target;
      if (!t) {
        const r = await copyCampaignAction(src.id, { title: form.title, startsAt: form.startsAt, endsAt: form.endsAt, promotionId: form.promotionId || null });
        if (!r.ok) { setErr(r.errors.join(" ")); return; }
        t = { kind: "campaign", id: r.id, title: form.title.trim(), code: r.code, ads: 0 }; setTarget(t);
      }
      const r = await copyBannersAction(scopeOf(t), [...picked]);
      if (!r.ok) { setErr(r.error); return; }
      await load(t); setIdx(0); setStep(2); return;
    }
    if (step === 2 && target) {
      const list = swapList(swaps);
      if (list.length) { await applyVisualsAction(scopeOf(target), list); await load(target); setSwaps({}); }
      setIdx(0); setStep(3); return;
    }
    if (step === 3) { if (!(await saveCur())) return; if (idx < docs.length - 1) setIdx(idx + 1); else setStep(4); return; }
    if (step === 4) { if (!(await saveCur())) return; setStep(LAST); return; }
    leave();
  });
  const back = () => run(async () => {
    if (step === 1) setStep(0);
    else if (step === 3) { if (!(await saveCur())) return; if (idx > 0) setIdx(idx - 1); else setStep(2); }
    else if (step === 4) { if (!(await saveCur())) return; setIdx(Math.max(0, docs.length - 1)); setStep(docs.length ? 3 : 2); }
    else if (step === LAST) setStep(docs.length ? 4 : 2);
  });
  const leave = () => { onClose(); if (!target0 && target) router.push(`/admin/prosfores/kampanies/${target.id}?step=2`); else router.refresh(); };
  const dirty = docs.filter((b) => !same(b, saved[b.id])).length;
  /** Από τα «Εικαστικά» και μετά τα βήματα πατιούνται: αποθηκεύει ό,τι εκκρεμεί και πηγαίνει. */
  const jump = (to: number) => run(async () => { if (!(await saveCur())) return; setStep(to); });
  const bar = sx({ width: `${Math.round(((step + 1) / STEPS.length) * 100)}%` });
  const tryClose = () => { if (dirty && !window.confirm(`${dirty === 1 ? "Ένα banner έχει" : `${dirty} banners έχουν`} αλλαγές που δεν αποθηκεύτηκαν. Να κλείσει το παράθυρο;`)) return; leave(); };

  const visuals = useMemo(() => sharedVisuals(docs.map((b) => b.design)), [docs]);
  const todo = (b: WizardBanner) => [...bannerTodo(b, year), ...(info[b.id]?.withBg ? [`${many(info[b.id].withBg, "προϊόν έχει", "προϊόντα έχουν")} ακόμη φόντο στη φωτογραφία.`] : [])];
  const ready = docs.filter((b) => !bannerTodo(b, year).length).length;
  const prods = Object.values(info).reduce((a, x) => ({ total: a.total + x.total, withBg: a.withBg + x.withBg }), { total: 0, withBg: 0 });
  const cur = docs[idx];
  const nextLabel = step === 0 ? "Επόμενο" : step === 1 ? `Αντιγραφή ${many(picked.size, "banner", "banners")}` : step === 2 ? (Object.keys(swaps).length ? "Εφαρμογή σε όλα" : "Συνέχεια χωρίς αλλαγές") : step === 3 ? (idx < docs.length - 1 ? "Αποθήκευση και επόμενο" : "Αποθήκευση και λεκτικά") : step === 4 ? (dirty ? "Αποθήκευση και έλεγχος" : "Έλεγχος") : "Κλείσιμο";
  const hint = step === 1 ? "Φτιάχνονται ως πρόχειρα: δεν φαίνονται στο site." : step === 2 ? `Περνά σε όλα τα banners της ${what === "προσφορά" ? "προσφοράς" : "καμπάνιας"}.` : step === 3 && dirty ? "Έχεις αλλαγές που δεν έχουν αποθηκευτεί." : step === 4 && dirty ? `${dirty === 1 ? "Ένα banner έχει" : `${dirty} banners έχουν`} αλλαγές: αποθηκεύονται με το επόμενο βήμα.` : "";

  return createPortal(
    <dialog ref={dlg} onCancel={(e) => { e.preventDefault(); tryClose(); }} aria-labelledby="bw-title" data-help="campaign.banner-wizard-modal" className="m-auto w-[min(72rem,calc(100vw-1.5rem))] h-[calc(100dvh-2rem)] max-h-none rounded-2xl p-0 overflow-clip backdrop:bg-eu-ink/45 shadow-[var(--shadow-overlay)]">
      <div className="h-full flex flex-col bg-eu-surface">
        <div className="shrink-0 bg-white border-b border-eu-line grid gap-2 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <Wand2 className="size-5 shrink-0 text-eu-blue" aria-hidden />
            <div className="min-w-0 flex-1 grid">
              <h2 id="bw-title" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Banner Wizard</h2>
              <span className={`${sub} truncate`}>{target ? `Προς: ${target.title} · ${target.code}` : "Νέα καμπάνια από μια παλιά"}</span>
            </div>
            <button type="button" aria-label="Κλείσιμο" onClick={tryClose} className="size-11 shrink-0 grid place-items-center rounded-full hover:bg-eu-surface cursor-pointer"><X className="size-5" aria-hidden /></button>
          </div>
          <ol aria-label="Βήματα" className="m-0 p-0 list-none hidden sm:flex flex-wrap gap-x-1 gap-y-1">
            {STEPS.map((s, i) => {
              const can = i >= 2 && i !== step && !!data && docs.length > 0 && !pending;
              const dot = <span className={`size-6 shrink-0 rounded-full grid place-items-center font-bold text-[length:var(--fs-12)] ${i === step ? "bg-eu-navy text-white" : i < step ? "bg-eu-green text-white" : "bg-eu-surface text-eu-ink-3"}`}>{i < step ? <Check className="size-3.5" aria-hidden /> : i + 1}</span>;
              const text = <>{dot}{s}{i === 3 && step === 3 && docs.length > 0 && <span className="tabular-nums">{idx + 1}/{docs.length}</span>}</>;
              const cls = `inline-flex items-center gap-1.5 rounded-full pl-1 pr-3 min-h-9 text-[length:var(--fs-13)] ${i === step ? "font-bold text-eu-ink bg-eu-chip" : "text-eu-ink-3"}`;
              return <li key={s} aria-current={i === step ? "step" : undefined}>{can ? <button type="button" onClick={() => jump(i)} title={`Πήγαινε στο βήμα «${s}»`} className={`${cls} cursor-pointer hover:bg-eu-surface hover:text-eu-ink focus-visible:outline-2 focus-visible:outline-eu-blue`}>{text}</button> : <span className={cls}>{text}</span>}</li>;
            })}
          </ol>
          <div className="sm:hidden grid gap-1.5" aria-hidden>
            <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Βήμα {step + 1} από {STEPS.length} · {STEPS[step]}{step === 3 && docs.length > 0 && <span className="font-normal text-eu-ink-3 tabular-nums"> · banner {idx + 1}/{docs.length}</span>}</span>
            <span className="h-1.5 rounded-full bg-eu-surface overflow-hidden">{bar.node}<span className={`block h-full rounded-full bg-eu-navy ${bar.className}`} /></span>
          </div>
        </div>

        <div ref={body} tabIndex={-1} aria-label={`Βήμα ${step + 1} από ${STEPS.length}: ${STEPS[step]}`} className="@container flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-4 grid gap-4 content-start outline-none">
          {step === 0 && (
            <>
              <Head t="Από πού να πάρω τη διανομή των banners" lead="Αντιγράφονται οι θέσεις των banners στις ζώνες του site και η εμφάνισή τους, ως πρόχειρα. Η πηγή δεν αλλάζει." />
              {!target && (
                <fieldset data-help="wizard.new-campaign" className="m-0 rounded-xl border border-eu-line bg-white p-3 grid gap-3 min-w-0">
                  <legend className="px-1 font-bold text-eu-ink text-[length:var(--fs-14)]">Η νέα καμπάνια</legend>
                  <F l="Όνομα"><input className={input} maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="π.χ. Black Friday 2027" /></F>
                  <div className="grid grid-cols-1 @md:grid-cols-2 gap-3">
                    <F l="Έναρξη"><input type="date" className={`${input} tabular-nums`} value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} /></F>
                    <F l="Λήξη"><input type="date" className={`${input} tabular-nums`} value={form.endsAt} min={form.startsAt || undefined} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} /></F>
                  </div>
                  <F l="Προσφορά της νέας καμπάνιας (προαιρετικό)" help="Η προσφορά με τα προϊόντα και τις τιμές της νέας περιόδου. Μπαίνει στην καμπάνια και τα banners που δείχνουν «προϊόντα της προσφοράς» δένονται πάνω της. Αν ανήκει σε άλλη καμπάνια, μετακινείται."><select className={input} value={form.promotionId} onChange={(e) => setForm({ ...form, promotionId: e.target.value })}><option value="">— χωρίς, θα τη βάλω μετά —</option>{freePromos.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></F>
                  <p className={`m-0 ${sub}`}>Από την παλιά καμπάνια έρχονται ο στόχος, η περιγραφή, το budget και τα banners. Οι κανόνες έκπτωσης της παλιάς δεν αντιγράφονται, γιατί έχουν τις τιμές εκείνης της περιόδου.</p>
                </fieldset>
              )}
              {!sources ? <div className="grid gap-2" aria-busy>{[0, 1, 2].map((i) => <div key={i} className="h-16 rounded-xl bg-white animate-pulse" />)}</div> : (
                <div data-help="wizard.source" role="radiogroup" aria-label="Καμπάνια-πηγή" className="grid gap-2">
                  {target && target.ads > 0 && <SourceRow on={srcId === "own"} onPick={() => setSrcId("own")} title={`Τα ${many(target.ads, "banner", "banners")} που έχει ήδη αυτή η ${what}`} text="Χωρίς αντιγραφή: αλλάζεις εικαστικά και προϊόντα στα banners που υπάρχουν." />}
                  {(["campaign", "promotion"] as const).map((kind) => { const group = sources.filter((x) => x.kind === kind); return group.length > 0 && (
                    <div key={kind} role="group" aria-label={kind === "campaign" ? "Καμπάνιες" : "Προσφορές"} className="grid gap-2">
                      {target && <span className="mt-1 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">{kind === "campaign" ? "Από άλλη καμπάνια" : "Από μία προσφορά"}</span>}
                      {group.map((s) => <SourceRow key={keyOf(s)} on={srcId === keyOf(s)} onPick={() => setSrcId(keyOf(s))} title={s.title} text={`${SCOPE_LABEL[s.kind]} ${s.code} · ${s.startsAt && s.endsAt ? `${day(s.startsAt)} – ${day(s.endsAt)}` : "χωρίς ημερομηνίες"} · ${many(s.ads.length, "banner", "banners")} σε ${many(new Set(s.ads.map((a) => a.slot)).size, "ζώνη", "ζώνες")}`} />)}
                    </div>
                  ); })}
                  {!sources.length && !(target && target.ads > 0) && <p className="m-0 rounded-xl border border-eu-line bg-white p-4 text-eu-ink-2 text-[length:var(--fs-14)]">Καμία άλλη {target ? "προσφορά ή καμπάνια" : "καμπάνια"} δεν έχει banners. Φτιάξε banners στη σελίδα «Banners» και δέσε τα με μια προσφορά ή μια καμπάνια.</p>}
                </div>
              )}
            </>
          )}

          {step === 1 && src && (
            <>
              <Head t="Ποια banners να αντιγραφούν" lead={`Από την «${src.title}». Όλα είναι επιλεγμένα· βγάλε όσα δεν θέλεις. Τα νέα μπαίνουν στις ίδιες ζώνες ως πρόχειρα.`} />
              {target && target.ads > 0 && <p role="status" className="m-0 flex items-start gap-2 rounded-xl bg-eu-amber/15 px-3 py-2.5 text-eu-ink text-[length:var(--fs-14)]"><AlertTriangle className="size-4 mt-0.5 shrink-0 text-eu-amber" aria-hidden />Η {what} έχει ήδη {many(target.ads, "banner", "banners")}. Τα αντίγραφα προστίθενται δίπλα τους, δεν τα αντικαθιστούν.</p>}
              <div data-help="wizard.layout" className="grid gap-3">
                {SLOTS.filter((s) => src.ads.some((a) => a.slot === s.key)).map((s) => (
                  <fieldset key={s.key} className="m-0 p-0 border-0 grid gap-1.5 min-w-0">
                    <legend className="font-bold text-eu-ink text-[length:var(--fs-14)] mb-1">{s.label} <span className="font-normal text-eu-muted text-[length:var(--fs-13)]">· {s.size}</span></legend>
                    {src.ads.filter((a) => a.slot === s.key).map((a) => { const on = picked.has(a.id); return (
                      <label key={a.id} className={`flex items-center gap-3 rounded-xl border-2 bg-white px-3 py-2 min-h-14 cursor-pointer ${on ? "border-eu-navy" : "border-eu-line"}`}>
                        <input type="checkbox" checked={on} onChange={() => setPicked((p) => { const n = new Set(p); if (on) n.delete(a.id); else n.add(a.id); return n; })} className="size-5 shrink-0 accent-eu-navy" />
                        <Thumb color={a.color} image={a.image} />
                        <span className="grid min-w-0 flex-1"><span className="font-bold text-eu-ink text-[length:var(--fs-14)] break-words">{a.title}</span><span className={sub}>{a.designed ? "Σχεδιασμένο" : "Έτοιμη εικόνα"}{a.sticker ? " · με sticker" : ""}{a.products ? ` · ${many(a.products, "προϊόν", "προϊόντα")}` : ""}</span></span>
                        {!a.designed && <Pill tone="warn">Θέλει νέα εικόνα</Pill>}
                      </label>
                    ); })}
                  </fieldset>
                ))}
              </div>
              <p className={`m-0 ${sub} tabular-nums`}>{picked.size} από {src.ads.length} επιλεγμένα</p>
            </>
          )}

          {step === 2 && (
            <>
              <Head t="Εικαστικά" lead="Ό,τι επαναλαμβάνεται στα banners το αλλάζεις μία φορά εδώ και περνά σε όλα. Κάτω από κάθε εικαστικό βλέπεις σε ποια banners μπαίνει και τι διαστάσεις έχει η θέση τους. Στο επόμενο βήμα το διορθώνεις ανά banner, αν χρειαστεί." />
              {!visuals.length ? <p className="m-0 rounded-xl border border-eu-line bg-white p-4 text-eu-ink-2 text-[length:var(--fs-14)]">Τα banners είναι έτοιμες εικόνες: δεν έχουν sticker, φόντο ή σήμα να αλλάξεις εδώ. Στο επόμενο βήμα βάζεις τη νέα εικόνα σε καθένα.</p> : (
                <ul data-help="wizard.visuals" className="m-0 p-0 list-none grid gap-2">
                  {visuals.map((v) => {
                    const key = `${v.kind}|${v.value}`, changed = key in swaps, to = swaps[key] ?? null;
                    const set = (x: string | null) => setSwaps((m) => { const n = { ...m }; if (x === "" || x === v.value) delete n[key]; else n[key] = x; return n; });
                    const used = docs.filter((b) => b.design && visualOf(b.design, v.kind) === v.value);
                    const none = v.kind === "logo" ? "Κανένα σήμα" : v.kind === "bgImage" ? "Καμία εικόνα" : null;
                    // οι άλλες εικόνες φόντου που δεν παίρνουν ακόμη την ίδια νέα εικόνα
                    const others = v.kind === "bgImage" && typeof to === "string" ? visuals.filter((o) => o.kind === "bgImage" && o.value !== v.value && o.value !== to && swaps[`bgImage|${o.value}`] !== to) : [];
                    return (
                      <li key={key} className={`grid gap-2 rounded-xl border-2 bg-white p-3 ${changed ? "border-eu-green/50" : "border-eu-line"}`}>
                        <div className="flex flex-wrap items-center gap-3">
                          {v.kind === "sticker" ? <StickerThumb k={v.value} p={stickers[v.value]} /> : <Thumb color={v.kind === "bgColor" ? v.value : null} image={v.kind === "bgColor" ? null : v.value} round={v.kind === "bgColor"} />}
                          <span className="grid min-w-0 flex-1 basis-40"><span className="font-bold text-eu-ink text-[length:var(--fs-14)] break-all">{VISUAL_LABEL[v.kind]}{v.kind !== "sticker" && <span className="ml-1.5 font-mono font-normal text-eu-ink-3 text-[length:var(--fs-12)]">{v.kind === "bgColor" ? v.value : fileName(v.value)}</span>}</span><span className={sub}>Σε {many(v.count, "banner", "banners")}</span></span>
                          {!changed ? <Pill tone="plain">Μένει ίδιο</Pill> : (
                            <>
                              <ArrowRight className="size-4 shrink-0 text-eu-muted" aria-hidden />
                              {to === null ? <Pill tone="warn">Αφαιρείται</Pill> : <>{v.kind === "sticker" ? <StickerThumb k={to} p={stickers[to]} /> : <Thumb color={v.kind === "bgColor" ? to : null} image={v.kind === "bgColor" ? null : to} round={v.kind === "bgColor"} />}<Pill tone="ok">Νέο</Pill></>}
                              <button type="button" onClick={() => set("")} className={`${ghost} md:min-h-9`}>Αναίρεση</button>
                            </>
                          )}
                          {v.kind === "sticker" && <button type="button" aria-expanded={pickFor === key} onClick={() => setPickFor(pickFor === key ? null : key)} className={`${ghost} md:min-h-9`}><Sticker className="size-4" aria-hidden />{pickFor === key ? "Κλείσιμο" : "Διάλεξε νέο"}</button>}
                          {v.kind === "bgColor" && <label className="inline-flex items-center gap-2 font-bold text-eu-ink-2 text-[length:var(--fs-14)]">Νέο χρώμα<input type="color" value={to ?? v.value} onChange={(e) => set(e.target.value)} className="size-11 rounded-lg border-2 border-eu-line bg-white p-0.5 cursor-pointer" /></label>}
                          {none && !(changed && to === null) && <button type="button" data-help="wizard.none" onClick={() => set(null)} className={`${ghost} md:min-h-9`}><X className="size-4" aria-hidden />{none}</button>}
                        </div>
                        <ul data-help="wizard.sizes" aria-label="Banners που το έχουν και οι διαστάσεις της θέσης τους" className="m-0 p-0 list-none flex flex-wrap gap-1.5">
                          {used.map((b) => <li key={b.id} className="rounded-lg bg-eu-surface px-2.5 py-1 text-eu-ink-2 text-[length:var(--fs-13)]"><span className="font-bold text-eu-ink">{b.title}</span> · <span className="tabular-nums">{slotSize(b.slot)}</span></li>)}
                        </ul>
                        {v.kind === "bgImage" && typeof to === "string" && others.length > 0 && (
                          <p data-help="wizard.same-bg" className="m-0 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-eu-chip px-3 py-2 text-eu-navy text-[length:var(--fs-13)]">
                            <span className="flex-1 basis-56">{many(others.reduce((a, o) => a + o.count, 0), "banner έχει", "banners έχουν")} άλλη εικόνα φόντου ({others.map((o) => fileName(o.value)).join(", ")}) και δεν αλλάζουν με αυτή τη γραμμή.</span>
                            <button type="button" onClick={() => setSwaps((m) => { const n = { ...m }; for (const o of others) n[`bgImage|${o.value}`] = to; return n; })} className={`${btn} bg-eu-navy text-white hover:bg-eu-blue`}>Ίδια εικόνα και σε αυτά</button>
                          </p>
                        )}
                        {v.kind === "sticker" && pickFor === key && <StickerPicker value={changed ? to : v.value} onChange={(k, o) => { if (o) setStickers((m) => ({ ...m, [o.key]: o.params })); set(k); setPickFor(null); }} />}
                        {(v.kind === "bgImage" || v.kind === "logo") && <ImageUrlField label={v.kind === "logo" ? "Νέο σήμα καμπάνιας" : "Νέα εικόνα φόντου"} value={to ?? ""} onChange={set} help={v.kind === "logo" ? "Κενό = μένει το παλιό. PNG με διαφάνεια." : "Κενό = μένει η παλιά. Καλύπτει όλο το banner και κόβεται στις άκρες: φτιάξ’ τη για τη μεγαλύτερη θέση από τις παραπάνω."} />}
                      </li>
                    );
                  })}
                </ul>
              )}
              <VisualsPreview docs={docs} swaps={swapList(swaps)} stickers={stickers} onSwap={(kind, from, to) => setSwaps((m) => { const n = { ...m }; if (to === from) delete n[`${kind}|${from}`]; else n[`${kind}|${from}`] = to; return n; })} />
            </>
          )}

          {step === 3 && cur && data && <BannerStep key={cur.id} b={cur} n={idx + 1} of={docs.length} all={docs} onJump={(i) => run(async () => { if (i < 0 || !(await saveCur())) return; setIdx(i); })} year={year} data={data} sticker={cur.design?.stickerKey ? stickers[cur.design.stickerKey] ?? null : null} onSticker={(k, p) => setStickers((s) => ({ ...s, [k]: p }))} onChange={(nb) => setDocs((ds) => ds.map((x) => (x.id === nb.id ? nb : x)))} />}

          {step === 4 && <TextsStep docs={docs} year={year} onChange={(nb) => setDocs((ds) => ds.map((x) => (x.id === nb.id ? nb : x)))} />}

          {step === LAST && (
            <>
              <Head t={docs.length ? (ready === docs.length ? `Έτοιμα και τα ${many(docs.length, "banner", "banners")}` : `Έτοιμα ${ready} από ${many(docs.length, "banner", "banners")}`) : "Δεν υπάρχουν banners"} lead={`Τα πρόχειρα banners δεν φαίνονται στο site. Για να βγει ένα, άνοιξέ το στον πλήρη editor και κάνε την κατάσταση «Ενεργό» στο «Πού και πότε». ${what === "προσφορά" ? "Το banner φαίνεται μόνο όσο η προσφορά του είναι ενεργή." : "Όσα δεν έχουν δικές τους ημερομηνίες παίρνουν της καμπάνιας όταν δημοσιευτεί."}`} />
              {docs.length > 0 && (
                <>
                  <dl data-help="wizard.summary" className="m-0 grid grid-cols-1 @md:grid-cols-3 gap-2">
                    <Stat k="Banners έτοιμα" v={`${ready} από ${docs.length}`} good={ready === docs.length} note={ready === docs.length ? "Κανένα δεν θέλει συμπλήρωση." : `${many(docs.length - ready, "θέλει", "θέλουν")} συμπλήρωση, δες τη λίστα.`} />
                    <Stat k="Ζώνες με banner" v={String(new Set(docs.map((b) => b.slot)).size)} good note="Οι θέσεις του site που έχουν banner." />
                    <Stat k="Προϊόντα χωρίς φόντο" v={`${prods.total - prods.withBg} από ${prods.total}`} good={!prods.withBg} note={prods.withBg ? "Τα υπόλοιπα μένουν σε λευκό πλαίσιο μέχρι να βγάλεις το φόντο." : "Όλα δείχνουν καθαρά πάνω στο banner."} />
                  </dl>
                  <ul className="m-0 p-0 list-none grid gap-2">
                    {docs.map((b, i) => { const t = todo(b); return (
                      <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-eu-line bg-white px-3 py-2.5">
                        {t.length ? <AlertTriangle className="size-5 shrink-0 text-eu-amber" aria-hidden /> : <CheckCircle2 className="size-5 shrink-0 text-eu-green" aria-hidden />}
                        <span className="grid min-w-0 flex-1 basis-56"><span className="font-bold text-eu-ink text-[length:var(--fs-14)] break-words">{b.title}</span><span className={sub}>{slotLabel(b.slot)}</span>{t.map((x) => <span key={x} className="text-eu-ink font-semibold text-[length:var(--fs-13)]">{x}</span>)}</span>
                        <Pill tone={t.length ? "warn" : "ok"}>{t.length ? "Θέλει συμπλήρωση" : "Έτοιμο"}</Pill>
                        <Pill tone={b.status === "active" ? "ok" : "plain"}>{b.status === "active" ? "Ενεργό" : b.status === "paused" ? "Σε παύση" : "Πρόχειρο: δεν φαίνεται"}</Pill>
                        <button type="button" onClick={() => { setIdx(i); setStep(3); }} className={`${ghost} md:min-h-9`}>{t.length ? "Συμπλήρωση" : "Άνοιγμα"}</button>
                        <a href={`/admin/prosfores/theseis/${b.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 min-h-11 md:min-h-9 font-bold text-eu-blue text-[length:var(--fs-13)] hover:underline">Πλήρης editor <ExternalLink className="size-3.5" aria-hidden /></a>
                      </li>
                    ); })}
                  </ul>
                </>
              )}
            </>
          )}
        </div>

        <div className="shrink-0 bg-white border-t border-eu-line px-4 py-2.5 grid gap-2">
          {err && <p role="alert" className="m-0 rounded-xl bg-eu-red/10 text-eu-red px-3 py-2 font-bold text-[length:var(--fs-13)]">{err}</p>}
          {hint && <p className={`m-0 sm:hidden ${sub}`}>{hint}</p>}
          <div className="flex items-center gap-2">
            {(step === 1 || step >= 3) && <button type="button" disabled={pending} onClick={back} aria-label="Πίσω" className={`${ghost} shrink-0 px-3 sm:px-4`}><ArrowLeft className="size-4" aria-hidden /><span className="hidden sm:inline">Πίσω</span></button>}
            <span className={`hidden sm:block flex-1 text-right ${sub}`}>{hint}</span>
            <button type="button" disabled={pending || (step === 0 && !sources)} onClick={next} className={`${btn} flex-1 sm:flex-none bg-eu-navy text-white hover:bg-eu-blue`}>{pending && <Loader2 className="size-4 animate-spin" aria-hidden />}{nextLabel}{step < LAST && <ArrowRight className="size-4" aria-hidden />}</button>
          </div>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}

const PREVIEW_KINDS = [["bgImage", "Φόντο"], ["logo", "Σήμα"], ["sticker", "Sticker"]] as const;

/**
 * Τα σχεδιασμένα banners όπως γίνονται με τις αλλαγές του βήματος «Εικαστικά», το καθένα με τις διαστάσεις της θέσης του.
 * Προϊόντα: τα δικά του, ή δείγμα όταν η προσφορά του δεν τρέχει ακόμη. Διαβάζονται ένα-ένα (η βάση είναι κοινή).
 */
function VisualsPreview({ docs, swaps, stickers, onSwap }: { docs: WizardBanner[]; swaps: VisualSwap[]; stickers: Record<string, StickerParams>; /** «όπου είναι το `from` βάλε το `to`» (to = from → αναίρεση) */ onSwap: (kind: VisualSwap["kind"], from: string, to: string | null) => void }) {
  const [products, setProducts] = useState<Record<string, BannerProduct[]>>({});
  // η εικόνα φόντου (παλιά τιμή) για την οποία είναι ανοιχτή η βιβλιοθήκη
  const [pick, setPick] = useState<string | null>(null);
  // οι νέες εικόνες φόντου που έχουν ήδη διαλεχτεί για άλλα banners
  const fresh = [...new Set(swaps.filter((x) => x.kind === "bgImage" && typeof x.to === "string").map((x) => x.to as string))];
  const designed = docs.filter((b) => b.design);
  const ids = designed.map((b) => b.id).join(",");
  useEffect(() => {
    let on = true;
    void (async () => {
      for (const b of designed) {
        const g = b.design!;
        if (g.products.source === "none") continue;
        const own = await bannerPreviewProductsAction(g, b.promotionId).catch(() => []);
        const r = own.length ? own : await bannerSampleProductsAction(g).catch(() => []);
        if (!on) return;
        setProducts((m) => ({ ...m, [b.id]: r }));
      }
    })();
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- τα προϊόντα δεν αλλάζουν με τα εικαστικά: μία φορά ανά σύνολο banners
  }, [ids]);
  if (!designed.length) return null;
  return (
    <section data-help="wizard.visuals-preview" aria-labelledby="bw-prev" className="grid gap-2 min-w-0">
      <div className="grid gap-0.5"><h4 id="bw-prev" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Προεπισκόπηση με τις αλλαγές</h4><p className={`m-0 ${sub}`}>Έτσι γίνονται τα banners αν πατήσεις «Εφαρμογή σε όλα», στο πλάτος που έχουν σε υπολογιστή. Όπου η προσφορά δεν τρέχει ακόμη φαίνεται δείγμα προϊόντων.</p></div>
      {/* ένα ανά σειρά: σε μισό πλάτος τα banners θα έβγαιναν στη στενή τους μορφή (κινητού), όχι όπως στον υπολογιστή */}
      <ul className="m-0 p-0 list-none grid gap-3">
        {designed.map((b) => {
          const g = swapVisuals(b.design!, swaps), p = products[b.id] ?? [], waiting = g.products.source !== "none" && !(b.id in products);
          const marks = PREVIEW_KINDS.map(([kind, name]) => { const was = visualOf(b.design!, kind), now = visualOf(g, kind); return was ? { kind, name, was, now } : null; }).filter((x) => x !== null);
          return (
            <li key={b.id} className="grid gap-1.5 content-start min-w-0 rounded-xl border border-eu-line bg-white p-2.5">
              <span className="flex flex-wrap items-baseline gap-x-2"><span className="font-bold text-eu-ink text-[length:var(--fs-14)] break-words">{b.title}</span><span className={`${sub} tabular-nums`}>{slotLabel(b.slot)} · {slotSize(b.slot)}</span></span>
              {marks.length > 0 && <span className="flex flex-wrap gap-1.5">{marks.map((m) => m.now === m.was ? <Pill key={m.kind} tone="plain">{m.name}: το παλιό{m.kind === "sticker" ? "" : ` (${fileName(m.was)})`}</Pill> : m.now ? <Pill key={m.kind} tone="ok">{m.name}: νέο</Pill> : <Pill key={m.kind} tone="warn">{m.name}: αφαιρείται</Pill>)}</span>}
              {marks.filter((m) => m.kind === "bgImage").map((m) => { const n = designed.filter((x) => visualOf(x.design!, "bgImage") === m.was).length; return (
                <span key="bg" data-help="wizard.preview-bg" className="flex flex-wrap items-center gap-2">
                  {m.now === m.was && fresh.map((u) => <button key={u} type="button" onClick={() => onSwap("bgImage", m.was, u)} className={`${btn} md:min-h-9 bg-eu-navy text-white hover:bg-eu-blue`}><PaintBucket className="size-4" aria-hidden />Βάλε το νέο φόντο{fresh.length > 1 ? ` (${fileName(u)})` : ""}</button>)}
                  <button type="button" onClick={() => setPick(m.was)} className={`${ghost} md:min-h-9`}><ImageIcon className="size-4" aria-hidden />{m.now === m.was ? "Άλλη εικόνα φόντου" : "Άλλαξε εικόνα φόντου"}</button>
                  {m.now !== m.was && <button type="button" onClick={() => onSwap("bgImage", m.was, m.was)} className={`${ghost} md:min-h-9`}>Αναίρεση</button>}
                  {n > 1 && <span className={sub}>Αλλάζει και στα {n} banners που έχουν αυτή την εικόνα.</span>}
                </span>
              ); })}
              <div className={b.slot === "info-aside" ? "max-w-80" : b.slot === "pdp-below-buybox" ? "max-w-[36rem]" : ""} onClickCapture={(e) => { if ((e.target as HTMLElement).closest("a")) e.preventDefault(); }}>
                {waiting ? <div className="h-28 rounded-xl bg-eu-surface animate-pulse" aria-busy /> : g.layout === "posts" && !p.length ? <Empty>Δεν έχει προϊόντα να δείξει</Empty> : <DesignedBanner d={g} products={p} shape={b.slot === "info-aside" ? "square" : "wide"} href={null} sticker={g.stickerKey ? stickers[g.stickerKey] ?? null : null} />}
              </div>
            </li>
          );
        })}
      </ul>
      {pick && <MediaPickerDialog accept={["image"]} canWrite={false} onClose={() => setPick(null)} onSelect={(a) => { if (a[0]) onSwap("bgImage", pick, a[0].url); setPick(null); }} />}
    </section>
  );
}

/**
 * «Λεκτικά»: όλα τα κείμενα όλων των banners μαζί, ανά ζώνη. Μια φράση αλλάζει παντού με τη μία (π.χ. «Black Friday» →
 * «Cyber Week») και κάθε κείμενο διορθώνεται στη θέση του. Οι αλλαγές αποθηκεύονται με το επόμενο βήμα.
 */
function TextsStep({ docs, year, onChange }: { docs: WizardBanner[]; year: number; onChange: (b: WizardBanner) => void }) {
  const [find, setFind] = useState("");
  const [put, setPut] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const hits = docs.reduce((n, b) => n + countTexts(b, find), 0);
  // προτάσεις για το «Βρες»: μικροί τίτλοι που επαναλαμβάνονται και παλιές χρονιές
  const kickers = docs.map((b) => b.design?.kicker.trim()).filter((x): x is string => !!x);
  const tips = [...new Set([...kickers.filter((k) => kickers.filter((x) => x === k).length > 1), ...docs.flatMap((b) => staleYears([b.design?.kicker, b.design?.title, b.design?.body, b.design?.cta, b.alt], year))])].slice(0, 6);
  const swap = () => {
    const changed = docs.filter((b) => countTexts(b, find));
    for (const b of changed) onChange(replaceTexts(b, find, put));
    setMsg(`Άλλαξαν ${many(hits, "σημείο", "σημεία")} σε ${many(changed.length, "banner", "banners")}. Δες τα παρακάτω: αποθηκεύονται με το επόμενο βήμα.`);
    setFind("");
  };
  const mark = (t: string | null | undefined) => (!!t && ((!!find.trim() && countTexts({ design: null, alt: t, title: "" }, find) > 0) || staleYears([t], year).length > 0) ? "border-eu-amber bg-eu-amber/10" : "");
  return (
    <>
      <Head t="Λεκτικά" lead="Όλα τα κείμενα των banners μαζί, ανά ζώνη. Άλλαξε μια φράση παντού με τη μία, ή διόρθωσε κάθε κείμενο στη θέση του. Με κίτρινο όσα έχουν τη φράση που ψάχνεις ή παλιά χρονιά." />
      <form data-help="wizard.replace" onSubmit={(e) => { e.preventDefault(); if (hits) swap(); }} className="rounded-xl border-2 border-eu-navy/20 bg-white p-3 grid gap-3 min-w-0">
        <div className="grid grid-cols-1 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-3 items-end">
          <F l="Βρες τη φράση"><input className={input} value={find} onChange={(e) => { setFind(e.target.value); setMsg(null); }} placeholder="π.χ. Black Friday" /></F>
          <F l="Βάλε στη θέση της"><input className={input} value={put} onChange={(e) => setPut(e.target.value)} placeholder="π.χ. Cyber Week" /></F>
          <button type="submit" disabled={!hits} className={`${btn} bg-eu-navy text-white hover:bg-eu-blue`}><Replace className="size-4" aria-hidden />{hits ? `Αλλαγή σε ${many(hits, "σημείο", "σημεία")}` : "Αλλαγή παντού"}</button>
        </div>
        {tips.length > 0 && <div className="flex flex-wrap items-center gap-1.5"><span className={sub}>Συχνά στα κείμενα:</span>{tips.map((t) => <button key={t} type="button" onClick={() => { setFind(t); setMsg(null); }} className="rounded-full border border-eu-line bg-white px-3 min-h-11 md:min-h-9 font-bold text-eu-ink-2 text-[length:var(--fs-13)] hover:border-eu-navy cursor-pointer">{t}</button>)}</div>}
        <p className={`m-0 ${sub}`}>{find.trim() && !hits ? "Η φράση δεν υπάρχει σε κανένα κείμενο." : "Πιάνει και κεφαλαία και πεζά. Ψάχνει σε τίτλους, κείμενα, κουμπιά, περιγραφές και στα εσωτερικά ονόματα (π.χ. BF26 → CW26). Κείμενα μέσα σε εικόνες και stickers δεν αλλάζουν από εδώ."}</p>
        {msg && <p role="status" className="m-0 rounded-xl bg-eu-green/10 text-eu-green px-3 py-2 font-semibold text-[length:var(--fs-13)]">{msg}</p>}
      </form>
      <div data-help="wizard.texts-all" className="grid gap-4 min-w-0">
        {SLOTS.filter((z) => docs.some((b) => b.slot === z.key)).map((z) => (
          <section key={z.key} aria-label={z.label} className="grid gap-2 min-w-0">
            <h4 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-15)]">{z.label} <span className="font-normal text-eu-muted text-[length:var(--fs-13)] tabular-nums">· {z.size}</span></h4>
            {docs.filter((b) => b.slot === z.key).map((b) => { const g = b.design; return (
              <div key={b.id} className="rounded-xl border border-eu-line bg-white p-3 grid grid-cols-1 @2xl:grid-cols-2 gap-3 min-w-0">
                <F l="Όνομα (εσωτερικό)"><input className={`${input} ${mark(b.title)}`} maxLength={120} value={b.title} onChange={(e) => onChange({ ...b, title: e.target.value })} /></F>
                <F l="Περιγραφή για αναγνώστες οθόνης"><input className={`${input} ${mark(b.alt)}`} maxLength={300} value={b.alt ?? ""} onChange={(e) => onChange({ ...b, alt: e.target.value || null })} /></F>
                {g ? BANNER_TEXTS.map(([k, label, max]) => <F key={k} l={label} help={`${g[k].length}/${max}`}><input className={`${input} ${mark(g[k])}`} maxLength={max} value={g[k]} onChange={(e) => onChange({ ...b, design: { ...g, [k]: e.target.value } })} /></F>)
                  : <p className={`m-0 @2xl:col-span-2 ${sub}`}>Έτοιμη εικόνα: τα κείμενά της είναι μέσα στην εικόνα και αλλάζουν μόνο με νέα εικόνα, στο βήμα «Banners».</p>}
              </div>
            ); })}
          </section>
        ))}
      </div>
    </>
  );
}

function SourceRow({ on, onPick, title, text }: { on: boolean; onPick: () => void; title: string; text: string }) {
  return (
    <label className={`flex items-center gap-3 rounded-xl border-2 bg-white px-3 py-2 min-h-14 cursor-pointer ${on ? "border-eu-navy" : "border-eu-line hover:border-eu-navy/50"}`}>
      <input type="radio" name="bw-src" checked={on} onChange={onPick} className="size-5 shrink-0 accent-eu-navy" />
      <span className="grid min-w-0"><span className="font-bold text-eu-ink text-[length:var(--fs-14)] break-words">{title}</span><span className={`${sub} break-words`}>{text}</span></span>
    </label>
  );
}

function Stat({ k, v, good, note }: { k: string; v: string; good: boolean; note: string }) {
  return (
    <div className="rounded-xl border border-eu-line bg-white p-3 grid gap-0.5">
      <dt className={sub}>{k}</dt>
      <dd className="m-0 inline-flex items-center gap-1.5 font-heading font-bold text-eu-ink text-[length:var(--fs-24)] tabular-nums">{good ? <CheckCircle2 className="size-5 text-eu-green" aria-hidden /> : <AlertTriangle className="size-5 text-eu-amber" aria-hidden />}{v}</dd>
      <dd className={`m-0 ${sub}`}>{note}</dd>
    </div>
  );
}

function Sec({ I, title, pill, open, "data-help": help, children }: { I: typeof Type; title: string; pill: ReactNode; open?: boolean; "data-help": string; children: ReactNode }) {
  return (
    <details open={open} data-help={help} className="group rounded-xl border border-eu-line bg-white min-w-0">
      <summary className="flex flex-wrap items-center gap-2 px-3 py-2 min-h-12 cursor-pointer list-none [&::-webkit-details-marker]:hidden font-bold text-eu-ink text-[length:var(--fs-15)]"><I className="size-4 shrink-0 text-eu-blue" aria-hidden />{title}<span className="ml-auto inline-flex items-center gap-2">{pill}<ChevronDown className="size-4 text-eu-muted group-open:rotate-180" aria-hidden /></span></summary>
      <div className="px-3 pb-3 grid gap-3 min-w-0">{children}</div>
    </details>
  );
}

/** Ένα banner του wizard: ζωντανή προεπισκόπηση και τέσσερις ενότητες (sticker, προϊόντα, φόντο και σήμα, κείμενα και σύνδεσμος). */
function BannerStep({ b, n, of, all, onJump, year, data, sticker, onSticker, onChange }: { b: WizardBanner; n: number; of: number; /** όλα τα banners, για το «Πήγαινε σε» */ all: WizardBanner[]; onJump: (i: number) => void; year: number; data: WizardData; sticker: StickerParams | null; onSticker: (key: string, p: StickerParams) => void; onChange: (b: WizardBanner) => void }) {
  const g = b.design;
  const set = (p: Partial<WizardBanner>) => onChange({ ...b, ...p });
  const setG = (p: Partial<BannerDesign>) => g && set({ design: { ...g, ...p } });
  const setP = (p: Partial<BannerDesign["products"]>) => g && setG({ products: { ...g.products, ...p } });
  const [products, setProducts] = useState<BannerProduct[]>([]);
  const [sample, setSample] = useState(false);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [browse, setBrowse] = useState(false);
  const [cut, setCut] = useState(0);
  const [cutOf, setCutOf] = useState<string | null>(null);
  const [cutting, setCutting] = useState(false);
  const [cutMsg, setCutMsg] = useState<string | null>(null);
  const [xls, setXls] = useState<{ busy: boolean; msg: string | null; ok: boolean }>({ busy: false, msg: null, ok: true });
  const [list, setList] = useState<CodeMatch[]>(excelList);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");

  const pkey = g ? `${g.products.source}|${g.products.ids.join(",")}|${g.products.max}|${g.products.cutout}|${b.promotionId ?? ""}|${cut}` : "";
  useEffect(() => {
    if (!g || g.products.source === "none") { const t = setTimeout(() => setProducts([]), 0); return () => clearTimeout(t); }
    let on = true;
    // «Τα διαλέγω εγώ»: διαβάζονται όλα της λίστας (και όσα δεν χωράνε στο «Πόσα φαίνονται»), για να βγει το φόντο από όλα· το banner κόβει μόνο του
    const all = g.products.source === "manual" ? { ...g, products: { ...g.products, max: MAX_BANNER_PRODUCTS } } : g;
    const t = setTimeout(() => { void bannerPreviewProductsAction(all, b.promotionId).then(async (r) => {
      const fill = r.length ? [] : await bannerSampleProductsAction(g).catch(() => []);
      if (on) { setProducts(r.length ? r : fill); setSample(!r.length && fill.length > 0); }
    }).catch(() => {}); }, 300);
    return () => { on = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- μόνο όταν αλλάξει το κλειδί των προϊόντων
  }, [pkey]);

  const own = sample ? [] : products;
  const withBg = g?.products.cutout ? own.filter((p) => p.image && !p.cutout) : [];
  const old = staleYears(g ? [g.kicker, g.title, g.body, g.cta, b.alt] : [b.alt], year);
  const issues = bannerTodo(b, year);
  const onProduct = (p: BrowseProduct) => toggle(p);
  // η «Αφαίρεση φόντου τώρα» παίρνει έως 6 τη φορά: όλη η λίστα σε παρτίδες
  const cutAll = () => {
    setCutting(true); setCutMsg(null);
    void (async () => {
      const ids = withBg.map((p) => p.id);
      let made = 0, failed = 0;
      for (let i = 0; i < ids.length; i += 6) { const r = await bannerCutoutsNowAction(ids.slice(i, i + 6)); made += r.made; failed += r.failed; setCut((x) => x + 1); }
      setCutMsg(made ? `Έγινε σε ${made}.${failed ? ` Σε ${failed} δεν βγήκε καθαρό και έμεινε η αρχική φωτογραφία.` : ""}` : "Δεν βγήκε καθαρό αποτέλεσμα: μένει η αρχική φωτογραφία.");
    })().catch(() => setCutMsg("Δεν έγινε. Δοκίμασε ξανά.")).finally(() => setCutting(false));
  };
  /** Excel / CSV με κωδικούς → τα ενεργά προϊόντα του αρχείου σε σελίδες, για να διαλέξεις έως 12 στη λίστα «Τα διαλέγω εγώ». */
  const fromExcel = (file: File | undefined) => {
    if (!file || !g) return;
    setXls({ busy: true, msg: null, ok: true });
    const fd = new FormData(); fd.set("file", file);
    void promoCodesAction(fd).then((r) => {
      if (!r.ok) { setXls({ busy: false, msg: r.error, ok: false }); return; }
      const live = r.found.filter((p) => p.active), off = r.found.length - live.length;
      if (!live.length) { setXls({ busy: false, msg: "Κανένας κωδικός του αρχείου δεν αντιστοιχεί σε ενεργό προϊόν του καταλόγου.", ok: false }); return; }
      excelList = live; setList(live); setPage(0); setQ("");
      if (g.products.source !== "manual") setP({ source: "manual" });
      setXls({ busy: false, ok: true, msg: `Το αρχείο έχει ${many(live.length, "προϊόν", "προϊόντα")}: διάλεξε έως ${MAX_BANNER_PRODUCTS} από τη λίστα του παρακάτω.${off ? ` ${many(off, "είναι ανενεργό και έμεινε", "είναι ανενεργά και έμειναν")} εκτός.` : ""}${r.missing.length ? ` ${many(r.missing.length, "κωδικός δεν βρέθηκε", "κωδικοί δεν βρέθηκαν")}: ${r.missing.slice(0, 5).join(", ")}${r.missing.length > 5 ? "…" : ""}.` : ""}` });
    }).catch(() => setXls({ busy: false, msg: "Το αρχείο δεν διαβάστηκε. Δοκίμασε ξανά.", ok: false }));
  };
  const toggle = (p: { id: string; title: string }) => { if (!g) return; const has = g.products.ids.includes(p.id); if (!has && g.products.ids.length >= MAX_BANNER_PRODUCTS) return; setPicked((m) => ({ ...m, [p.id]: p.title })); setP({ source: "manual", ids: has ? g.products.ids.filter((x) => x !== p.id) : [...g.products.ids, p.id] }); };
  const shown = q.trim() ? list.filter((p) => plain(`${p.title} ${p.sku}`).includes(plain(q.trim()))) : list;
  const pages = Math.max(1, Math.ceil(shown.length / EXCEL_PAGE)), at = Math.min(page, pages - 1);
  const link = (
    <>
      <F l="Πού πηγαίνει: landing page" help={data.landings.length ? undefined : "Δεν υπάρχει ακόμη landing page."}><select className={input} value={b.landingId ?? ""} onChange={(e) => set({ landingId: e.target.value || null })}><option value="">— χωρίς —</option>{data.landings.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></F>
      <LinkInput value={b.href ?? ""} onChange={(v) => set({ href: v || null })} />
      <F l="Περιγραφή για αναγνώστες οθόνης" help="Τι δείχνει το banner, σε μία φράση."><input className={input} value={b.alt ?? ""} onChange={(e) => set({ alt: e.target.value || null })} /></F>
      <F l="Όνομα (εσωτερικό)" help="Για να το βρίσκεις στη λίστα· ο πελάτης δεν το βλέπει."><input className={input} maxLength={120} value={b.title} onChange={(e) => set({ title: e.target.value })} /></F>
    </>
  );

  return (
    <div className="grid gap-3 min-w-0">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-18)] min-w-0 break-words">Banner {n} από {of} · {b.title}</h3>
        <span className={`${sub} tabular-nums`}>{slotLabel(b.slot)} · {slotSize(b.slot)}</span>
        {all.length > 1 && <label data-help="wizard.jump" className="basis-full @2xl:basis-auto inline-flex items-center gap-2 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Πήγαινε σε<select className={`${input} @2xl:w-64`} value={b.id} onChange={(e) => onJump(all.findIndex((x) => x.id === e.target.value))}>{all.map((x, i) => <option key={x.id} value={x.id}>{i + 1}. {x.title}</option>)}</select></label>}
        <a href={`/admin/prosfores/theseis/${b.id}`} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 min-h-11 md:min-h-8 font-bold text-eu-blue text-[length:var(--fs-13)] hover:underline" title="Θέσεις στοιχείων, στυλ, κίνηση, ημερομηνίες">Πλήρης editor <ExternalLink className="size-3.5" aria-hidden /></a>
      </header>

      <div className="grid grid-cols-1 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] gap-4 items-start">
        <div data-help="wizard.preview" className="grid gap-2 min-w-0 @4xl:order-last @4xl:sticky @4xl:top-0">
          <div className="rounded-2xl border border-eu-line bg-eu-line-2 p-3">
            <div className={`mx-auto ${b.slot === "info-aside" ? "max-w-80" : ""}`}>
              {g ? (g.layout === "posts" && !products.length ? <Empty>Διάλεξε προϊόντα για να φανεί το banner</Empty> : <div onClickCapture={(e) => { if ((e.target as HTMLElement).closest("a")) e.preventDefault(); }}><DesignedBanner d={g} products={products} shape={b.slot === "info-aside" ? "square" : "wide"} href={b.href ?? (b.landingId ? "#" : null)} sticker={g.stickerKey ? sticker : null} /></div>)
                // eslint-disable-next-line @next/next/no-img-element -- εικόνα από τη βιβλιοθήκη, όπως στον editor
                : b.image ? <img src={b.image} alt={b.alt ?? ""} className="block w-full h-auto rounded-2xl" />
                : <Empty>Διάλεξε εικόνα για να τη δεις εδώ</Empty>}
            </div>
          </div>
          {sample && g && g.products.source !== "none" && <p role="status" className="m-0 rounded-xl bg-eu-amber/15 px-3 py-2 text-eu-ink text-[length:var(--fs-13)]"><b>Βλέπεις δείγμα προϊόντων.</b> Το banner δεν έχει ακόμη δικά του: διάλεξέ τα στην ενότητα «Προϊόντα».</p>}
          {issues.length ? <ul className="m-0 p-0 list-none grid gap-1">{issues.map((x) => <li key={x} className="flex items-start gap-1.5 text-eu-ink font-semibold text-[length:var(--fs-13)]"><AlertTriangle className="size-4 mt-0.5 shrink-0 text-eu-amber" aria-hidden />{x}</li>)}</ul>
            : <p className="m-0 inline-flex items-center gap-1.5 text-eu-green font-bold text-[length:var(--fs-13)]"><Check className="size-4" aria-hidden />Έτσι θα το δει ο πελάτης. Οι τιμές είναι οι τωρινές του καταλόγου.</p>}
        </div>

        <div className="grid gap-2 min-w-0">
          {!g && (
            <Sec I={ImageIcon} title="Εικόνα" open data-help="wizard.image" pill={<Pill tone={b.image ? "plain" : "warn"}>{b.image ? "Η εικόνα της παλιάς καμπάνιας" : "Λείπει"}</Pill>}>
              <ImageUrlField label="Εικόνα" value={b.image ?? ""} onChange={(v) => set({ image: v || null })} help={`Μέγεθος: ${SLOTS.find((s) => s.key === b.slot)?.size ?? ""}`} />
              <ImageUrlField label="Εικόνα για κινητό (προαιρετικά)" value={b.imageMobile ?? ""} onChange={(v) => set({ imageMobile: v || null })} />
            </Sec>
          )}
          {g && (
            <>
              <Sec I={Sticker} title="Sticker" data-help="wizard.sticker" pill={<Pill tone="plain">{g.stickerKey ? "Έχει sticker" : "Χωρίς sticker"}</Pill>}>
                <StickerPicker value={g.stickerKey} onChange={(v, o) => { if (o) onSticker(o.key, o.params); setG({ stickerKey: v }); }} />
              </Sec>

              <Sec I={ShoppingBag} title="Προϊόντα" open data-help="wizard.products" pill={g.products.source === "none" ? <Pill tone="plain">Χωρίς προϊόντα</Pill> : withBg.length ? <Pill tone="warn">{withBg.length} με φόντο</Pill> : own.length ? <Pill tone="ok">{many(own.length, "προϊόν", "προϊόντα")}</Pill> : <Pill tone="warn">Κανένα ακόμη</Pill>}>
                <Choice label="Ποια προϊόντα δείχνει" value={g.products.source} options={[{ key: "none", label: "Χωρίς", help: "Μόνο κείμενο και φόντο." }, { key: "promotion", label: "Της προσφοράς", help: "Τα προϊόντα της προσφοράς με τη μεγαλύτερη έκπτωση. Αλλάζουν μόνα τους." }, { key: "manual", label: "Τα διαλέγω εγώ", help: `Έως ${MAX_BANNER_PRODUCTS} προϊόντα του καταλόγου.` }]} onChange={(v) => setP({ source: v })} />
                {g.products.source === "promotion" && (
                  <F l="Προσφορά" help={data.promos.length ? "Το banner φαίνεται μόνο όσο η προσφορά είναι ενεργή." : "Η καμπάνια δεν έχει ακόμη προσφορά. Πρόσθεσέ τη στο βήμα «Περιεχόμενα» της καμπάνιας, ή διάλεξε προϊόντα με το «Τα διαλέγω εγώ»."}>
                    <select className={input} value={b.promotionId ?? ""} onChange={(e) => set({ promotionId: e.target.value || null })}><option value="">— διάλεξε —</option>{data.promos.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
                  </F>
                )}
                {g.products.source !== "none" && (
                  <>
                    {g.products.source === "manual" && <p className="m-0 flex flex-wrap items-center gap-2 font-bold text-eu-ink text-[length:var(--fs-14)]">Στη λίστα <Pill tone={g.products.ids.length >= MAX_BANNER_PRODUCTS ? "warn" : "plain"}>{g.products.ids.length} από {MAX_BANNER_PRODUCTS}</Pill>{g.products.ids.length > 0 && <button type="button" onClick={() => setP({ ids: [] })} className="ml-auto min-h-11 md:min-h-9 font-bold text-eu-blue text-[length:var(--fs-13)] hover:underline cursor-pointer">Άδειασμα λίστας</button>}</p>}
                    {own.length > 0 && <ul className="m-0 p-0 list-none grid gap-1.5">{own.map((p) => (
                      <li key={p.id} className="flex items-center gap-2 rounded-xl border border-eu-line p-1.5">
                        {/* eslint-disable-next-line @next/next/no-img-element -- μικρογραφία καταλόγου, όπως στον editor */}
                        {p.image ? <img src={p.image} alt="" className="size-11 rounded-md object-contain bg-white shrink-0" /> : <span className="size-11 rounded-md bg-eu-surface shrink-0" />}
                        <span className="min-w-0 flex-1 grid"><span className="font-bold text-eu-ink text-[length:var(--fs-13)] line-clamp-2">{p.title}</span><span className="text-eu-muted text-[length:var(--fs-12)] tabular-nums">{p.price.toLocaleString("el-GR")} € τώρα</span>
                          {p.image && g.products.cutout && <button type="button" data-help="wizard.cutout" onClick={() => setCutOf(p.id)} className={`justify-self-start inline-flex items-center gap-1.5 min-h-11 text-left font-bold text-[length:var(--fs-13)] underline-offset-4 hover:underline cursor-pointer ${p.cutout ? "text-eu-green" : "text-eu-blue"}`}>{p.cutout ? <><Check className="size-4" aria-hidden />Χωρίς φόντο · δες ή άλλαξε</> : <><Scissors className="size-4" aria-hidden />Αφαίρεση φόντου</>}</button>}
                        </span>
                        {g.products.source === "manual" && <button type="button" onClick={() => setP({ ids: g.products.ids.filter((x) => x !== p.id) })} aria-label={`Αφαίρεση: ${p.title}`} className="size-11 shrink-0 grid place-items-center rounded-full hover:bg-eu-surface cursor-pointer"><X className="size-4" aria-hidden /></button>}
                      </li>
                    ))}</ul>}
                    {g.products.source === "manual" && g.products.ids.some((id) => !own.some((p) => p.id === id)) && <p className={`m-0 ${sub}`}>Φόρτωση: {g.products.ids.filter((id) => !own.some((p) => p.id === id)).map((id) => picked[id] ?? "προϊόν").join(", ")}…</p>}
                    {cutOf && (() => { const p = own.find((x) => x.id === cutOf); return <ProductCutoutDialog id={cutOf} title={p?.title ?? "προϊόν"} photo={p && !p.cutout ? p.image : null} saved={p?.cutout ? p.image : null} onClose={() => setCutOf(null)} onDone={() => { setCutOf(null); setCut((x) => x + 1); }} />; })()}
                    {g.products.source === "manual" && (
                      <>
                        <AddProduct full={g.products.ids.length >= MAX_BANNER_PRODUCTS} has={(id) => g.products.ids.includes(id)} onAdd={toggle} />
                        <div data-help="wizard.excel" className="grid gap-2 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={sub}>ή πρόσθεσε πολλά μαζί:</span>
                            <button type="button" onClick={() => setBrowse((x) => !x)} aria-expanded={browse} className={`${ghost} md:min-h-9`}><ListTree className="size-4" aria-hidden />{browse ? "Κλείσιμο καταλόγου" : "Από τον κατάλογο"}</button>
                            <label className={`${ghost} md:min-h-9 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-eu-blue ${xls.busy ? "opacity-45" : ""}`} title="Αρχείο με μία στήλη κωδικών (SKU, EAN ή κωδικός SoftOne)">{xls.busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileSpreadsheet className="size-4" aria-hidden />}{xls.busy ? "Διαβάζω το αρχείο…" : list.length ? "Άλλο Excel" : "Από Excel"}<input type="file" accept=".xlsx,.csv,.txt" className="sr-only" disabled={xls.busy} onChange={(e) => { fromExcel(e.target.files?.[0]); e.target.value = ""; }} /></label>
                          </div>
                          {xls.msg && <p role={xls.ok ? "status" : "alert"} className={`m-0 rounded-xl px-3 py-2 font-semibold text-[length:var(--fs-13)] ${xls.ok ? "bg-eu-green/10 text-eu-green" : "bg-eu-red/10 text-eu-red"}`}>{xls.msg}</p>}
                          {browse && <div className="rounded-xl border-2 border-eu-navy/20 bg-white p-2.5 min-w-0"><ProductBrowser mode="products" selected={new Set(g.products.ids)} onProduct={onProduct} /></div>}
                  {list.length > 0 && (
                    <div data-help="wizard.excel-pick" className="rounded-xl border-2 border-eu-navy/20 bg-eu-surface/50 p-2.5 grid gap-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Από το Excel <span className="font-normal text-eu-muted tabular-nums">· {many(list.length, "προϊόν", "προϊόντα")}</span></span>
                        <label className="relative flex-1 basis-48"><Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-eu-muted" aria-hidden /><input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Όνομα ή κωδικός" aria-label="Αναζήτηση στα προϊόντα του Excel" className={`${input} pl-9`} /></label>
                      </div>
                      {shown.length === 0 ? <p className={`m-0 ${sub}`}>Κανένα προϊόν του αρχείου δεν ταιριάζει με «{q}».</p> : (
                        <ul className="m-0 p-0 list-none grid gap-1">
                          {shown.slice(at * EXCEL_PAGE, (at + 1) * EXCEL_PAGE).map((p) => { const on = g.products.source === "manual" && g.products.ids.includes(p.id), full = !on && g.products.source === "manual" && g.products.ids.length >= MAX_BANNER_PRODUCTS; return (
                            <li key={p.id}><label className={`flex items-center gap-2.5 rounded-lg border bg-white px-2.5 py-1.5 min-h-11 ${full ? "opacity-50" : "cursor-pointer"} ${on ? "border-eu-navy" : "border-eu-line"}`}>
                              <input type="checkbox" checked={on} disabled={full} onChange={() => toggle(p)} className="size-5 shrink-0 accent-eu-navy" />
                              <span className="grid min-w-0"><span className="font-bold text-eu-ink text-[length:var(--fs-13)] line-clamp-2">{p.title}</span><span className="font-mono text-eu-muted text-[length:var(--fs-12)]">{p.sku}</span></span>
                            </label></li>
                          ); })}
                        </ul>
                      )}
                      {pages > 1 && (
                        <nav aria-label="Σελίδες προϊόντων του Excel" className="flex flex-wrap items-center justify-between gap-2">
                          <button type="button" disabled={at === 0} onClick={() => setPage(at - 1)} className={`${ghost} md:min-h-9`}><ChevronLeft className="size-4" aria-hidden />Προηγούμενα</button>
                          <span className={`${sub} tabular-nums`}>Σελίδα {at + 1} από {pages}</span>
                          <button type="button" disabled={at >= pages - 1} onClick={() => setPage(at + 1)} className={`${ghost} md:min-h-9`}>Επόμενα<ChevronRight className="size-4" aria-hidden /></button>
                        </nav>
                      )}
                      {g.products.source === "manual" && g.products.ids.length >= MAX_BANNER_PRODUCTS && <p className={`m-0 ${sub}`}>Η λίστα γέμισε ({MAX_BANNER_PRODUCTS}). Βγάλε ένα για να βάλεις άλλο.</p>}
                    </div>
                  )}
                        </div>
                      </>
                    )}
                    {withBg.length > 0 && (
                      <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-eu-chip px-3 py-2 text-eu-navy text-[length:var(--fs-13)]">
                        <span className="flex-1 basis-56"><b>{many(withBg.length, "προϊόν έχει", "προϊόντα έχουν")} ακόμη φόντο στη φωτογραφία</b> και φαίνονται σε λευκό πλαίσιο. Βγάλ’ το από όλα μαζί (περίπου 2″ το καθένα), ή ένα-ένα για να δεις πριν και μετά. Η φωτογραφία χωρίς φόντο ισχύει σε όλα τα banners που δείχνουν το προϊόν.{cutMsg && <span className="block font-bold">{cutMsg}</span>}</span>
                        <button type="button" disabled={cutting} onClick={cutAll} className={`${btn} bg-eu-navy text-white hover:bg-eu-blue`}>{cutting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Scissors className="size-4" aria-hidden />}{cutting ? "Αφαιρώ το φόντο…" : "Αφαίρεση φόντου σε όλα"}</button>
                      </p>
                    )}
                    <Choice label="Πόσα φαίνονται στο banner" value={String(g.products.max)} options={(g.layout === "posts" ? [1, 2, 3, 4, 5, 6, 8, 10, 12] : [1, 2, 3]).map((n) => ({ key: String(n), label: String(n) }))} onChange={(v) => setP({ max: Number(v) })} />
                    {g.products.source === "manual" && g.products.ids.length > g.products.max && <p className={`m-0 ${sub}`}>Η λίστα έχει {g.products.ids.length} προϊόντα και το banner δείχνει τα πρώτα {g.products.max}.{g.layout === "posts" ? ` Σε υπολογιστή μπαίνουν ${g.products.perRow} ανά σειρά (${PER_ROW[0]}–${PER_ROW[PER_ROW.length - 1]}, αλλάζει στον πλήρη editor).` : ""}</p>}
                    <label className="inline-flex items-center gap-2 min-h-11 text-eu-ink-2 text-[length:var(--fs-14)] cursor-pointer"><input type="checkbox" checked={g.products.cutout} onChange={(e) => setP({ cutout: e.target.checked })} className="size-5 accent-eu-navy" />Φωτογραφίες προϊόντων χωρίς φόντο</label>
                  </>
                )}
              </Sec>

              <Sec I={PaintBucket} title="Φόντο και σήμα" data-help="wizard.background" pill={<Pill tone="plain">{g.bg.image ? "Με εικόνα φόντου" : "Χρώμα"}{g.logo ? " · σήμα" : ""}</Pill>}>
                <Color l="Χρώμα φόντου" value={g.bg.color} onChange={(v) => setG({ bg: { ...g.bg, color: v } })} />
                <ImageUrlField label="Εικόνα φόντου (προαιρετικό)" value={g.bg.image ?? ""} onChange={(v) => setG({ bg: { ...g.bg, image: v || null } })} help="Το κενό εικαστικό της καμπάνιας. Καλύπτει όλο το banner και κόβεται στις άκρες." />
                <ImageUrlField label="Σήμα καμπάνιας (προαιρετικό)" value={g.logo ?? ""} onChange={(v) => setG({ logo: v || null })} help="Π.χ. το «Black Friday» σε PNG με διαφάνεια." />
              </Sec>
            </>
          )}

          <Sec I={Type} title="Κείμενα και σύνδεσμος" open={old.length > 0} data-help="wizard.texts" pill={old.length ? <Pill tone="warn">Γράφει ακόμη «{old.join("», «")}»</Pill> : <Pill tone="plain">{g?.title || b.alt || "Χωρίς κείμενο"}</Pill>}>
            {g && (
              <>
                <F l="Μικρός τίτλος"><input className={input} maxLength={40} value={g.kicker} onChange={(e) => setG({ kicker: e.target.value })} /></F>
                <F l="Τίτλος" help={`${g.title.length}/80`}><input className={input} maxLength={80} value={g.title} onChange={(e) => setG({ title: e.target.value })} /></F>
                <F l="Κείμενο (προαιρετικό)"><textarea rows={2} className={`${input} py-2`} maxLength={160} value={g.body} onChange={(e) => setG({ body: e.target.value })} /></F>
                <F l="Κουμπί" help="Κενό = χωρίς κουμπί."><input className={input} maxLength={30} value={g.cta} onChange={(e) => setG({ cta: e.target.value })} /></F>
              </>
            )}
            {link}
          </Sec>
        </div>
      </div>
    </div>
  );
}

let sitePages: Promise<LinkPage[]> | null = null;
const loadPages = () => (sitePages ??= linkPagesAction().catch(() => { sitePages = null; return []; }));
const okHref = (h: string) => !h || /^\/(?!\/)\S*$/.test(h) || /^https:\/\/\S+$/.test(h);

/**
 * Ο σύνδεσμος του banner: όσο γράφεις (όνομα σελίδας ή διεύθυνση) βγαίνουν οι σελίδες πρώτου επιπέδου του site, οι κύριες
 * κατηγορίες και οι landing pages· πατάς μία και μπαίνει η διεύθυνσή της. Δέχεται και δική σου διεύθυνση (/… ή https://…).
 */
function LinkInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [pages, setPages] = useState<LinkPage[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => { let on = true; void loadPages().then((p) => { if (on) setPages(p); }); return () => { on = false; }; }, []);
  const now = pages.find((p) => p.href === value);
  // η διεύθυνση που ήδη διάλεξες δεν φιλτράρει τη λίστα: ξαναβλέπεις όλες τις σελίδες για να αλλάξεις
  const hits = matchPages(pages, now ? "" : value).slice(0, 8);
  return (
    <div data-help="wizard.link" className="grid gap-1 min-w-0">
      <label className="grid gap-1 font-bold text-eu-ink-2 text-[length:var(--fs-14)]">ή σύνδεσμος
        <input className={input} value={value} role="combobox" aria-expanded={open && hits.length > 0} aria-controls="bw-links" aria-autocomplete="list" autoComplete="off" spellCheck={false}
          onChange={(e) => { onChange(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={(e) => { if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); } }} placeholder="Γράψε σελίδα (π.χ. προσφορές) ή /k/… ή https://…" />
      </label>
      {now ? <span className="inline-flex items-center gap-1.5 text-eu-green font-bold text-[length:var(--fs-13)]"><Check className="size-4" aria-hidden />{now.kind}: {now.label}</span>
        : !okHref(value) && !(open && hits.length > 0) ? <span role="alert" className="text-eu-red font-bold text-[length:var(--fs-13)]">Ο σύνδεσμος ξεκινά με / (σελίδα του site) ή https://. Διάλεξε μια σελίδα από τη λίστα.</span>
        : <span className="font-normal text-eu-muted text-[length:var(--fs-13)]">{open && hits.length > 0 && value ? "Διάλεξε μια σελίδα από τη λίστα." : "Γράψε το όνομα μιας σελίδας και διάλεξέ τη, ή βάλε δική σου διεύθυνση."}</span>}
      {open && hits.length > 0 && (
        <ul id="bw-links" role="listbox" aria-label="Σελίδες του site" className="m-0 p-1 list-none grid gap-0.5 rounded-xl border border-eu-line bg-white">
          {hits.map((p) => (
            // onMouseDown: η επιλογή γίνεται πριν φύγει η εστίαση από το πεδίο (αλλιώς η λίστα κλείνει πριν το κλικ)
            <li key={p.href} role="option" aria-selected={p.href === value}><button type="button" tabIndex={-1} onMouseDown={(e) => { e.preventDefault(); onChange(p.href); setOpen(false); }} className={`w-full flex flex-wrap items-center gap-x-2.5 gap-y-0.5 rounded-lg px-2.5 py-1.5 min-h-11 text-left cursor-pointer hover:bg-eu-chip ${p.href === value ? "bg-eu-chip" : ""}`}>
              <span className="font-bold text-eu-ink text-[length:var(--fs-13)]">{p.label}</span>
              <span className="font-mono text-eu-ink-3 text-[length:var(--fs-12)] break-all">{p.href}</span>
              <span className="ml-auto text-eu-muted text-[length:var(--fs-12)]">{p.kind}</span>
            </button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Hit = { id: string; label: string; sub: string };
/**
 * Το «+» κάτω από τα επιλεγμένα: γράφεις όνομα ή κωδικό, βγαίνουν έως 8 ενεργά προϊόντα και με ένα πάτημα (ή Enter για το
 * πρώτο) μπαίνει στη λίστα. Το πεδίο αδειάζει και μένει έτοιμο για το επόμενο.
 */
function AddProduct({ full, has, onAdd }: { full: boolean; has: (id: string) => boolean; onAdd: (p: { id: string; title: string }) => void }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Hit[] | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const term = q.trim();
  useEffect(() => {
    let on = true;
    const t = setTimeout(() => { if (term.length < 2) { setRes(null); return; } void searchTargetsAction("product", term).then((r) => { if (on) setRes(r); }).catch(() => { if (on) setRes([]); }); }, term.length < 2 ? 0 : 250);
    return () => { on = false; clearTimeout(t); };
  }, [term]);
  const add = (r: Hit) => { onAdd({ id: r.id, title: r.label }); setQ(""); setRes(null); box.current?.focus(); };
  const first = res?.find((r) => !has(r.id));
  return (
    <div data-help="wizard.add" className="grid gap-1.5 min-w-0">
      <label className="grid gap-1 font-bold text-eu-ink-2 text-[length:var(--fs-14)]">Πρόσθεσε προϊόν
        <span className="relative block">
        <Plus className="absolute left-3 top-1/2 -translate-y-1/2 size-5 text-eu-blue" aria-hidden />
        <input ref={box} type="search" autoComplete="off" disabled={full} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (first) add(first); } }} placeholder={full ? "Η λίστα γέμισε" : "Όνομα ή κωδικός"} className={`${input} pl-10 border-dashed disabled:bg-eu-surface`} />
        </span>
        {full && <span className="font-normal text-eu-ink-3 text-[length:var(--fs-13)]">Έχεις {MAX_BANNER_PRODUCTS}, όσα παίρνει ένα banner. Βγάλε ένα από τη λίστα για να βάλεις άλλο.</span>}
      </label>
      {term.length >= 2 && (res === null ? <p className={`m-0 inline-flex items-center gap-1.5 ${sub}`}><Loader2 className="size-4 animate-spin" aria-hidden />Ψάχνω…</p>
        : !res.length ? <p role="status" className={`m-0 ${sub}`}>Δεν βρέθηκε ενεργό προϊόν με «{term}». Δοκίμασε τον κωδικό του ή λιγότερες λέξεις.</p> : (
          <ul aria-label="Αποτελέσματα" className="m-0 p-1 list-none grid gap-0.5 rounded-xl border border-eu-line bg-white">
            {res.slice(0, 8).map((r) => { const inList = has(r.id); return (
              <li key={r.id}><button type="button" disabled={inList} onClick={() => add(r)} className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 min-h-11 text-left cursor-pointer hover:bg-eu-chip disabled:cursor-default disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-eu-blue ${r === first ? "bg-eu-surface" : ""}`}>
                {inList ? <Check className="size-4 shrink-0 text-eu-green" aria-hidden /> : <Plus className="size-4 shrink-0 text-eu-blue" aria-hidden />}
                <span className="grid min-w-0 flex-1"><span className={`font-bold text-[length:var(--fs-13)] line-clamp-2 ${inList ? "text-eu-ink-3" : "text-eu-ink"}`}>{r.label}</span><span className="text-eu-muted text-[length:var(--fs-12)] break-words">{r.sub}</span></span>
                {inList ? <span className={sub}>στη λίστα</span> : r === first && <span className="hidden @md:inline rounded-md border border-eu-line bg-white px-1.5 py-0.5 font-mono text-eu-ink-3 text-[length:var(--fs-12)]">Enter</span>}
              </button></li>
            ); })}
          </ul>
        ))}
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <div className="grid place-items-center rounded-2xl border-2 border-dashed border-eu-line bg-white min-h-40 p-4 text-center text-eu-muted text-[length:var(--fs-14)]">{children}</div>;
}
