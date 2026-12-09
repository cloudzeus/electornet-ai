"use client";

import { createPortal } from "react-dom";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { AlignCenter, AlignHorizontalJustifyCenter, AlignLeft, AlignRight, AlignVerticalJustifyCenter, ArrowDown, ArrowUp, Bold, CaseUpper, ChevronRight, Copy, Crop, FlipHorizontal2, Italic, ImagePlus, Link2, Loader2, Lock, LockOpen, MoveHorizontal, MoveVertical, Package, GalleryHorizontal, PaintBucket, Scissors, Check, Square, Images, GripVertical, Sticker, Trash2, Type, Undo2, Video, X } from "lucide-react";
import { MediaPickerDialog } from "@/components/admin/media/MediaPicker";
import { removeBackgroundAction } from "@/app/admin/(shell)/media/actions";
import { ProductSearch } from "@/app/admin/(shell)/cms/slides/HeroSlidesEditor";
import { heroProductFactsAction } from "@/app/admin/(shell)/cms/slides/actions";
import { priceLong } from "@/lib/format";
import { ProductCutoutDialog } from "@/components/admin/cms/ProductCutout";
import { StickerPicker } from "@/components/admin/stickers/StickerPicker";
import { StickerSvg } from "@/components/stickers/StickerSvg";
import { AREA_SHAPES, CANVAS_FONTS, canvasElFor, canvasFramed, canvasImageW, cropToRect, HERO_FIXED, MAX_SLIDER_PRODUCTS, patchCanvasEl, type HeroFixed, type CanvasDevice, type CanvasKind, type HeroCanvasElement, type ProductInfo } from "@/lib/cms/hero-slides-model";
import type { StickerParams } from "@/lib/stickers/model";
import { ELEMENT_ANIMS } from "@/lib/promo/banner-design";
import { sx } from "@/components/ui/sx";
import { SiteLinkInput } from "@/components/admin/SiteLinkInput";

/*
 * Εργαλειοθήκη + ιδιότητες για τον ελεύθερο καμβά του hero (ui-ux-pro-max). Ο ίδιος ο καμβάς (σύρσιμο, αλλαγή
 * μεγέθους/πλαισίου, περιστροφή) ζωγραφίζεται από το ίδιο το CinematicHero μέσα στην προεπισκόπηση δεξιά
 * (prop `editCanvas`) — όχι εδώ· έτσι η προεπισκόπηση ταιριάζει πάντα 1-προς-1 με ό,τι θα δει ο πελάτης, χωρίς
 * ξεχωριστή προσομοίωση να ξεσυγχρονίζεται. Η επιλογή στοιχείου (`selId`) είναι κοινή με εκείνη την προεπισκόπηση.
 */
const chip = "inline-flex items-center justify-center gap-1.5 rounded-full border border-eu-line bg-white font-bold text-[length:var(--fs-13)] px-3 min-h-11 md:min-h-9 hover:border-eu-navy disabled:opacity-45";
const iconBtn = "size-11 md:size-8 shrink-0 grid place-items-center rounded-full text-eu-ink-3 hover:bg-eu-surface hover:text-eu-navy disabled:opacity-30 disabled:hover:bg-transparent";
const lbl = "font-bold text-eu-ink-2 text-[length:var(--fs-12)]";
const newId = () => `c-${Math.random().toString(36).slice(2, 10)}`;

const KIND_LABEL: Record<CanvasKind, string> = { text: "Κείμενο", image: "Εικόνα", video: "Βίντεο", sticker: "Sticker", button: "Κουμπί", area: "Περιοχή φόντου", products: "Προϊόντα (slider)" };
const KIND_ICON: Record<CanvasKind, typeof Type> = { text: Type, image: ImagePlus, video: Video, sticker: Sticker, button: Link2, area: Square, products: GalleryHorizontal };
const kindOf = (el: HeroCanvasElement) => (el.productId ? "Προϊόν" : KIND_LABEL[el.kind]);
/** Τι ξεχωρίζει ένα στοιχείο στη λίστα: το κείμενό του ή το sticker του· οι εικόνες φαίνονται από τη μικρογραφία τους. */
const nameOf = (el: HeroCanvasElement) => (el.kind === "text" || el.kind === "button" ? el.content : el.kind === "sticker" ? el.stickerKey ?? "" : el.kind === "products" ? `${el.productIds?.length ?? 0} προϊόντα` : el.kind === "area" ? (el.content ? (el.repeat ? "εικόνα σε επανάληψη" : "με εικόνα") : "χρώμα") : el.cutout ? "χωρίς φόντο" : "");

function nextZ(els: HeroCanvasElement[]) { return (els.length ? Math.max(...els.map((e) => e.z)) : 0) + 1; }

function newElement(kind: CanvasKind, els: HeroCanvasElement[], media?: { url: string; id: string }): HeroCanvasElement {
  const base = { id: newId(), x: 50, y: 50, s: 1, rot: 0, z: nextZ(els) };
  if (kind === "text") return { ...base, kind, content: "Νέο κείμενο", font: "sans", size: 24, weight: 800, color: "#ffffff" };
  if (kind === "button") return { ...base, kind, content: "Νέο κουμπί", href: "/", font: "sans", size: 15 };
  if (kind === "video") return { ...base, kind, content: media?.url ?? "" };
  if (kind === "sticker") return { ...base, kind, content: "" };
  // περιοχή φόντου: πίσω από όλα τα άλλα, σε όλο τον καμβά
  if (kind === "area") return { ...base, z: Math.max(-50, Math.min(0, ...els.map((e) => e.z)) - 1), kind, content: "", bg: "#f1c400", w: 100, h: 100 };
  return { ...base, kind: "image", content: media?.url ?? "", assetId: media?.id };
}
type Facts = { brand: string; title: string; price: number | null };
const factText = (f: Facts, what: "brand" | "title" | "price") => (what === "price" ? (f.price ? priceLong(f.price) : "") : what === "brand" ? f.brand : f.title).slice(0, 120);
/** Πραγματικά χωρίς φόντο; Παλιά προϊόντα πήραν τη σήμανση ενώ η εικόνα τους είναι η φωτογραφία του καταλόγου (…/products/…). */
const isCut = (el: HeroCanvasElement) => !!el.cutout && !(el.productId && el.content.includes("/products/"));
function newProductElement(id: string, p: ProductInfo, els: HeroCanvasElement[]): HeroCanvasElement {
  const cut = !!p.cutout && p.cutout !== p.photo;
  return { id: newId(), x: 50, y: 50, s: 1, rot: 0, z: nextZ(els), kind: "image", content: (p.cutout ?? p.photo) ?? "", productId: id, ...(cut ? { cutout: true } : {}) };
}

/** Κόβει το διάφανο κενό γύρω από το σχέδιο (π.χ. αρχείο που ανέβηκε με «Πλαίσιο 1920»): βρίσκει πού υπάρχουν πραγματικά pixels και
 * επιστρέφει την περικοπή που τα αγκαλιάζει. null = η εικόνα δεν έχει κενό γύρω της ή δεν διαβάζεται. */
async function trimCrop(url: string): Promise<{ crop: NonNullable<HeroCanvasElement["crop"]>; /** αναλογίες όλου του αρχείου, και το σχέδιο μέσα του: κέντρο και πλάτος ως κλάσμα */ ar0: number; cx: number; cy: number; fw: number } | null> {
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = url;
    await img.decode();
    const W = img.naturalWidth, H = img.naturalHeight, k = Math.min(1, 400 / Math.max(W, H)), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    const a = ctx.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[(y * w + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0 || ((x1 - x0 + 1) / w > 0.97 && (y1 - y0 + 1) / h > 0.97)) return null;
    // ένα pixel αέρα γύρω γύρω, ώστε να μην κοπεί η άκρη του σχεδίου από τη σμίκρυνση
    x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(w - 1, x1 + 1); y1 = Math.min(h - 1, y1 + 1);
    const bw = (x1 - x0 + 1) / k, bh = (y1 - y0 + 1) / k;
    return { crop: cropToRect(W, H, x0 / k, y0 / k, bw, bh), ar0: W / H, cx: (x0 / k + bw / 2) / W, cy: (y0 / k + bh / 2) / H, fw: bw / W };
  } catch { return null; }
}

/** Το σχέδιο ενός sticker: ό,τι ήρθε με το ίδιο το στοιχείο (μόλις διαλέχθηκε), αλλιώς από την συλλογή που ήδη φορτώθηκε. */
const stickerParamsOf = (el: HeroCanvasElement, stickers: Record<string, StickerParams>) => el.stickerParams ?? (el.stickerKey ? stickers[el.stickerKey] : undefined);

