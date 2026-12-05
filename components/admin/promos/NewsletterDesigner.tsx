"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowUp, Check, CircleAlert, Columns2, Copy, Eye, GripVertical, Heading1, Image as ImageIcon, ImagePlus, LayoutTemplate, ListChecks, Loader2, Lock, Megaphone, MessageCircle, Minus, Monitor, MousePointerClick, Plus, MoveVertical, Redo2, Settings2, ShoppingBag, Smartphone, Ticket, Trash2, Type, Undo2, Upload, X } from "lucide-react";
import { stylesToClasses } from "@/lib/ui/inline-styles";
import { sx } from "@/components/ui/sx";
import { MediaPickerDialog } from "@/components/admin/media/MediaPicker";
import { useUploader } from "@/components/admin/media/useUploader";
import { SiteLinkInput } from "@/components/admin/SiteLinkInput";
import type { EmailCtx } from "@/lib/email/layout-core";
import type { Block, BlockType, ImageMeta } from "@/lib/newsletter/core";
import { BLOCK_LABEL, HARD, MAX_BLOCKS, MAX_PRODUCTS, emailReady, productIdsOf, safeHref } from "@/lib/newsletter/edit";
import { renderZone, type NewsletterProduct } from "@/lib/newsletter/render";
import { BG_MODES, BTN_RADII, DEFAULT_FONT, FONTS, PALETTE, LINE_MAX, LINE_MIN, SIZE_MAX, SIZE_MIN, SPACING_MAX, SPACING_MIN, WEIGHTS, contrast, isDark, isHex, textRoles, typo, type BlockStyle, type Weight } from "@/lib/newsletter/style";
import { prepareImage } from "@/app/admin/(shell)/prosfores/newsletter/actions";

/**
 * Designer του newsletter: αριστερά οι ζώνες (σύρσιμο ή κλικ), τα πρότυπα, ο έλεγχος και οι ρυθμίσεις· στη μέση το email
 * μέσα στο επίσημο πλαίσιο (κεφαλίδα / υποσέλιδο κλειδωμένα), όπως θα φτάσει· δεξιά οι ιδιότητες της ζώνης που διάλεξες.
 * Κάθε ζώνη αποδίδεται με τον ίδιο κώδικα που στέλνει το email (`renderZone`), άρα ο καμβάς δείχνει ό,τι θα δει ο πελάτης.
 */
export type ProductLite = { title: string; brand: string; price: number | null; image: string | null; listed: boolean };

const ICON: Record<BlockType, typeof Type> = { heading: Heading1, text: Type, cta: MousePointerClick, hero: Megaphone, products: ShoppingBag, coupon: Ticket, image: ImageIcon, split: Columns2, divider: Minus, spacer: MoveVertical, ermis: MessageCircle };
const GROUPS: { title: string; types: BlockType[] }[] = [
  { title: "Κείμενο", types: ["heading", "text", "cta"] },
  { title: "Προσφορές", types: ["hero", "products", "coupon"] },
  { title: "Εικόνα & διάταξη", types: ["image", "split", "divider", "spacer"] },
  { title: "Euronics", types: ["ermis"] },
];
const fresh = (t: BlockType): Block => {
  switch (t) {
    case "heading": return { type: t, text: "Νέος τίτλος" };
    case "text": return { type: t, body: "Γράψε εδώ το κείμενο. Με **αστεράκια** γίνεται έντονο." };
    case "cta": return { type: t, label: "Δείτε την προσφορά", href: "/prosfores" };
    case "hero": return { type: t, image: null, alt: "", href: "/prosfores", headline: "Τίτλος της προσφοράς", sub: "Έως −20 % · Ισχύει έως …" };
    case "products": return { type: t, ids: [] };
    case "coupon": return { type: t, code: "", text: "Με τον κωδικό στο ταμείο του eshop", until: "" };
    case "image": return { type: t, src: "", alt: "" };
    case "split": return { type: t, image: "", alt: "", title: "Τίτλος", body: "Λίγα λόγια για την προσφορά.", label: "Δείτε", href: "/prosfores", side: "left" };
    case "divider": return { type: t };
    case "spacer": return { type: t, h: 24 };
    case "ermis": return { type: t, quote: "Για σαλόνι με πολύ φως, προτίμησε τηλεόραση Mini LED: πιο φωτεινή από την OLED." };
  }
};
const TEMPLATES: { name: string; help: string; blocks: Block[] }[] = [
  { name: "Προσφορά με προϊόντα", help: "Κεφαλίδα, κείμενο, 4 προϊόντα, κουμπί", blocks: [fresh("hero"), fresh("text"), fresh("products"), fresh("cta")] },
  { name: "Μεγάλη εικόνα", help: "Μία εικόνα που πατιέται, κείμενο, κουμπί", blocks: [fresh("image"), fresh("text"), fresh("cta")] },
  { name: "Κουπόνι", help: "Τίτλος σε μπλε, κουπόνι, κουμπί", blocks: [{ ...fresh("heading"), style: { bg: "#122A58", align: "center" } }, fresh("coupon"), { ...fresh("cta"), style: { align: "center" } }] },
  { name: "Οδηγός αγοράς", help: "Τίτλος, δύο εικόνες με κείμενο, ο Ερμής", blocks: [fresh("heading"), fresh("split"), { ...fresh("split"), side: "right" } as Block, fresh("ermis")] },
];

const field = "w-full min-w-0 rounded-lg border border-eu-line bg-white px-3 min-h-10 text-[length:var(--fs-14)] outline-none focus:border-eu-blue";
const small = "text-eu-ink-3 text-[length:var(--fs-12)] leading-snug";
const chip = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-eu-line bg-white px-2.5 min-h-9 font-bold text-eu-ink-2 text-[length:var(--fs-12)] hover:border-eu-navy disabled:opacity-40 disabled:cursor-not-allowed";
const iconBtn = "inline-flex items-center justify-center rounded-md size-8 text-eu-ink-3 hover:text-eu-navy hover:bg-eu-surface disabled:opacity-30";
const GFONTS = `https://fonts.googleapis.com/css2?${Object.values(FONTS).flatMap((f) => (f.google ? [`family=${f.google}`] : [])).join("&")}&display=swap`;
const fmtLine = (m: ImageMeta) => `${m.w}×${m.h} · ${m.kb.toLocaleString("el-GR")} KB`;

