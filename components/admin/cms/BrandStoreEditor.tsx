"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock, Check, ChevronDown, ChevronLeft, CircleAlert, ExternalLink, EyeOff, History,
  IdCard, Keyboard, Loader2, Maximize2, Minimize2, MoreHorizontal, Palette, QrCode, Redo2, Rocket, RotateCcw, Send, Undo2, X, type LucideIcon,
} from "lucide-react";
import { withRegions, type BrandBlock, type BrandStore } from "@/lib/cms/brand-store";
import { checkStore, type Issue } from "@/lib/cms/brand-store-check";
import { blkKey, diffBrand, flattenBrand, revertBrandChange, type BrandChange, type BrandItem } from "@/lib/cms/brand-diff";
import { stable } from "@/lib/cms/list-diff";
import type { HomeHealth } from "@/lib/cms/home-health";
import type { Review } from "@/lib/cms/doc-plans";
import { brandHealthAction, publishAction, revertAction, saveDraftAction, unpublishAction, type PickProduct } from "@/app/admin/(shell)/cms/brand-stores/actions";
import { clearReviewAction, plansAction, saveScenarioAction, submitReviewAction, type PlanRef } from "@/app/admin/(shell)/cms/plans-actions";
import { ResultBanner, StatusPill } from "@/components/admin/settings/ui";
import { HistoryDialog, KeysDialog, PlansDialog, PublishDialog, ShareDialog, type Noun } from "./EditorDialogs";
import { ico, visSummary, type Vis } from "./EditorKit";
import { BLOCK_INFO } from "./brand/BlockEditors";
import { Designer, type DesignerDoc } from "./Designer";
import { ProductList } from "./brand/ProductPicker";
import { StylePanel } from "./brand/StylePanel";
import { Area, LinkField, MediaUrl, Txt } from "./brand/fields";
import { LogoField } from "./brand/LogoField";

/** Στις σελίδες μαρκών: όλα εκτός από τα «Καταστήματα» (ταιριάζουν στις πληροφοριακές σελίδες). */
const BRAND_TYPES: BrandBlock["type"][] = ["new-arrivals", "series", "offers", "story", "tech", "support", "video", "announcement", "usp", "banner", "products-auto", "categories", "faq", "text", "gallery", "cta", "ad", "promo-products", "promo-landing", "coupon"];

type Item = BrandItem;
type Part = "identity" | "theme" | "hero";
const PART: Record<Part, { label: string; help: string; I: LucideIcon }> = {
  identity: { label: "Ταυτότητα & Google", help: "Όνομα, λογότυπο και πώς εμφανίζεται η σελίδα στη Google.", I: IdCard },
  theme: { label: "Χρώματα της μάρκας", help: "Όλη η σελίδα παίρνει αυτά τα χρώματα· το μενού, το καλάθι και ο Ερμής μένουν στα χρώματα της Euronics.", I: Palette },
  hero: { label: "Hero", help: "Το πρώτο που βλέπει ο επισκέπτης: τίτλος σε τρεις γραμμές (η τελευταία στο χρώμα της μάρκας), κείμενο, κουμπί και το κορυφαίο προϊόν.", I: Palette },
};
const itemName = (it: Item) => (it.kind === "part" ? PART[it.part].label : it.kind === "region" ? `Περιοχή «${it.r.name}»` : `${BLOCK_INFO[it.b.type].label}${it.b.title ? ` · ${it.b.title}` : ""}`);
/** Από τον έλεγχο της σελίδας (anchor) στο στοιχείο της λίστας. */
const issueKey = (e: Issue) => (e.anchor?.startsWith("blk-") ? blkKey(e.anchor.slice(4)) : e.anchor === "sec-hero" ? "part:hero" : e.anchor === "sec-identity" ? "part:identity" : e.where === "Χρώματα" ? "part:theme" : "");
/** Στοιχείο της λίστας → τι επιλέγεται στον καμβά («blk:…» ή «region:…»)· οι ρυθμίσεις όλης της σελίδας δεν είναι πάνω του. */
const selOf = (key: string) => (key === "part:hero" ? "region:hero" : key.startsWith("part:") ? null : key);
const whenShort = (iso: string) => new Date(iso).toLocaleString("el-GR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const typing = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]");

type Dialog = "publish" | "plans" | "history" | "share" | "keys" | null;
export type BrandPlansInfo = { review: Review | null; scheduled: { name: string; publishAt: string }[] };
type Props = {
  initial: BrandStore; published: BrandStore | null; savedAt: string; brand: { id: string; name: string; logo: string | null }; info: Record<string, PickProduct>;
  canPublish: boolean; health: HomeHealth; plans: BrandPlansInfo; me: string;
};