const inp = "w-full rounded-lg border border-eu-line px-2 min-h-11 md:min-h-8 text-[length:var(--fs-13)]";
const seg = "flex gap-0.5 rounded-lg bg-eu-surface p-0.5";
const segBtn = (on: boolean) => `flex-1 rounded-md px-1.5 min-h-11 md:min-h-8 grid place-items-center font-bold cursor-pointer text-[length:var(--fs-12)] ${on ? "bg-white text-eu-navy shadow-sm" : "text-eu-ink-3 hover:text-eu-navy"}`;
const CROPS = [["Ολόκληρη", 0], ["1:1", 1], ["4:3", 4 / 3], ["16:9", 16 / 9], ["3:1", 3], ["3:4", 3 / 4], ["9:16", 9 / 16]] as const;
const SWATCHES = ["#ffffff", "#122a58", "#f1c400", "#de3220", "#1e7b3c", "#05060f"];

/** Μια ενότητα ιδιοτήτων που ανοιγοκλείνει: ο τίτλος μένει πάντα ορατός, ώστε όλες οι επιλογές να χωράνε σε μία στήλη. */
/** λιγότερο συχνές ρυθμίσεις μέσα σε μια ενότητα: κλειστές, για να μη γεμίζει ο πίνακας */
function More({ title = "Περισσότερα", open, children }: { title?: string; open?: boolean; children: ReactNode }) {
  return <details open={open} className="rounded-lg bg-eu-surface px-2"><summary className="cursor-pointer min-h-9 inline-flex items-center font-bold text-eu-ink-2 text-[length:var(--fs-13)]">{title}</summary><div className="grid gap-2 pb-2">{children}</div></details>;
}
function Sec({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group border-t border-eu-line">
      <summary className="flex items-center gap-1 cursor-pointer list-none min-h-11 md:min-h-9 font-bold text-eu-ink text-[length:var(--fs-13)] [&::-webkit-details-marker]:hidden"><ChevronRight className="size-4 text-eu-ink-3 transition-transform group-open:rotate-90" aria-hidden />{title}</summary>
      <div className="grid gap-2 pb-2.5">{children}</div>
    </details>
  );
}
/** Μια τιμή σε μία γραμμή: όνομα, ρυθμιστικό και το ίδιο νούμερο σε πεδίο για ακρίβεια. */
function Num({ label, value, min, max, step = 1, unit, onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) {
  const set = (v: number) => { if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v))); };
  return (
    <label className="grid grid-cols-[5.25rem_minmax(0,1fr)_4.25rem] items-center gap-2">
      <span className={lbl}>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} className="w-full accent-eu-navy" />
      <span className="flex items-center gap-0.5 text-eu-ink-3 text-[length:var(--fs-12)]"><input type="number" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} className="w-full min-w-0 rounded-md border border-eu-line px-1 min-h-11 md:min-h-8 text-right tabular-nums text-eu-ink text-[length:var(--fs-12)]" />{unit}</span>
    </label>
  );
}
function Colors({ label, value, fallback, none, onChange }: { label: string; value: string | undefined; fallback: string; /** δείχνει και επιλογή «χωρίς» με αυτόν τον τίτλο */ none?: string; onChange: (c: string | undefined) => void }) {
  return (
    <div className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-2"><span className={lbl}>{label}</span>
      <div className="flex items-center gap-1 flex-wrap">
        {none && <button type="button" onClick={() => onChange(undefined)} aria-pressed={!value} aria-label={none} title={none} className={`size-7 rounded-md border-2 grid place-items-center bg-white cursor-pointer ${!value ? "border-eu-navy" : "border-eu-line"}`}><X className="size-4 text-eu-ink-3" aria-hidden /></button>}
        {SWATCHES.map((c) => { const bg = sx({ background: c }); return <button key={c} type="button" onClick={() => onChange(c)} aria-label={`${label} ${c}`} aria-pressed={(value ?? "").toLowerCase() === c} className={`size-7 rounded-md border-2 cursor-pointer ${bg.className} ${(value ?? "").toLowerCase() === c ? "border-eu-blue ring-2 ring-eu-blue/40" : "border-eu-line"}`}>{bg.node}</button>; })}
        <input type="color" aria-label={`${label}: άλλο χρώμα`} title="Άλλο χρώμα" value={value ?? fallback} onChange={(e) => onChange(e.target.value)} className="size-7 rounded-md border border-eu-line p-0 cursor-pointer" />
      </div>
    </div>
  );
}