type Check = { tone: "ok" | "warn" | "bad"; title: string; detail?: string; at?: number };
/** Ό,τι χρειάζεται προσοχή πριν τη δοκιμή, με τη ζώνη που αφορά (κλικ = επιλογή της). */
export function designChecks(blocks: Block[], subject: string, preheader: string, products: Record<string, ProductLite>): Check[] {
  const out: Check[] = [];
  const s = subject.trim().length;
  out.push(!s ? { tone: "bad", title: "Χωρίς θέμα", detail: "Συμπλήρωσέ το στις Ρυθμίσεις." } : s > 60 ? { tone: "warn", title: `Θέμα ${s} χαρακτήρες`, detail: "Στο κινητό κόβεται μετά τους ~60." } : { tone: "ok", title: "Θέμα στο σωστό μήκος" });
  out.push(preheader.trim() ? { tone: "ok", title: "Preheader συμπληρωμένο" } : { tone: "warn", title: "Χωρίς preheader", detail: "Τα εισερχόμενα θα δείξουν την πρώτη γραμμή του email." });
  const imgs: { at: number; src: string; alt: string }[] = [];
  blocks.forEach((b, i) => {
    if (b.type === "hero" && b.image) imgs.push({ at: i, src: b.image, alt: b.alt });
    if (b.type === "image") imgs.push({ at: i, src: b.src, alt: b.alt });
    if (b.type === "split") imgs.push({ at: i, src: b.image, alt: b.alt });
    if (b.style?.bgImage) imgs.push({ at: i, src: b.style.bgImage, alt: "φόντο" });
  });
  const missing = imgs.find((x) => !x.src);
  if (missing) out.push({ tone: "bad", title: "Ζώνη χωρίς εικόνα", detail: `${BLOCK_LABEL[blocks[missing.at].type]}: διάλεξε εικόνα.`, at: missing.at });
  const bad = imgs.find((x) => x.src && !emailReady(x.src));
  out.push(bad ? { tone: "bad", title: "Εικόνα που δεν φαίνεται σε Gmail/Outlook", detail: "Πάτησε «Μετατροπή σε JPG» στις ιδιότητες.", at: bad.at } : { tone: "ok", title: "Εικόνες σε JPG/PNG" });
  const noAlt = imgs.find((x) => x.src && x.alt !== "φόντο" && !x.alt.trim());
  out.push(noAlt ? { tone: "warn", title: "Εικόνα χωρίς περιγραφή", detail: "Φαίνεται όταν το Outlook κρύβει τις εικόνες.", at: noAlt.at } : { tone: "ok", title: "Περιγραφές εικόνων" });
  const heavy = blocks.findIndex((b) => "meta" in b && b.meta && b.meta.kb > 400);
  if (heavy >= 0) out.push({ tone: "warn", title: "Βαριά εικόνα (> 400 KB)", detail: "Το Gmail κόβει τα βαριά email.", at: heavy });
  const badLink = blocks.findIndex((b) => "href" in b && typeof b.href === "string" && (b.href || b.type !== "image") && !safeHref(b.href));
  out.push(badLink >= 0 ? { tone: "bad", title: "Λάθος σύνδεσμος", detail: "Γράψε / και διάλεξε σελίδα του site.", at: badLink } : { tone: "ok", title: "Σύνδεσμοι σωστοί" });
  const ids = productIdsOf(blocks);
  const emptyP = blocks.findIndex((b) => b.type === "products" && !b.ids.length);
  if (emptyP >= 0) out.push({ tone: "bad", title: "Ζώνη προϊόντων χωρίς προϊόντα", at: emptyP });
  const gone = ids.filter((id) => products[id] && !products[id].listed);
  if (ids.length > MAX_PRODUCTS) out.push({ tone: "bad", title: `${ids.length} προϊόντα`, detail: `Έως ${MAX_PRODUCTS} σε όλο το email.` });
  else if (gone.length) out.push({ tone: "warn", title: `${gone.length} προϊόν δεν φαίνεται στο site`, detail: "Θα αφαιρεθεί αυτόματα στην αποστολή.", at: blocks.findIndex((b) => b.type === "products" && b.ids.some((x) => gone.includes(x))) });
  else if (ids.length) out.push({ tone: "ok", title: `${ids.length} προϊόντα διαθέσιμα` });
  const lowC = blocks.findIndex((b) => { const st = b.style; if (!st?.color) return false; return contrast(st.color, st.bg ?? "#FFFFFF") < 4.5; });
  if (lowC >= 0) out.push({ tone: "warn", title: "Κείμενο που διαβάζεται δύσκολα", detail: "Το χρώμα κειμένου μοιάζει με το φόντο.", at: lowC });
  if (!blocks.some((b) => b.type === "cta" || b.type === "hero" || b.type === "split" || (b.type === "products" && b.ids.length))) out.push({ tone: "warn", title: "Χωρίς κουμπί ή σύνδεσμο", detail: "Ο πελάτης δεν έχει πού να πατήσει." });
  if (blocks.some((b) => b.style?.bgImage)) out.push({ tone: "warn", title: "Εικόνα φόντου", detail: "Το Outlook των Windows δείχνει μόνο το χρώμα φόντου — φρόντισε να διαβάζεται και χωρίς την εικόνα.", at: blocks.findIndex((b) => b.style?.bgImage) });
  if (blocks.some((b) => b.style?.font && FONTS[b.style.font]?.google && b.style.font !== DEFAULT_FONT)) out.push({ tone: "ok", title: "Γραμματοσειρά Google", detail: "Φαίνεται σε Apple Mail / iPhone· στο Gmail και στο Outlook βγαίνει η εναλλακτική." });
  return out;
}

type Props = {
  blocks: Block[];
  onChange: (b: Block[]) => void;
  ctx: EmailCtx;
  nonce?: string;
  canUpload: boolean;
  subject: string;
  preheader: string;
  products: Record<string, ProductLite>;
  cards: Record<string, NewsletterProduct>;
  /** οι ρυθμίσεις του email (τίτλος, θέμα, preheader, κοινό) — καρτέλα «Ρυθμίσεις» */
  settings: ReactNode;
  /** η λίστα προϊόντων μιας ζώνης (αναζήτηση / σειρά / αφαίρεση) */
  renderProducts: (ids: string[], onChange: (ids: string[]) => void) => ReactNode;
  onPreview: () => void;
};

type Tab = "blocks" | "templates" | "checks" | "settings";