/**
 * Σελίδα μάρκας: εδώ το περιεχόμενο (ταυτότητα, χρώματα, hero, περιοχές με components), αναίρεση, αυτόματη αποθήκευση, έλεγχος &
 * δημοσίευση, σενάρια, ιστορικό, έγκριση, QR. Το πώς δουλεύεις (στοιχεία και περιοχές αριστερά, καμβάς στη μέση, ρυθμίσεις δεξιά)
 * είναι ο κοινός Designer, ίδιος με τις δικές σου σελίδες και το Wellness. Το hero και ο κατάλογος είναι σταθερά κομμάτια του.
 */
export function BrandStoreEditor({ initial, published: pub, savedAt: initSavedAt, brand, info: initInfo, canPublish, health: initHealth, plans: initPlans, me }: Props) {
  const router = useRouter();
  const PLAN = useMemo<PlanRef>(() => ({ kind: "brand", slug: initial.slug }), [initial.slug]);
  const [s, setRaw] = useState<BrandStore>(initial);
  const NOUN: Noun = { the: `η σελίδα ${s.name}`, of: `της σελίδας ${s.name}`, order: "Νέα σειρά στη σελίδα" };
  const [past, setPast] = useState<BrandStore[]>([]);
  const [future, setFuture] = useState<BrandStore[]>([]);
  const lastPush = useRef<{ tag: string; at: number }>({ tag: "", at: 0 });
  const [info, setInfo] = useState(initInfo);
  const [save, setSave] = useState<"idle" | "pending" | "saving" | "error">("idle");
  const [savedAt, setSavedAt] = useState(initSavedAt);
  const [published, setPublished] = useState<BrandStore | null>(pub);
  /** το επιλεγμένο στον καμβά: «blk:<id>» ή «region:<id>» (το hero είναι το «region:hero») */
  const [selected, setSelected] = useState<string | null>(null);
  /** ποια ρύθμιση όλης της σελίδας είναι ανοιχτή δεξιά, όταν δεν έχει επιλεγεί τίποτα */
  const [pagePart, setPagePart] = useState<"identity" | "theme" | null>(null);
  const [full, setFull] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string; errors?: Issue[] } | null>(null);
  const [busy, start] = useTransition();
  const [health, setHealth] = useState<HomeHealth>(initHealth);
  const [review, setReview] = useState<Review | null>(initPlans.review);
  const [scheduled, setScheduled] = useState(initPlans.scheduled);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [more, setMore] = useState(false);
  const latest = useRef(s);
  const savedJson = useRef(stable(initial));
  const [saved, setSaved] = useState(() => stable(initial)); // ό,τι έχει τώρα η βάση — από εκεί διαβάζει ο καμβάς
  const soon = useRef(false); // αλλαγή δομής (σύρσιμο, στήλες, νέα περιοχή): αποθήκευση αμέσως, για να φανεί γρήγορα στον καμβά
  const onInfo = useCallback((list: PickProduct[]) => setInfo((x) => ({ ...x, ...Object.fromEntries(list.map((p) => [p.id, p])) })), []);

  /** Κάθε αλλαγή περνά από εδώ: ιστορικό αναίρεσης (συνεχόμενες πληκτρολογήσεις στο ίδιο πεδίο = ένα βήμα). */
  const update = useCallback((fn: (d: BrandStore) => BrandStore, tag = "") => {
    setRaw((d) => {
      const next = fn(d);
      const now = Date.now();
      if (!(tag && tag === lastPush.current.tag && now - lastPush.current.at < 1500)) { setPast((p) => [...p.slice(-49), d]); setFuture([]); }
      lastPush.current = { tag, at: now };
      return next;
    });
  }, []);
  const undo = useCallback(() => setPast((p) => { if (!p.length) return p; const prev = p[p.length - 1]; setFuture((f) => [latest.current, ...f]); setRaw(prev); lastPush.current = { tag: "", at: 0 }; return p.slice(0, -1); }), []);
  const redo = useCallback(() => setFuture((f) => { if (!f.length) return f; const nx = f[0]; setPast((p) => [...p, latest.current]); setRaw(nx); lastPush.current = { tag: "", at: 0 }; return f.slice(1); }), []);

  /** Κάθε αλλαγή του Designer (components και περιοχές) μπαίνει στο ίδιο ιστορικό αναίρεσης με τις υπόλοιπες. */
  const change = useCallback((fn: (d: DesignerDoc) => DesignerDoc, o?: { quick?: boolean; tag?: string }) => {
    if (o?.quick) soon.current = true;
    update((d) => { const n = fn({ blocks: d.blocks, regions: d.regions ?? null }); return { ...d, blocks: n.blocks, regions: n.regions ?? d.regions }; }, o?.tag);
  }, [update]);

  // αυτόματη αποθήκευση στο πρόχειρο· μετά, έλεγχος ποια components βγαίνουν κενά
  const flush = useCallback(async () => {
    setSave("saving");
    // ό,τι ΣΤΑΛΘΗΚΕ, όχι ό,τι ισχύει όταν γυρίσει η απάντηση: στο μεταξύ μπορεί να έγινε κι άλλη αλλαγή, που θα σωθεί στον επόμενο γύρο
    const sent = latest.current, json = stable(sent);
    const r = await saveDraftAction(sent.slug, sent);
    if (!r.ok) { setSave("error"); return false; }
    savedJson.current = json; setSaved(json);
    setSave(stable(latest.current) === json ? "idle" : "pending"); setSavedAt(r.at!);
    void brandHealthAction(sent).then(setHealth).catch(() => null);
    return true;
  }, []);
  useEffect(() => {
    latest.current = s;
    if (stable(s) === savedJson.current) return;
    const t0 = setTimeout(() => setSave("pending"), 0);
    const t = setTimeout(() => { void flush(); }, soon.current ? 200 : 1000);
    soon.current = false;
    return () => { clearTimeout(t0); clearTimeout(t); };
  }, [s, flush]);
  useEffect(() => {
    if (save === "idle") return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [save]);
  // «Όλη η οθόνη»: κυλά μόνο ο editor, όχι και η σελίδα της διαχείρισης από πίσω (ποτέ δύο κάθετες μπάρες)
  useEffect(() => { if (!full) return; const el = document.documentElement; el.classList.add("overflow-hidden"); return () => el.classList.remove("overflow-hidden"); }, [full]);

  const items = useMemo(() => flattenBrand(s), [s]);
  const { errors, warnings } = checkStore(s);
  const diff = useMemo(() => diffBrand(s, published), [s, published]);
  const changes = diff.length;
  const isPublished = published !== null;
  const canPublishNow = !isPublished || changes > 0;
  const errorsOfKey = (key: string) => errors.filter((e) => issueKey(e) === key);
  const notesOfKey = (key: string) => [...health.issues.filter((i) => i.key === key), ...warnings.filter((w) => issueKey(w) === key)].map((x) => x.msg);
  const nameOfKey = (key: string) => { const it = items.find((x) => x.key === key) ?? (published ? flattenBrand(published).find((x) => x.key === key) : undefined); return it ? itemName(it) : key; };
  const selBlock = selected?.startsWith("blk:") ? s.blocks.find((b) => blkKey(b.id) === selected) ?? null : null;

  /** Από τον έλεγχο ή τις αλλαγές στο σημείο της σελίδας: component / hero στον καμβά, ταυτότητα και χρώματα στις ρυθμίσεις σελίδας. */
  const goKey = (key: string) => {
    if (!items.some((x) => x.key === key)) return;
    setDialog(null); setSelected(selOf(key));
    if (key === "part:identity" || key === "part:theme") setPagePart(key.slice(5) as "identity" | "theme");
  };
  const loadDoc = (d: BrandStore, label: string) => { update(() => ({ ...withRegions(structuredClone(d)), slug: s.slug })); soon.current = true; setDialog(null); setSelected(null); setResult({ ok: true, message: `Φορτώθηκε στο πρόχειρο: ${label}. Δες την προεπισκόπηση και πάτα «Δημοσίευση» για να ανέβει (ή Αναίρεση για να γυρίσεις).` }); };
  const refreshPlans = () => { void plansAction(PLAN).then((p) => { setReview(p.review); setScheduled(p.scenarios.filter((x) => x.status === "scheduled" && x.publishAt).map((x) => ({ name: x.name, publishAt: x.publishAt! })).sort((a, b) => Date.parse(a.publishAt) - Date.parse(b.publishAt))); }); };


  const ensureSaved = async () => save === "idle" || (await flush());
  const doPublish = () => start(async () => {
    if (!(await ensureSaved())) { setResult({ ok: false, message: "Η αποθήκευση απέτυχε — δοκίμασε ξανά." }); return; }
    const r = await publishAction(s.slug);
    setResult(r); setDialog(null);
    if (r.ok) { setPublished(structuredClone(latest.current)); setReview(null); router.refresh(); }
  });
  const doSchedule = (iso: string, name: string) => start(async () => {
    if (!(await ensureSaved())) { setResult({ ok: false, message: "Η αποθήκευση απέτυχε — δοκίμασε ξανά." }); return; }
    const r = await saveScenarioAction(PLAN, name.trim() || `Δημοσίευση ${whenShort(iso)}`, latest.current, iso);
    setResult(r);
    if (r.ok) { setDialog(null); refreshPlans(); }
  });
  const doReview = (note: string) => start(async () => {
    if (!(await ensureSaved())) { setResult({ ok: false, message: "Η αποθήκευση απέτυχε — δοκίμασε ξανά." }); return; }
    const r = await submitReviewAction(PLAN, note, changes);
    setResult(r); setDialog(null); refreshPlans();
  });
  const dropReview = (reason: "rejected" | "withdrawn") => { if (!window.confirm(reason === "rejected" ? "Απόρριψη του αιτήματος; Το πρόχειρο μένει ως έχει." : "Ανάκληση του αιτήματος έγκρισης;")) return; start(async () => { setResult(await clearReviewAction(PLAN, reason)); setReview(null); }); };
  const unpub = () => { if (!window.confirm("Απόσυρση της σελίδας; Η μάρκα θα δείχνει μόνο τον κατάλογο. Το πρόχειρο μένει και μπορείς να ξαναδημοσιεύσεις.")) return; start(async () => { setResult(await unpublishAction(s.slug)); setPublished(null); router.refresh(); }); };
  const revert = () => { if (!window.confirm("Να χαθούν οι αλλαγές του πρόχειρου και να γυρίσει στη δημοσιευμένη έκδοση;")) return; start(async () => { setResult(await revertAction(s.slug)); window.location.reload(); }); };

  // πλήκτρα (με e.code: ίδια και με ελληνικό πληκτρολόγιο)
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.code === "KeyZ") { if (typing(e.target)) return; e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && e.code === "KeyS") { e.preventDefault(); if (save !== "idle") void flush(); return; }
      if (mod && e.key === "Enter") { e.preventDefault(); if (canPublishNow) setDialog("publish"); return; }
      if (dialog || more || mod || e.altKey || typing(e.target)) return;
      if (e.key === "Escape" && selected) { setSelected(null); return; }
      if (e.key === "?" || (e.code === "Slash" && e.shiftKey)) { e.preventDefault(); setDialog("keys"); return; }
      if (e.code === "KeyJ" || e.code === "KeyK") {
        e.preventDefault();
        // από πάνω προς τα κάτω ό,τι επιλέγεται στον καμβά: περιοχές, hero, components
        const nav = items.flatMap((x) => selOf(x.key) ?? []);
        const i = selected ? nav.indexOf(selected) : -1;
        setSelected(nav[e.code === "KeyJ" ? Math.min(nav.length - 1, i + 1) : Math.max(0, i < 0 ? 0 : i - 1)] ?? null);
        return;
      }
      if (e.code === "KeyH" && selBlock) { e.preventDefault(); change((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === selBlock.id ? { ...b, enabled: b.enabled === false ? undefined : false } : b)) })); }
    };
  });
  useEffect(() => { const k = (e: KeyboardEvent) => keys.current(e); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []);

  const ctx = { brandId: brand.id, brandName: s.name, info, onInfo };
  /** Τα πεδία ενός κομματιού της σελίδας (ταυτότητα, χρώματα, hero) με ό,τι έχει να πει ο έλεγχος γι' αυτό. */
  const partPanel = (part: Part) => (
    <div className="grid gap-4 min-w-0">
      {errorsOfKey(`part:${part}`).length > 0 && <ul className="m-0 p-0 list-none grid gap-1 rounded-xl bg-eu-red/10 px-3 py-2">{errorsOfKey(`part:${part}`).map((e, k) => <li key={k} className="text-eu-red font-bold text-[length:var(--fs-13)]">{e.msg}</li>)}</ul>}
      {notesOfKey(`part:${part}`).map((m, k) => <p key={k} className="m-0 flex items-start gap-2 rounded-xl bg-eu-amber/15 px-3 py-2 text-eu-ink-2 text-[length:var(--fs-13)]"><CircleAlert className="size-4 mt-0.5 shrink-0" aria-hidden />{m}</p>)}
      <PartFields part={part} s={s} brand={brand} ctx={ctx} update={update} />
    </div>
  );
  const saveText = save === "saving" ? "Αποθήκευση…" : save === "pending" ? "Αλλαγές…" : save === "error" ? "Η αποθήκευση απέτυχε" : `Αποθηκεύτηκε ${new Date(savedAt).toLocaleTimeString("el-GR", { hour: "2-digit", minute: "2-digit" })}`;
  const status = !isPublished ? (["off", "Πρόχειρο — δεν φαίνεται"] as const) : changes ? (["incomplete", `Δημοσιευμένη · ${changes} ${changes === 1 ? "αλλαγή" : "αλλαγές"}`] as const) : (["live", "Δημοσιευμένη"] as const);
  const iconBtn = "size-11 shrink-0 grid place-items-center rounded-full hover:bg-eu-surface disabled:opacity-30 disabled:hover:bg-transparent";
  const emptyCount = s.blocks.filter((b) => health.empty[blkKey(b.id)] && visSummary(b as Vis).live).length;
  const MENU: { t: string; I: LucideIcon; on: () => void; d?: string }[] = [
    { t: "Σενάρια & προγραμματισμός", I: CalendarClock, on: () => setDialog("plans"), d: "Έτοιμες εκδοχές της σελίδας, με ώρα δημοσίευσης" },
    { t: "Ιστορικό δημοσιεύσεων", I: History, on: () => setDialog("history"), d: "Επαναφορά παλιότερης εκδοχής" },
    { t: "Σύνδεσμος & QR προεπισκόπησης", I: QrCode, on: () => setDialog("share"), d: "Στο κινητό ή σε συνάδελφο, χωρίς λογαριασμό" },
    { t: "Προεπισκόπηση σε νέα καρτέλα", I: ExternalLink, on: () => window.open(`/brands/${s.slug}?preview=1`, "_blank", "noopener") },
    ...(isPublished && changes > 0 ? [{ t: "Ακύρωση αλλαγών", I: Undo2, on: revert, d: "Το πρόχειρο γυρίζει στη δημοσιευμένη" }] : []),
    ...(isPublished && canPublish ? [{ t: "Απόσυρση σελίδας", I: RotateCcw, on: unpub, d: "Η μάρκα δείχνει μόνο τον κατάλογο" }] : []),
    { t: "Συντομεύσεις πλήκτρων", I: Keyboard, on: () => setDialog("keys"), d: "Πάτα ? οποτεδήποτε" },
  ];

  const pagePanel = (
    <div data-help="editor.page" className="grid gap-2 min-w-0">
      <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-15)]">Ρυθμίσεις σελίδας</h3>
      {(["identity", "theme"] as const).map((p) => {
        const bad = errorsOfKey(`part:${p}`).length > 0;
        return (
          <details key={p} open={pagePart === p} onToggle={(e) => { const o = e.currentTarget.open; setPagePart((cur) => (o ? p : cur === p ? null : cur)); }} className={`group rounded-xl border bg-white ${bad ? "border-eu-red/60" : "border-eu-line"}`}>
            <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden flex items-center gap-2 px-3 py-2 min-h-11">
              {ico(PART[p].I, `size-5 shrink-0 ${bad ? "text-eu-red" : "text-eu-blue"}`)}
              <span className="grid min-w-0"><span className="font-bold text-eu-ink text-[length:var(--fs-14)]">{PART[p].label}</span><span className="text-eu-muted text-[length:var(--fs-12)] leading-snug">{bad ? "Θέλει διόρθωση" : PART[p].help}</span></span>
              <ChevronDown className="ml-auto size-4 shrink-0 text-eu-muted transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="px-3 pb-3">{pagePart === p && partPanel(p)}</div>
          </details>
        );
      })}
      <p className="m-0 text-eu-muted text-[length:var(--fs-12)] leading-relaxed">Πάτα οτιδήποτε πάνω στη σελίδα για να το ρυθμίσεις εδώ. Οι αλλαγές αποθηκεύονται μόνες τους· οι πελάτες τις βλέπουν μετά τη «Δημοσίευση». Πάτα <kbd className="rounded border border-eu-line px-1 font-mono">?</kbd> για τα πλήκτρα.</p>
    </div>
  );

  return (
    <>
      <div className={`@container grid gap-3 min-w-0 ${full ? "fixed inset-0 z-50 overflow-y-auto content-start bg-eu-surface p-6" : ""}`}>
        {/* ---- πάνω μπάρα: κατάσταση, αναίρεση, δημοσίευση ---- */}
        <div className="sticky top-0 z-30 -mx-4 @md:-mx-6 -mt-4 @md:-mt-6 px-4 @md:px-6 py-2.5 bg-white/95 backdrop-blur border-b border-eu-line flex flex-wrap items-center gap-x-3 gap-y-2">
          <Link href="/admin/cms/brand-stores" aria-label="Σελίδες μαρκών" title="Σελίδες μαρκών" className={iconBtn}><ChevronLeft className="size-5" aria-hidden /></Link>
          <div className="min-w-0 grid">
            <div className="flex flex-wrap items-center gap-2"><h1 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-20)] leading-tight">{s.name}</h1><StatusPill status={status[0]} text={status[1]} /></div>
            <span role="status" className={`inline-flex flex-wrap items-center gap-x-1.5 text-[length:var(--fs-13)] font-semibold ${save === "error" ? "text-eu-red" : "text-eu-muted"}`}>
              {save === "saving" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : save === "idle" ? <Check className="size-3.5" aria-hidden /> : null}
              {saveText} · /brands/{s.slug}
              {scheduled[0] && <button type="button" onClick={() => setDialog("plans")} className="inline-flex items-center gap-1 text-eu-blue underline font-bold min-h-6"><CalendarClock className="size-3.5" aria-hidden />«{scheduled[0].name}» {whenShort(scheduled[0].publishAt)}{scheduled.length > 1 ? ` +${scheduled.length - 1}` : ""}</button>}
            </span>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <button type="button" onClick={() => setFull((x) => !x)} aria-pressed={full} aria-label={full ? "Πίσω στη διαχείριση" : "Όλη η οθόνη"} title={full ? "Πίσω στη διαχείριση" : "Ο καμβάς σε όλο το παράθυρο, χωρίς το μενού της διαχείρισης"} className={iconBtn}>{full ? <Minimize2 className="size-5" aria-hidden /> : <Maximize2 className="size-5" aria-hidden />}</button>
            <button data-help="editor.undo" type="button" onClick={undo} disabled={!past.length} aria-label="Αναίρεση" title="Αναίρεση (Ctrl/⌘ Z)" className={iconBtn}><Undo2 className="size-5" aria-hidden /></button>
            <button type="button" onClick={redo} disabled={!future.length} aria-label="Επανάληψη" title="Επανάληψη (Ctrl/⌘ ⇧ Z)" className={iconBtn}><Redo2 className="size-5" aria-hidden /></button>
            <div className="relative">
              <button data-help="editor.more" type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} aria-haspopup="menu" aria-label="Περισσότερα" title="Σενάρια, ιστορικό, QR, απόσυρση" className={iconBtn}><MoreHorizontal className="size-5" aria-hidden /></button>
              {more && (
                <>
                  <button type="button" aria-label="Κλείσιμο μενού" onClick={() => setMore(false)} className="fixed inset-0 z-40 cursor-default" />
                  <ul role="menu" onKeyDown={(e) => { if (e.key === "Escape") setMore(false); }} className="absolute right-0 top-12 z-50 m-0 p-1.5 list-none w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-eu-line bg-white shadow-[var(--shadow-overlay)] grid gap-0.5">
                    {MENU.map((m) => (
                      <li key={m.t} role="none"><button type="button" role="menuitem" autoFocus={m === MENU[0]} onClick={() => { setMore(false); m.on(); }} className="w-full flex items-start gap-3 rounded-xl px-3 py-2 min-h-12 text-left hover:bg-eu-surface focus-visible:outline-2 focus-visible:outline-eu-blue">
                        {ico(m.I, `size-5 mt-0.5 shrink-0 ${m.I === RotateCcw ? "text-eu-red" : "text-eu-blue"}`)}
                        <span className="grid"><span className={`font-bold text-[length:var(--fs-14)] ${m.I === RotateCcw ? "text-eu-red" : "text-eu-ink"}`}>{m.t}</span>{m.d && <span className="text-eu-muted text-[length:var(--fs-13)] leading-snug">{m.d}</span>}</span>
                      </button></li>
                    ))}
                  </ul>
                </>
              )}
            </div>
            <button data-help="editor.publish" type="button" onClick={() => setDialog("publish")} disabled={busy || !canPublishNow} title="Έλεγχος & δημοσίευση (Ctrl/⌘ Enter)" className="ml-1 inline-flex items-center justify-center gap-2 rounded-full bg-eu-navy text-white font-extrabold text-[length:var(--fs-15)] px-5 min-h-11 hover:bg-eu-blue disabled:opacity-50">
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : canPublish ? <Rocket className="size-4" aria-hidden /> : <Send className="size-4" aria-hidden />}{canPublish ? "Δημοσίευση" : "Για έγκριση"}{canPublish && changes > 0 && <span className="rounded-full bg-white/20 px-1.5 text-[length:var(--fs-13)] tabular-nums">{changes}</span>}
            </button>
          </div>
          {review && (
            <div className="basis-full flex flex-wrap items-center gap-2 rounded-xl bg-eu-chip px-3 py-2 text-[length:var(--fs-14)] text-eu-ink-2">
              <Send className="size-4 text-eu-blue shrink-0" aria-hidden />
              <span className="min-w-0 flex-1">{review.by === me ? <>Το έστειλες για έγκριση {whenShort(review.at)} — περιμένει όποιον δημοσιεύει.</> : <><b>{review.byName}</b> ζητά έγκριση ({review.changes} {review.changes === 1 ? "αλλαγή" : "αλλαγές"}) · {whenShort(review.at)}{review.note ? <> — «{review.note}»</> : null}</>}</span>
              {canPublish && review.by !== me && <><button type="button" onClick={() => setDialog("publish")} className="rounded-full bg-eu-navy text-white px-4 min-h-11 font-bold hover:bg-eu-blue">Έλεγχος & δημοσίευση</button><button type="button" onClick={() => dropReview("rejected")} className="rounded-full px-3 min-h-11 font-bold underline">Απόρριψη</button></>}
              {review.by === me && <button type="button" onClick={() => dropReview("withdrawn")} className="rounded-full px-3 min-h-11 font-bold underline">Ανάκληση</button>}
            </div>
          )}
          {result && (
            <div className="relative basis-full">
              <ResultBanner ok={result.ok}><span className="block pr-8">{result.message}</span></ResultBanner>
              {result.errors?.length ? <ul className="m-0 mt-1 p-0 list-none grid gap-1">{result.errors.map((e, k) => <li key={k}><button type="button" onClick={() => goKey(issueKey(e))} className="text-left text-eu-red font-bold text-[length:var(--fs-14)] underline min-h-11">{e.where}: {e.msg}</button></li>)}</ul> : null}
              <button type="button" onClick={() => setResult(null)} aria-label="Κλείσιμο" className="absolute top-1 right-1 size-10 grid place-items-center rounded-full text-eu-muted hover:bg-white/60"><X className="size-4" aria-hidden /></button>
            </div>
          )}
        </div>

        {errors.length > 0 || warnings.length > 0 ? (
          <p className={`m-0 inline-flex items-start gap-2 rounded-xl px-3 py-2 text-[length:var(--fs-13)] font-bold ${errors.length ? "bg-eu-red/10 text-eu-red" : "bg-eu-amber/15 text-eu-ink-2"}`}><CircleAlert className="size-4 mt-0.5 shrink-0" aria-hidden />{errors.length ? `${errors.length === 1 ? "1 θέμα θέλει" : `${errors.length} θέματα θέλουν`} διόρθωση πριν τη δημοσίευση. Πάτα «Δημοσίευση» για να ${errors.length === 1 ? "το δεις" : "τα δεις ένα ένα"}.` : `${warnings.length === 1 ? "1 σύσταση" : `${warnings.length} συστάσεις`}. Πάτα «Δημοσίευση» για να ${warnings.length === 1 ? "τη δεις" : "τις δεις"}.`}</p>
        ) : null}
        {emptyCount > 0 && <p className="m-0 inline-flex items-start gap-2 rounded-xl px-3 py-2 text-[length:var(--fs-13)] font-bold bg-eu-amber/15 text-eu-ink-2"><EyeOff className="size-4 mt-0.5 shrink-0" aria-hidden />{emptyCount === 1 ? "1 component είναι ενεργό αλλά κενό και δεν φαίνεται στη σελίδα. Στη λίστα αριστερά γράφει «Κενό»." : `${emptyCount} components είναι ενεργά αλλά κενά και δεν φαίνονται στη σελίδα. Στη λίστα αριστερά γράφουν «Κενό».`}</p>}

        <Designer tall src={`/brands/${s.slug}?preview=1&design=1`} blocks={s.blocks} regions={s.regions ?? null} change={change} doc={stable(s)} saved={saved} saving={save !== "idle"}
          sel={selected} onSel={setSelected} allowed={BRAND_TYPES} brand={{ brandId: brand.id, brandName: s.name }} info={info} onInfo={onInfo}
          errorsOf={(id) => errorsOfKey(blkKey(id))} notesOf={(id) => notesOfKey(blkKey(id))} emptyOf={(id) => health.empty[blkKey(id)] ?? null} pagePanel={pagePanel}
          fixed={{
            hero: { label: PART.hero.label, help: PART.hero.help, panel: partPanel("hero") },
            catalog: { label: `Όλα τα προϊόντα ${s.name}`, help: "Ο σύνδεσμος προς τον κατάλογο της μάρκας με φίλτρα. Γεμίζει μόνος του από τα προϊόντα της.", panel: null },
          }} />
      </div>
      {dialog === "publish" && (
        <PublishDialog noun={NOUN} issueKey={issueKey} firstTime={!isPublished} changes={diff} nameOf={itemName} nameOfKey={nameOfKey} onRevert={(c: BrandChange) => published && update((d) => revertBrandChange(d, published, c))}
          health={health} errors={errors} warnings={warnings} canPublish={canPublish} busy={busy} review={review}
          onClose={() => setDialog(null)} onPublish={doPublish} onSchedule={doSchedule} onSubmitReview={doReview} onGo={goKey} />
      )}
      {dialog === "plans" && <PlansDialog planRef={PLAN} diffCount={(a, b) => diffBrand(a, b).length} doc={s} canWrite canPublish={canPublish} onLoad={loadDoc} onClose={() => setDialog(null)} onChanged={refreshPlans} />}
      {dialog === "history" && <HistoryDialog planRef={PLAN} noun={NOUN} diffCount={(a, b) => diffBrand(a, b).length} doc={s} canWrite onLoad={loadDoc} onClose={() => setDialog(null)} />}
      {dialog === "share" && <ShareDialog planRef={PLAN} noun={NOUN} onClose={() => setDialog(null)} />}
      {dialog === "keys" && <KeysDialog onClose={() => setDialog(null)} />}
    </>
  );
}

