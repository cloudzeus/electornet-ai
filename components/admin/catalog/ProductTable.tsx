"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Columns3, RotateCcw, ImageOff, ExternalLink } from "lucide-react";
import { ProductPeek, loadProductPeek } from "./ProductPeek";
import { ProductRowActions, useToast, type RowCan } from "./QuickActions";
import { sourceOf } from "./sources";
import { sx } from "@/components/ui/sx";
import { CompetitorBadge } from "@/components/admin/competitors/CompetitorBadge";
import { pct, theirPrice, type KotView } from "@/lib/competitors/badge";
import { marginPct } from "@/lib/competitors/price-core";
import { kotHref } from "@/lib/competitors/kotsovolos/core";

export type ProductRow = {
  id: string; title: string; slug: string; fromS1: boolean; brand: string; category: string; /** όλη η διαδρομή, από τη γενική προς την ειδική */ categoryPath: string[]; sku: string; ean: string | null; erpCode: string; active: boolean;
  /** προϊόν-σετ: είδος σετ και πλήθος μελών */ set: { kind: "parts" | "gift"; members: number } | null;
  /** είδος: σε πόσα σετ είναι κύριο */ mainOf: number; soldAlone: boolean; soldAloneMode: string;
  thumb: string | null; photos: number; lowMain: boolean; specs: number;
  price: number | null; offer: number | null; stock: number; sold: number;
  energy: { cls: string; source: string | null } | null; energyNeeded: boolean; dims: number; dimStatus: string | null;
  updated: string; created: string; synced: string | null;
  /** Κωτσόβολος (μόνο διαχείριση) */ kot?: KotView | null;
  /** κόστος τελευταίας αγοράς χωρίς ΦΠΑ (SoftOne) και ΦΠΑ % για το περιθώριο */ cost?: number | null; /** μόνο τελευταία τιμή προμηθευτή (νέο είδος χωρίς σταθμισμένο κόστος) */ costUnverified?: boolean; vat?: number;
  /** χαμηλότερη τιμή μονάδας που πουλήθηκε ποτέ (με ΦΠΑ, μετά τις εκπτώσεις): παραστατικά SoftOne + e-shop */ minSale?: { price: number; date: string } | null;
};
type Col = { id: string; label: string; w: number; sort?: string; def?: boolean; right?: boolean; cell: (r: ProductRow) => ReactNode; title?: (r: ProductRow) => string };
const eur = (v: number | null) => (v != null ? `${v.toLocaleString("el-GR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : "—");
const day = (s: string | null) => (s ? new Date(s).toLocaleDateString("el-GR", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "—");
const muted = (v: ReactNode) => <span className="text-eu-muted">{v}</span>;
const DIM: Record<string, [string, string]> = { match: ["ίδιες", "text-eu-green"], minor: ["μικρή διαφορά", "text-eu-ink-3"], swapped: ["άξονες", "text-eu-amber"], conflict: ["διαφέρουν", "text-eu-red font-bold"], "erp-only": ["μόνο ERP", "text-eu-ink-3"], "eprel-only": ["μόνο EPREL", "text-eu-ink-3"] };

export const Thumb = ({ r, size = "size-10" }: { r: ProductRow; size?: string }) => (
  <span className={`${size} shrink-0 grid place-items-center rounded-lg border border-eu-line bg-white overflow-hidden`}>
    {/* eslint-disable-next-line @next/next/no-img-element -- μικρογραφία CDN 480px */}
    {r.thumb ? <img src={r.thumb} alt="" loading="lazy" className="size-full object-contain" /> : <ImageOff className="size-4 text-eu-muted" aria-label="χωρίς φωτογραφία" />}
  </span>
);
const Energy = ({ r }: { r: ProductRow }) => r.energy ? <span className="inline-flex items-center gap-1" title={`Πηγή: ${sourceOf(r.energy.source).label}`}><b className="rounded bg-eu-green text-white px-1.5 text-[length:var(--fs-12)]">{r.energy.cls}</b><span className={`size-2 rounded-full ${sourceOf(r.energy.source).dot}`} aria-label={sourceOf(r.energy.source).label} /></span> : r.energyNeeded ? <span className="text-eu-red font-bold">λείπει</span> : muted("—");
/** Ετικέτες σετ: «Σετ · N μέλη», «Κύριο σε σετ», «Μόνο σε σετ» (κρυφό από τις λίστες). Λέξεις, όχι μόνο χρώμα. */
export const SetChips = ({ r }: { r: ProductRow }) => (
  <>
    {r.set && <span className="rounded px-1.5 font-bold bg-eu-navy text-white whitespace-nowrap" title={r.set.kind === "gift" ? "Σετ με δώρο" : "Σετ εξαρτημάτων"}>Σετ · {r.set.members} {r.set.members === 1 ? "μέλος" : "μέλη"}{r.set.kind === "gift" ? " · δώρο" : ""}</span>}
    {r.mainOf > 0 && <span className="rounded px-1.5 font-bold bg-eu-chip text-eu-navy whitespace-nowrap" title={`Κύριο είδος σε ${r.mainOf} ${r.mainOf === 1 ? "σετ" : "σετ"}`}>Κύριο σε {r.mainOf === 1 ? "σετ" : `${r.mainOf} σετ`}</span>}
    {!r.set && !r.soldAlone && <span className="rounded px-1.5 font-bold bg-eu-amber/15 text-eu-ink whitespace-nowrap" title={r.soldAloneMode === "no" ? "Ορίστηκε «Όχι»: δεν εμφανίζεται μόνο του στο site" : "Αυτόματα: κύριο σε σετ εξαρτημάτων — δεν εμφανίζεται μόνο του στο site"}>Μόνο σε σετ</span>}
  </>
);
const PAIR = ["auto", "manual"], ANY = ["auto", "manual", "suggested", "variant"];
const kotUrl = (v: KotView) => kotHref(v.extUrl);
/** Τιμή Κωτσόβολου: σίγουρο ζευγάρι κανονικά, πρόταση/άλλο χρώμα γκρι με ετικέτα — δεν μετρούν. */
const KotPrice = ({ r }: { r: ProductRow }) => {
  const v = r.kot;
  if (!v?.extId || !ANY.includes(v.match)) return muted("—");
  const t = theirPrice(v), u = kotUrl(v), firm = PAIR.includes(v.match);
  const txt = t != null ? eur(t) : "χωρίς τιμή";
  return (
    <span className={`inline-flex items-center gap-1 min-w-0 ${firm ? "" : "text-eu-ink-3"}`}>
      {!firm && <span className="rounded px-1 bg-eu-amber/15 text-eu-ink text-[length:var(--fs-11)] font-bold">{v.match === "variant" ? "≈ χρώμα" : "πρόταση"}</span>}
      {u ? <a href={u} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 tabular-nums hover:text-eu-blue hover:underline" title={`${v.extTitle ?? ""} (νέα καρτέλα)`}>{txt}<ExternalLink className="size-3 shrink-0 text-eu-muted" aria-hidden /></a> : <span className="tabular-nums">{txt}</span>}
    </span>
  );
};
/** Μικρό χρωματιστό σήμα για τις στήλες Κωτσόβολου / κόστους. */
const PILL = "inline-flex items-center gap-0.5 rounded-full px-1.5 py-px tabular-nums font-bold text-[length:var(--fs-12)] leading-[1.4] whitespace-nowrap";
const TONE = { red: "bg-eu-red/10 text-eu-red", green: "bg-eu-green/10 text-eu-green", amber: "bg-eu-amber/15 text-eu-amber", grey: "bg-eu-ink/[0.06] text-eu-ink-3" } as const;
/** Απόκλιση: ▲ κόκκινο = ακριβότεροι, ▼ πράσινο = φθηνότεροι, «ίδια» γκρι· στις προτάσεις διακεκομμένο γκρι με «;». */
const KotDiff = ({ r }: { r: ProductRow }) => {
  const v = r.kot;
  if (!v?.extId || !ANY.includes(v.match) || v.diffPct == null) return v && !v.available && PAIR.includes(v.match) ? muted("δεν διατίθεται") : muted("—");
  if (!PAIR.includes(v.match)) return <span className={`${PILL} border border-dashed border-eu-ink/20 text-eu-muted font-semibold`} title="Πρόταση: θέλει επιβεβαίωση ότι είναι ίδιο προϊόν">{pct(v.diffPct)} ;</span>;
  if (!v.available) return muted("δεν διατίθεται");
  if (Math.abs(v.diffPct) <= 0.5) return <span className={`${PILL} ${TONE.grey}`}>= ίδια</span>;
  const up = v.diffPct > 0;
  return <span className={`${PILL} ${up ? TONE.red : TONE.green}`}>{up ? <ArrowUp className="size-3" aria-label="ακριβότεροι" /> : <ArrowDown className="size-3" aria-label="φθηνότεροι" />}{pct(v.diffPct).replace(/^[+-]/, "")}</span>;
};
/** Κόστος τελευταίας αγοράς με ΦΠΑ (για σύγκριση με τις τιμές πώλησης) και από κάτω σήμα περιθωρίου (σε καθαρές τιμές): κόκκινο ζημιά, πορτοκαλί < 5%, πράσινο ≥ 15%. */
const Cost = ({ r }: { r: ProductRow }) => {
  if (r.cost == null) return muted("—");
  const m = marginPct(r.offer ?? r.price, r.vat ?? 24, r.cost);
  const tone = m == null ? TONE.grey : m < 0 ? TONE.red : m < 5 ? TONE.amber : m >= 15 ? TONE.green : TONE.grey;
  return (
    <span className="grid justify-items-end gap-0.5 leading-tight">
      <span className="inline-flex items-center gap-1 tabular-nums text-[length:var(--fs-13)]">
        {r.costUnverified && <span className="size-1.5 rounded-full bg-eu-amber shrink-0" title="Ανεπιβεβαίωτο: τελευταία τιμή προμηθευτή (νέο είδος χωρίς σταθμισμένο κόστος στο SoftOne)" aria-label="ανεπιβεβαίωτο κόστος" />}
        {eur(r.cost * (1 + (r.vat ?? 24) / 100))}
      </span>
      {m != null && <span className={`${PILL} ${tone}`} title="Περιθώριο στην τελική τιμή, χωρίς ΦΠΑ">{m < 0 ? "ζημιά " : ""}{pct(m).replace("+", "")}</span>}
    </span>
  );
};
/** Χαμηλότερη τιμή πώλησης· κόκκινο αν είναι κάτω από το σημερινό κόστος με ΦΠΑ. */
const MinSale = ({ r }: { r: ProductRow }) => {
  if (!r.minSale) return muted("—");
  const loss = r.cost != null && r.minSale.price < r.cost * (1 + (r.vat ?? 24) / 100);
  return (
    <span className="grid justify-items-end gap-0.5 leading-tight">
      <span className={`tabular-nums text-[length:var(--fs-13)] ${loss ? "text-eu-red font-bold" : ""}`}>{eur(r.minSale.price)}</span>
      <span className="text-eu-muted tabular-nums text-[length:var(--fs-12)]">{loss ? "κάτω από κόστος · " : ""}{day(r.minSale.date)}</span>
    </span>
  );
};
const Price = ({ r }: { r: ProductRow }) => r.offer != null && r.price != null && r.offer < r.price ? <span className="tabular-nums"><s className="text-eu-muted">{eur(r.price)}</s> <b className="text-eu-red">{eur(r.offer)}</b></span> : <span className="tabular-nums font-semibold">{r.price ? eur(r.price) : <span className="text-eu-red font-bold">χωρίς τιμή</span>}</span>;

/** Όλες οι διαθέσιμες στήλες· `def` = ορατή αρχικά. Το `sort` είναι το κλειδί ταξινόμησης του server (?s=). */
const COLS: Col[] = [
  { id: "title", label: "Προϊόν", w: 320, sort: "title", def: true, title: (r) => r.title, cell: (r) => <span className="flex items-center gap-2 min-w-0"><Thumb r={r} size="size-9" /><span className="grid min-w-0"><Link href={`/admin/catalog/${r.id}`} className="font-bold text-eu-ink hover:text-eu-blue hover:underline truncate">{r.title}</Link><span className="flex items-center gap-1 min-w-0 text-eu-muted text-[length:var(--fs-12)]"><span className="truncate">{r.brand}{r.active ? "" : " · ανενεργό"}</span><SetChips r={r} /></span></span></span> },
  { id: "category", label: "Κατηγορία", w: 170, sort: "category", def: true, cell: (r) => <CategoryCell r={r} /> },
  { id: "brand", label: "Μάρκα", w: 110, sort: "brand", cell: (r) => <span className="truncate">{r.brand}</span> },
  { id: "sku", label: "Κωδικός", w: 120, sort: "sku", def: true, cell: (r) => <span className="font-mono truncate">{r.sku}</span> },
  { id: "ean", label: "Barcode", w: 125, sort: "ean", cell: (r) => <span className="font-mono truncate">{r.ean ?? "—"}</span> },
  { id: "mtrl", label: "MTRL", w: 80, sort: "mtrl", right: true, cell: (r) => r.set ? <span title="Σετ του SoftOne: δεν έχει δικό του MTRL — ο αριθμός είναι του «Set ειδών» (SPCS)" className="font-mono tabular-nums text-eu-muted">set {r.erpCode?.replace(/^SET-/, "")}</span> : <span className="font-mono tabular-nums text-eu-ink-3">{r.erpCode}</span> },
  { id: "price", label: "Τιμή", w: 130, sort: "price", def: true, right: true, cell: (r) => <Price r={r} /> },
  { id: "kotPrice", label: "Κωτσόβολος", w: 130, def: true, right: true, title: (r) => r.kot?.extTitle ?? "Τιμή στον Κωτσόβολο (νυχτερινός έλεγχος)", cell: (r) => <KotPrice r={r} /> },
  { id: "kotDiff", label: "Διαφορά", w: 95, def: true, right: true, title: (r) => r.kot?.lastError ?? "Πόσο ακριβότεροι (▲) ή φθηνότεροι (▼) είμαστε από τον Κωτσόβολο", cell: (r) => <KotDiff r={r} /> },
  { id: "cost", label: "Τελ. αγορά", w: 115, def: true, right: true, title: () => "Κόστος τελευταίας αγοράς με ΦΠΑ (SoftOne), για σύγκριση με τις τιμές πώλησης, και περιθώριο στην τελική τιμή· πορτοκαλί τελεία = ανεπιβεβαίωτο", cell: (r) => <Cost r={r} /> },
  { id: "minSale", label: "Χαμηλ. πώληση", w: 115, def: true, right: true, title: () => "Η χαμηλότερη τιμή μονάδας που πουλήσαμε ποτέ το προϊόν (με ΦΠΑ, μετά τις εκπτώσεις· παραστατικά SoftOne και e-shop) και πότε· κόκκινο = κάτω από το σημερινό κόστος", cell: (r) => <MinSale r={r} /> },
  { id: "kotsovolos", label: "Κωτσόβολος (badge)", w: 175, title: () => "Διαφορά από την τιμή του Κωτσόβολου (νυχτερινός έλεγχος)", cell: (r) => <CompetitorBadge price={r.kot ?? null} size="sm" /> },
  { id: "stock", label: "Απόθεμα", w: 80, sort: "stock", def: true, right: true, cell: (r) => <span className={`tabular-nums ${r.stock > 0 ? "text-eu-green font-bold" : "text-eu-muted"}`}>{r.stock}</span> },
  { id: "sold", label: "Πωλήσεις", w: 85, def: true, right: true, title: () => "Τεμάχια e-shop + SoftOne (χωρίς ακυρωμένα)", cell: (r) => <span className="tabular-nums">{r.sold || muted("0")}</span> },
  { id: "photos", label: "Φωτογρ.", w: 80, sort: "photos", def: true, right: true, cell: (r) => r.photos ? <span className={`tabular-nums ${r.lowMain ? "text-eu-red font-bold" : ""}`} title={r.lowMain ? "μικρή κύρια φωτογραφία" : undefined}>{r.photos}{r.lowMain ? " ⚠" : ""}</span> : <span className="text-eu-red font-bold">καμία</span> },
  { id: "specs", label: "Χαρακτ.", w: 75, sort: "specs", def: true, right: true, cell: (r) => <span className={`tabular-nums ${r.specs < 5 ? "text-eu-amber font-bold" : ""}`}>{r.specs}</span> },
  { id: "energy", label: "Ενεργ.", w: 75, sort: "energy", def: true, cell: (r) => <Energy r={r} /> },
  { id: "dims", label: "Διαστάσεις", w: 105, sort: "dims", cell: (r) => r.dimStatus && DIM[r.dimStatus] ? <span className={DIM[r.dimStatus][1]}>{DIM[r.dimStatus][0]}</span> : r.dims ? `${r.dims} πηγές` : muted("—") },
  { id: "active", label: "Κατάσταση", w: 90, sort: "active", cell: (r) => r.active ? <span className="text-eu-green font-bold">ενεργό</span> : muted("ανενεργό") },
  { id: "updated", label: "Αλλαγή", w: 85, sort: "updated", def: true, cell: (r) => <span className="tabular-nums">{day(r.updated)}</span> },
  { id: "synced", label: "SoftOne", w: 85, sort: "synced", cell: (r) => <span className="tabular-nums">{day(r.synced)}</span> },
  { id: "created", label: "Δημιουργία", w: 90, sort: "created", cell: (r) => <span className="tabular-nums">{day(r.created)}</span> },
  { id: "offer", label: "Προσφορά", w: 110, sort: "offer", right: true, title: () => "Τελική τιμή με την καλύτερη προσφορά", cell: (r) => r.offer != null && r.price != null && r.offer < r.price ? <span className="tabular-nums font-bold text-eu-red">{eur(r.offer)} <span className="font-normal text-eu-ink-3">−{Math.round((1 - r.offer / r.price) * 100)}%</span></span> : muted("—") },
];
const DEFAULT = COLS.filter((c) => c.def).map((c) => c.id);
const KEY_COLS = "eu.products.cols", KEY_W = "eu.products.widths", KEY_SEEN = "eu.products.cols.seen";
/** Νέες προεπιλεγμένες στήλες μπαίνουν και σε όσους έχουν αποθηκεύσει δικές τους (μία φορά, δίπλα στην «Τιμή»). */
const withNew = (saved: string[], seen: string[] | null) => {
  const known = new Set(seen ?? saved), add = DEFAULT.filter((id) => !known.has(id) && !saved.includes(id));
  if (!add.length) return saved;
  // οι τρεις στήλες Κωτσόβολου αντικαθιστούν το παλιό badge
  if (add.includes("kotPrice")) saved = saved.filter((id) => id !== "kotsovolos");
  const at = saved.indexOf(saved.includes("cost") ? "cost" : "price");
  return at < 0 ? [...saved, ...add] : [...saved.slice(0, at + 1), ...add, ...saved.slice(at + 1)];
};
const read = <T,>(k: string): T | null => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* χωρίς αποθήκευση */ } };

/**
 * Πίνακας προϊόντων για υπολογιστή: πυκνές γραμμές, επιλογή στηλών (και σειράς), πλάτος με σύρσιμο ή βέλη,
 * ταξινόμηση, εγγραφές ανά σελίδα, επιλογή για μαζική προσφορά και άνοιγμα κάθε γραμμής (▾) σε καρτέλες με όλη την
 * εικόνα του προϊόντος. Στήλες και πλάτη θυμάται ο browser.
 */
const ctx = (r: ProductRow) => ({ id: r.id, title: r.title, slug: r.slug, active: r.active, sku: r.sku, ean: r.ean, erpCode: r.erpCode, fromS1: r.fromS1, energyNeeded: r.energyNeeded, hasPrice: r.price != null && r.price > 0, kotMatch: r.kot?.extId ? r.kot.match : null });

export function ProductTable({ rows, sort, dir, query, perPage, total, from, canPromo, canSelect = canPromo, can }: { rows: ProductRow[]; sort: string; dir: "asc" | "desc"; query: Record<string, string>; perPage: number; total: number; from: number; canPromo: boolean; /** επιλογή γραμμών (μαζική προσφορά / «Πωλείται και μόνο του») */ canSelect?: boolean; can: RowCan }) {
  const { setToast, bar } = useToast();
  const [cols, setCols] = useState<string[]>(DEFAULT);
  const [widths, setWidths] = useState<Record<string, number>>({});
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [picker, setPicker] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const [viewW, setViewW] = useState<number | null>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const c = read<string[]>(KEY_COLS), w = read<Record<string, number>>(KEY_W);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- αρχικοποίηση από localStorage μία φορά
    if (c?.length) { const n = withNew(c.filter((id) => COLS.some((x) => x.id === id)), read<string[]>(KEY_SEEN)); setCols(n); if (n.length !== c.length) write(KEY_COLS, n); }
    write(KEY_SEEN, COLS.map((x) => x.id));
    if (w) setWidths(w);
  }, []);
  useEffect(() => {
    if (!picker) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !pickerRef.current?.contains(e.target as Node)) setPicker(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [picker]);
  const shown = cols.map((id) => COLS.find((c) => c.id === id)!).filter(Boolean);
  // η στήλη του ονόματος (ή η πρώτη ορατή) δεν έχει σταθερό πλάτος: παίρνει ό,τι περισσεύει, με ελάχιστο το δικό της
  // πλάτος — αλλιώς ο table-fixed μοιράζει το περίσσιο σε όλες και μικραίνει το όνομα όταν μεγαλώνει άλλη στήλη
  const flexId = cols.includes("title") ? "title" : cols[0];
  const minOf = (id: string) => (id === "title" ? 200 : 56);
  const wOf = (c: Col) => Math.max(minOf(c.id), widths[c.id] ?? c.w);
  const setW = (id: string, w: number, save = false) => setWidths((m) => { const n = { ...m, [id]: Math.max(minOf(id), Math.min(800, Math.round(w))) }; if (save) write(KEY_W, n); return n; });
  const toggleCol = (id: string) => setCols((c) => { const n = c.includes(id) ? c.filter((x) => x !== id) : [...c, id]; write(KEY_COLS, n); return n.length ? n : c; });
  const move = (id: string, d: -1 | 1) => setCols((c) => { const i = c.indexOf(id), j = i + d; if (i < 0 || j < 0 || j >= c.length) return c; const n = [...c]; [n[i], n[j]] = [n[j], n[i]]; write(KEY_COLS, n); return n; });
  const reset = () => { setCols(DEFAULT); setWidths({}); write(KEY_COLS, DEFAULT); write(KEY_W, {}); };
  const href = (o: Record<string, string>) => { const u = new URLSearchParams({ ...query, ...o }); [...u.keys()].forEach((k) => !u.get(k) && u.delete(k)); return `?${u}`; };
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allOpen = rows.length > 0 && rows.every((r) => open.has(r.id));
  const startDrag = (c: Col, e: React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation();
    const x0 = e.clientX, w0 = wOf(c);
    // κατά το σύρσιμο το πλάτος γράφεται απευθείας στο <col> και στον πίνακα (CSSOM — το CSP δεν επιτρέπει style
    // attributes στο HTML, και κλάση ανά pixel θα έφτιαχνε <style> σε κάθε κίνηση)· στο τέλος περνά στο state
    const tbl = tableRef.current, col = tbl?.querySelector<HTMLElement>(`col[data-col="${c.id}"]`) ?? null;
    const base = tableW - w0;
    const fit = (w: number) => Math.max(minOf(c.id), Math.min(800, Math.round(w)));
    const mv = (ev: PointerEvent) => { const w = fit(w0 + ev.clientX - x0); if (col && c.id !== flexId) col.style.width = `${w}px`; if (tbl) tbl.style.width = `max(100%, ${base + w}px)`; };
    const up = (ev: PointerEvent) => {
      if (col) col.style.width = "";
      if (tbl) tbl.style.width = "";
      setW(c.id, w0 + ev.clientX - x0, true);
      window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); document.documentElement.classList.remove("cursor-col-resize");
    };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); document.documentElement.classList.add("cursor-col-resize");
  };
  const lead = (canSelect ? 76 : 40) + 44;
  const tableW = lead + shown.reduce((a, c) => a + wOf(c), 0);
  const span = shown.length + (canSelect ? 3 : 2);
  // πλάτη από δεδομένα → κλάσεις sx (μία <style> ανά διαφορετική τιμή)
  const rules = new Map<string, ReactNode>();
  const cls = (style: Parameters<typeof sx>[0]) => { const r = sx(style); rules.set(r.className, r.node); return r.className; };
  const tableCls = cls({ width: `max(100%, ${tableW}px)` });
  const colCls = shown.map((c) => (c.id === flexId ? "" : cls({ width: wOf(c) })));

  return (
    <div data-help="catalog.table" className="rounded-2xl bg-white border border-eu-line overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-eu-line text-[length:var(--fs-13)]">
        <span className="text-eu-ink-3 tabular-nums">{total ? `${from.toLocaleString("el-GR")}–${Math.min(total, from + rows.length - 1).toLocaleString("el-GR")} από ${total.toLocaleString("el-GR")}` : "0 προϊόντα"}</span>
        <button type="button" onClick={() => setOpen(allOpen ? new Set() : new Set(rows.map((r) => r.id)))} className="inline-flex items-center gap-1 rounded-lg border border-eu-line px-2.5 min-h-9 font-bold text-eu-ink-2 hover:border-eu-navy"><ChevronDown className={`size-4 transition-transform ${allOpen ? "rotate-180" : ""}`} aria-hidden />{allOpen ? "Κλείσιμο όλων" : "Άνοιγμα όλων"}</button>
        <label className="ml-auto inline-flex items-center gap-1.5 text-eu-ink-2 font-bold">Ανά σελίδα
          <select value={perPage} onChange={(e) => { location.href = href({ n: e.target.value, page: "" }); }} className="rounded-lg border border-eu-line bg-white px-2 min-h-9 font-normal">{[25, 50, 100, 200].map((n) => <option key={n} value={n}>{n}</option>)}</select>
        </label>
        <div ref={pickerRef} className="relative">
          <button type="button" aria-expanded={picker} aria-haspopup="dialog" onClick={() => setPicker((v) => !v)} className="inline-flex items-center gap-1.5 rounded-lg border border-eu-line px-2.5 min-h-9 font-bold text-eu-ink-2 hover:border-eu-navy"><Columns3 className="size-4" aria-hidden /> Στήλες ({shown.length})</button>
          {picker && (
            <div role="dialog" aria-label="Επιλογή στηλών" className="absolute right-0 top-full mt-1 z-30 w-72 max-h-[70vh] overflow-y-auto rounded-xl border border-eu-line bg-white p-2 shadow-[var(--shadow-raised)] grid gap-0.5">
              <p className="m-0 px-2 pb-1 text-eu-muted text-[length:var(--fs-12)]">Τσέκαρε όσες θέλεις· ↑ ↓ για σειρά. Το πλάτος αλλάζει σέρνοντας την άκρη της κεφαλίδας.</p>
              {[...shown, ...COLS.filter((c) => !cols.includes(c.id))].map((c) => { const on = cols.includes(c.id); const i = cols.indexOf(c.id); return (
                <div key={c.id} className="flex items-center gap-1 rounded-lg px-1 hover:bg-eu-surface">
                  <label className="flex flex-1 items-center gap-2 min-h-9 px-1 font-semibold text-[length:var(--fs-13)] cursor-pointer"><input type="checkbox" checked={on} onChange={() => toggleCol(c.id)} className="size-4 accent-eu-navy" />{c.label}{c.sort && <ArrowUpDown className="size-3 text-eu-muted" aria-label="ταξινομείται" />}</label>
                  {on && <><button type="button" disabled={i === 0} onClick={() => move(c.id, -1)} aria-label={`${c.label} αριστερότερα`} className="size-8 grid place-items-center rounded hover:bg-white disabled:opacity-30"><ArrowUp className="size-3.5" aria-hidden /></button><button type="button" disabled={i === cols.length - 1} onClick={() => move(c.id, 1)} aria-label={`${c.label} δεξιότερα`} className="size-8 grid place-items-center rounded hover:bg-white disabled:opacity-30"><ArrowDown className="size-3.5" aria-hidden /></button></>}
                </div>
              ); })}
              <button type="button" onClick={reset} className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-eu-line min-h-9 font-bold text-eu-ink-2 text-[length:var(--fs-13)] hover:border-eu-navy"><RotateCcw className="size-3.5" aria-hidden /> Προεπιλογή στηλών & πλατών</button>
            </div>
          )}
        </div>
      </div>
      <div ref={scrollRef} className="overflow-x-auto">
        {[...rules.values()]}
        <table ref={tableRef} className={`table-fixed border-collapse text-[length:var(--fs-13)] ${tableCls}`}>
          <colgroup><col className="w-[40px]" />{canSelect && <col className="w-[36px]" />}{shown.map((c, i) => <col key={c.id} data-col={c.id} className={colCls[i]} />)}<col className="w-[44px]" /></colgroup>
          <thead className="bg-eu-surface/70 text-eu-ink-3">
            <tr>
              <th className="p-0" aria-label="Άνοιγμα γραμμής" />
              {canSelect && <th className="p-0"><span className="sr-only">Επιλογή</span></th>}
              {shown.map((c) => {
                const on = !!c.sort && sort === c.sort, next = on ? (dir === "asc" ? "desc" : "asc") : "";
                const I = on ? (dir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
                return (
                  <th key={c.id} scope="col" aria-sort={on ? (dir === "asc" ? "ascending" : "descending") : undefined} className="relative p-0 text-left font-bold text-[length:var(--fs-12)]">
                    {c.sort ? (
                      <Link href={href({ s: c.sort, d: next, page: "" })} scroll={false} className={`flex items-center gap-1 px-2 min-h-9 ${c.right ? "justify-end" : ""} hover:text-eu-navy hover:bg-eu-surface ${on ? "text-eu-navy" : ""}`}><span className="truncate">{c.label}</span><I className={`size-3 shrink-0 ${on ? "" : "opacity-40"}`} aria-hidden /></Link>
                    ) : <span title={c.title?.(rows[0])} className={`flex items-center px-2 min-h-9 ${c.right ? "justify-end" : ""}`}><span className="truncate">{c.label}</span></span>}
                    <span role="separator" aria-orientation="vertical" aria-label={`Πλάτος στήλης ${c.label}`} aria-valuenow={wOf(c)} tabIndex={0} onPointerDown={(e) => startDrag(c, e)} onDoubleClick={() => setW(c.id, c.w, true)}
                      onKeyDown={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); setW(c.id, wOf(c) + (e.key === "ArrowRight" ? 16 : -16), true); } }}
                      className="absolute right-0 top-1 bottom-1 w-2 cursor-col-resize touch-none after:absolute after:right-0.5 after:top-1 after:bottom-1 after:w-px after:bg-eu-line-2 hover:after:bg-eu-blue hover:after:w-0.5 focus-visible:after:bg-eu-blue focus-visible:outline-none" title="Σύρε για πλάτος · διπλό κλικ για προεπιλογή" />
                  </th>
                );
              })}
              <th data-help="catalog.actions" className="sticky right-0 bg-eu-surface p-0" aria-label="Ενέργειες" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const isOpen = open.has(r.id);
              return (
                <Fragment key={r.id}>
                  <tr className={`border-t border-eu-line-2 ${isOpen ? "bg-eu-chip/50" : "hover:bg-eu-surface/60"} ${r.active ? "" : "text-eu-ink-3"}`}>
                    <td className="px-1 py-0.5"><button type="button" onClick={() => toggle(r.id)} onPointerEnter={() => void loadProductPeek(r.id)} onFocus={() => void loadProductPeek(r.id)} aria-expanded={isOpen} aria-controls={`ppeek-${r.id}`} aria-label={`${isOpen ? "Κλείσιμο" : "Άνοιγμα"}: ${r.title}`} className={`size-8 grid place-items-center rounded-full ${isOpen ? "bg-eu-navy text-white" : "text-eu-ink-3 hover:bg-eu-chip hover:text-eu-navy"}`}><ChevronDown className={`size-4 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden /></button></td>
                    {canSelect && <td className="px-1"><input type="checkbox" form="bulk-promo" name="products" value={r.id} aria-label={`Επιλογή: ${r.title}`} className="size-4 accent-eu-navy" /></td>}
                    {shown.map((c) => <td key={c.id} title={c.title?.(r)} className={`px-2 py-1 whitespace-nowrap overflow-hidden text-ellipsis max-w-0 ${c.right ? "text-right" : ""}`}><span className={`flex min-w-0 ${c.right ? "justify-end" : ""}`}>{c.cell(r)}</span></td>)}
                    <td className={`sticky right-0 px-1 py-0.5 ${isOpen ? "bg-eu-chip" : "bg-white"}`}><ProductRowActions r={ctx(r)} can={can} onToast={setToast} /></td>
                  </tr>
                  {isOpen && <tr><td colSpan={span} className="p-0 bg-eu-surface/40"><div className="sticky left-0 pt-1.5 min-w-0" style={{ width: viewW ?? "100%" }}><ProductPeek id={r.id} canPromo={canPromo} /></div></td></tr>}
                </Fragment>
              );
            })}
            {!rows.length && <tr><td colSpan={span} className="p-8 text-center text-eu-muted">Κανένα προϊόν με αυτά τα κριτήρια.</td></tr>}
          </tbody>
        </table>
      </div>
      {bar}
    </div>
  );
}