export function NewsletterDesigner(p: Props) {
  const { blocks } = p;
  const [sel, setSel] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>("blocks");
  const [mode, setMode] = useState<"desktop" | "mobile">("desktop");
  const [drop, setDrop] = useState<number | null>(null);
  const [files, setFiles] = useState(false);
  const [toast, setToast] = useState<{ text: string; undo?: boolean } | null>(null);
  const hist = useRef<{ past: Block[][]; future: Block[][]; key: string; at: number }>({ past: [], future: [], key: "", at: 0 });
  const [hv, setHv] = useState({ past: 0, future: 0 });
  const bump = () => setHv({ past: hist.current.past.length, future: hist.current.future.length });
  const body = useRef<HTMLDivElement>(null);

  /** Αλλαγή με ιστορικό· συνεχόμενες αλλαγές στο ίδιο πεδίο (πληκτρολόγηση) γίνονται ένα βήμα αναίρεσης. */
  const commit = useCallback((next: Block[], key = "") => {
    const h = hist.current;
    const now = Date.now();
    if (!(key && key === h.key && now - h.at < 1200)) h.past = [...h.past.slice(-60), blocks];
    h.future = [];
    h.key = key; h.at = now;
    p.onChange(next);
    bump();
  }, [blocks, p]);
  const undo = useCallback(() => { const h = hist.current; const prev = h.past.pop(); if (!prev) return; h.future.push(blocks); h.key = ""; p.onChange(prev); setSel((s) => (s != null && s < prev.length ? s : null)); bump(); }, [blocks, p]);
  const redo = useCallback(() => { const h = hist.current; const nx = h.future.pop(); if (!nx) return; h.past.push(blocks); h.key = ""; p.onChange(nx); bump(); }, [blocks, p]);

  const say = (text: string, withUndo = false) => setToast({ text, undo: withUndo });
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 5000); return () => clearTimeout(t); }, [toast]);

  const insert = (b: Block, at: number) => {
    if (blocks.length >= MAX_BLOCKS) { say(`Έως ${MAX_BLOCKS} ζώνες.`); return; }
    const next = [...blocks.slice(0, at), b, ...blocks.slice(at)];
    commit(next); setSel(at); setTab("blocks");
  };
  const move = (from: number, to: number) => {
    if (from === to || from + 1 === to) return;
    const next = [...blocks];
    const [b] = next.splice(from, 1);
    const at = to > from ? to - 1 : to;
    next.splice(at, 0, b);
    commit(next); setSel(at);
  };
  const remove = (i: number) => { commit(blocks.filter((_, j) => j !== i)); setSel(null); say(`Η ζώνη «${BLOCK_LABEL[blocks[i].type]}» διαγράφηκε`, true); };
  const dup = (i: number) => insert(structuredClone(blocks[i]), i + 1);
  const update = (i: number, patch: Partial<Block>, key?: string) => commit(blocks.map((b, j) => (j === i ? ({ ...b, ...patch } as Block) : b)), key ? `${i}:${key}` : "");
  const setStyle = (i: number, patch: Partial<BlockStyle>, key?: string) => {
    const st = { ...blocks[i].style, ...patch } as Record<string, unknown>;
    for (const k of Object.keys(st)) if (st[k] === undefined || st[k] === "") delete st[k];
    update(i, { style: Object.keys(st).length ? (st as BlockStyle) : undefined }, key);
  };

  // πληκτρολόγιο: όχι όταν γράφεις σε πεδίο
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable=true], [role=dialog]")) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (sel == null) return;
      if (e.key === "Escape") setSel(null);
      else if (e.altKey && e.key === "ArrowUp" && sel > 0) { e.preventDefault(); move(sel, sel - 1); }
      else if (e.altKey && e.key === "ArrowDown" && sel < blocks.length - 1) { e.preventDefault(); move(sel, sel + 2); }
      else if (mod && e.key.toLowerCase() === "d") { e.preventDefault(); dup(sel); }
      else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(sel); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  // Όσο επεξεργάζεσαι μια ζώνη, ζώνη και ιδιότητες μένουν ορατές: η στήλη του email γίνεται sticky με αρνητικό top
  // (η ζώνη «κολλά» 16px από την κορυφή) όσο κυλάς τις ιδιότητες· όταν φανεί το τέλος τους, οι ιδιότητες κολλούν
  // πάνω από την μπάρα ενεργειών και κυλά πια μόνο το email. Μία μπάρα κύλισης, της σελίδας.
  const canvasCol = useRef<HTMLElement>(null);
  useEffect(() => {
    const col = canvasCol.current;
    if (!col) return;
    const grid = col.parentElement!;
    const props = grid.querySelector<HTMLElement>('aside[aria-label="Ιδιότητες"]');
    const clear = () => {
      col.style.position = ""; col.style.top = ""; grid.style.minHeight = "";
      if (props) { props.style.position = ""; props.style.top = ""; }
    };
    if (sel == null) { clear(); return; }
    const place = () => {
      const z = body.current?.querySelector<HTMLElement>(`[data-zone="${sel}"]`);
      if (!z || !props || getComputedStyle(grid).gridTemplateColumns.split(" ").length < 3) { clear(); return; }
      const off = z.getBoundingClientRect().top - col.getBoundingClientRect().top;
      const bar = innerHeight - (document.querySelector<HTMLElement>('[data-help="newsletter.actions"]')?.offsetHeight ?? 0) - 16;
      const ph = props.offsetHeight;
      props.style.position = "sticky";
      props.style.top = `${Math.min(16, bar - ph)}px`;
      col.style.position = "sticky";
      col.style.top = `${16 - off}px`;
      // το sticky της στήλης λύνεται όταν το κάτω μέρος του grid φτάσει στο κάτω μέρος της· με αυτό το ύψος
      // συμβαίνει τη στιγμή που το τέλος των ιδιοτήτων φτάνει πάνω από την μπάρα ενεργειών
      grid.style.minHeight = `${Math.ceil(ph + 16 - off + col.offsetHeight - bar)}px`;
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(props ?? col);
    if (body.current) ro.observe(body.current);
    window.addEventListener("resize", place);
    return () => { ro.disconnect(); window.removeEventListener("resize", place); clear(); };
  }, [sel, blocks]);

  // σύρσιμο: θέση ρίψης από το ύψος του ποντικιού σε σχέση με τις ζώνες
  const dropIndex = (y: number) => {
    const zones = [...(body.current?.querySelectorAll<HTMLElement>("[data-zone]") ?? [])];
    for (let i = 0; i < zones.length; i++) { const r = zones[i].getBoundingClientRect(); if (y < r.top + r.height / 2) return i; }
    return zones.length;
  };
  const up = useUpload((img, alt) => insert({ type: "image", src: img.url, alt, meta: img }, drop ?? blocks.length), say);

  // ο καμβάς: κάθε ζώνη με τον κώδικα του email
  const env = useMemo(() => {
    const m = new Map<string, NewsletterProduct>();
    for (const [id, c] of Object.entries(p.cards)) m.set(id, c);
    for (const [id, x] of Object.entries(p.products)) if (!m.has(id) && x.price != null) m.set(id, { title: x.title, brand: x.brand, image: x.image, href: "#", price: x.price, listPrice: null });
    return { ctx: p.ctx, utm: "", products: m };
  }, [p.cards, p.products, p.ctx]);
  const zones = useMemo(() => blocks.map((b, i) => {
    const empty = (b.type === "image" && !b.src) || (b.type === "split" && !b.image);
    if (empty) return null;
    const z = renderZone(env, { ...b, style: b.style ? { ...b.style, show: undefined } : undefined } as Block, i, blocks.length);
    return z ? stylesToClasses(z.html, p.nonce) : null;
  }), [blocks, env, p.nonce]);

  const checks = useMemo(() => designChecks(blocks, p.subject, p.preheader, p.products), [blocks, p.subject, p.preheader, p.products]);
  const problems = checks.filter((c) => c.tone !== "ok").length;
  const tabBtn = (k: Tab, l: string, I: typeof Type) => (
    <button type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`relative grid justify-items-center gap-0.5 rounded-lg py-1.5 font-bold text-[length:var(--fs-12)] ${tab === k ? "bg-white text-eu-navy shadow-sm" : "text-eu-ink-3 hover:text-eu-navy"}`}>
      <I className="size-4" aria-hidden />{l}
      {k === "checks" && problems > 0 && <span className="absolute top-0.5 right-1 grid place-items-center min-w-4 h-4 px-1 rounded-full bg-eu-red text-white text-[length:var(--fs-12)] leading-none">{problems}</span>}
    </button>
  );

  return (
    <div className="grid gap-3 @5xl:grid-cols-[276px_minmax(0,1fr)_320px] items-start min-w-0">
      <link rel="stylesheet" href={GFONTS} precedence="default" />
      {/* κινητό στον καμβά: οι στήλες στοιβάζονται όπως στο @media του email */}
      <style nonce={p.nonce} suppressHydrationWarning>{`.nl-m .nl-col{display:block!important;width:100%!important;max-width:100%!important;padding:0 0 16px!important}.nl-m .nl-pad{padding-left:18px!important;padding-right:18px!important}.nl-canvas a{pointer-events:none}.nl-canvas img{max-width:100%}`}</style>

      {/* ---------- αριστερά ---------- */}
      <aside className="@5xl:sticky @5xl:top-4 grid gap-2 rounded-2xl border border-eu-line bg-white p-2 min-w-0">
        <div role="tablist" aria-label="Εργαλεία" className="grid grid-cols-4 gap-0.5 rounded-xl bg-eu-surface p-0.5">
          <span data-help="newsletter.blocks" className="contents">{tabBtn("blocks", "Ζώνες", LayoutTemplate)}</span>
          <span data-help="newsletter.templates" className="contents">{tabBtn("templates", "Πρότυπα", Copy)}</span>
          <span data-help="newsletter.checks" className="contents">{tabBtn("checks", "Έλεγχος", ListChecks)}</span>
          <span data-help="newsletter.settings" className="contents">{tabBtn("settings", "Ρυθμίσεις", Settings2)}</span>
        </div>

        {tab === "blocks" && (
          <div className="grid gap-2.5 p-1">
            <p className={`m-0 ${small}`}>Σύρε μια ζώνη στο email ή πάτησέ τη: μπαίνει κάτω από αυτή που έχεις διαλέξει.</p>
            {GROUPS.map((g) => (
              <div key={g.title} className="grid gap-1">
                <h4 className="m-0 font-bold text-eu-muted text-[length:var(--fs-12)]">{g.title}</h4>
                <div className="grid grid-cols-2 gap-1">
                  {g.types.map((t) => { const I = ICON[t]; return (
                    <button key={t} type="button" draggable onDragStart={(e) => { e.dataTransfer.setData("application/x-nl", JSON.stringify({ add: t })); e.dataTransfer.effectAllowed = "copy"; }}
                      onClick={() => insert(fresh(t), sel == null ? blocks.length : sel + 1)}
                      className="flex items-center gap-1.5 rounded-lg border border-eu-line bg-white px-2 min-h-9 text-left font-bold text-eu-ink-2 text-[length:var(--fs-12)] cursor-grab active:cursor-grabbing hover:border-eu-navy hover:text-eu-navy">
                      <I className="size-4 shrink-0 text-eu-blue" aria-hidden /><span className="truncate">{BLOCK_LABEL[t]}</span>
                    </button>
                  ); })}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "templates" && (
          <div className="grid gap-1.5 p-1">
            <p className={`m-0 ${small}`}>Ένα πρότυπο αντικαθιστά τις ζώνες του email· με «Αναίρεση» γυρνάς πίσω.</p>
            {TEMPLATES.map((t) => (
              <button key={t.name} type="button" onClick={() => { commit(structuredClone(t.blocks)); setSel(null); say(`Μπήκε το πρότυπο «${t.name}»`, true); }} className="grid gap-0.5 rounded-xl border border-eu-line bg-white p-2.5 text-left hover:border-eu-navy">
                <span className="font-bold text-eu-ink text-[length:var(--fs-13)]">{t.name}</span>
                <span className={small}>{t.help}</span>
              </button>
            ))}
          </div>
        )}

        {tab === "checks" && (
          <ul className="m-0 p-1 list-none grid gap-1" aria-label="Έλεγχος πριν τη δοκιμή">
            {checks.map((c, i) => (
              <li key={i}>
                <button type="button" disabled={c.at == null} onClick={() => c.at != null && c.at >= 0 && setSel(c.at)} className="w-full flex items-start gap-2 rounded-lg px-2 py-1.5 text-left enabled:hover:bg-eu-surface disabled:cursor-default">
                  {c.tone === "ok" ? <Check className="size-4 shrink-0 mt-0.5 text-eu-green" aria-label="Εντάξει" /> : c.tone === "warn" ? <AlertTriangle className="size-4 shrink-0 mt-0.5 text-eu-amber" aria-label="Προσοχή" /> : <CircleAlert className="size-4 shrink-0 mt-0.5 text-eu-red" aria-label="Πρόβλημα" />}
                  <span className="grid min-w-0"><span className={`font-bold text-[length:var(--fs-13)] ${c.tone === "ok" ? "text-eu-ink-2" : "text-eu-ink"}`}>{c.title}</span>{c.tone !== "ok" && c.detail && <span className={small}>{c.detail}</span>}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {tab === "settings" && <div className="grid gap-3 p-1">{p.settings}</div>}
      </aside>

      {/* ---------- καμβάς ---------- */}
      <section ref={canvasCol} aria-label="Το email" data-help="newsletter.canvas" className="grid gap-2 min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={undo} disabled={!hv.past} className={iconBtn} aria-label="Αναίρεση (⌘Z)" title="Αναίρεση (⌘Z)"><Undo2 className="size-4" aria-hidden /></button>
          <button type="button" onClick={redo} disabled={!hv.future} className={iconBtn} aria-label="Επανάληψη (⇧⌘Z)" title="Επανάληψη (⇧⌘Z)"><Redo2 className="size-4" aria-hidden /></button>
          <span className={`${small} tabular-nums`}>{blocks.length} ζώνες</span>
          <span className="flex-1" />
          <div role="radiogroup" aria-label="Μέγεθος οθόνης" className="inline-flex rounded-full border border-eu-line bg-white p-0.5">
            {([["desktop", "Υπολογιστής", Monitor], ["mobile", "Κινητό", Smartphone]] as const).map(([k, l, I]) => (
              <button key={k} type="button" role="radio" aria-checked={mode === k} onClick={() => setMode(k)} className={`inline-flex items-center gap-1.5 rounded-full px-3 min-h-8 font-bold text-[length:var(--fs-12)] ${mode === k ? "bg-eu-navy text-white" : "text-eu-ink-3 hover:text-eu-navy"}`}><I className="size-3.5" aria-hidden /> {l}</button>
            ))}
          </div>
          <button type="button" onClick={p.onPreview} data-help="newsletter.preview" className={chip}><Eye className="size-4" aria-hidden /> Ακριβής προεπισκόπηση</button>
        </div>

        <div className="rounded-2xl border border-eu-line bg-eu-surface p-4 grid justify-items-center min-w-0">
          {/* γραμμή εισερχομένων */}
          <div className={`w-full ${mode === "mobile" ? "max-w-[375px]" : "max-w-[600px]"} mb-3 rounded-xl bg-white border border-eu-line px-3 py-2 grid gap-0.5`}>
            <span className="flex items-center gap-2 text-[length:var(--fs-12)]"><b className="text-eu-ink">Euronics</b><span className="text-eu-muted">· εισερχόμενα</span></span>
            <span className="font-bold text-eu-ink text-[length:var(--fs-13)] truncate">{p.subject || <i className="font-normal text-eu-muted">Χωρίς θέμα</i>}</span>
            <span className="text-eu-ink-3 text-[length:var(--fs-12)] truncate">{p.preheader || "—"}</span>
          </div>

          <div className={`nl-canvas w-full ${mode === "mobile" ? "nl-m max-w-[375px]" : "max-w-[600px]"} transition-[max-width] duration-200`}>
            <div data-help="newsletter.frame" className="relative flex items-center justify-between rounded-t-[20px] bg-eu-navy px-7 py-5" title="Επίσημη κεφαλίδα — ίδια σε όλα τα email">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.ctx.logoUrl} alt="Euronics" width={140} className="block w-[140px] h-auto" />
              <span className="hidden min-[420px]:inline text-[#9fb0d3] text-[length:var(--fs-14)]">Καταστήματα σε όλη την Ελλάδα</span>
              <Lock className="absolute top-2 right-2 size-3.5 text-white/50" aria-label="Κλειδωμένο" />
            </div>

            <div ref={body} data-email className={`relative bg-white border-x border-eu-line min-h-40 ${files ? "outline-2 outline-dashed outline-eu-blue outline-offset-4" : ""}`}
              onDragOver={(e) => { const t = e.dataTransfer.types; if (!t.includes("application/x-nl") && !t.includes("Files")) return; e.preventDefault(); setFiles(t.includes("Files")); setDrop(dropIndex(e.clientY)); }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) { setDrop(null); setFiles(false); } }}
              onDrop={(e) => {
                e.preventDefault();
                const at = dropIndex(e.clientY);
                setDrop(null); setFiles(false);
                if (e.dataTransfer.files.length) { if (!p.canUpload) { say("Δεν έχεις δικαίωμα ανεβάσματος στη βιβλιοθήκη."); return; } setDrop(at); up.add(e.dataTransfer.files); return; }
                try {
                  const d = JSON.parse(e.dataTransfer.getData("application/x-nl")) as { add?: BlockType; move?: number };
                  if (d.add && BLOCK_LABEL[d.add]) insert(fresh(d.add), at);
                  else if (typeof d.move === "number") move(d.move, at);
                } catch { /* άγνωστο σύρσιμο */ }
              }}>
              {!blocks.length && (
                <div className="grid place-items-center gap-1 py-16 px-6 text-center">
                  <LayoutTemplate className="size-6 text-eu-muted" aria-hidden />
                  <p className="m-0 font-bold text-eu-ink-2 text-[length:var(--fs-14)]">Σύρε εδώ την πρώτη ζώνη</p>
                  <p className={`m-0 ${small}`}>ή διάλεξε ένα πρότυπο από αριστερά</p>
                </div>
              )}
              {blocks.map((b, i) => {
                const I = ICON[b.type];
                const hidden = b.style?.show && b.style.show !== (mode === "mobile" ? "mobile" : "desktop");
                return (
                  <div key={i} data-zone={i}>
                    {drop === i && <DropLine />}
                    <div role="button" tabIndex={0} aria-label={`Ζώνη ${i + 1}: ${BLOCK_LABEL[b.type]}`} aria-pressed={sel === i}
                      onClick={() => setSel(i)} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) setSel(i); }}
                      className={`group relative cursor-pointer outline-none select-none ${sel === i ? "ring-2 ring-eu-blue ring-inset z-10" : "hover:ring-1 hover:ring-eu-blue/50 hover:ring-inset"} focus-visible:ring-2 focus-visible:ring-eu-blue ${hidden ? "opacity-40" : ""}`}>
                      {zones[i] ? <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: zones[i]! }} /> : (
                        <div className="m-4 grid place-items-center gap-1 rounded-xl border-2 border-dashed border-eu-line py-8 text-center">
                          <I className="size-5 text-eu-muted" aria-hidden />
                          <span className="font-bold text-eu-ink-3 text-[length:var(--fs-13)]">{b.type === "products" ? "Πρόσθεσε προϊόντα από τις ιδιότητες" : b.type === "image" || b.type === "split" ? "Διάλεξε εικόνα από τις ιδιότητες" : "Συμπλήρωσε το περιεχόμενο"}</span>
                        </div>
                      )}
                      {b.style?.show && <span className="absolute top-1.5 left-9 rounded-full bg-eu-navy px-2 py-0.5 text-white font-bold text-[length:var(--fs-12)]">{b.style.show === "mobile" ? "Μόνο κινητό" : "Μόνο υπολογιστής"}</span>}
                      <span draggable onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData("application/x-nl", JSON.stringify({ move: i })); e.dataTransfer.effectAllowed = "move"; setSel(i); window.getSelection()?.removeAllRanges(); }}
                        className={`absolute top-1.5 left-1.5 grid place-items-center size-7 rounded-md bg-white border border-eu-line text-eu-ink-3 cursor-grab active:cursor-grabbing ${sel === i ? "" : "opacity-0 group-hover:opacity-100"}`} title="Σύρε για αλλαγή θέσης (ή Alt+↑/↓)" aria-hidden>
                        <GripVertical className="size-4" />
                      </span>
                      <span className={`absolute top-1.5 right-1.5 flex items-center gap-0.5 rounded-lg bg-white border border-eu-line p-0.5 shadow-sm ${sel === i ? "" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"}`}>
                        <span className="px-1.5 font-bold text-eu-ink-2 text-[length:var(--fs-12)] whitespace-nowrap">{BLOCK_LABEL[b.type]}</span>
                        <button type="button" onClick={(e) => { e.stopPropagation(); move(i, i - 1); }} disabled={i === 0} className={iconBtn} aria-label="Πάνω (Alt+↑)"><ArrowUp className="size-4" aria-hidden /></button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); move(i, i + 2); }} disabled={i === blocks.length - 1} className={iconBtn} aria-label="Κάτω (Alt+↓)"><ArrowDown className="size-4" aria-hidden /></button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); dup(i); }} className={iconBtn} aria-label="Διπλότυπο (⌘D)"><Copy className="size-4" aria-hidden /></button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); remove(i); }} className={`${iconBtn} hover:!text-eu-red`} aria-label="Διαγραφή (Del)"><Trash2 className="size-4" aria-hidden /></button>
                      </span>
                    </div>
                  </div>
                );
              })}
              {drop === blocks.length && blocks.length > 0 && <DropLine />}
              {up.busy && <p className="m-0 px-9 pb-4 inline-flex items-center gap-1.5 text-eu-blue font-bold text-[length:var(--fs-13)]"><Loader2 className="size-4 animate-spin" aria-hidden /> Ανεβαίνει και ετοιμάζεται για email…</p>}
            </div>

            <div className="relative rounded-b-[20px] border border-t-0 border-eu-line bg-white px-9 pt-4 pb-6 text-eu-muted text-[length:var(--fs-13)] leading-relaxed" title="Επίσημο υποσέλιδο — ίδιο σε όλα τα email">
              <Lock className="absolute top-2 right-2 size-3.5 text-eu-muted/60" aria-label="Κλειδωμένο" />
              <p className="m-0 mb-2">Το λαμβάνετε γιατί έχετε εγγραφεί στο newsletter ή δώσει συναίνεση για προσφορές του euronics.gr.</p>
              <p className="m-0"><b className="text-eu-ink-2">{p.ctx.legalName}</b><br />{p.ctx.address} · Τηλ. {p.ctx.phone}</p>
              <p className="m-0 mt-1 underline">Πολιτική Απορρήτου · Όροι χρήσης · Διαγραφή από το newsletter</p>
            </div>
          </div>
          <p className={`m-0 mt-3 inline-flex items-center gap-1.5 ${small}`}><Lock className="size-3.5" aria-hidden /> Η κεφαλίδα και το υποσέλιδο είναι το επίσημο πλαίσιο της Euronics και δεν αλλάζουν.</p>
        </div>
      </section>

      {/* ---------- ιδιότητες ---------- */}
      <aside data-help="newsletter.props" className={`${sel == null ? "@5xl:sticky @5xl:top-4 " : ""}rounded-2xl border border-eu-line bg-white p-3 grid gap-3 min-w-0`} aria-label="Ιδιότητες">
        {sel != null && blocks[sel] ? (
          <BlockProps key={sel} i={sel} b={blocks[sel]} update={update} setStyle={setStyle} canUpload={p.canUpload} renderProducts={p.renderProducts} onClose={() => setSel(null)} say={say}
            fontAll={(font) => { commit(blocks.map((b) => ({ ...b, style: { ...b.style, font } }) as Block)); say("Η γραμματοσειρά μπήκε σε όλες τις ζώνες", true); }} />
        ) : (
          <div className="grid gap-3">
            <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Ιδιότητες</h3>
            <p className={`m-0 ${small}`}>Πάτησε μια ζώνη στο email για να αλλάξεις κείμενα, εικόνες, συνδέσμους, χρώματα, γραμματοσειρά και φόντο.</p>
            <div className="grid gap-1 rounded-xl bg-eu-surface p-3">
              <h4 className="m-0 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Συντομεύσεις</h4>
              <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[length:var(--fs-12)]">
                {[["Alt ↑ / ↓", "μετακίνηση ζώνης"], ["⌘D", "διπλότυπο"], ["Del", "διαγραφή"], ["⌘Z", "αναίρεση"], ["⌘S", "αποθήκευση"], ["Esc", "αποεπιλογή"]].map(([k, v]) => <div key={k} className="contents"><dt><kbd className="rounded border border-eu-line bg-white px-1.5 font-mono text-eu-ink-2">{k}</kbd></dt><dd className="m-0 text-eu-ink-3">{v}</dd></div>)}
              </dl>
            </div>
          </div>
        )}
      </aside>

      {toast && (
        <div role="status" className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-full bg-eu-ink text-white px-4 py-2 shadow-lg text-[length:var(--fs-13)]">
          {toast.text}
          {toast.undo && <button type="button" onClick={() => { undo(); setToast(null); }} className="font-bold text-eu-yellow underline">Αναίρεση</button>}
          <button type="button" onClick={() => setToast(null)} aria-label="Κλείσιμο" className="text-white/70 hover:text-white"><X className="size-4" aria-hidden /></button>
        </div>
      )}
    </div>
  );
}