function Panel({ quick, backHidden, infos, onAddSliderProduct, banner, onPickAreaImage, el, device, onCommit, onDelete, onDuplicate, onTrim, onFit, onCutout, cutting, onPickSticker, onMoveLayer, stickers }: { /** έτοιμη επιλογή συνδέσμου (η σελίδα του προϊόντος του slide) */ quick?: { label: string; href: string } | null; /** σχέδιο με κάρτες: ό,τι είναι «πίσω» κρύβεται από την κάρτα */ backHidden?: boolean; infos?: Record<string, ProductInfo>; onAddSliderProduct: () => void; /** banner: δείχνει την επιλογή «Πίσω / Μπροστά από το περιεχόμενο» (το στοιχείο ζωγραφίζεται με z-index 15 + z· κάτω από −15 περνά πίσω από τίτλο και προϊόντα, πάνω από το φόντο) */ banner?: boolean; /** περιοχή φόντου: άνοιγμα της βιβλιοθήκης για την εικόνα της */ onPickAreaImage: () => void; el: HeroCanvasElement; device: CanvasDevice; onCommit: (next: HeroCanvasElement) => void; onDelete: () => void; onDuplicate: () => void; /** κόψιμο του διάφανου κενού γύρω από το σχέδιο */ onTrim: () => void; /** μεγάλωσε το στοιχείο ώστε να πιάσει όλο το πλάτος ή όλο το ύψος του slide */ onFit: (axis: "w" | "h") => void; onCutout: () => void; cutting: boolean; onPickSticker: () => void; onMoveLayer: (dir: 1 | -1) => void; stickers: Record<string, StickerParams> }) {
  const isText = el.kind === "text";
  const isButton = el.kind === "button";
  const isImage = el.kind === "image";
  const eff = canvasElFor(el, device);
  const patch = (p: Partial<Pick<HeroCanvasElement, "x" | "y" | "s" | "rot" | "w" | "size">>) => onCommit(patchCanvasEl(el, device, p));
  const crop = el.crop;
  const tool = (label: string, Icon: typeof Type, onClick: () => void, on = false, danger = false) => <button type="button" onClick={onClick} aria-label={label} aria-pressed={on || undefined} title={label} className={`${iconBtn} cursor-pointer ${on ? "!bg-eu-chip !text-eu-navy" : ""} ${danger ? "hover:!bg-eu-red/10 hover:!text-eu-red" : ""}`}><Icon className="size-4" aria-hidden /></button>;
  return (
    <div data-help="slides.canvas-props" className="grid rounded-xl border border-eu-line bg-white px-3 pt-1.5 min-w-0">
      {banner && (
        <div data-help="bd.behind" role="radiogroup" aria-label="Πού κάθεται το στοιχείο" className="justify-self-start inline-flex rounded-full border border-eu-line bg-eu-surface p-1 mb-1.5">
          {([[true, "Πίσω από τίτλο και προϊόντα"], [false, "Μπροστά από όλα"]] as const).map(([back, l]) => <button key={l} type="button" role="radio" aria-checked={el.z <= -16 === back} onClick={() => { if (el.z <= -16 !== back) onCommit({ ...el, z: back ? (el.kind === "area" ? -21 : -20) : 1 }); }} className={`rounded-full px-3 min-h-11 md:min-h-8 font-bold text-[length:var(--fs-13)] cursor-pointer ${el.z <= -16 === back ? "bg-eu-navy text-white" : "text-eu-ink-2 hover:bg-white"}`}>{l}</button>)}
        </div>
      )}
      {banner && backHidden && el.z <= -16 && (
        <p role="status" data-help="bd.behind-hidden" className="m-0 mt-1.5 flex flex-wrap items-center gap-2 rounded-lg bg-eu-yellow/25 px-2.5 py-2 text-eu-ink text-[length:var(--fs-13)]">
          <span className="flex-1 basis-40">Δεν φαίνεται: είναι πίσω από την κάρτα, και το φόντο της κάρτας το σκεπάζει.</span>
          <button type="button" onClick={() => onCommit({ ...el, z: 1 })} className="rounded-full bg-eu-navy text-white px-3 min-h-9 font-extrabold hover:bg-eu-blue cursor-pointer">Φέρ' το μπροστά</button>
        </p>
      )}
      <div className="flex items-center gap-0.5 pb-1.5">
        <span className="mr-auto font-bold text-eu-ink text-[length:var(--fs-14)]">{kindOf(el)}{device !== "desktop" && <span className="font-normal text-eu-ink-3 text-[length:var(--fs-12)]"> · θέση {device === "mobile" ? "κινητού" : "tablet"}</span>}</span>
        <span data-help="slides.canvas-lock" className="contents">{tool(el.locked ? "Κλειδωμένο: πάτα για ξεκλείδωμα" : "Κλείδωμα: να μη μετακινηθεί κατά λάθος", el.locked ? Lock : LockOpen, () => onCommit({ ...el, locked: el.locked ? undefined : true }), !!el.locked)}</span>
        {isImage && <button type="button" data-help="slides.canvas-cutout" disabled={cutting || isCut(el)} onClick={onCutout} title={isCut(el) ? "Το φόντο έχει ήδη αφαιρεθεί" : "Σβήνει το φόντο της φωτογραφίας, ώστε να μείνει μόνο το προϊόν"} className={`inline-flex items-center gap-1.5 rounded-full border px-3 min-h-11 md:min-h-8 mr-1 font-bold text-[length:var(--fs-13)] ${isCut(el) ? "border-eu-line text-eu-green" : "border-eu-green text-eu-green cursor-pointer hover:bg-eu-green/10"} disabled:cursor-default`}>{cutting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : isCut(el) ? <Check className="size-4" aria-hidden /> : <Scissors className="size-4" aria-hidden />}{isCut(el) ? "Χωρίς φόντο" : "Αφαίρεση φόντου"}</button>}
        {isImage && tool("Καθρέφτισμα αριστερά-δεξιά", FlipHorizontal2, () => onCommit({ ...el, flip: el.flip ? undefined : true }), !!el.flip)}
        {tool("Πιο μπροστά", ArrowUp, () => onMoveLayer(1))}
        {tool("Πιο πίσω", ArrowDown, () => onMoveLayer(-1))}
        {tool("Αντίγραφο", Copy, onDuplicate)}
        {tool("Διαγραφή (πλήκτρο Delete)", Trash2, onDelete, false, true)}
      </div>

      {(isText || isButton) && (
        <Sec title={isButton ? "Κουμπί" : "Κείμενο"} open>
          {isText
            ? <textarea aria-label="Κείμενο" rows={2} maxLength={120} value={el.content} onChange={(e) => onCommit({ ...el, content: e.target.value })} className="w-full rounded-lg border border-eu-line px-2 py-1.5 text-[length:var(--fs-14)]" />
            : <>
              <label className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-2"><span className={lbl}>Γράφει</span><input type="text" maxLength={40} value={el.content} onChange={(e) => onCommit({ ...el, content: e.target.value })} className={inp} /></label>
              <SiteLinkInput label="Πού οδηγεί" inputClass={inp} value={el.href ?? ""} onChange={(v) => onCommit({ ...el, href: v })} quick={quick} />
              {(!el.content.trim() || !/^(\/(?!\/)|https:\/\/)/.test(el.href ?? "")) && <p role="alert" className="m-0 rounded-lg bg-eu-amber/15 px-2 py-1.5 font-semibold text-eu-ink text-[length:var(--fs-12)]">Το κουμπί θέλει κείμενο και σύνδεσμο που ξεκινά με / ή https://. Αλλιώς δεν αποθηκεύεται.</p>}
            </>}
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <select aria-label="Γραμματοσειρά" value={el.font ?? "sans"} onChange={(e) => onCommit({ ...el, font: e.target.value as HeroCanvasElement["font"] })} className={inp}>{CANVAS_FONTS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}</select>
            <div className={seg}>
              <button type="button" onClick={() => onCommit({ ...el, weight: (el.weight ?? 800) === 800 ? 400 : 800 })} aria-pressed={(el.weight ?? 800) === 800} title="Έντονα" aria-label="Έντονα" className={`${segBtn((el.weight ?? 800) === 800)} w-9`}><Bold className="size-4" aria-hidden /></button>
              {isText && <button type="button" onClick={() => onCommit({ ...el, italic: el.italic ? undefined : true })} aria-pressed={!!el.italic} title="Πλάγια" aria-label="Πλάγια" className={`${segBtn(!!el.italic)} w-9`}><Italic className="size-4" aria-hidden /></button>}
              {isText && <button type="button" onClick={() => onCommit({ ...el, upper: el.upper ? undefined : true })} aria-pressed={!!el.upper} title="Όλα κεφαλαία" aria-label="Όλα κεφαλαία" className={`${segBtn(!!el.upper)} w-9`}><CaseUpper className="size-4" aria-hidden /></button>}
            </div>
          </div>
          <span data-help="slides.device-size" className="contents"><Num label={device === "desktop" ? "Μέγεθος" : device === "mobile" ? "Μέγεθος (κινητό)" : "Μέγεθος (tablet)"} unit="px" min={10} max={96} value={eff.size ?? (isButton ? 15 : 24)} onChange={(v) => patch({ size: v })} /></span>
          <Colors label={isButton ? "Γράμματα" : "Χρώμα"} value={el.color} fallback={isButton ? "#122a58" : "#ffffff"} onChange={(c) => onCommit({ ...el, color: c })} />
          <Colors label={isButton ? "Κουμπί" : "Φόντο"} value={el.bg} fallback={isButton ? "#f1c400" : "#122a58"} none={isButton ? "Κίτρινο, όπως τα κουμπιά του site" : "Χωρίς φόντο"} onChange={(c) => onCommit({ ...el, bg: c })} />
          <span data-help="slides.canvas-text-frame" className="contents"><Colors label="Πλαίσιο" value={el.borderColor} fallback="#f1c400" none="Χωρίς πλαίσιο" onChange={(c) => onCommit(c ? { ...el, borderColor: c, borderW: el.borderW ?? 2 } : { ...el, borderColor: undefined, borderW: undefined })} /></span>
          {isText && <>
            <div className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-2"><span className={lbl}>Στοίχιση</span>
              <div className={seg}>{([["left", AlignLeft, "Αριστερά"], ["center", AlignCenter, "Κέντρο"], ["right", AlignRight, "Δεξιά"]] as const).map(([a, Icon, t]) => <button key={a} type="button" onClick={() => onCommit({ ...el, align: a })} aria-pressed={(el.align ?? "left") === a} aria-label={t} title={t} className={segBtn((el.align ?? "left") === a)}><Icon className="size-4" aria-hidden /></button>)}</div>
            </div>
            <More title="Περισσότερα: πλάτος, διάστιχο, αραίωση, εμφάνιση">
            <Num label="Πλάτος" unit="%" min={10} max={100} value={eff.w ?? 40} onChange={(v) => patch({ w: v })} />
            <Num label="Διάστιχο" min={0.8} max={2} step={0.05} value={el.lh ?? 1.15} onChange={(v) => onCommit({ ...el, lh: v })} />
            <Num label="Αραίωση" min={-0.05} max={0.4} step={0.01} value={el.ls ?? 0} onChange={(v) => onCommit({ ...el, ls: v || undefined })} />
            <label className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-2"><span className={lbl}>Εμφάνιση</span>
              <select value={el.reveal ?? ""} onChange={(e) => onCommit({ ...el, reveal: e.target.value === "typewriter" ? "typewriter" : undefined })} className={inp}><option value="">Αμέσως</option><option value="typewriter">Γράφεται γράμμα γράμμα</option></select>
            </label>
            </More>
          </>}
        </Sec>
      )}

      {el.kind === "sticker" && (
        <Sec title="Sticker" open>
          <div className="flex items-center gap-3">
            <span className="grid place-items-center min-h-14 min-w-14">{(() => { const p = stickerParamsOf(el, stickers); return p ? <StickerSvg p={{ ...p, rotate: 0, animation: "none" }} id={`pn-${el.id}`} /> : <span className="text-eu-muted text-[length:var(--fs-13)]">Κανένα ακόμη</span>; })()}</span>
            <button type="button" onClick={onPickSticker} className={`${chip} cursor-pointer`}><Sticker className="size-4" aria-hidden /> {el.stickerKey ? "Άλλο sticker" : "Διάλεξε sticker"}</button>
          </div>
        </Sec>
      )}

      {el.kind === "area" && (
        <Sec title="Περιοχή φόντου" open>
          <div data-help="slides.canvas-area" className="grid gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={onPickAreaImage} className={`${chip} cursor-pointer !border-eu-navy text-eu-navy`}><Images className="size-4" aria-hidden />{el.content ? "Άλλη εικόνα" : "Διάλεξε εικόνα"}</button>
              {el.content && <button type="button" onClick={() => onCommit({ ...el, content: "", crop: undefined, repeat: undefined, tile: undefined, bg: el.bg ?? "#f1c400" })} className={`${chip} cursor-pointer`}><X className="size-4" aria-hidden />Χωρίς εικόνα</button>}
              <button type="button" onClick={() => onCommit({ ...el, x: 50, y: 50, s: 1, rot: 0, w: 100, h: 100, mobile: undefined })} className={`${chip} cursor-pointer`}><Square className="size-4" aria-hidden />Όλη η περιοχή</button>
            </div>
            {el.content && <div className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-2"><span className={lbl}>Η εικόνα</span>
              <div role="radiogroup" aria-label="Πώς απλώνεται η εικόνα" className="flex flex-wrap gap-1">
                {([[undefined, "Μία φορά, γεμίζει"], ["x", "Επανάληψη οριζόντια"], ["y", "Επανάληψη κάθετα"], ["xy", "Παντού (μοτίβο)"]] as const).map(([k, label]) => <button key={label} type="button" role="radio" aria-checked={el.repeat === k} onClick={() => { onCommit({ ...el, repeat: k, tile: k ? el.tile ?? 25 : undefined }); if (k && !el.crop) onTrim(); }} className={`${chip} cursor-pointer ${el.repeat === k ? "!border-eu-navy bg-eu-chip text-eu-navy" : ""}`}>{label}</button>)}
              </div>
            </div>}
            {el.content && el.repeat && <Num label="Μέγεθος" unit="%" min={2} max={100} value={el.tile ?? 25} onChange={(v) => onCommit({ ...el, tile: v })} />}
            {el.content && el.repeat !== "xy" && (() => {
              // «μία φορά»: το κουτί είναι το πλαίσιο, άρα η περικοπή ξεκινά χωρίς αναλογία· σε επανάληψη η αναλογία του πλακιδίου έρχεται από το «Κόψε το κενό»
              const c = el.crop ?? (el.repeat ? null : { ar: 1, x: 50, y: 50, zoom: 1 });
              return (
                <div data-help="slides.canvas-area-crop" className="grid gap-2 rounded-lg bg-eu-surface p-2">
                  <div className="flex flex-wrap items-center gap-1.5"><span className={lbl}>Περικοπή</span>
                    <button type="button" onClick={onTrim} disabled={cutting} className={`${chip} cursor-pointer`}><Crop className="size-4" aria-hidden />Κόψε το κενό γύρω γύρω</button>
                    {el.crop && <button type="button" onClick={() => onCommit({ ...el, crop: undefined })} className={`${chip} cursor-pointer`}><X className="size-4" aria-hidden />Χωρίς περικοπή</button>}
                  </div>
                  {c && <>
                    <Num label="Ζουμ" unit="%" min={100} max={400} step={5} value={Math.round(c.zoom * 100)} onChange={(v) => onCommit({ ...el, crop: { ...c, zoom: v / 100 } })} />
                    <Num label="Οριζόντια" unit="%" min={0} max={100} value={c.x} onChange={(v) => onCommit({ ...el, crop: { ...c, x: v } })} />
                    <Num label="Κάθετα" unit="%" min={0} max={100} value={c.y} onChange={(v) => onCommit({ ...el, crop: { ...c, y: v } })} />
                  </>}
                </div>
              );
            })()}
            <div className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-2"><span className={lbl}>Σχήμα</span>
              <div role="radiogroup" aria-label="Σχήμα περιοχής" className="flex flex-wrap gap-1">
                {AREA_SHAPES.map(([k, label]) => <button key={k} type="button" role="radio" aria-checked={(el.shape ?? "rect") === k} onClick={() => onCommit({ ...el, shape: k === "rect" ? undefined : k })} className={`${chip} cursor-pointer ${(el.shape ?? "rect") === k ? "!border-eu-navy bg-eu-chip text-eu-navy" : ""}`}>{label}</button>)}
              </div>
            </div>
            <Colors label="Χρώμα" value={el.bg} fallback="#f1c400" none={el.content ? "Χωρίς χρώμα πίσω από την εικόνα" : undefined} onChange={(c) => onCommit({ ...el, bg: c })} />
            <More title="Ακριβές πλάτος και ύψος (ή τράβα τις λαβές στον καμβά)">
            <Num label="Πλάτος" unit="%" min={2} max={300} value={el.w ?? 100} onChange={(v) => onCommit({ ...el, w: v })} />
            <Num label="Ύψος" unit="%" min={2} max={300} value={el.h ?? 100} onChange={(v) => onCommit({ ...el, h: v })} />
            </More>
          </div>
        </Sec>
      )}

      {isImage && (
        <Sec title="Εικόνα και περικοπή" open>
          <div data-help="slides.canvas-crop" className="grid gap-2">
            <div data-help="slides.canvas-fit" className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => onFit("w")} className={`${chip} cursor-pointer`}><MoveHorizontal className="size-4" aria-hidden />Όλο το πλάτος</button>
              <button type="button" onClick={() => onFit("h")} className={`${chip} cursor-pointer`}><MoveVertical className="size-4" aria-hidden />Όλο το ύψος</button>
              <button type="button" onClick={onTrim} disabled={cutting} className={`${chip} cursor-pointer !border-eu-navy text-eu-navy`}><Crop className="size-4" aria-hidden />Κόψε το κενό γύρω γύρω</button>
            </div>
            <More title="Περικοπή σε αναλογία" open={!!crop}>
            <div className="grid grid-cols-4 gap-0.5 rounded-lg bg-eu-surface p-0.5" role="radiogroup" aria-label="Αναλογίες πλαισίου">
              {CROPS.map(([t, ar]) => { const on = ar ? !!crop && Math.abs(crop.ar - ar) < 0.01 : !crop; return <button key={t} type="button" role="radio" aria-checked={on} onClick={() => onCommit({ ...el, crop: ar ? { ar, x: crop?.x ?? 50, y: crop?.y ?? 50, zoom: crop?.zoom ?? 1 } : undefined })} className={segBtn(on)}>{t}</button>; })}
            </div>
            {crop ? <>
              <Num label="Ζουμ" unit="%" min={100} max={400} step={5} value={Math.round(crop.zoom * 100)} onChange={(v) => onCommit({ ...el, crop: { ...crop, zoom: v / 100 } })} />
              <Num label="Οριζόντια" unit="%" min={0} max={100} value={crop.x} onChange={(v) => onCommit({ ...el, crop: { ...crop, x: v } })} />
              <Num label="Κάθετα" unit="%" min={0} max={100} value={crop.y} onChange={(v) => onCommit({ ...el, crop: { ...crop, y: v } })} />
              <p className="m-0 text-eu-ink-3 text-[length:var(--fs-12)]">Το πλαίσιο κόβει τη φωτογραφία. «Οριζόντια» και «Κάθετα» διαλέγουν ποιο κομμάτι της μένει μέσα.</p>
            </> : <p className="m-0 text-eu-ink-3 text-[length:var(--fs-12)]">Η φωτογραφία φαίνεται ολόκληρη, στις αναλογίες της. Διάλεξε αναλογία για να την κόψεις.</p>}
            </More>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!el.cutout && <label className="inline-flex items-center gap-1.5 min-h-11 md:min-h-9 cursor-pointer font-bold text-eu-ink-2 text-[length:var(--fs-13)]"><input type="checkbox" className="size-4 accent-eu-navy" checked={canvasFramed(el)} onChange={(e) => onCommit({ ...el, frame: e.target.checked })} />Λευκή κάρτα από πίσω</label>}
          </div>
        </Sec>
      )}

      {el.kind === "products" && (
        <Sec title="Προϊόντα του slider">
          <div data-help="slides.canvas-slider" className="grid gap-1.5">
            <ul className="m-0 p-0 list-none grid gap-1">
              {(el.productIds ?? []).map((id, k) => (
                <li key={id} className="flex items-center gap-1 text-[length:var(--fs-13)]">
                  <span className="shrink-0 w-4 text-eu-ink-3 tabular-nums">{k + 1}.</span>
                  <span className="min-w-0 flex-1 truncate text-eu-ink">{infos?.[id]?.title ?? "Δεν υπάρχει πια στον κατάλογο"}</span>
                  <button type="button" disabled={k === 0} onClick={() => { const a = [...(el.productIds ?? [])]; [a[k - 1], a[k]] = [a[k], a[k - 1]]; onCommit({ ...el, productIds: a }); }} aria-label={`Πιο νωρίς: ${infos?.[id]?.title ?? id}`} title="Πιο νωρίς" className={`${iconBtn} cursor-pointer`}><ArrowUp className="size-4" aria-hidden /></button>
                  <button type="button" disabled={(el.productIds?.length ?? 0) < 2} onClick={() => onCommit({ ...el, productIds: (el.productIds ?? []).filter((x) => x !== id) })} aria-label={`Αφαίρεση: ${infos?.[id]?.title ?? id}`} title={(el.productIds?.length ?? 0) < 2 ? "Το slider θέλει τουλάχιστον ένα προϊόν" : "Αφαίρεση"} className={`${iconBtn} hover:!bg-eu-red/10 hover:!text-eu-red cursor-pointer`}><Trash2 className="size-4" aria-hidden /></button>
                </li>
              ))}
            </ul>
            <button type="button" disabled={(el.productIds?.length ?? 0) >= MAX_SLIDER_PRODUCTS} onClick={onAddSliderProduct} className={`${chip} justify-self-start cursor-pointer disabled:opacity-40`}><Package className="size-4" aria-hidden /> Πρόσθεσε προϊόν <span className="font-normal text-eu-ink-3">· {el.productIds?.length ?? 0} από {MAX_SLIDER_PRODUCTS}</span></button>
            <div className="grid gap-1"><span className={lbl}>Κάρτα</span><div role="radiogroup" aria-label="Μορφή κάρτας" className={seg}>{([["", "Διάφανη · σκούρο φόντο"], ["white", "Λευκή · ανοιχτό φόντο"]] as const).map(([v, t]) => <button key={v} type="button" role="radio" aria-checked={(el.card ?? "") === v} onClick={() => onCommit({ ...el, card: v || undefined })} className={segBtn((el.card ?? "") === v)}>{t}</button>)}</div></div>
            <Num label="Αλλάζει κάθε" unit="″" min={2} max={15} value={el.interval ?? 4} onChange={(v) => onCommit({ ...el, interval: v })} />
            <p className="m-0 text-eu-ink-3 text-[length:var(--fs-12)]">Δείχνει ένα προϊόν τη φορά, με φωτογραφία, όνομα και τη σημερινή τιμή του καταλόγου. Το κλικ πάει στη σελίδα του προϊόντος.</p>
          </div>
        </Sec>
      )}

      <Sec title="Θέση και μέγεθος με αριθμούς">
        <Num label="Μέγεθος" unit="%" min={5} max={1200} value={Math.round(eff.s * 100)} onChange={(v) => patch({ s: v / 100 })} />
        <Num label="Περιστροφή" unit="°" min={-180} max={180} value={eff.rot} onChange={(v) => patch({ rot: v })} />
        <Num label="Οριζόντια" unit="%" min={-150} max={250} value={Math.round(eff.x)} onChange={(v) => patch({ x: v })} />
        <Num label="Κάθετα" unit="%" min={-150} max={250} value={Math.round(eff.y)} onChange={(v) => patch({ y: v })} />
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => patch({ x: 50 })} className={`${chip} cursor-pointer`}><AlignHorizontalJustifyCenter className="size-4" aria-hidden />Στη μέση οριζόντια</button>
          <button type="button" onClick={() => patch({ y: 50 })} className={`${chip} cursor-pointer`}><AlignVerticalJustifyCenter className="size-4" aria-hidden />Στη μέση κάθετα</button>
        </div>
        {device !== "desktop" && el[device] && Object.keys(el[device]!).length > 0 && <button type="button" onClick={() => onCommit({ ...el, [device]: undefined })} className={`${chip} justify-self-start !text-eu-ink-3 cursor-pointer`}>Ίδια θέση με τον υπολογιστή</button>}
      </Sec>

      <Sec title="Εμφάνιση και κίνηση">
        <div data-help="slides.canvas-look" className="grid gap-2">
          <Num label="Διαφάνεια" unit="%" min={5} max={100} step={5} value={Math.round((el.opacity ?? 1) * 100)} onChange={(v) => onCommit({ ...el, opacity: v >= 100 ? undefined : v / 100 })} />
          <div className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-2"><span className={lbl}>Σκιά</span>
            <div role="radiogroup" aria-label="Σκιά" className={seg}>{([[0, "Όχι"], [1, "Απαλή"], [2, "Μέτρια"], [3, "Έντονη"]] as const).map(([v, t]) => <button key={v} type="button" role="radio" aria-checked={(el.shadow ?? 0) === v} onClick={() => onCommit({ ...el, shadow: v || undefined })} className={segBtn((el.shadow ?? 0) === v)}>{t}</button>)}</div>
          </div>
          <Num label="Γωνίες" unit="px" min={0} max={120} value={el.radius ?? 0} onChange={(v) => onCommit({ ...el, radius: v })} />
          <Num label="Περίγραμμα" unit="px" min={0} max={20} value={el.borderColor ? el.borderW ?? 2 : 0} onChange={(w) => onCommit(w ? { ...el, borderColor: el.borderColor ?? "#ffffff", borderW: w } : { ...el, borderColor: undefined, borderW: undefined })} />
          {el.borderColor && <Colors label="Χρώμα του" value={el.borderColor} fallback="#ffffff" onChange={(c) => onCommit({ ...el, borderColor: c ?? "#ffffff", borderW: el.borderW ?? 2 })} />}
          <label className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-2"><span className={lbl}>Κίνηση</span>
            <select value={el.anim ?? ""} onChange={(e) => onCommit({ ...el, anim: e.target.value || undefined })} className={inp}><option value="">Ακίνητο</option>{Object.entries(ELEMENT_ANIMS).map(([k, a]) => <option key={k} value={k}>{a.label}</option>)}</select>
          </label>
        </div>
      </Sec>
    </div>
  );
}