/** Λίστα προϊόντων για κινητό/στενή οθόνη: κάρτες με τα βασικά και ▾ που ανοίγει τις ίδιες καρτέλες. */
export function ProductCards({ rows, canPromo, canSelect = canPromo, can }: { rows: ProductRow[]; canPromo: boolean; canSelect?: boolean; can: RowCan }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const { setToast, bar } = useToast();
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <ul data-help="catalog.cards" className="m-0 p-0 list-none rounded-2xl bg-white border border-eu-line divide-y divide-eu-line overflow-hidden">
      {rows.map((r) => {
        const isOpen = open.has(r.id);
        return (
          <li key={r.id} className={isOpen ? "bg-eu-surface/40" : ""}>
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-2.5 gap-y-1 px-3 py-2.5 items-center">
              <Thumb r={r} size="size-14" />
              <span className="grid min-w-0 gap-0.5">
                <Link href={`/admin/catalog/${r.id}`} className="font-bold text-eu-ink text-[length:var(--fs-14)] leading-snug line-clamp-2 hover:text-eu-blue">{r.title}</Link>
                <span className="text-eu-muted text-[length:var(--fs-12)] truncate">{r.brand} · <span className="font-mono">{r.sku}</span>{r.active ? "" : " · ανενεργό"}</span>
                {(r.set || r.mainOf > 0 || !r.soldAlone) && <span className="flex flex-wrap gap-1 text-[length:var(--fs-12)]"><SetChips r={r} /></span>}
                {r.kot && <span className="flex min-w-0"><CompetitorBadge price={r.kot} size="sm" /></span>}
                <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[length:var(--fs-13)]"><Price r={r} />{r.cost != null && <span className="text-eu-ink-3">αγορά {eur(r.cost * (1 + (r.vat ?? 24) / 100))}{(() => { const m = marginPct(r.offer ?? r.price, r.vat ?? 24, r.cost); return m != null ? <b className={m < 0 ? "text-eu-red" : m < 5 ? "text-eu-amber" : "font-normal"}> · {m < 0 ? "ζημιά" : "περιθ."} {pct(m).replace("+", "")}</b> : null; })()}</span>}{r.minSale && <span className="text-eu-ink-3">χαμηλ. πώληση {eur(r.minSale.price)}</span>}<span className={r.stock > 0 ? "text-eu-green font-bold" : "text-eu-muted"}>{r.stock > 0 ? `${r.stock} τεμ.` : "κατόπιν παρ."}</span><Energy r={r} />{!r.photos && <span className="text-eu-red font-bold">χωρίς φωτο</span>}</span>
              </span>
              <span className="grid justify-items-end gap-1">
                <ProductRowActions r={ctx(r)} can={can} onToast={setToast} />
                <button type="button" onClick={() => toggle(r.id)} onPointerEnter={() => void loadProductPeek(r.id)} aria-expanded={isOpen} aria-controls={`ppeek-${r.id}`} aria-label={`${isOpen ? "Κλείσιμο" : "Άνοιγμα"}: ${r.title}`} className={`size-11 grid place-items-center rounded-full border ${isOpen ? "bg-eu-navy text-white border-eu-navy" : "border-eu-line text-eu-ink-3"}`}><ChevronDown className={`size-4 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden /></button>
                {canSelect && <label className="size-11 grid place-items-center"><input type="checkbox" form="bulk-promo" name="products" value={r.id} aria-label={`Επιλογή: ${r.title}`} className="size-5 accent-eu-navy" /></label>}
              </span>
            </div>
            {isOpen && <div className="pb-1"><ProductPeek id={r.id} canPromo={canPromo} /></div>}
          </li>
        );
      })}
      {!rows.length && <li className="p-8 text-center text-eu-muted">Κανένα προϊόν με αυτά τα κριτήρια.</li>}
      {bar}
    </ul>
  );
}

/** Κατηγορία στη λίστα: κομμένη στο κελί, ολόκληρη η διαδρομή σε tooltip με το ποντίκι ή την εστίαση (πληκτρολόγιο). */
function CategoryCell({ r }: { r: ProductRow }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const path = r.categoryPath.length ? r.categoryPath : [r.category];
  const show = () => { const b = ref.current?.getBoundingClientRect(); if (b) setAt({ left: Math.min(b.left, window.innerWidth - 300), top: b.bottom + 6 }); };
  const hide = () => setAt(null);
  useEffect(() => { if (!at) return; window.addEventListener("scroll", hide, true); return () => window.removeEventListener("scroll", hide, true); }, [at]);
  return (
    <>
      <span ref={ref} tabIndex={0} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide} aria-label={`Κατηγορία: ${path.join(" › ")}`} className="truncate text-eu-ink-3 cursor-default rounded outline-none focus-visible:ring-2 focus-visible:ring-eu-blue">{r.category}</span>
      {at && createPortal(
        <div role="tooltip" style={{ left: at.left, top: at.top }} className="eu-dense fixed z-[80] max-w-[18rem] rounded-lg bg-eu-ink text-white shadow-lg px-3 py-2 pointer-events-none">
          <div className="text-white/70 text-[length:var(--fs-11)] font-bold mb-0.5">Διαδρομή κατηγορίας</div>
          <ol className="m-0 p-0 list-none grid gap-0.5 text-[length:var(--fs-13)]">
            {path.map((c, i) => <li key={i} style={{ paddingLeft: `${i * 0.75}rem` }} className={i === path.length - 1 ? "font-bold" : "text-white/85"}>{i ? "› " : ""}{c}</li>)}
          </ol>
        </div>,
        document.body,
      )}
    </>
  );
}