const DropLine = () => <div className="relative h-0"><div className="absolute inset-x-4 -top-0.5 h-1 rounded-full bg-eu-blue" /></div>;

/** Ανέβασμα στη βιβλιοθήκη με το αρχικό format (όχι WebP) και ετοιμασία για email. */
function useUpload(onReady: (img: ImageMeta & { url: string }, alt: string) => void, say: (t: string) => void) {
  const [busy, setBusy] = useState(0);
  const ready = useRef(onReady);
  useEffect(() => { ready.current = onReady; });
  const onDone = useCallback((asset: { url: string; alt: string | null; title: string | null }) => {
    setBusy((n) => n + 1);
    void prepareImage(asset.url).then((r) => {
      setBusy((n) => n - 1);
      if (!r.ok) { say(r.error); return; }
      ready.current({ ...r.image, url: r.image.url }, asset.alt ?? asset.title ?? "");
      if (r.image.converted) say(`Μετατράπηκε από ${r.image.from} σε ${r.image.to} · ${fmtLine(r.image)}`);
    }, () => { setBusy((n) => n - 1); say("Η εικόνα δεν ετοιμάστηκε. Δοκίμασε ξανά."); });
  }, [say]);
  const u = useUploader(onDone);
  const failed = u.items.filter((x) => x.status === "error");
  useEffect(() => { if (failed.length) say(failed[failed.length - 1].error ?? "Το ανέβασμα απέτυχε."); }, [failed.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const uploading = u.items.some((x) => x.status === "queued" || x.status === "uploading");
  return {
    busy: busy > 0 || uploading,
    add: (files: FileList | File[]) => {
      const imgs = Array.from(files).filter((f) => f.type.startsWith("image/") || /\.hei[cf]$/i.test(f.name));
      if (!imgs.length) { say("Μόνο εικόνες: JPG, PNG, GIF, WebP, AVIF, SVG."); return; }
      const big = imgs.find((f) => f.size > 20 * 1024 * 1024);
      if (big) { say(`«${big.name}»: έως 20 MB.`); return; }
      u.add(imgs, { keepFormat: "1" });
    },
  };
}

// ---------------------------------------------------------------- ιδιότητες ζώνης

function F({ label, help, children }: { label: string; help?: string; children: ReactNode }) {
  return <label className="grid gap-1 min-w-0"><span className="font-bold text-eu-ink-2 text-[length:var(--fs-13)]">{label}</span>{children}{help && <span className={small}>{help}</span>}</label>;
}

function Sec({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group/sec rounded-xl border border-eu-line">
      <summary className="flex items-center justify-between gap-2 cursor-pointer list-none px-3 min-h-10 font-bold text-eu-ink text-[length:var(--fs-13)] [&::-webkit-details-marker]:hidden">{title}<ArrowDown className="size-4 text-eu-muted transition-transform group-open/sec:rotate-180" aria-hidden /></summary>
      <div className="grid gap-3 px-3 pb-3">{children}</div>
    </details>
  );
}

function BlockProps({ i, b, update, setStyle, canUpload, renderProducts, onClose, say, fontAll }: {
  i: number; b: Block; update: (i: number, p: Partial<Block>, key?: string) => void; setStyle: (i: number, p: Partial<BlockStyle>, key?: string) => void;
  canUpload: boolean; renderProducts: Props["renderProducts"]; onClose: () => void; say: (t: string) => void; fontAll: (font: string) => void;
}) {
  const I = ICON[b.type];
  const s = b.style ?? {};
  const set = (patch: Record<string, unknown>, key?: string) => update(i, patch as Partial<Block>, key);
  const txt = (k: string, label: string, max: number, opts: { multi?: boolean; help?: string } = {}) => {
    const v = String((b as Record<string, unknown>)[k] ?? "");
    return (
      <F label={label} help={opts.help}>
        {opts.multi ? <textarea rows={4} value={v} maxLength={max} onChange={(e) => set({ [k]: e.target.value }, k)} className={`${field} py-2 leading-normal`} />
          : <input value={v} maxLength={max} onChange={(e) => set({ [k]: e.target.value }, k)} className={field} />}
      </F>
    );
  };
  const link = (k = "href", label = "Σύνδεσμος") => <div data-help="newsletter.link"><SiteLinkInput label={label} inputClass={field} value={String((b as Record<string, unknown>)[k] ?? "")} onChange={(v) => set({ [k]: v }, k)} /></div>;
  const textOn = s.color ?? (s.bg && isDark(s.bg) ? "#FFFFFF" : "#1A1A1A");
  const low = !!s.color && contrast(s.color, s.bg ?? "#FFFFFF") < 4.5;
  const accentLow = !!s.accent && contrast(s.accent, s.bg ?? "#FFFFFF") < 1.6;
  const hasText = !["divider", "spacer", "image"].includes(b.type);

  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-2">
        <span className="grid place-items-center size-8 rounded-lg bg-eu-chip text-eu-blue"><I className="size-4" aria-hidden /></span>
        <h3 className="m-0 flex-1 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">{BLOCK_LABEL[b.type]}</h3>
        <button type="button" onClick={onClose} className={iconBtn} aria-label="Κλείσιμο ιδιοτήτων (Esc)"><X className="size-4" aria-hidden /></button>
      </div>

      <Sec title="Περιεχόμενο" open>
        {b.type === "heading" && txt("text", "Κείμενο", HARD.headline)}
        {b.type === "text" && txt("body", "Κείμενο", HARD.intro, { multi: true, help: "Κενή γραμμή = νέα παράγραφος. **λέξη** = έντονα." })}
        {b.type === "cta" && <>{txt("label", "Κείμενο κουμπιού", HARD.cta, { help: "Ρήμα + τι θα βρει: «Δείτε την προσφορά». Έως 24 χαρακτήρες." })}{link()}</>}
        {b.type === "hero" && <>
          <ImagePick label="Εικόνα (προαιρετική)" value={b.image ?? ""} meta={b.meta} canUpload={canUpload} say={say} onChange={(url, meta, alt) => set({ image: url || null, meta, ...(alt && !b.alt ? { alt } : {}) })} help="Πλάτος 1200px. Χωρίς εικόνα: μπλε κεφαλίδα με τον τίτλο." />
          {b.image && txt("alt", "Περιγραφή εικόνας", HARD.alt)}
          {txt("headline", "Τίτλος", HARD.headline)}
          {txt("sub", "Υπότιτλος", HARD.sub, { help: "Π.χ. «Έως −20 % · Ισχύει έως 31/10»." })}
          {link("href", "Σύνδεσμος κεφαλίδας")}
        </>}
        {b.type === "products" && <>
          {renderProducts(b.ids, (ids) => set({ ids }))}
          <F label="Στήλες"><Seg value={String(b.cols ?? 2)} options={[["1", "1"], ["2", "2"], ["3", "3"]]} onChange={(v) => set({ cols: v === "2" ? undefined : Number(v) })} /></F>
          {txt("cta", "Κουμπί κάρτας", 30, { help: "Κενό = «Δες το»." })}
        </>}
        {b.type === "coupon" && <>{txt("code", "Κωδικός", 40)}{txt("text", "Κείμενο", HARD.sub)}{txt("until", "Ισχύει έως", 40, { help: "Π.χ. 30/11/2026. Κενό = χωρίς λήξη." })}</>}
        {b.type === "image" && <>
          <ImagePick label="Εικόνα" value={b.src} meta={b.meta} canUpload={canUpload} say={say} onChange={(url, meta, alt) => set({ src: url, meta, ...(alt && !b.alt ? { alt } : {}) })} help="Πλάτος 1200px για καθαρή εικόνα." />
          {txt("alt", "Περιγραφή εικόνας", HARD.alt, { help: "Φαίνεται όταν το Outlook κρύβει τις εικόνες." })}
          {link("href", "Σύνδεσμος (προαιρετικός)")}
        </>}
        {b.type === "split" && <>
          <ImagePick label="Εικόνα" value={b.image} meta={b.meta} canUpload={canUpload} say={say} onChange={(url, meta, alt) => set({ image: url, meta, ...(alt && !b.alt ? { alt } : {}) })} />
          {txt("alt", "Περιγραφή εικόνας", HARD.alt)}
          <F label="Η εικόνα μπαίνει"><Seg value={b.side} options={[["left", "Αριστερά"], ["right", "Δεξιά"]]} onChange={(v) => set({ side: v })} /></F>
          {txt("title", "Τίτλος", HARD.headline)}
          {txt("body", "Κείμενο", HARD.sub * 2, { multi: true })}
          {txt("label", "Κουμπί", HARD.cta, { help: "Κενό = χωρίς κουμπί." })}
          {link()}
        </>}
        {b.type === "spacer" && <F label={`Ύψος ${b.h}px`}><input type="range" min={8} max={120} step={4} value={b.h} onChange={(e) => set({ h: Number(e.target.value) }, "h")} className="accent-eu-navy" /></F>}
        {b.type === "divider" && <p className={`m-0 ${small}`}>Μια λεπτή γραμμή που χωρίζει ενότητες.</p>}
        {b.type === "ermis" && txt("quote", "Τι προτείνει ο Ερμής", 400, { multi: true, help: "Μία συμβουλή αγοράς, με απλά λόγια." })}
      </Sec>

      <Sec title="Χρώματα & γραμματοσειρά">
        <ColorField label="Φόντο ζώνης" value={s.bg} onChange={(v) => setStyle(i, { bg: v }, "bg")} none="Χωρίς" />
        {hasText && <ColorField label="Κείμενο" value={s.color} onChange={(v) => setStyle(i, { color: v }, "color")} none="Αυτόματο" shown={textOn} />}
        {low && <p role="alert" className="m-0 inline-flex gap-1.5 text-eu-amber font-bold text-[length:var(--fs-12)]"><AlertTriangle className="size-4 shrink-0" aria-hidden /> Το κείμενο διαβάζεται δύσκολα σε αυτό το φόντο ({contrast(s.color!, s.bg ?? "#FFFFFF").toFixed(1)}:1, θέλει 4,5).</p>}
        {["cta", "hero", "products", "split", "ermis"].includes(b.type) && <ColorField label="Κουμπιά" value={s.accent} onChange={(v) => setStyle(i, { accent: v }, "accent")} none="Κίτρινο" />}
        {accentLow && <p className="m-0 text-eu-amber font-bold text-[length:var(--fs-12)]">Το κουμπί δεν ξεχωρίζει από το φόντο.</p>}
        {hasText && <>
          <F label="Γραμματοσειρά" help={FONTS[s.font ?? DEFAULT_FONT]?.google ? `Φαίνεται σε Apple Mail / iPhone· Gmail και Outlook δείχνουν ${FONTS[s.font ?? DEFAULT_FONT].fallback}.` : "Υπάρχει σε όλους τους υπολογιστές και τα κινητά."}>
            <select value={s.font ?? DEFAULT_FONT} onChange={(e) => setStyle(i, { font: e.target.value === DEFAULT_FONT ? undefined : e.target.value })} className={field}>
              <optgroup label="Google (Apple Mail / iPhone)">{Object.entries(FONTS).filter(([, f]) => f.google).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}</optgroup>
              <optgroup label="Παντού">{Object.entries(FONTS).filter(([, f]) => !f.google).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}</optgroup>
            </select>
          </F>
          <button type="button" onClick={() => fontAll(s.font ?? DEFAULT_FONT)} className={`${chip} justify-self-start`}>Ίδια γραμματοσειρά σε όλες τις ζώνες</button>
          <F label="Στοίχιση"><Seg value={s.align ?? (b.type === "coupon" ? "center" : "left")} options={[["left", <AlignLeft key="l" className="size-4" aria-label="Αριστερά" />], ["center", <AlignCenter key="c" className="size-4" aria-label="Κέντρο" />], ["right", <AlignRight key="r" className="size-4" aria-label="Δεξιά" />]]} onChange={(v) => setStyle(i, { align: v as BlockStyle["align"] })} /></F>
        </>}
      </Sec>

      {textRoles(b.type, s).length > 0 && <Sec title="Μέγεθος & πάχος γραμμάτων">
        {textRoles(b.type, s).map((r) => {
          const v = typo(b.type, s, r.role), sk = `${r.role}Size` as const, wk = `${r.role}Weight` as const, lk = `${r.role}Spacing` as const, hk = `${r.role}Line` as const;
          return <TypeRow key={r.role} label={r.label} size={v.size} weight={v.weight} spacing={v.spacing} line={v.line} changed={s[sk] != null || s[wk] != null || s[lk] != null || s[hk] != null}
            onLine={(n) => setStyle(i, { [hk]: n === r.line ? undefined : n }, hk)}
            onSize={(n) => setStyle(i, { [sk]: n === r.size ? undefined : n }, sk)}
            onWeight={(w) => setStyle(i, { [wk]: w === r.weight ? undefined : w })}
            onSpacing={(n) => setStyle(i, { [lk]: n === (r.spacing ?? 0) ? undefined : n }, lk)}
            onReset={() => setStyle(i, { [sk]: undefined, [wk]: undefined, [lk]: undefined, [hk]: undefined })} />;
        })}
        {textRoles(b.type, s).some((r) => r.role === "btn") && <F label="Γωνίες κουμπιού">
          <Seg value={String(s.btnRadius ?? 999)} onChange={(v) => setStyle(i, { btnRadius: v === "999" ? undefined : Number(v) })} options={BTN_RADII.map((r) => [String(r.key), <span key={r.key} className="grid justify-items-center gap-1 py-1"><span aria-hidden className={`block w-7 h-3.5 border-2 border-current ${RADIUS_CLS[r.key]}`} /><span>{r.label}</span></span>])} />
        </F>}
        <p className={`m-0 ${small}`}>Οι γραμματοσειρές «Παντού» δεν έχουν «Μεσαία»: δείχνουν «Έντονα».</p>
      </Sec>}

      <Sec title={s.bgImage ? "Εικόνα φόντου ✓" : "Εικόνα φόντου"}>
        <ImagePick label="Εικόνα" value={s.bgImage ?? ""} canUpload={canUpload} say={say} onChange={(url) => setStyle(i, { bgImage: url || undefined, ...(url ? {} : { bgMode: undefined, bgPos: undefined }) })} help="Πίσω από το περιεχόμενο της ζώνης, σε όλο το πλάτος." />
        {s.bgImage && <>
          <fieldset className="m-0 p-0 border-0 grid gap-1">
            <legend className="mb-1 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Πώς μπαίνει</legend>
            {BG_MODES.map((m) => (
              <label key={m.key} className="flex items-start gap-2 rounded-lg border border-eu-line px-2.5 py-1.5 cursor-pointer has-[:checked]:border-eu-navy has-[:checked]:bg-eu-chip/50">
                <input type="radio" name={`bgm-${i}`} checked={(s.bgMode ?? "cover") === m.key} onChange={() => setStyle(i, { bgMode: m.key === "cover" ? undefined : m.key })} className="mt-1 accent-eu-navy" />
                <span className="grid"><span className="font-bold text-eu-ink text-[length:var(--fs-13)]">{m.label}</span><span className={small}>{m.help}</span></span>
              </label>
            ))}
          </fieldset>
          {(s.bgMode ?? "cover") !== "repeat" && <F label="Θέση"><Seg value={s.bgPos ?? "center"} options={[["top", "Πάνω"], ["center", "Κέντρο"], ["bottom", "Κάτω"]]} onChange={(v) => setStyle(i, { bgPos: v === "center" ? undefined : (v as BlockStyle["bgPos"]) })} /></F>}
          <p className="m-0 inline-flex gap-1.5 rounded-lg bg-eu-amber/10 px-2.5 py-2 text-eu-ink-2 text-[length:var(--fs-12)]"><AlertTriangle className="size-4 shrink-0 text-eu-amber" aria-hidden /> Το Outlook των Windows δεν δείχνει εικόνες φόντου: εκεί φαίνεται το χρώμα φόντου. Διάλεξε χρώμα κοντά στην εικόνα.</p>
        </>}
      </Sec>

      <Sec title="Περιθώρια & ορατότητα">
        <p className="m-0 font-bold text-eu-ink text-[length:var(--fs-13)]">Μέσα στη ζώνη <span className={small}>(μέσα στο φόντο)</span></p>
        <Pad label="Πάνω" value={s.padTop} onChange={(v) => setStyle(i, { padTop: v }, "padTop")} />
        <Pad label="Κάτω" value={s.padBottom} onChange={(v) => setStyle(i, { padBottom: v }, "padBottom")} />
        <Pad label="Αριστερά & δεξιά" value={s.padX} def={36} onChange={(v) => setStyle(i, { padX: v }, "padX")} />
        <p className="m-0 mt-1 font-bold text-eu-ink text-[length:var(--fs-13)]">Έξω από τη ζώνη <span className={small}>(το κενό γύρω της)</span></p>
        <Pad label="Πάνω" value={s.mTop} def={0} auto="κανένα" onChange={(v) => setStyle(i, { mTop: v }, "mTop")} />
        <Pad label="Κάτω" value={s.mBottom} def={0} auto="κανένα" onChange={(v) => setStyle(i, { mBottom: v }, "mBottom")} />
        <Pad label="Αριστερά & δεξιά" value={s.mX} def={0} auto="κανένα" onChange={(v) => setStyle(i, { mX: v }, "mX")} />
        {!!(s.mTop || s.mBottom || s.mX) && <ColorField label="Χρώμα του έξω κενού" value={s.mBg} onChange={(v) => setStyle(i, { mBg: v }, "mBg")} none="Ίδιο με τη ζώνη" shown={s.bg ?? "#FFFFFF"} />}
        {!!s.mX && (s.bg || s.bgImage) && <p className={`m-0 ${small}`}>{s.mBg && s.mBg !== s.bg ? "Η ζώνη φαίνεται σαν κάρτα με στρογγυλές γωνίες." : "Διάλεξε άλλο χρώμα για το έξω κενό (π.χ. λευκό) για να φανεί η ζώνη σαν κάρτα."}</p>}
        <F label="Φαίνεται σε" help="«Μόνο κινητό» δεν εμφανίζεται στο Outlook των Windows."><Seg value={s.show ?? "all"} options={[["all", "Παντού"], ["desktop", "Υπολογιστή"], ["mobile", "Κινητό"]]} onChange={(v) => setStyle(i, { show: v === "all" ? undefined : (v as BlockStyle["show"]) })} /></F>
      </Sec>
    </div>
  );
}

/** Μικρογραφία σχήματος για κάθε επιλογή γωνιών (ίδια σειρά με το BTN_RADII). */
const RADIUS_CLS: Record<number, string> = { 0: "rounded-none", 4: "rounded-[3px]", 10: "rounded-md", 999: "rounded-full" };

function Seg({ value, options, onChange }: { value: string; options: [string, ReactNode][]; onChange: (v: string) => void }) {
  return (
    <span role="radiogroup" className="grid grid-flow-col auto-cols-fr rounded-lg border border-eu-line bg-white p-0.5">
      {options.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)} className={`grid place-items-center rounded-md min-h-8 px-2 font-bold text-[length:var(--fs-12)] ${value === k ? "bg-eu-navy text-white" : "text-eu-ink-3 hover:text-eu-navy"}`}>{l}</button>)}
    </span>
  );
}