/* ---------------- τα πεδία ενός κομματιού της σελίδας: ταυτότητα, χρώματα, hero ---------------- */
function PartFields({ part, s, brand, ctx, update }: {
  part: Part; s: BrandStore; brand: { id: string; name: string; logo: string | null };
  ctx: { brandId: string | null; brandName: string; info: Record<string, PickProduct>; onInfo: (p: PickProduct[]) => void };
  update: (fn: (d: BrandStore) => BrandStore, tag?: string) => void;
}) {
  const tag = `f:part:${part}`;
  const set = (patch: Partial<BrandStore>) => update((x) => ({ ...x, ...patch }), tag);
  const setHero = (patch: Partial<BrandStore["hero"]>) => update((x) => ({ ...x, hero: { ...x.hero, ...patch } }), tag);
  return (
    <>
      {part === "identity" && <>
          <Txt label="Όνομα μάρκας" value={s.name} onChange={(x) => set({ name: x })} max={30} help="Σε κείμενα της σελίδας («Όλα τα προϊόντα LG»)." />
          <Txt label="Wordmark (κείμενο αντί λογοτύπου)" value={s.wordmark} onChange={(x) => set({ wordmark: x })} max={20} help="Χρησιμοποιείται όταν δεν υπάρχει λογότυπο." />
          <Txt label="Slogan" value={s.tagline} onChange={(x) => set({ tagline: x })} max={50} placeholder="π.χ. Life's Good" help="Στη σελίδα /brands, κάτω από το όνομα." />
          <LogoField value={{ logo: s.logo, logoAspect: s.logoAspect }} onChange={(x) => set({ logo: x.logo, logoAspect: x.logoAspect })} brandLogo={brand.logo} bg={s.theme.bg} dark={s.theme.mode === "dark"} name={s.wordmark || s.name} />
          <Txt label="Τίτλος για Google" value={s.seo.title} onChange={(x) => set({ seo: { ...s.seo, title: x } })} max={60} />
          <Area label="Περιγραφή για Google" value={s.seo.description} onChange={(x) => set({ seo: { ...s.seo, description: x } })} max={155} rows={3} />
          <div className="rounded-xl border border-eu-line p-3 grid gap-0.5 min-w-0" aria-label="Προεπισκόπηση στη Google">
            <span className="text-eu-muted text-[length:var(--fs-13)]">Έτσι περίπου στη Google</span>
            <span className="text-[#1a0dab] text-[length:var(--fs-18)] leading-snug line-clamp-1 break-all">{s.seo.title || "—"}</span>
            <span className="text-[#006621] text-[length:var(--fs-13)] truncate">euronics.gr › brands › {s.slug}</span>
            <span className="text-eu-ink-3 text-[length:var(--fs-14)] line-clamp-2">{s.seo.description || "—"}</span>
          </div>
        </>}
      {part === "theme" && <StylePanel theme={s.theme} onTheme={(t) => set({ theme: t })} website={s.website ?? ""} onWebsite={(x) => set({ website: x })} name={s.wordmark || s.name} />}
      {part === "hero" && <>
          <Txt label="Μικρός τίτλος δίπλα στο λογότυπο" value={s.hero.kicker} onChange={(x) => setHero({ kicker: x })} max={40} placeholder="π.χ. LG στη Euronics" />
          {[0, 1, 2].map((i) => <Txt key={i} label={`Τίτλος · γραμμή ${i + 1}${i === 2 ? " (χρώμα μάρκας)" : ""}`} value={s.hero.title[i] ?? ""} onChange={(x) => { const t = [...s.hero.title]; while (t.length < 3) t.push(""); t[i] = x; setHero({ title: t.filter((y, k) => y || k < 3) }); }} max={18} />)}
          <span className="text-eu-muted text-[length:var(--fs-13)] -mt-2">Λίγες, δυνατές λέξεις ανά γραμμή — σε κινητό ο τίτλος είναι πολύ μεγάλος.</span>
          <Area label="Κείμενο" value={s.hero.body} onChange={(x) => setHero({ body: x })} max={220} rows={3} help="2 προτάσεις: τι προσφέρει η μάρκα και γιατί να την αγοράσεις από τη Euronics." />
          <Txt label="Κουμπί · κείμενο" value={s.hero.cta.label} onChange={(x) => setHero({ cta: { ...s.hero.cta, label: x } })} max={36} />
          <LinkField label="Κουμπί · σύνδεσμος" value={s.hero.cta.href} onChange={(x) => setHero({ cta: { ...s.hero.cta, href: x } })} />
          <ProductList single label="Προϊόν του hero" help="Φαίνεται μεγάλο, χωρίς φόντο (cutout) όπου υπάρχει. Διάλεξε το πιο αντιπροσωπευτικό, με καλή φωτογραφία." ids={s.hero.productId ? [s.hero.productId] : []} onChange={(ids) => setHero({ productId: ids[0] ?? "" })} info={ctx.info} onInfo={ctx.onInfo} brandId={brand.id} brandName={s.name} />
          <MediaUrl label="Εικόνα φόντου (προαιρετική)" value={s.hero.image ?? ""} onChange={(x) => setHero({ image: x || undefined })} help="Μπαίνει αχνά πίσω από όλο το hero. Οριζόντια, τουλάχιστον 1920 px." />
        </>}
    </>
  );
}
