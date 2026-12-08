"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ChevronLeft, Check, CopyPlus, Eye, EyeOff, Loader2, MapPin, Monitor, Redo2, Smartphone, Tablet, Trash2, Undo2 } from "lucide-react";
import { DesignedBanner } from "@/components/promo/DesignedBanner";
import { BANNER_ELEMENTS, ELEMENT_ANIMS, type BannerDesign, type BannerFree, type BannerProduct, type TextKey, type TextType } from "@/lib/promo/banner-design";
import { SxStyleTag } from "@/components/ui/SxStyleTag";
import { applyProps, sameValue } from "@/lib/promo/banner-props";
import { SLOTS, slotWidth } from "@/lib/promo/landing-blocks";
import type { StickerParams } from "@/lib/stickers/model";
import { deleteDesignAction, designImpactAction, saveDesignAction, type ZoneImpact } from "@/app/admin/(shell)/prosfores/banner-design/actions";
import { bannerSampleProductsAction } from "@/app/admin/(shell)/prosfores/theseis/actions";
import { PropsPanel, StickerField, TypeControl } from "./PropsPanel";
import { commit, history, layersOf, redo, setHidden, undo } from "@/lib/promo/editor-core";
import { BgBar } from "./BgBar";
import { PaneResizer } from "./PaneResizer";
import { dragText, isCardText } from "./dragText";
import { HeroCanvasEditor } from "@/components/admin/cms/HeroCanvasEditor";
import { SlotGlyph } from "../PlacementsEditor";
import { CopyProps, PasteProps } from "./PropsClipboard";
import { ImpactDialog } from "./ImpactDialog";
import { Modal, Scaled, btn, btnPrimary } from "./ui";
import type { SlotShape } from "@/lib/promo/place-core";

export interface StudioZone { id: string; title: string; slot: string; status: string; campaign: string | null }
const DEVICES = [{ key: "desktop", label: "Υπολογιστής", Icon: Monitor }, { key: "tablet", label: "Tablet", Icon: Tablet }, { key: "mobile", label: "Κινητό", Icon: Smartphone }] as const;
const ST: Record<string, { label: string; cls: string }> = { active: { label: "Ενεργό", cls: "bg-eu-green/10 text-eu-green" }, draft: { label: "Πρόχειρο", cls: "bg-eu-surface-2 text-eu-muted" }, paused: { label: "Σε παύση", cls: "bg-eu-amber/10 text-eu-amber" } };
const LIST = "/admin/prosfores/banner-design", EMBED = "/admin/embed/banner-design";
/** Μέσα σε παράθυρο άλλου editor (iframe): λέει στη σελίδα που το άνοιξε τι έγινε. */
const tellParent = (m: { eu: "studio-saved" | "studio-deleted"; key?: string }) => { if (window.parent !== window) window.parent.postMessage(m, window.location.origin); };

/**
 * Το studio ενός σχεδίου: αριστερά τα props σε τρεις ομάδες, δεξιά το πραγματικό banner σε υπολογιστή / tablet / κινητό.
 * Η αποθήκευση υπάρχοντος σχεδίου δείχνει πρώτα ποιες ζώνες αλλάζουν. Τα έτοιμα σχέδια αποθηκεύονται μόνο ως νέα.
 */
/** σταθερό στοιχείο της κάρτας → το κείμενο του οποίου ρυθμίζει τα γράμματα */
const TYPE_OF: Record<string, TextKey> = { brand: "brand", title: "name", price: "price" };