export function HeroCanvasEditor({ quick, backHidden, slider, campaign, part, noSticker, hide, onHide, elements, onChange, canUpload, stickers, selId, onSelectId, device, bgColor, onBgColor }: { /** έτοιμη επιλογή συνδέσμου για τα κουμπιά του καμβά (η σελίδα του προϊόντος του slide) */ quick?: { label: string; href: string } | null; /** banner με κάρτες: τα στοιχεία «πίσω» κρύβονται από την κάρτα — ο πίνακας το λέει */ backHidden?: boolean; /** hero slides: στην επιλογή προϊόντος προτείνεται η λίστα της καμπάνιας του slide */ campaign?: { id: string | null }; /** hero slides: ενεργοποιεί το στοιχείο «Προϊόντα (slider)»· τα στοιχεία των προϊόντων ζουν στον γονιό, που λύνει και την προεπισκόπηση */ slider?: { infos: Record<string, ProductInfo>; onInfo: (id: string, p: ProductInfo) => void }; /** τρεις στήλες: «layers» = μόνο οι λίστες στοιχείων (αριστερά), «tools» = προσθήκη και ρυθμίσεις (δεξιά)· κενό = όλα μαζί */ part?: "layers" | "tools"; /** banner: έχει δικό του sticker στα props, άρα όχι sticker στον καμβά */ noSticker?: boolean; /** σταθερά μέρη του slide (τίτλος, κείμενο, κουμπιά…) που έχουν κρυφτεί, και η αλλαγή τους· σε πλακίδιο (χωρίς σταθερά μέρη) λείπουν */ hide?: HeroFixed[]; onHide?: (next: HeroFixed[]) => void; /** χρώμα φόντου όλου του slide· null = το σκούρο μπλε του hero */ bgColor?: string | null; onBgColor?: (c: string | null) => void; elements: HeroCanvasElement[]; onChange: (next: HeroCanvasElement[]) => void; canUpload: boolean; /** η συλλογή stickers (/admin/stickers), φορτωμένη μία φορά στον γονιό */ stickers: Record<string, StickerParams>; /** κοινή επιλογή με την προεπισκόπηση δεξιά (το ίδιο CinematicHero είναι πλέον ο καμβάς) */ selId: string | null; onSelectId: (id: string | null) => void; /** ποια συσκευή δείχνει τώρα η προεπισκόπηση — θέση/περιστροφή/κλίμακα/πλάτος μπορούν να διαφέρουν στο κινητό */ device: CanvasDevice }) {
  const [picker, setPicker] = useState<"image" | "video" | null>(null);
  /** id της περιοχής φόντου που περιμένει εικόνα από τη βιβλιοθήκη */
  const [areaFor, setAreaFor] = useState<string | null>(null);
  /** σύρσιμο στη λίστα στοιχείων: ποιο σέρνεται και πάνω από ποιο βρίσκεται */
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  // η λίστα δείχνει πρώτο το πιο μπροστά· το στοιχείο που σύρθηκε παίρνει τη θέση εκείνου όπου αφέθηκε και οι στρώσεις
  // (z) ξαναμοιράζονται με τη νέα σειρά, μέσα στο ίδιο εύρος τιμών
  const dropOn = (target: string) => {
    const order = [...elements].sort((a, b) => b.z - a.z).map((e) => e.id), from = dragId ? order.indexOf(dragId) : -1, to = order.indexOf(target);
    setDragId(null); setOverId(null);
    if (from < 0 || to < 0 || from === to) return;
    order.splice(to, 0, order.splice(from, 1)[0]);
    const zs = elements.map((e) => e.z).sort((a, b) => b - a), top = zs[0];
    const uniq = new Set(zs).size === zs.length;
    onChange(elements.map((e) => { const i = order.indexOf(e.id); return { ...e, z: uniq ? zs[i] : top - i }; }));
  };
  const [pickingProduct, setPickingProduct] = useState(false);
  /** ο κατάλογος άνοιξε για slider: «new» = νέο slider, αλλιώς το id του slider που παίρνει ακόμη ένα προϊόν */
  const [sliderFor, setSliderFor] = useState<string | null>(null);
  /** ο κατάλογος άνοιξε για «Άλλαξε προϊόν»: id του στοιχείου-προϊόντος που αλλάζει */
  const [replaceFor, setReplaceFor] = useState<string | null>(null);
  const [pickingSticker, setPickingSticker] = useState<"new" | string | null>(null);
  const [productMeta, setProductMeta] = useState<Record<string, ProductInfo>>({});
  const [cuttingProduct, setCuttingProduct] = useState(false);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  // το κόψιμο του κενού τελειώνει αργότερα: γράφει πάνω στα στοιχεία όπως είναι ΤΟΤΕ, όχι όπως ήταν όταν ξεκίνησε
  const onChangeRef = useRef((f: (els: HeroCanvasElement[]) => HeroCanvasElement[]) => onChange(f(elements)));
  useEffect(() => { onChangeRef.current = (f) => onChange(f(elements)); });
  const sel = elements.find((e) => e.id === selId) ?? null;
  const meta = sel?.productId ? productMeta[sel.productId] : undefined;
  const commit = (next: HeroCanvasElement) => onChange(elements.map((e) => (e.id === next.id ? next : e)));
  /** κείμενο με στοιχείο του επιλεγμένου προϊόντος (μάρκα / όνομα / τιμή), κάτω από τη φωτογραφία του */
  const addFact = async (what: "brand" | "title" | "price") => {
    if (!sel?.productId) return;
    const f = await heroProductFactsAction(sel.productId).catch(() => null);
    const content = f ? factText(f, what) : "";
    if (!content) { setMsg(what === "price" ? "Το προϊόν δεν έχει τιμή στον κατάλογο." : "Δεν βρέθηκε το στοιχείο του προϊόντος."); return; }
    const row = { brand: 0, title: 1, price: 2 }[what];
    const e: HeroCanvasElement = { id: newId(), x: sel.x, y: Math.min(95, sel.y + 22 + row * 7), s: 1, rot: 0, z: nextZ(elements), kind: "text", content: content.slice(0, 120), font: "sans", size: what === "price" ? 34 : what === "brand" ? 16 : 20, weight: what === "title" ? 400 : 800, color: what === "price" ? "#f1c400" : "#ffffff", ...(what === "title" ? { w: 40 } : {}), factOf: sel.productId, fact: what };
    onChange([...elements, e]); // το προϊόν μένει επιλεγμένο: μάρκα, όνομα, τιμή με τρία κλικ στη σειρά
  };
  const add = (kind: CanvasKind) => {
    if (kind === "image" || kind === "video") { setPicker(kind); return; }
    if (kind === "sticker") { setPickingSticker("new"); return; }
    const e = newElement(kind, elements);
    if (noSticker && kind === "area") e.z = -21;
    onChange([...elements, e]);
    onSelectId(e.id);
  };
  const pickSticker = (key: string | null, opt?: { params: StickerParams }) => {
    if (!key || !opt) { setPickingSticker(null); return; }
    if (pickingSticker === "new") {
      const e: HeroCanvasElement = { ...newElement("sticker", elements), stickerKey: key, stickerParams: opt.params, content: key };
      onChange([...elements, e]);
      onSelectId(e.id);
    } else if (pickingSticker) {
      const cur = elements.find((e) => e.id === pickingSticker);
      if (cur) commit({ ...cur, stickerKey: key, stickerParams: opt.params, content: key });
    }
    setPickingSticker(null);
  };
  /** Άλλο προϊόν στην ίδια θέση: αλλάζει η φωτογραφία και ξαναγράφονται μάρκα / όνομα / τιμή — μόνο τα κείμενα που
   *  μπήκαν από τα κουμπιά «Μάρκα / Όνομα / Τιμή» (factOf). Θέση, μέγεθος και χρώματα μένουν. */
  const swapProduct = async (old: HeroCanvasElement, id: string, p: ProductInfo) => {
    const [now, was] = await Promise.all([heroProductFactsAction(id).catch(() => null), old.productId ? heroProductFactsAction(old.productId).catch(() => null) : null]);
    // κείμενα που μπήκαν πριν υπάρξει η σύνδεση με το προϊόν: τα αναγνωρίζει από το ίδιο το κείμενο (μάρκα/όνομα/τιμή του παλιού)
    const guess = (c: string) => was ? (["brand", "title", "price"] as const).find((k) => { const t = factText(was, k); return !!t && t.trim() === c.trim(); }) : undefined;
    const fresh = newProductElement(id, p, elements);
    onChange(elements.map((e) => {
      if (e.id === old.id) return { ...e, content: fresh.content, productId: id, cutout: fresh.cutout, crop: undefined, assetId: undefined };
      // μόνο τα κείμενα του προϊόντος (factOf)· τα ελεύθερα κείμενα δεν αγγίζονται ποτέ
      if (e.kind !== "text" || !now) return e;
      const fact = e.fact && e.factOf === old.productId ? e.fact : e.fact ? undefined : guess(e.content);
      if (!fact) return e;
      const text = factText(now, fact);
      return text ? { ...e, content: text, factOf: id, fact } : e;
    }));
    if (!now) setMsg("Η φωτογραφία άλλαξε, αλλά τα κείμενα του προϊόντος δεν ενημερώθηκαν. Διόρθωσέ τα με το χέρι.");
  };
  const addProduct = (id: string, p: ProductInfo) => {
    if (sliderFor) {
      slider?.onInfo(id, p);
      const cur = elements.find((e) => e.id === sliderFor);
      if (cur) { if (!cur.productIds?.includes(id)) commit({ ...cur, productIds: [...(cur.productIds ?? []), id].slice(0, MAX_SLIDER_PRODUCTS) }); }
      else { const e: HeroCanvasElement = { id: newId(), x: 50, y: 50, s: 1, rot: 0, z: nextZ(elements), kind: "products", content: "", productIds: [id], interval: 4 }; onChange([...elements, e]); onSelectId(e.id); }
      setSliderFor(null); setPickingProduct(false);
      return;
    }
    setProductMeta((m) => ({ ...m, [id]: p }));
    const old = replaceFor ? elements.find((x) => x.id === replaceFor) : null;
    if (old?.productId) { setReplaceFor(null); setPickingProduct(false); void swapProduct(old, id, p); return; }
    const e = newProductElement(id, p, elements);
    onChange([...elements, e]);
    onSelectId(e.id);
    setPickingProduct(false);
  };
  const remove = (id: string) => { onChange(elements.filter((e) => e.id !== id)); if (selId === id) onSelectId(null); };
  const duplicate = () => { if (!sel) return; const e = { ...sel, id: newId(), x: Math.min(250, sel.x + 4), y: Math.min(250, sel.y + 4), z: nextZ(elements), locked: undefined }; onChange([...elements, e]); onSelectId(e.id); };
  const trim = (el: HeroCanvasElement, quiet = false) => start(async () => {
    setMsg(null);
    const t = await trimCrop(el.content);
    if (t) onChangeRef.current((els) => els.map((e) => {
      if (e.id !== el.id) return e;
      if (e.crop || e.kind === "area") return { ...e, crop: t.crop };
      // το σχέδιο μένει εκεί που ήταν και όσο μεγάλο ήταν: μικραίνει η κλίμακα όσο μίκρυνε το πλαίσιο και το κέντρο πάει στο κέντρο του σχεδίου.
      // x/y είναι % του σταδίου· το ύψος του σταδίου το διαβάζουμε από την προεπισκόπηση (αλλιώς μένει το y όπως ήταν).
      const w0 = canvasImageW(t.ar0), st = document.querySelector("[data-canvas-stage], [aria-roledescription=carousel]")?.getBoundingClientRect(), wh = st?.height ? st.width / st.height : 0;
      const rad = (e.rot * Math.PI) / 180, dx = (t.cx - 0.5) * w0 * e.s, dy = ((t.cy - 0.5) * w0 * e.s) / t.ar0;
      return { ...e, crop: t.crop, s: Math.max(0.05, Math.round(((e.s * w0 * t.fw) / canvasImageW(t.crop.ar)) * 100) / 100), x: Math.round((e.x + dx * Math.cos(rad) - dy * Math.sin(rad)) * 10) / 10, y: Math.round((e.y + (dx * Math.sin(rad) + dy * Math.cos(rad)) * wh) * 10) / 10 };
    }));
    if (!t && !quiet) setMsg("Η εικόνα δεν έχει διάφανο κενό γύρω της. Για να την κόψεις, διάλεξε αναλογία.");
  });
  /** Όλο το πλάτος / όλο το ύψος: μετράει το επιλεγμένο στοιχείο πάνω στην προεπισκόπηση (μέγεθος διάταξης, πριν την κλίμακα) και το φέρνει στη μέση του άξονα. */
  const fit = (axis: "w" | "h") => {
    const st = document.querySelector<HTMLElement>("[data-canvas-stage], [aria-roledescription=carousel]"), n = st?.querySelector<HTMLElement>('[class*="outline-eu-blue"]');
    if (!sel || !st || !n || !n.offsetWidth || !n.offsetHeight) return;
    const s = Math.min(12, Math.round((axis === "w" ? st.clientWidth / n.offsetWidth : st.clientHeight / n.offsetHeight) * 100) / 100);
    commit(patchCanvasEl(sel, device, { s, rot: 0, ...(axis === "w" ? { x: 50 } : { y: 50 }) }));
  };
  const del = () => { if (sel && !sel.locked) remove(sel.id); }; // κλειδωμένο: το Delete δεν το σβήνει (μόνο το κουμπί)
  // Delete / Backspace σβήνει το επιλεγμένο στοιχείο — όχι όσο γράφεις σε πεδίο ή είναι ανοιχτό παράθυρο επιλογής
  const delRef = useRef(del);
  useEffect(() => { delRef.current = del; });
  const modal = !!picker || pickingProduct || !!pickingSticker || cuttingProduct;
  useEffect(() => {
    if (!selId || modal) return;
    const h = (e: KeyboardEvent) => {
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable], [role=dialog]")) return;
      e.preventDefault();
      delRef.current();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [selId, modal]);
  /** Μπροστά/Πίσω: αλλάζει θέση με τον διπλανό στη ΤΡΕΧΟΥΣΑ σειρά στρώσης — όχι απλό z±1, που σε ίσα z δεν άλλαζε τίποτα ορατά.
   * Όταν είναι ήδη πρώτο/τελευταίο μεταξύ των στοιχείων του καμβά, προχωρά ένα βήμα μόνο του (z±1) αντί να μην κάνει
   * τίποτα — αλλιώς δεν μπορούσε ποτέ να περάσει πίσω από τον σταθερό τίτλο/κείμενο του slide (z-10 στο CinematicHero). */
  const moveLayer = (dir: 1 | -1) => {
    if (!sel) return;
    const sorted = [...elements].sort((a, b) => a.z - b.z);
    const i = sorted.findIndex((e) => e.id === sel.id);
    if (i < 0) return;
    const j = i + dir;
    if (j >= 0 && j < sorted.length) {
      const a = sorted[i], b = sorted[j];
      onChange(elements.map((e) => (e.id === a.id ? { ...e, z: b.z } : e.id === b.id ? { ...e, z: a.z } : e)));
    } else {
      onChange(elements.map((e) => (e.id === sel.id ? { ...e, z: sel.z + dir } : e)));
    }
  };
  const cutout = () => {
    if (!sel || sel.kind !== "image") return;
    if (sel.productId) { setCuttingProduct(true); return; }
    if (!sel.assetId) { setMsg("Αυτή η εικόνα δεν είναι από τη βιβλιοθήκη. Σβήσ' την και πρόσθεσέ την ξανά από το «Εικόνα», για να αφαιρεθεί το φόντο."); return; }
    start(async () => {
      setMsg(null);
      const r = await removeBackgroundAction(sel.assetId!);
      if (r.ok) commit({ ...sel, content: r.asset.url, assetId: r.asset.id, cutout: true });
      else setMsg(r.error);
    });
  };

  return (
    <div className="grid gap-2 min-w-0">
      {part === "layers" && <span className="px-1 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Πρόσθεσε στο slide</span>}
      <div data-help="slides.canvas-add" className="flex flex-wrap gap-1.5">
        <button type="button" data-help="slides.canvas-area-add" onClick={() => add("area")} className={`${chip} !border-eu-navy text-eu-navy`}><Square className="size-4" aria-hidden /> Περιοχή φόντου</button>
        <button type="button" onClick={() => add("text")} className={chip}><Type className="size-4" aria-hidden /> Κείμενο</button>
        <button type="button" onClick={() => add("image")} className={chip}><ImagePlus className="size-4" aria-hidden /> Εικόνα</button>
        <button type="button" onClick={() => setPickingProduct(true)} className={chip}><Package className="size-4" aria-hidden /> Προϊόν</button>
        {slider && <button type="button" data-help="slides.canvas-slider-add" onClick={() => { setSliderFor("new"); setPickingProduct(true); }} className={chip}><GalleryHorizontal className="size-4" aria-hidden /> Προϊόντα (slider)</button>}
        <button type="button" onClick={() => add("video")} className={chip}><Video className="size-4" aria-hidden /> Βίντεο</button>
        {!noSticker && <button type="button" onClick={() => add("sticker")} className={chip}><Sticker className="size-4" aria-hidden /> Sticker</button>}
        <button type="button" onClick={() => add("button")} className={chip}><Link2 className="size-4" aria-hidden /> Κουμπί</button>
      </div>
      {msg && <p role="alert" className="m-0 text-eu-red text-[length:var(--fs-13)] font-bold">{msg}</p>}

      {part !== "layers" && sel?.productId && (
        <div data-help="slides.product-facts" className="flex flex-wrap items-center gap-1.5 rounded-xl border border-eu-line bg-white px-3 py-2">
          <span className="w-full font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Γράψε πάνω στο slide</span>
          {([["brand", "Μάρκα"], ["title", "Όνομα"], ["price", "Τιμή"]] as const).map(([k, l]) => <button key={k} type="button" onClick={() => addFact(k)} className={`${chip} cursor-pointer`}><Type className="size-4" aria-hidden /> {l}</button>)}
          <button type="button" data-help="slides.product-swap" onClick={() => { setReplaceFor(sel.id); setPickingProduct(true); }} className={`${chip} cursor-pointer !border-eu-navy text-eu-navy`}><Package className="size-4" aria-hidden /> Άλλαξε προϊόν</button>
          <span className="w-full text-eu-ink-3 text-[length:var(--fs-12)]">Μπαίνει ως κείμενο κάτω από το προϊόν: το σέρνεις και το αλλάζεις ελεύθερα. Η τιμή γράφεται όπως είναι σήμερα και δεν αλλάζει μόνη της. «Άλλαξε προϊόν» βάζει άλλο στην ίδια θέση και ξαναγράφει μάρκα, όνομα και τιμή.</span>
        </div>
      )}
      {part === "layers" ? null : sel ? <Panel quick={quick} backHidden={backHidden} infos={slider?.infos} onAddSliderProduct={() => { setSliderFor(sel.id); setPickingProduct(true); }} banner={noSticker} onPickAreaImage={() => { setAreaFor(sel.id); setPicker("image"); }} el={sel} device={device} onCommit={commit} onDelete={del} onDuplicate={duplicate} onTrim={() => trim(sel)} onFit={fit} onCutout={cutout} cutting={pending} onPickSticker={() => setPickingSticker(sel.id)} onMoveLayer={moveLayer} stickers={stickers} /> : <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)] rounded-xl border border-dashed border-eu-line p-3">Πάτα ένα κουμπί από πάνω για να προσθέσεις κάτι, ή κλίκαρε ένα στοιχείο για να το αλλάξεις.</p>}
      {part !== "tools" && hide && onHide && <div data-help="slides.canvas-fixed" className="grid gap-1 rounded-xl border border-eu-line bg-white p-2">
        <span className="px-1 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Σταθερά μέρη του slide <span className={part === "layers" ? "sr-only" : "font-normal text-eu-ink-3"}>· σβήσε όποιο δεν θέλεις και στήσε το slide με δικά σου στοιχεία</span></span>
        <ul className="m-0 p-0 list-none grid grid-cols-1 @md:grid-cols-2 gap-1">
          {HERO_FIXED.map(([k, label]) => { const off = hide.includes(k); return (
            <li key={k} className={`flex items-center gap-1 rounded-lg pl-2 ${off ? "bg-eu-surface" : ""}`}>
              <span className={`flex-1 min-w-0 truncate text-[length:var(--fs-13)] ${off ? "text-eu-ink-3 line-through" : "font-bold text-eu-ink"}`}>{label}</span>
              {off
                ? <button type="button" onClick={() => onHide(hide.filter((x) => x !== k))} className="inline-flex items-center gap-1 px-2 min-h-11 md:min-h-8 rounded-lg font-bold text-eu-blue text-[length:var(--fs-12)] hover:bg-eu-chip cursor-pointer"><Undo2 className="size-4" aria-hidden />Επαναφορά</button>
                : <button type="button" onClick={() => onHide([...hide, k])} aria-label={`Σβήσε από το slide: ${label}`} title="Σβήσε από το slide" className={`${iconBtn} hover:!bg-eu-red/10 hover:!text-eu-red cursor-pointer`}><Trash2 className="size-4" aria-hidden /></button>}
            </li>
          ); })}
        </ul>
      </div>}
      {part !== "tools" && elements.length > 0 && (
        <div data-help="slides.canvas-list" className="grid gap-1 rounded-xl border border-eu-line bg-white p-2">
          <span className="px-1 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Στοιχεία <span className={part === "layers" ? "sr-only" : "font-normal text-eu-ink-3"}>· {elements.length} · σύρε για αλλαγή στρώσης · πρώτο το πιο μπροστά · πάτα ένα για να το επιλέξεις, Delete για να το σβήσεις</span></span>
          <ul className="m-0 p-0 list-none grid gap-1">
            {[...elements].sort((a, b) => b.z - a.z).map((e) => { const Icon = e.productId ? Package : KIND_ICON[e.kind], on = e.id === selId; return (
              <li key={e.id} draggable onDragStart={(ev) => { setDragId(e.id); ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", e.id); }} onDragOver={(ev) => { if (dragId && dragId !== e.id) { ev.preventDefault(); setOverId(e.id); } }} onDrop={(ev) => { ev.preventDefault(); dropOn(e.id); }} onDragEnd={() => { setDragId(null); setOverId(null); }} className={`flex items-center gap-1 rounded-lg border ${dragId === e.id ? "opacity-40" : ""} ${overId === e.id ? "border-eu-navy border-dashed bg-eu-chip" : on ? "border-eu-blue bg-eu-chip" : "border-transparent hover:bg-eu-surface"}`}>
                <GripVertical className="size-4 shrink-0 ml-1 text-eu-muted cursor-grab" aria-hidden />
                <button type="button" aria-pressed={on} onClick={() => onSelectId(e.id)} className="flex flex-1 min-w-0 items-center gap-2 px-2 min-h-11 md:min-h-9 text-left cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-eu-blue">
                  {e.kind === "image" ? <img src={e.content} alt="" className="size-7 shrink-0 rounded object-contain bg-[repeating-conic-gradient(#cfd5df_0_25%,#fff_0_50%)] bg-[length:8px_8px]" /> : <Icon className="size-4 shrink-0 text-eu-ink-3 mx-1.5" aria-hidden />}
                  <span className={`shrink-0 font-bold text-eu-ink text-[length:var(--fs-13)] ${part === "layers" ? "sr-only" : ""}`}>{kindOf(e)}</span>
                  <span className="min-w-0 truncate text-eu-ink-3 text-[length:var(--fs-13)]">{nameOf(e)}</span>
                  {e.locked && <Lock className="size-3.5 shrink-0 text-eu-ink-3 ml-auto" aria-label="Κλειδωμένο" />}
                </button>
                <select hidden={part === "layers"} aria-label={`Κίνηση: ${kindOf(e)} ${nameOf(e)}`} title="Κίνηση του στοιχείου" value={e.anim ?? ""} onChange={(ev) => onChange(elements.map((x) => (x.id === e.id ? { ...x, anim: ev.target.value || undefined } : x)))} className={`shrink-0 max-w-28 rounded-full border bg-white pl-2 pr-1 min-h-11 md:min-h-8 font-bold text-[length:var(--fs-12)] cursor-pointer ${e.anim ? "border-eu-navy text-eu-navy" : "border-eu-line text-eu-ink-3"}`}>
                  <option value="">Ακίνητο</option>
                  {Object.entries(ELEMENT_ANIMS).map(([k, a]) => <option key={k} value={k}>{a.label}</option>)}
                </select>
                <button type="button" onClick={() => remove(e.id)} aria-label={`Διαγραφή: ${kindOf(e)} ${nameOf(e)}`} title="Διαγραφή" className={`${iconBtn} hover:!bg-eu-red/10 hover:!text-eu-red cursor-pointer`}><Trash2 className="size-4" aria-hidden /></button>
              </li>
            ); })}
          </ul>
        </div>
      )}
      {part !== "layers" && onBgColor && <div data-help="slides.canvas-bg" className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xl border border-eu-line bg-white px-3 py-2">
        <PaintBucket className="size-4 text-eu-ink-3" aria-hidden />
        <span className="font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Φόντο όλου του slide</span>
        <button type="button" aria-pressed={!bgColor} onClick={() => onBgColor(null)} className={`${chip} cursor-pointer ${!bgColor ? "!border-eu-navy bg-eu-chip text-eu-navy" : ""}`}>Μπλε του hero</button>
        {["#05060f", "#122a58", "#f1c400", "#de3220", "#ffffff"].map((c) => { const b = sx({ background: c }); return <button key={c} type="button" aria-label={`Χρώμα φόντου ${c}`} aria-pressed={bgColor === c} onClick={() => onBgColor(c)} className={`size-9 rounded-lg border-2 cursor-pointer ${b.className} ${bgColor === c ? "border-eu-blue ring-2 ring-eu-blue/40" : "border-eu-line"}`}>{b.node}</button>; })}
        <label className="inline-flex items-center gap-1.5 text-eu-ink-2 text-[length:var(--fs-13)] cursor-pointer"><input type="color" value={bgColor ?? "#122a58"} onChange={(e) => onBgColor(e.target.value)} className="size-9 rounded-lg border border-eu-line p-0.5 bg-white cursor-pointer" />Άλλο χρώμα</label>
        <span className="basis-full text-eu-ink-3 text-[length:var(--fs-12)]">Με δικό σου χρώμα φεύγει το μπλε πέπλο και η φωτογραφία φόντου μένει αχνή από πάνω του. Ο τίτλος του slide είναι λευκός: σε ανοιχτό χρώμα δεν διαβάζεται.</span>
      </div>}

      {picker && (
        <MediaPickerDialog accept={[picker]} canWrite={canUpload} onClose={() => { setPicker(null); setAreaFor(null); }} onSelect={(a) => { const x = a[0]; const area = areaFor && elements.find((e) => e.id === areaFor); if (x && area) { const n = { ...area, content: x.url, crop: undefined }; commit(n); trim(n, true); } else if (x) { const e = newElement(picker, elements, { url: x.url, id: x.id }); if (noSticker) e.z = -20; onChange([...elements, e]); onSelectId(e.id); if (picker === "image") trim(e, true); } setPicker(null); setAreaFor(null); }} />
      )}

      {/* portal: η αριστερή στήλη είναι container (@container) και θα έκλεινε το fixed παράθυρο μέσα της */}
      {pickingProduct && createPortal(
        <div className="fixed inset-0 z-50 grid place-items-center bg-eu-ink/45 p-4" onPointerDown={(e) => { if (e.target === e.currentTarget) { setPickingProduct(false); setSliderFor(null); setReplaceFor(null); } }}>
          <div className="w-[min(28rem,100%)] rounded-xl bg-white p-3 grid gap-2 shadow-[var(--shadow-overlay)]">
            <div className="flex items-center justify-between">
              <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">{sliderFor ? "Προϊόν για το slider" : replaceFor ? "Άλλο προϊόν στη θέση αυτού" : "Προσθήκη προϊόντος"}</span>
              <button type="button" onClick={() => { setPickingProduct(false); setSliderFor(null); setReplaceFor(null); }} aria-label="Κλείσιμο" className={iconBtn}><X className="size-4" aria-hidden /></button>
            </div>
            <ProductSearch autoFocus onPick={addProduct} lists={!!campaign} campaignId={campaign?.id} />
          </div>
        </div>
      , document.body)}

      {cuttingProduct && sel?.productId && (
        <ProductCutoutDialog id={sel.productId} title={meta?.title ?? "το προϊόν"} photo={isCut(sel) ? null : meta?.photo ?? null} saved={isCut(sel) ? sel.content : null}
          onClose={() => setCuttingProduct(false)}
          onDone={(url) => { setCuttingProduct(false); commit({ ...sel, content: url ?? sel.content, cutout: !!url }); }} />
      )}

      {pickingSticker && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-eu-ink/45 p-4" onPointerDown={(e) => { if (e.target === e.currentTarget) setPickingSticker(null); }}>
          <div className="w-[min(34rem,100%)] max-h-[85vh] overflow-y-auto rounded-xl bg-white p-3 grid gap-2 shadow-[var(--shadow-overlay)]">
            <div className="flex items-center justify-between">
              <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Διάλεξε sticker από τη συλλογή</span>
              <button type="button" onClick={() => setPickingSticker(null)} aria-label="Κλείσιμο" className={iconBtn}><X className="size-4" aria-hidden /></button>
            </div>
            <StickerPicker value={null} allowNone={false} onChange={pickSticker} />
          </div>
        </div>
      )}
    </div>
  );
}