function Pad({ label, value, onChange, def = 24, auto = "αυτόματο" }: { label: string; value?: number; onChange: (v: number | undefined) => void; def?: number; auto?: string }) {
  return (
    <div className="grid gap-1">
      <span className="flex items-center justify-between font-bold text-eu-ink-2 text-[length:var(--fs-13)]">{label}<span className="font-normal text-eu-ink-3 tabular-nums">{value == null ? auto : `${value}px`}</span></span>
      <span className="flex items-center gap-2">
        <input type="range" min={0} max={64} step={4} value={value ?? def} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} className="flex-1 accent-eu-navy" />
        {value != null && <button type="button" onClick={() => onChange(undefined)} className="font-bold text-eu-blue text-[length:var(--fs-12)] hover:underline">{auto === "αυτόματο" ? "Αυτόματο" : "Καθαρισμός"}</button>}
      </span>
    </div>
  );
}

/** Μέγεθος (− px +, ή γράψε και Enter) και πάχος ενός κομματιού κειμένου. */
function TypeRow({ label, size, weight, spacing, line, changed, onSize, onWeight, onSpacing, onLine, onReset }: { label: string; size: number; weight: Weight; spacing: number; line: number; changed: boolean; onSize: (n: number) => void; onWeight: (w: Weight) => void; onSpacing: (n: number) => void; onLine: (n: number) => void; onReset: () => void }) {
  const ls = (n: number) => onSpacing(Math.max(SPACING_MIN, Math.min(SPACING_MAX, Math.round(n * 2) / 2)));
  const lh = (n: number) => onLine(Math.max(LINE_MIN, Math.min(LINE_MAX, Math.round(n * 20) / 20)));
  const commit = (raw: string) => { const n = Math.round(Number(raw)); if (Number.isFinite(n) && n !== size) onSize(Math.max(SIZE_MIN, Math.min(SIZE_MAX, n))); };
  return (
    <div className="grid gap-1">
      <span className="flex items-center justify-between font-bold text-eu-ink-2 text-[length:var(--fs-13)]">{label}{changed && <button type="button" onClick={onReset} className="font-bold text-eu-blue text-[length:var(--fs-12)] hover:underline">Προεπιλογή</button>}</span>
      <span className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
        <span className="inline-flex items-center rounded-lg border border-eu-line bg-white min-h-10">
          <button type="button" onClick={() => onSize(Math.max(SIZE_MIN, size - 1))} disabled={size <= SIZE_MIN} aria-label={`${label}: μικρότερα γράμματα`} className={iconBtn}><Minus className="size-4" aria-hidden /></button>
          <input key={size} type="number" inputMode="numeric" min={SIZE_MIN} max={SIZE_MAX} defaultValue={size} onBlur={(e) => commit(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") commit(e.currentTarget.value); }} aria-label={`${label}: μέγεθος σε px`} className="w-9 text-center tabular-nums bg-transparent outline-none text-[length:var(--fs-14)] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
          <span className="text-eu-ink-3 text-[length:var(--fs-12)]">px</span>
          <button type="button" onClick={() => onSize(Math.min(SIZE_MAX, size + 1))} disabled={size >= SIZE_MAX} aria-label={`${label}: μεγαλύτερα γράμματα`} className={iconBtn}><Plus className="size-4" aria-hidden /></button>
        </span>
        <select value={weight} onChange={(e) => onWeight(Number(e.target.value) as Weight)} aria-label={`${label}: πάχος`} className={field}>{WEIGHTS.map((w) => <option key={w.key} value={w.key}>{w.label}</option>)}</select>
      </span>
      <span className="grid grid-cols-2 gap-2">
        <Stepper title="Διάστιχο" text={line.toLocaleString("el-GR", { minimumFractionDigits: 2 })} less={() => lh(line - 0.05)} more={() => lh(line + 0.05)} lessOff={line <= LINE_MIN} moreOff={line >= LINE_MAX} lessLabel={`${label}: πιο κοντές γραμμές`} moreLabel={`${label}: πιο αραιές γραμμές`} />
        <Stepper title="Απόσταση γραμμάτων" text={`${spacing.toLocaleString("el-GR")} px`} less={() => ls(spacing - 0.5)} more={() => ls(spacing + 0.5)} lessOff={spacing <= SPACING_MIN} moreOff={spacing >= SPACING_MAX} lessLabel={`${label}: πιο κοντά γράμματα`} moreLabel={`${label}: πιο αραιά γράμματα`} />
      </span>
    </div>
  );
}

/** Μικρό − τιμή + με τίτλο από πάνω. */
function Stepper({ title, text, less, more, lessOff, moreOff, lessLabel, moreLabel }: { title: string; text: string; less: () => void; more: () => void; lessOff: boolean; moreOff: boolean; lessLabel: string; moreLabel: string }) {
  return (
    <span className="grid gap-0.5 min-w-0">
      <span className={`${small} truncate`}>{title}</span>
      <span className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center rounded-lg border border-eu-line bg-white">
        <button type="button" onClick={less} disabled={lessOff} aria-label={lessLabel} className={iconBtn}><Minus className="size-3.5" aria-hidden /></button>
        <span className="text-center tabular-nums text-eu-ink text-[length:var(--fs-13)]" aria-live="polite">{text}</span>
        <button type="button" onClick={more} disabled={moreOff} aria-label={moreLabel} className={iconBtn}><Plus className="size-3.5" aria-hidden /></button>
      </span>
    </span>
  );
}

/** Χρώμα: τα βασικά της Euronics πρώτα, μετά ελεύθερο (επιλογέας + hex). */
function ColorField({ label, value, onChange, none, shown }: { label: string; value?: string; onChange: (v: string | undefined) => void; none: string; shown?: string }) {
  const id = useId();
  const custom = value && !PALETTE.some((c) => c.hex.toUpperCase() === value.toUpperCase());
  const cur = sx({ background: value ?? shown ?? "#FFFFFF" });
  const name = value ? PALETTE.find((c) => c.hex.toUpperCase() === value.toUpperCase())?.name ?? value.toUpperCase() : none;
  return (
    <div className="grid gap-1.5">
      <span className="flex items-center justify-between gap-2 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">{label}<span className="inline-flex items-center gap-1.5 font-normal text-eu-ink-3 text-[length:var(--fs-12)]">{cur.node}<span className={`size-3.5 rounded-full border border-eu-line ${cur.className}`} aria-hidden />{name}</span></span>
      <span className="flex flex-wrap gap-1">
        <button type="button" onClick={() => onChange(undefined)} aria-pressed={!value} className={`grid place-items-center h-7 px-2 rounded-full border text-[length:var(--fs-12)] font-bold ${!value ? "border-eu-navy text-eu-navy ring-1 ring-eu-navy" : "border-eu-line text-eu-ink-3"}`}>{none}</button>
        {PALETTE.map((c) => { const k = sx({ background: c.hex }); const on = value?.toUpperCase() === c.hex.toUpperCase(); return (
          <button key={c.hex} type="button" onClick={() => onChange(c.hex)} aria-pressed={on} aria-label={c.name} title={c.name} className={`size-7 rounded-full border border-eu-line ${k.className} ${on ? "ring-2 ring-eu-blue ring-offset-1" : ""}`}>{k.node}</button>
        ); })}
      </span>
      <span className="flex items-center gap-1.5">
        <label htmlFor={id} className={`relative size-7 shrink-0 rounded-full border border-dashed border-eu-ink-3 cursor-pointer overflow-hidden ${custom ? "ring-2 ring-eu-blue ring-offset-1" : ""}`} title="Άλλο χρώμα">
          <input id={id} type="color" value={isHex(value) ? value : "#122a58"} onChange={(e) => onChange(e.target.value.toUpperCase())} className="absolute inset-0 opacity-0 cursor-pointer" aria-label={`${label}: άλλο χρώμα`} />
          <Palette1 />
        </label>
        <input key={value ?? ""} defaultValue={value ?? ""} onChange={(e) => { const v = e.target.value.trim(); const h = v.startsWith("#") ? v : `#${v}`; if (isHex(h)) onChange(h.toUpperCase()); }} placeholder="#hex" aria-label={`${label} σε hex`} className={`${field} !min-h-7 font-mono !text-[length:var(--fs-12)] uppercase`} maxLength={7} spellCheck={false} />
      </span>
    </div>
  );
}
const Palette1 = () => <span aria-hidden className="absolute inset-0 grid place-items-center text-eu-ink-3 text-[length:var(--fs-13)] font-bold pointer-events-none">+</span>;

/**
 * Εικόνα: από τη βιβλιοθήκη ή ανέβασμα· ό,τι δεν είναι JPG/PNG/GIF (ή είναι πάνω από 1200px) γίνεται αντίγραφο για email.
 * Δείχνει τι έγινε («Μετατράπηκε από WebP σε JPG · 1200×540 · 20 KB») ή τι λείπει.
 */
function ImagePick({ label, value, meta, onChange, canUpload, help, say }: { label: string; value: string; meta?: ImageMeta; onChange: (url: string, meta?: ImageMeta, alt?: string) => void; canUpload: boolean; help?: string; say: (t: string) => void }) {
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const use = (src: string, alt?: string) => {
    setBusy(true); setErr(null);
    void prepareImage(src).then((r) => {
      setBusy(false);
      if (!r.ok) { setErr(r.error); return; }
      const { url, ...m } = r.image;
      onChange(url, { from: m.from, to: m.to, w: m.w, h: m.h, kb: m.kb }, alt);
    }, () => { setBusy(false); setErr("Η εικόνα δεν ετοιμάστηκε. Δοκίμασε ξανά."); });
  };
  const up = useUpload((img, alt) => onChange(img.url, { from: img.from, to: img.to, w: img.w, h: img.h, kb: img.kb }, alt), say);
  const converted = meta && meta.from !== meta.to;
  const thumb = value ? sx({ backgroundImage: `url("${value.replace(/"/g, "%22")}")` }) : null;
  return (
    <div className="grid gap-1.5 min-w-0">
      <span className="font-bold text-eu-ink-2 text-[length:var(--fs-13)]">{label}</span>
      {value ? (
        <div className="grid gap-1.5">
          {thumb!.node}
          <div className={`h-28 rounded-lg border border-eu-line bg-eu-surface bg-center bg-contain bg-no-repeat ${thumb!.className}`} role="img" aria-label="Η εικόνα που διάλεξες" />
          {meta ? <span className="inline-flex items-start gap-1.5 text-eu-green font-bold text-[length:var(--fs-12)]"><Check className="size-4 shrink-0" aria-hidden />{converted ? `Μετατράπηκε από ${meta.from} σε ${meta.to} · ${fmtLine(meta)}` : `${meta.to} · ${fmtLine(meta)} · έτοιμη για email`}</span>
            : emailReady(value) ? <span className="inline-flex items-center gap-1.5 text-eu-green font-bold text-[length:var(--fs-12)]"><Check className="size-4" aria-hidden /> JPG/PNG · φαίνεται παντού</span>
            : <span className="grid gap-1"><span className="inline-flex items-start gap-1.5 text-eu-red font-bold text-[length:var(--fs-12)]"><CircleAlert className="size-4 shrink-0" aria-hidden /> Αυτό το format δεν φαίνεται σε Gmail / Outlook</span><button type="button" disabled={busy} onClick={() => use(value)} className={`${chip} justify-self-start`}>Μετατροπή σε JPG</button></span>}
        </div>
      ) : null}
      <span className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => setPicker(true)} disabled={busy} className={chip} data-help="newsletter.media"><ImagePlus className="size-4" aria-hidden /> {value ? "Άλλη εικόνα" : "Από τη βιβλιοθήκη"}</button>
        {canUpload && <button type="button" onClick={() => fileRef.current?.click()} disabled={busy || up.busy} className={chip}><Upload className="size-4" aria-hidden /> Ανέβασμα</button>}
        {value && <button type="button" onClick={() => onChange("", undefined)} className={`${chip} hover:!text-eu-red`} aria-label="Αφαίρεση εικόνας"><Trash2 className="size-4" aria-hidden /></button>}
      </span>
      <input ref={fileRef} type="file" accept="image/*,.heic,.heif" hidden onChange={(e) => { if (e.target.files?.length) up.add(e.target.files); e.target.value = ""; }} />
      {(busy || up.busy) && <span className="inline-flex items-center gap-1.5 text-eu-blue font-bold text-[length:var(--fs-12)]"><Loader2 className="size-4 animate-spin" aria-hidden /> Ετοιμάζεται για email…</span>}
      {err && <span role="alert" className="text-eu-red font-bold text-[length:var(--fs-12)]">{err}</span>}
      {help && <span className={small}>{help}</span>}
      {picker && <MediaPickerDialog accept={["image"]} canWrite={canUpload} onSelect={(a) => { setPicker(false); if (a[0]) use(a[0].url, a[0].alt ?? a[0].title ?? undefined); }} onClose={() => setPicker(false)} />}
    </div>
  );
}