export function DesignStudio({ designKey, builtIn, initial, zones, products: products0, sticker: sticker0, embedded = false }: { /** ανοιχτό σε παράθυρο άλλου editor: χωρίς συνδέσμους προς άλλες σελίδες */ embedded?: boolean; designKey: string | null; builtIn: boolean; initial: { name: string; help: string; design: BannerDesign; shapes?: SlotShape[] }; zones: StudioZone[]; products: BannerProduct[]; sticker: StickerParams | null }) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [help, setHelp] = useState(initial.help);
  const [shapes, setShapes] = useState<SlotShape[]>(initial.shapes ?? ["wide", "square"]);
  // ιστορικό για αναίρεση / επανάληψη· αλλαγές που έρχονται κολλητά (πληκτρολόγηση, ρυθμιστής) μετρούν ως ένα βήμα
  const [hist, setHist] = useState(() => history(initial.design));
  const d = hist.now;
  const lastEdit = useRef(0);
  const setD = (f: BannerDesign | ((x: BannerDesign) => BannerDesign)) => { const t = Date.now(), merge = t - lastEdit.current < 600; lastEdit.current = t; setHist((h) => commit(h, typeof f === "function" ? f(h.now) : f, merge)); };
  // δεξιά στήλη: ρυθμίσεις όλου του σχεδίου ή του στοιχείου που πρόσθεσες
  const [side, setSide] = useState<"design" | "el">("design");
  const [saved, setSaved] = useState(() => JSON.stringify({ name: initial.name, help: initial.help, shapes: initial.shapes ?? ["wide", "square"], design: initial.design }));
  const [device, setDevice] = useState<(typeof DEVICES)[number]["key"]>("desktop");
  const [slot, setSlot] = useState(zones[0]?.slot && SLOTS.some((s) => s.key === zones[0].slot) ? zones[0].slot : SLOTS[0].key);
  const [products, setProducts] = useState(products0);
  const [sticker, setSticker] = useState(sticker0);
  const [canvasSel, setCanvasSel0] = useState<string | null>(null);
  const setCanvasSel = (id: string | null) => { setCanvasSel0(id); if (id) { setSel(null); setSide("el"); } };
  // Σύρσιμο των σταθερών στοιχείων (μάρκα, τίτλος, φωτογραφία, τιμή, sticker, σήμα): ίδιο με τον editor του banner.
  // Όσο σύρεται κινείται το ίδιο το στοιχείο· στο άφημα η θέση γράφεται στο σχέδιο (free) σε % του κουτιού του.
  const [sel, setSel] = useState<string | null>(null);
  const centerOf = (el: HTMLElement) => { const box = (el.offsetParent as HTMLElement).getBoundingClientRect(), r = el.getBoundingClientRect(); return { x: ((r.left + r.width / 2 - box.left) / box.width) * 100, y: ((r.top + r.height / 2 - box.top) / box.height) * 100 }; };
  const dragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-drag]");
    const box = (el?.offsetParent as HTMLElement | null)?.getBoundingClientRect();
    const key = el?.dataset.drag;
    setCanvasSel0(null);
    if (!el || !box || !key) { setSel(null); return; }
    e.preventDefault();
    setSel(key); setSide("el");
    const free = d.free ?? {}, s = free[key]?.s ?? 1, w0 = el.offsetWidth;
    if (isCardText(key) && dragText(e, el, s, (off) => setD({ ...d, free: { ...free, [key]: { ...off, s, a: free[key]?.a, r: free[key]?.r, t: 1 } } }))) return;
    // το κουτί ξαναμετριέται σε κάθε κίνηση: μάρκα και τίτλος ζουν σε κουτί που κονταίνει μόλις φύγουν από τη ροή του, και η θέση είναι % αυτού του κουτιού
    const r0 = el.getBoundingClientRect(), grab = { x: e.clientX - (r0.left + r0.width / 2), y: e.clientY - (r0.top + r0.height / 2) }, parent = el.offsetParent as HTMLElement;
    const at = (ev: { clientX: number; clientY: number }) => { const b = parent.getBoundingClientRect(); return { x: ((ev.clientX - grab.x - b.left) / b.width) * 100, y: ((ev.clientY - grab.y - b.top) / b.height) * 100 }; };
    let last: PointerEvent | null = null;
    let xy: { x: number; y: number } | null = null;
    const move = (ev: PointerEvent) => {
      last = ev; xy = at(ev);
      el.style.cssText = `position:absolute;left:${xy.x}%;top:${xy.y}%;right:auto;bottom:auto;translate:-50% -50%;scale:${s};z-index:30;width:${w0}px`;
    };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      if (last) xy = at(last);
      el.removeAttribute("style");
      if (xy) setD({ ...d, free: { ...free, [key]: { ...xy, s, a: free[key]?.a, r: free[key]?.r } } });
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };
  const resize = (s: number) => patch({ s });
  /** αλλαγή ιδιότητας του επιλεγμένου σταθερού στοιχείου· αν δεν έχει ακόμη δική του θέση, κρατά τη θέση που έχει τώρα */
  const patch = (p: Partial<BannerFree>) => {
    if (!sel) return;
    const free = d.free ?? {}, el = document.querySelector<HTMLElement>(`[data-help="bd.drag"] [data-drag="${sel}"]`), at = free[sel] ?? (isCardText(sel) ? { x: 0, y: 0, t: 1 as const } : el ? centerOf(el) : null);
    if (at) setD({ ...d, free: { ...free, [sel]: { ...at, ...free[sel], ...p, s: p.s ?? free[sel]?.s ?? 1 } } });
  };
  const unfree = (k: string) => { const next = { ...(d.free ?? {}) }; delete next[k]; setD({ ...d, free: next }); };
  const setCanvas = (canvas: NonNullable<BannerDesign["canvas"]>) => setD((x) => ({ ...x, canvas: canvas.length ? canvas : undefined }));
  const [impact, setImpact] = useState<ZoneImpact[] | null>(null);
  const [asNew, setAsNew] = useState<string | null>(null);
  const [del, setDel] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, start] = useTransition();
  const isNew = !designKey || builtIn;
  const dirty = JSON.stringify({ name, help, shapes, design: d }) !== saved;
  const nameErr = name.trim().length < 2 ? "Δώσε όνομα, για να το βρίσκεις στη λίστα (τουλάχιστον 2 χαρακτήρες)." : null;

  // δείγμα προϊόντων: ξαναδιαβάζεται όταν αλλάξει το πόσα φαίνονται ή το «χωρίς φόντο»
  const pkey = `${d.products.max}|${d.products.cutout}`;
  useEffect(() => {
    if (pkey === `${initial.design.products.max}|${initial.design.products.cutout}`) return;
    let on = true;
    const t = setTimeout(() => { void bannerSampleProductsAction(d).then((r) => { if (on && r.length) setProducts(r); }).catch(() => {}); }, 300);
    return () => { on = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- μόνο όταν αλλάξει το κλειδί των προϊόντων
  }, [pkey]);
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const done = (r: Awaited<ReturnType<typeof saveDesignAction>>, wasNew: boolean) => {
    if (!r.ok) { setMsg({ ok: false, t: r.error }); return; }
    setSaved(JSON.stringify({ name, help, shapes, design: d })); setImpact(null); setAsNew(null);
    setMsg({ ok: true, t: wasNew ? "Το σχέδιο αποθηκεύτηκε. Μπορείς να το βάλεις σε ζώνη." : r.zones ? `Αποθηκεύτηκε και ενημερώθηκαν ${r.zones} ${r.zones === 1 ? "banner" : "banners"}.` : "Αποθηκεύτηκε." });
    tellParent({ eu: "studio-saved", key: r.key });
    if (wasNew) router.replace(`${embedded ? EMBED : LIST}/${encodeURIComponent(r.key)}`); else router.refresh();
  };
  const save = () => { setMsg(null); if (nameErr) { setMsg({ ok: false, t: nameErr }); return; } start(async () => {
    if (isNew) return done(await saveDesignAction({ key: null, name, help, design: d, shapes }), true);
    // ζώνες που το ακολουθούν: πρώτα δείχνουμε τι αλλάζει
    if (zones.length && !sameValue(d, initial.design)) { setImpact(await designImpactAction(designKey!, d)); return; }
    done(await saveDesignAction({ key: designKey, name, help, design: d, shapes }), false);
  }); };
  const confirm = () => start(async () => done(await saveDesignAction({ key: designKey, name, help, design: d, shapes }), false));
  const saveAsNew = () => start(async () => { const r = await saveDesignAction({ key: null, name: asNew ?? "", help, design: d, shapes }); if (r.ok) setName(asNew ?? name); done(r, true); });
  const remove = () => start(async () => { const r = await deleteDesignAction(designKey!); if (r.ok) { setSaved(JSON.stringify({ name, help, shapes, design: d })); if (embedded) tellParent({ eu: "studio-deleted", key: designKey! }); else router.replace(LIST); } });
  const zone = SLOTS.find((s) => s.key === slot) ?? SLOTS[0], width = slotWidth(zone.key, device);

  // ένα κουμπί για το επόμενο βήμα, ίδιο όπου φαίνεται: με αλλαγές που δεν σώθηκαν, πρώτα αποθηκεύει
  const place = embedded ? null : designKey && !dirty
    ? <Link href={`/admin/prosfores/theseis/topothetisi?design=${encodeURIComponent(designKey)}`} className={btnPrimary}><MapPin className="size-4" aria-hidden />Βάλ’ το σε ζώνη</Link>
    : <button type="button" onClick={save} disabled={busy} className={btn}><Check className="size-4" aria-hidden />Αποθήκευσε πρώτα, για να το βάλεις σε ζώνη</button>;

  return (
    <div data-dirty={dirty || undefined} className="@container grid gap-4 min-w-0">
      <div data-help="bd.head" className="eu-studio flex flex-wrap items-end gap-x-3 gap-y-2 rounded-2xl border border-eu-line bg-white p-3">
        {!embedded && <Link href={LIST} className="inline-flex items-center gap-0.5 min-h-10 font-bold text-eu-blue text-[length:var(--fs-13)] hover:underline"><ChevronLeft className="size-4" aria-hidden />Σχέδια</Link>}
        <label className="grid gap-0.5 flex-1 basis-56 min-w-0 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Όνομα σχεδίου <span className="sr-only">(υποχρεωτικό)</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required aria-invalid={!!nameErr && dirty} placeholder="π.χ. Τετράγωνα καμπάνιας, 4 ανά σειρά" className="w-full rounded-xl border-2 border-eu-line bg-white px-3 min-h-11 font-heading font-bold text-eu-ink text-[length:var(--fs-16)] outline-none focus-visible:border-eu-blue aria-[invalid=true]:border-eu-red" />
        </label>
              <label data-help="bd.zone" className="inline-flex items-center gap-2 font-bold text-eu-ink-2 text-[length:var(--fs-13)]"><MapPin className="size-4 text-eu-muted" aria-hidden />Διαστάσεις
                <select value={slot} onChange={(e) => setSlot(e.target.value)} className="rounded-full border-2 border-eu-line bg-white pl-3 pr-8 min-h-10 max-w-80 font-bold text-eu-ink text-[length:var(--fs-13)] cursor-pointer focus-visible:outline-2 focus-visible:outline-eu-blue">
                  {SLOTS.map((s) => <option key={s.key} value={s.key}>{s.label} · {s.size}</option>)}
                </select>
              </label>
        <fieldset data-help="bd.repeat" className="m-0 p-0 border-0 grid gap-0.5 min-w-0">
          <legend className="font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Επαναλαμβανόμενο;</legend>
          <div role="radiogroup" aria-label="Επαναλαμβανόμενο" className="inline-flex rounded-full border border-eu-line bg-eu-surface p-1">
            {([["strip", "Όχι, ένα banner"], ["posts", "Ναι, ένα ανά προϊόν"]] as const).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={d.layout === k} onClick={() => setD(applyProps(d, { layout: k }))} className={`rounded-full px-3 min-h-9 font-bold text-[length:var(--fs-13)] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-eu-blue ${d.layout === k ? "bg-eu-navy text-white" : "text-eu-ink-2 hover:bg-white"}`}>{l}</button>)}
          </div>
        </fieldset>
          <button type="button" data-help="bd.save" onClick={save} disabled={busy || (!dirty && !isNew)} className={btnPrimary}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}{builtIn ? "Αποθήκευση ως δικό μας σχέδιο" : isNew ? "Αποθήκευση σχεδίου" : dirty ? "Αποθήκευση" : "Αποθηκευμένο"}</button>
          {designKey && !dirty && !embedded && <Link data-help="bd.place" href={`/admin/prosfores/theseis/topothetisi?design=${encodeURIComponent(designKey)}`} className={btnPrimary}><MapPin className="size-4" aria-hidden />Βάλ’ το σε ζώνη</Link>}
        <p role="status" aria-live="polite" className={`m-0 basis-full text-[length:var(--fs-14)] ${msg ? (msg.ok ? "text-eu-green font-bold" : "text-eu-red font-bold") : "text-eu-muted"}`}>
          {msg?.t ?? (builtIn ? "Έτοιμο σχέδιο: δεν αλλάζει. Ό,τι ρυθμίσεις εδώ αποθηκεύεται ως δικό μας σχέδιο με νέο όνομα." : isNew ? "Διάλεξε διαστάσεις, σχεδίασε πάνω στο banner και αποθήκευσε." : zones.length ? `Το ακολουθούν ${zones.length} ${zones.length === 1 ? "banner" : "banners"}. Στην αποθήκευση θα δεις ποια αλλάζουν, πριν γίνει οτιδήποτε.` : "Δεν το ακολουθεί κανένα banner ακόμη.")}
        </p>
      </div>

      {/* όπως ένα πρόγραμμα σχεδίασης: στοιχεία αριστερά, το banner στη μέση (μένει στη θέση του), ρυθμίσεις δεξιά */}
      <div className="eu-studio-frame eu-resizable grid grid-cols-1 gap-3 items-start @5xl:grid-cols-[11rem_minmax(0,1fr)_14.5rem]">
        <PaneResizer id="banner" />
        <aside data-help="bd.parts" aria-label="Στοιχεία του banner" className="eu-studio eu-pane @container grid gap-1 content-start min-w-0 rounded-xl border border-eu-line bg-white p-2 text-[length:var(--fs-13)] @5xl:sticky @5xl:top-2">
          <b className="px-1 text-eu-ink-2">Στοιχεία</b>
          <ul className="m-0 p-0 list-none grid gap-0.5">
            {layersOf(d).map((l) => (
              <li key={l.id} className="flex items-center rounded-lg hover:bg-eu-surface">
                <span className={`flex-1 min-w-0 px-2 font-bold ${l.hidden ? "line-through text-eu-muted" : "text-eu-ink"}`}>{l.label}</span>
                <button type="button" aria-pressed={l.hidden} aria-label={`${l.hidden ? "Εμφάνιση" : "Απόκρυψη"}: ${l.label}`} title={l.hidden ? "Κρυμμένο. Πάτα για να φανεί ξανά." : "Φαίνεται. Πάτα για να κρυφτεί."} onClick={() => setD(setHidden(d, l.id, !l.hidden))} className="grid place-items-center size-9 shrink-0 rounded-lg text-eu-ink-3 hover:text-eu-ink cursor-pointer">{l.hidden ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}</button>
              </li>
            ))}
          </ul>
          <HeroCanvasEditor part="layers" noSticker elements={d.canvas ?? []} onChange={setCanvas} canUpload stickers={{}} selId={canvasSel} onSelectId={setCanvasSel} device={device} />
          <p className="m-0 px-1 text-eu-muted text-[length:var(--fs-12)]">Το μάτι κρύβει ένα στοιχείο χωρίς να το σβήσει.</p>
        </aside>
      <section data-help="bd.preview" aria-label="Σχεδίαση" className="eu-stage @container grid gap-2 min-w-0 rounded-2xl border border-eu-line bg-white p-3 @5xl:sticky @5xl:top-2">
        <div className="eu-studio flex flex-wrap items-center justify-between gap-2">
          <p data-help="bd.where" className="m-0 flex items-center gap-2 text-eu-navy font-bold text-[length:var(--fs-14)]"><SlotGlyph slotKey={zone.key} label={zone.label} />{zone.label} · {width} px</p>
              <div data-help="bd.undo" className="ml-auto inline-flex gap-1 rounded-full border border-eu-line bg-eu-surface p-1">
                {([["undo", "Αναίρεση", Undo2, hist.past.length, undo], ["redo", "Επανάληψη", Redo2, hist.future.length, redo]] as const).map(([k, l, I, n, f]) => <button key={k} type="button" aria-label={l} title={l} disabled={!n} onClick={() => { lastEdit.current = 0; setHist(f); }} className="grid place-items-center rounded-full size-9 text-eu-ink-2 hover:bg-white disabled:opacity-35 cursor-pointer disabled:cursor-default"><I className="size-4" aria-hidden /></button>)}
              </div>
              <div role="radiogroup" aria-label="Συσκευή προεπισκόπησης" className="inline-flex rounded-full border border-eu-line bg-eu-surface p-1">
                {DEVICES.map((x) => <button key={x.key} type="button" role="radio" aria-checked={device === x.key} onClick={() => setDevice(x.key)} className={`inline-flex items-center gap-1.5 rounded-full px-3 min-h-9 font-bold text-[length:var(--fs-13)] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-eu-blue ${device === x.key ? "bg-eu-navy text-white" : "text-eu-ink-2 hover:bg-white"}`}><x.Icon className="size-4" aria-hidden />{x.label}</button>)}
              </div>
        </div>
            <div className="rounded-xl bg-eu-line-2 p-3">
              {d.layout === "posts" && !products.length
                ? <p className="m-0 grid place-items-center min-h-40 text-eu-muted text-[length:var(--fs-14)]">Δεν υπάρχουν προϊόντα σε προσφορά τώρα για δείγμα. Το σχέδιο αποθηκεύεται κανονικά.</p>
                : <div data-help="bd.drag" onPointerDown={dragStart} className="[&_[data-drag]]:pointer-events-auto [&_[data-drag]]:cursor-grab [&_[data-drag]]:touch-none [&_[data-drag]]:outline-dashed [&_[data-drag]]:outline-1 [&_[data-drag]]:outline-offset-2 [&_[data-drag]]:[outline-color:color-mix(in_srgb,currentColor_45%,transparent)]" onClickCapture={(e) => { if ((e.target as HTMLElement).closest("a")) e.preventDefault(); }}>{sel && <SxStyleTag id={`bd-sel-${sel}`} css={`[data-help="bd.drag"] [data-drag="${sel}"]{outline:3px solid #f1c400 !important;outline-offset:3px}`} />}{/* τετράγωνα: σχεδιάζεται ΜΙΑ κάρτα σε μεγάλο μέγεθος· στήλες και γραμμές ορίζονται στη ζώνη («Βάλε banner») */}{d.layout === "posts" ? <div className="mx-auto max-w-[26rem]"><DesignedBanner d={{ ...d, slider: false }} products={products.slice(0, 1)} shape={zone.square ? "square" : "wide"} href="#" sticker={d.stickerKey ? sticker : null} device={device} editCanvas={{ selectedId: canvasSel, onSelect: setCanvasSel, device, onCommit: (next) => setCanvas((d.canvas ?? []).map((e) => (e.id === next.id ? next : e))) }} /></div> : <Scaled key={`${slot}-${device}`} width={width}><DesignedBanner d={d} products={products} shape={zone.square ? "square" : "wide"} bleed={!!zone.bleed} href="#" sticker={d.stickerKey ? sticker : null} device={device} editCanvas={{ selectedId: canvasSel, onSelect: setCanvasSel, device, onCommit: (next) => setCanvas((d.canvas ?? []).map((e) => (e.id === next.id ? next : e))) }} /></Scaled>}</div>}
              {d.layout === "posts" && products.length > 0 && <p className="m-0 pt-2 text-center text-eu-ink-3 text-[length:var(--fs-12)]">Σχεδιάζεις μία κάρτα· όλες οι κάρτες του banner παίρνουν την ίδια εμφάνιση. Πόσες στήλες και γραμμές θα έχει το ορίζεις στη ζώνη, στο «Βάλε banner».</p>}
            </div>
        <div className="eu-studio @container"><BgBar bg={d.bg} onChange={(p) => setD({ ...d, bg: { ...d.bg, ...p } })} posts={d.layout === "posts"} /></div>
      </section>
        <aside data-help="bd.props" aria-label="Ρυθμίσεις" className="eu-studio eu-pane @container grid gap-2 content-start min-w-0">
          <div role="tablist" aria-label="Ρυθμίσεις" className="grid grid-cols-2 gap-1 rounded-full bg-white border border-eu-line p-1">
            {([["design", "Σχέδιο"], ["el", "Στοιχείο"]] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={side === k} onClick={() => setSide(k)} className={`rounded-full px-3 min-h-9 font-bold text-[length:var(--fs-13)] cursor-pointer ${side === k ? "bg-eu-navy text-white" : "text-eu-ink-2 hover:bg-eu-surface"}`}>{l}</button>)}
          </div>
          {side === "el" ? (<div className="rounded-2xl border border-eu-line bg-white p-3">
        {sel && (
          <div data-help="bd.element" className="grid gap-1.5 pb-2 mb-2 border-b border-eu-line">
            <b className="text-eu-ink">{BANNER_ELEMENTS[sel] ?? sel}</b>
            <label className="flex items-center gap-2 text-eu-ink-2">Μέγεθος<input type="range" min={30} max={300} step={5} value={Math.round((d.free?.[sel]?.s ?? 1) * 100)} onChange={(e) => resize(Number(e.target.value) / 100)} className="flex-1 min-w-0 accent-eu-navy" /><span className="tabular-nums w-10 text-right">{Math.round((d.free?.[sel]?.s ?? 1) * 100)} %</span></label>
            <label className="flex items-center gap-2 text-eu-ink-2">Περιστροφή<input type="range" min={-180} max={180} step={1} value={d.free?.[sel]?.r ?? 0} onChange={(e) => patch({ r: Number(e.target.value) || undefined })} onDoubleClick={() => patch({ r: undefined })} title="Διπλό κλικ: ίσιο" className="flex-1 min-w-0 accent-eu-navy" aria-label={`Περιστροφή: ${BANNER_ELEMENTS[sel] ?? sel}`} /><span className="tabular-nums w-10 text-right">{d.free?.[sel]?.r ?? 0}°</span></label>
            <label className="flex items-center gap-2 text-eu-ink-2">Κίνηση<select value={d.free?.[sel]?.a ?? ""} onChange={(e) => patch({ a: e.target.value || undefined })} className="flex-1 min-w-0 rounded-xl border-2 border-eu-line bg-white px-2 min-h-9 text-eu-ink cursor-pointer" aria-label={`Κίνηση: ${BANNER_ELEMENTS[sel] ?? sel}`}><option value="">Καμία</option>{Object.entries(ELEMENT_ANIMS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
            {TYPE_OF[sel] && <div data-help="bd.el-type" className="grid gap-1"><b className="text-eu-ink-2">Γράμματα</b><TypeControl label={BANNER_ELEMENTS[sel] ?? sel} v={d.type?.[TYPE_OF[sel]] ?? {}} set={(v) => { const type = { ...d.type }; if (v) type[TYPE_OF[sel]] = v as TextType; else delete type[TYPE_OF[sel]]; setD({ ...d, type }); }} /></div>}
            {sel === "sticker" && <div data-help="bd.sticker"><StickerField v={d.stickerKey} set={(k) => setD({ ...d, stickerKey: k ? String(k) : null })} onSticker={setSticker} texts={d.stickerText} onTexts={(t) => setD({ ...d, stickerText: t })} style={d.stickerStyle} onStyle={(s) => setD({ ...d, stickerStyle: Object.values(s).some((x) => x != null) ? s : undefined })} /></div>}
            <span className="text-eu-ink-3">Σύρε το πάνω στην κάρτα για να αλλάξεις θέση.</span>
            {d.free?.[sel] && <button type="button" onClick={() => unfree(sel)} className={btn}>Επαναφορά στη θέση του σχεδίου</button>}
          </div>
        )}
        {d.layout === "posts" && <div data-help="bd.canvas-tile" role="radiogroup" aria-label="Πού μπαίνουν τα στοιχεία που προσθέτεις" className="grid gap-1 pb-2 mb-2 border-b border-eu-line">
          <span className="font-bold text-eu-ink-2">Ό,τι προσθέτεις μπαίνει</span>
          <span className="inline-flex rounded-full border border-eu-line bg-eu-surface p-0.5">
            {([[true, "Σε κάθε κάρτα"], [false, "Μία φορά στο banner"]] as const).map(([on, l]) => <button key={l} type="button" role="radio" aria-checked={!!d.canvasTile === on} onClick={() => setD({ ...d, canvasTile: on || undefined })} className={`flex-1 rounded-full px-3 min-h-8 font-bold text-[length:var(--fs-13)] cursor-pointer ${!!d.canvasTile === on ? "bg-eu-navy text-white" : "text-eu-ink-2 hover:bg-white"}`}>{l}</button>)}
          </span>
          <span className="text-eu-ink-3">{d.canvasTile ? "Το ίδιο στοιχείο επαναλαμβάνεται μέσα σε κάθε κάρτα προϊόντος." : "Το στοιχείο φαίνεται μία φορά, πάνω σε όλο το banner."}</span>
        </div>}
        <div data-help="bd.canvas">
            <HeroCanvasEditor part="tools" backHidden={d.layout === "posts" && d.bg.scope !== "banner" && !d.canvasTile} noSticker elements={d.canvas ?? []} onChange={setCanvas} canUpload stickers={{}} selId={canvasSel} onSelectId={setCanvasSel} device={device} />
        </div>
          </div>) : (<div className="rounded-2xl border border-eu-line bg-white p-3">
        <div className="grid gap-3 min-w-0">
          <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-0.5 flex-[2] basis-72 min-w-0 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Πότε το χρησιμοποιούμε <span className="font-normal text-eu-muted">(προαιρετικό)</span>
          <input value={help} onChange={(e) => setHelp(e.target.value)} maxLength={160} placeholder="π.χ. Για την αρχική, με το εικαστικό της καμπάνιας" className="w-full rounded-xl border-2 border-eu-line bg-white px-3 min-h-11 font-normal text-eu-ink text-[length:var(--fs-15)] outline-none focus-visible:border-eu-blue" />
        </label>
        <fieldset data-help="bd.shapes" className="m-0 p-0 border-0 grid gap-0.5 min-w-0 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">
          <legend className="p-0">Ταιριάζει σε</legend>
          <div className="flex flex-wrap items-center gap-x-4 min-h-11 font-normal text-eu-ink text-[length:var(--fs-14)]">
            {([["wide", "Οριζόντιες ζώνες"], ["square", "Τετράγωνες ζώνες"]] as const).map(([k, l]) => (
              <label key={k} className="inline-flex items-center gap-2 min-h-11 cursor-pointer">
                {/* τουλάχιστον ένα μένει τσεκαρισμένο: σχέδιο που δεν ταιριάζει πουθενά δεν θα φαινόταν ποτέ στο «Βάλε banner» */}
                <input type="checkbox" className="size-4 accent-eu-blue" checked={shapes.includes(k)} disabled={shapes.length === 1 && shapes[0] === k} onChange={(e) => setShapes(e.target.checked ? [...shapes, k] : shapes.filter((x) => x !== k))} />{l}
              </label>
            ))}
          </div>
        </fieldset>
          <CopyProps d={d} />
          <PasteProps d={d} onApply={(p) => setD(applyProps(d, p))} />
          {!isNew && <button type="button" data-help="bd.save-as" onClick={() => setAsNew(`${name} (αντίγραφο)`.slice(0, 60))} disabled={busy} className={btn}><CopyPlus className="size-4" aria-hidden />Ως νέο σχέδιο</button>}
          </div>
          <PropsPanel d={d} onChange={(p) => setD(applyProps(d, p))} onSticker={setSticker} />
        </div>
          </div>)}
        </aside>
      </div>

      {!isNew && !embedded && (
          <section data-help="bd.zones" aria-label="Πού χρησιμοποιείται" className="grid gap-2 rounded-2xl border border-eu-line bg-white p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Πού χρησιμοποιείται <span className="font-normal text-eu-muted text-[length:var(--fs-13)]">· {zones.length} {zones.length === 1 ? "banner" : "banners"}</span></h3>
              {place}
            </div>
            {zones.length ? (
              <ul className="m-0 p-0 list-none grid gap-1.5">
                {zones.map((z) => <li key={z.id}><Link href={`/admin/prosfores/theseis/${z.id}`} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-xl border border-eu-line px-3 min-h-11 hover:border-eu-blue"><MapPin className="size-4 text-eu-muted" aria-hidden /><b className="text-eu-ink text-[length:var(--fs-14)]">{z.title}</b><span className="text-eu-muted text-[length:var(--fs-13)]">{z.slot}{z.campaign ? ` · ${z.campaign}` : " · χωρίς καμπάνια"}</span><span className={`ml-auto rounded-full px-2 py-0.5 font-bold text-[length:var(--fs-11)] ${(ST[z.status] ?? ST.draft).cls}`}>{(ST[z.status] ?? ST.draft).label}</span></Link></li>)}
              </ul>
            ) : <p className="m-0 rounded-xl bg-eu-surface px-3 py-2.5 text-eu-ink-3 text-[length:var(--fs-14)]">Δεν φαίνεται ακόμη πουθενά στο site. Πάτα «Βάλ’ το σε ζώνη» και διάλεξε καμπάνια και ζώνη.</p>}
            {!isNew && <button type="button" data-help="bd.delete" onClick={() => setDel(true)} disabled={busy} className="justify-self-start inline-flex items-center gap-1.5 min-h-10 px-2 rounded-full font-bold text-eu-red text-[length:var(--fs-13)] hover:bg-eu-red/10 cursor-pointer focus-visible:outline-2 focus-visible:outline-eu-red"><Trash2 className="size-4" aria-hidden />Διαγραφή σχεδίου</button>}
          </section>
      )}

      <ImpactDialog zones={impact} title={`Αποθήκευση «${name}»`} confirm={impact?.some((z) => z.rows.some((r) => r.kind === "change")) ? "Αποθήκευση και ενημέρωση banners" : "Αποθήκευση σχεδίου"} onConfirm={confirm} onClose={() => setImpact(null)} busy={busy}
        extra={<button type="button" onClick={() => { setImpact(null); setAsNew(`${name} (νέο)`.slice(0, 60)); }} disabled={busy} className={btn}><CopyPlus className="size-4" aria-hidden />Αποθήκευση ως νέο σχέδιο</button>} />
      <Modal open={asNew !== null} onClose={() => setAsNew(null)} title="Αποθήκευση ως νέο σχέδιο" lead="Το σχέδιο που άνοιξες μένει όπως ήταν, και τα banners του δεν αλλάζουν."
        footer={<><button type="button" onClick={() => setAsNew(null)} disabled={busy} className={btn}>Άκυρο</button><button type="button" onClick={saveAsNew} disabled={busy || (asNew ?? "").trim().length < 2} className={btnPrimary}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}Αποθήκευση</button></>}>
        <label className="grid gap-1 font-bold text-eu-ink-2 text-[length:var(--fs-14)]">Όνομα νέου σχεδίου
          <input value={asNew ?? ""} onChange={(e) => setAsNew(e.target.value)} maxLength={60} autoFocus className="w-full rounded-xl border-2 border-eu-line bg-white px-3 min-h-11 font-normal text-[length:var(--fs-15)] outline-none focus-visible:border-eu-blue" />
        </label>
        {msg && !msg.ok && <p role="alert" className="m-0 font-bold text-eu-red text-[length:var(--fs-14)]">{msg.t}</p>}
      </Modal>
      <Modal open={del} onClose={() => setDel(false)} title={`Διαγραφή «${name}»;`} lead={zones.length ? `Τα ${zones.length} banners που το ακολουθούν ΔΕΝ αλλάζουν εμφάνιση· απλώς δεν θα ακολουθούν πια σχέδιο.` : "Δεν το ακολουθεί κανένα banner."}
        footer={<><button type="button" onClick={() => setDel(false)} disabled={busy} className={btn}>Άκυρο</button><button type="button" onClick={remove} disabled={busy} className="inline-flex items-center gap-1.5 rounded-full bg-eu-red px-4 min-h-10 font-bold text-white text-[length:var(--fs-13)] hover:opacity-90 cursor-pointer disabled:opacity-50">{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}Διαγραφή σχεδίου</button></>}>
        <p className="m-0 text-eu-ink-2 text-[length:var(--fs-14)]">Το σχέδιο φεύγει από τη λίστα και δεν ξαναγυρίζει. Αν το θέλεις ξανά, το φτιάχνεις από ένα banner που το είχε.</p>
      </Modal>
    </div>
  );
}
