"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowUp, Italic, ImagePlus, Link2, Loader2, Lock, LockOpen, Package, PaintBucket, Scissors, Sticker, Trash2, Type, Video, X } from "lucide-react";
import { MediaPickerDialog } from "@/components/admin/media/MediaPicker";
import { removeBackgroundAction } from "@/app/admin/(shell)/media/actions";
import { ProductSearch } from "@/app/admin/(shell)/cms/slides/HeroSlidesEditor";
import { ProductCutoutDialog } from "@/components/admin/cms/ProductCutout";
import { StickerPicker } from "@/components/admin/stickers/StickerPicker";
import { StickerSvg } from "@/components/stickers/StickerSvg";
import { CANVAS_FONTS, canvasElFor, canvasFramed, patchCanvasEl, type CanvasKind, type HeroCanvasElement, type ProductInfo } from "@/lib/cms/hero-slides-model";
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

const KIND_LABEL: Record<CanvasKind, string> = { text: "Κείμενο", image: "Εικόνα", video: "Βίντεο", sticker: "Sticker", button: "Κουμπί" };
const KIND_ICON: Record<CanvasKind, typeof Type> = { text: Type, image: ImagePlus, video: Video, sticker: Sticker, button: Link2 };
const kindOf = (el: HeroCanvasElement) => (el.productId ? "Προϊόν" : KIND_LABEL[el.kind]);
/** Τι ξεχωρίζει ένα στοιχείο στη λίστα: το κείμενό του ή το sticker του· οι εικόνες φαίνονται από τη μικρογραφία τους. */
const nameOf = (el: HeroCanvasElement) => (el.kind === "text" || el.kind === "button" ? el.content : el.kind === "sticker" ? el.stickerKey ?? "" : el.cutout ? "χωρίς φόντο" : "");

function nextZ(els: HeroCanvasElement[]) { return (els.length ? Math.max(...els.map((e) => e.z)) : 0) + 1; }

function newElement(kind: CanvasKind, els: HeroCanvasElement[], media?: { url: string; id: string }): HeroCanvasElement {
  const base = { id: newId(), x: 50, y: 50, s: 1, rot: 0, z: nextZ(els) };
  if (kind === "text") return { ...base, kind, content: "Νέο κείμενο", font: "sans", size: 24, weight: 800, color: "#ffffff" };
  if (kind === "button") return { ...base, kind, content: "Δες εδώ", href: "/", font: "sans", size: 15 };
  if (kind === "video") return { ...base, kind, content: media?.url ?? "" };
  if (kind === "sticker") return { ...base, kind, content: "" };
  return { ...base, kind: "image", content: media?.url ?? "", assetId: media?.id };
}
function newProductElement(id: string, p: ProductInfo, els: HeroCanvasElement[]): HeroCanvasElement {
  const cut = !!p.cutout && p.cutout !== p.photo;
  return { id: newId(), x: 50, y: 50, s: 1, rot: 0, z: nextZ(els), kind: "image", content: (p.cutout ?? p.photo) ?? "", productId: id, ...(cut ? { cutout: true } : {}) };
}

/** Το σχέδιο ενός sticker: ό,τι ήρθε με το ίδιο το στοιχείο (μόλις διαλέχθηκε), αλλιώς από την συλλογή που ήδη φορτώθηκε. */
const stickerParamsOf = (el: HeroCanvasElement, stickers: Record<string, StickerParams>) => el.stickerParams ?? (el.stickerKey ? stickers[el.stickerKey] : undefined);

function Panel({ el, device, onCommit, onDelete, onCutout, cutting, onPickSticker, onMoveLayer, stickers }: { el: HeroCanvasElement; device: "desktop" | "mobile"; onCommit: (next: HeroCanvasElement) => void; onDelete: () => void; onCutout: () => void; cutting: boolean; onPickSticker: () => void; onMoveLayer: (dir: 1 | -1) => void; stickers: Record<string, StickerParams> }) {
  const isText = el.kind === "text";
  const isButton = el.kind === "button";
  const eff = canvasElFor(el, device);
  const patch = (p: Partial<Pick<HeroCanvasElement, "s" | "rot" | "w">>) => onCommit(patchCanvasEl(el, device, p));
  return (
    <div className="grid gap-3 rounded-xl border border-eu-line bg-white p-3 min-w-0">
      <div className="flex items-center justify-between">
        <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">{kindOf(el)}</span>
        <button data-help="slides.canvas-lock" type="button" aria-pressed={!!el.locked} onClick={() => onCommit({ ...el, locked: el.locked ? undefined : true })} title={el.locked ? "Κλειδωμένο: δεν σέρνεται και δεν σβήνει με Delete. Πάτα για ξεκλείδωμα" : "Κλείδωσέ το για να μη μετακινηθεί κατά λάθος"} className={`${chip} cursor-pointer ${el.locked ? "!border-eu-navy bg-eu-chip text-eu-navy" : ""}`}>{el.locked ? <Lock className="size-4" aria-hidden /> : <LockOpen className="size-4" aria-hidden />} {el.locked ? "Κλειδωμένο" : "Κλείδωμα"}</button>
        <button type="button" onClick={onDelete} title="Διαγραφή (πλήκτρο Delete ή Backspace)" className={`${chip} !border-eu-red/40 text-eu-red hover:!border-eu-red hover:bg-eu-red/10 cursor-pointer`}><Trash2 className="size-4" aria-hidden /> Διαγραφή</button>
      </div>

      {isText && (
        <label className="grid gap-1"><span className={lbl}>Κείμενο</span><textarea rows={2} maxLength={120} value={el.content} onChange={(e) => onCommit({ ...el, content: e.target.value })} className="w-full rounded-lg border border-eu-line px-2.5 py-1.5 text-[length:var(--fs-14)]" /></label>
      )}

      {isButton && (
        <>
          <label className="grid gap-1"><span className={lbl}>Κείμενο κουμπιού</span><input type="text" maxLength={40} value={el.content} onChange={(e) => onCommit({ ...el, content: e.target.value })} className="w-full rounded-lg border border-eu-line px-2.5 min-h-11 md:min-h-9 text-[length:var(--fs-14)]" /></label>
          <SiteLinkInput label="Πού οδηγεί" inputClass="w-full rounded-lg border border-eu-line px-2.5 min-h-11 md:min-h-9 text-[length:var(--fs-14)]" value={el.href ?? ""} onChange={(v) => onCommit({ ...el, href: v })} />
        </>
      )}

      {el.kind === "sticker" && (
        <div className="grid gap-2 justify-items-center text-center">
          <span className="grid place-items-center min-h-16">{(() => { const p = stickerParamsOf(el, stickers); return p ? <StickerSvg p={{ ...p, rotate: 0, animation: "none" }} id={`pn-${el.id}`} /> : <span className="text-eu-muted text-[length:var(--fs-13)]">Χωρίς sticker ακόμη</span>; })()}</span>
          <button type="button" onClick={onPickSticker} className={chip}><Sticker className="size-4" aria-hidden /> {el.stickerKey ? "Άλλαξε sticker" : "Διάλεξε από τη συλλογή"}</button>
        </div>
      )}

      {(isText || isButton) && (
        <label className="grid gap-1"><span className={lbl}>Γραμματοσειρά</span>
          <select value={el.font ?? "sans"} onChange={(e) => onCommit({ ...el, font: e.target.value as HeroCanvasElement["font"] })} className="w-full rounded-lg border border-eu-line px-2.5 min-h-11 md:min-h-9 text-[length:var(--fs-14)]">
            {CANVAS_FONTS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
          </select>
        </label>
      )}
      {(isText || isButton) && <label className="grid gap-1"><span className={lbl}>Μέγεθος γραμμάτων · {el.size ?? 24}px</span><input type="range" min={10} max={96} value={el.size ?? 24} onChange={(e) => onCommit({ ...el, size: Number(e.target.value) })} className="w-full accent-eu-navy" /></label>}
      {isText && (
        <>
          <label className="grid gap-1"><span className={lbl}>Πλάτος πλαισίου · {eff.w ? `${eff.w}%` : "αυτόματο"}</span><input type="range" min={10} max={100} value={eff.w ?? 40} onChange={(e) => patch({ w: Number(e.target.value) })} className="w-full accent-eu-navy" /></label>
          <p className="m-0 -mt-1.5 text-eu-ink-3 text-[length:var(--fs-12)]">Πόσο πλατύ είναι το «κουτί» μέσα στο οποίο τυλίγεται το κείμενο — σέρνεις και την ίδια λαβή πάνω στην προεπισκόπηση.{device === "mobile" && " Μόνο για το κινητό."}</p>
          <div className="grid gap-1"><span className={lbl}>Βάρος &amp; στυλ</span>
            <div className="flex gap-0.5 rounded-lg bg-eu-surface p-0.5">
              {([[800, "Έντονο"], [400, "Κανονικό"]] as const).map(([w, l]) => (
                <button key={w} type="button" onClick={() => onCommit({ ...el, weight: w })} className={`flex-1 rounded-md min-h-9 font-bold text-[length:var(--fs-13)] ${(el.weight ?? 800) === w ? "bg-white text-eu-navy shadow-sm" : "text-eu-ink-3"}`}>{l}</button>
              ))}
              <button type="button" onClick={() => onCommit({ ...el, italic: !el.italic })} aria-pressed={!!el.italic} title="Πλάγια" className={`w-10 shrink-0 rounded-md min-h-9 grid place-items-center ${el.italic ? "bg-white text-eu-navy shadow-sm" : "text-eu-ink-3"}`}><Italic className="size-4" aria-hidden /></button>
            </div>
          </div>
          <div className="grid gap-1"><span className={lbl}>Στοίχιση</span>
            <div className="flex gap-0.5 rounded-lg bg-eu-surface p-0.5">
              {([["left", AlignLeft], ["center", AlignCenter], ["right", AlignRight]] as const).map(([a, Icon]) => (
                <button key={a} type="button" onClick={() => onCommit({ ...el, align: a })} aria-pressed={(el.align ?? "left") === a} className={`flex-1 rounded-md min-h-9 grid place-items-center ${(el.align ?? "left") === a ? "bg-white text-eu-navy shadow-sm" : "text-eu-ink-3"}`}><Icon className="size-4" aria-hidden /></button>
              ))}
            </div>
          </div>
          <label className="grid gap-1"><span className={lbl}>Εφέ εμφάνισης</span>
            <select value={el.reveal ?? ""} onChange={(e) => onCommit({ ...el, reveal: e.target.value === "typewriter" ? "typewriter" : undefined })} className="w-full rounded-lg border border-eu-line px-2.5 min-h-11 md:min-h-9 text-[length:var(--fs-14)]">
              <option value="">Καμία</option>
              <option value="typewriter">Typewriter (πληκτρολόγηση)</option>
            </select>
          </label>
        </>
      )}

      {(isText || isButton) && (
        <div className="grid gap-1"><span className={lbl}>Χρώμα{isButton && " κειμένου"}</span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {["#ffffff", "#122a58", "#f1c400", "#de3220", "#1e7b3c"].map((c) => {
              const bg = sx({ background: c });
              return <button key={c} type="button" onClick={() => onCommit({ ...el, color: c })} aria-label={c} className={`size-7 rounded-md border-2 ${bg.className} ${(el.color ?? "").toLowerCase() === c ? "border-eu-navy" : "border-white"}`}>{bg.node}</button>;
            })}
            <input type="color" aria-label="Προσαρμοσμένο χρώμα" value={el.color ?? "#ffffff"} onChange={(e) => onCommit({ ...el, color: e.target.value })} className="size-7 rounded-md border border-eu-line p-0" />
          </div>
        </div>
      )}

      {isText && (
        <div className="grid gap-1"><span className={lbl}>Φόντο κειμένου (σαν ετικέτα)</span>
          <div className="flex items-center gap-1.5 flex-wrap">
            <button type="button" onClick={() => onCommit({ ...el, bg: undefined })} aria-label="Χωρίς φόντο" title="Χωρίς φόντο" className={`size-7 rounded-md border-2 grid place-items-center bg-white ${!el.bg ? "border-eu-navy" : "border-eu-line"}`}><X className="size-4 text-eu-ink-3" aria-hidden /></button>
            {["#122a58", "#f1c400", "#de3220", "#1e7b3c", "#ffffff"].map((c) => {
              const bgSx = sx({ background: c });
              return <button key={c} type="button" onClick={() => onCommit({ ...el, bg: c })} aria-label={c} className={`size-7 rounded-md border-2 ${bgSx.className} ${(el.bg ?? "").toLowerCase() === c ? "border-eu-navy" : "border-white"}`}>{bgSx.node}</button>;
            })}
            <input type="color" aria-label="Προσαρμοσμένο φόντο" value={el.bg ?? "#122a58"} onChange={(e) => onCommit({ ...el, bg: e.target.value })} className="size-7 rounded-md border border-eu-line p-0" />
          </div>
        </div>
      )}

      {el.kind === "image" && (el.assetId || el.productId) && (
        <button type="button" disabled={cutting || el.cutout} onClick={onCutout} className={`${chip} !border-eu-green text-eu-green`}>
          {cutting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Scissors className="size-4" aria-hidden />} {el.cutout ? "Χωρίς φόντο" : "Αφαίρεση φόντου"}
        </button>
      )}
      {el.kind === "image" && !el.cutout && (
        <label className="flex items-start gap-2 min-h-11 md:min-h-9 cursor-pointer text-eu-ink-2 text-[length:var(--fs-13)]">
          <input type="checkbox" className="size-5 mt-0.5 accent-eu-navy" checked={canvasFramed(el)} onChange={(e) => onCommit({ ...el, frame: e.target.checked })} />
          <span><b>Λευκή κάρτα πίσω από την εικόνα</b><span className="block text-eu-ink-3 text-[length:var(--fs-12)]">Κλειστό: η εικόνα μπαίνει όπως είναι και τα διαφανή σημεία της δείχνουν το φόντο του slide.</span></span>
        </label>
      )}
      {el.kind === "image" && !el.assetId && !el.productId && <p className="m-0 text-eu-ink-3 text-[length:var(--fs-12)]">Η «Αφαίρεση φόντου» ισχύει για εικόνες από τη βιβλιοθήκη ή προϊόντα.</p>}

      <div data-help="slides.canvas-look" className="grid gap-2">
        <label className="grid gap-1"><span className={lbl}>Διαφάνεια · {Math.round((el.opacity ?? 1) * 100)}%{(el.opacity ?? 1) < 1 ? "" : " (αδιαφανές)"}</span><input type="range" min={5} max={100} step={5} value={Math.round((el.opacity ?? 1) * 100)} onChange={(e) => onCommit({ ...el, opacity: Number(e.target.value) >= 100 ? undefined : Number(e.target.value) / 100 })} className="w-full accent-eu-navy" /></label>
        <div className="grid gap-1"><span className={lbl}>Σκιά</span>
          <div role="radiogroup" aria-label="Σκιά" className="flex gap-0.5 rounded-lg bg-eu-surface p-0.5">
            {([[0, "Όχι"], [1, "Απαλή"], [2, "Μέτρια"], [3, "Έντονη"]] as const).map(([v, t]) => (
              <button key={v} type="button" role="radio" aria-checked={(el.shadow ?? 0) === v} onClick={() => onCommit({ ...el, shadow: v || undefined })} className={`flex-1 rounded-md px-2 min-h-8 font-bold text-[length:var(--fs-12)] ${(el.shadow ?? 0) === v ? "bg-white text-eu-navy shadow-sm" : "text-eu-ink-3 hover:text-eu-navy"}`}>{t}</button>
            ))}
          </div>
        </div>
        <label className="grid gap-1"><span className={lbl}>Γωνίες · {el.radius === undefined ? "όπως είναι" : `${el.radius}px`}</span><input type="range" min={0} max={120} value={el.radius ?? 0} onChange={(e) => onCommit({ ...el, radius: Number(e.target.value) })} className="w-full accent-eu-navy" /></label>
        <div className="grid gap-1"><span className={lbl}>Περίγραμμα{el.borderColor ? ` · ${el.borderW ?? 2}px` : " · χωρίς"}</span>
          <div className="flex items-center gap-2">
            <input type="color" aria-label="Χρώμα περιγράμματος" value={el.borderColor ?? "#ffffff"} onChange={(e) => onCommit({ ...el, borderColor: e.target.value, borderW: el.borderW ?? 2 })} className="size-8 shrink-0 rounded border border-eu-line cursor-pointer" />
            <input type="range" aria-label="Πάχος περιγράμματος" min={0} max={20} value={el.borderColor ? el.borderW ?? 2 : 0} onChange={(e) => { const w = Number(e.target.value); onCommit(w ? { ...el, borderColor: el.borderColor ?? "#ffffff", borderW: w } : { ...el, borderColor: undefined, borderW: undefined }); }} className="flex-1 accent-eu-navy" />
          </div>
        </div>
        {el.kind === "image" && <label className="flex items-center gap-2 text-[length:var(--fs-13)]"><input type="checkbox" checked={!!el.flip} onChange={(e) => onCommit({ ...el, flip: e.target.checked || undefined })} className="size-4 accent-eu-navy" /><b>Καθρέφτισμα αριστερά-δεξιά</b></label>}
      </div>
      <label className="grid gap-1"><span className={lbl}>Περιστροφή{device === "mobile" ? " (κινητό)" : ""} · {eff.rot}°</span><input type="range" min={-180} max={180} value={eff.rot} onChange={(e) => patch({ rot: Number(e.target.value) })} className="w-full accent-eu-navy" /></label>
      <label className="grid gap-1"><span className={lbl}>Κλίμακα{device === "mobile" ? " (κινητό)" : ""} · {Math.round(eff.s * 100)}%</span><input type="range" min={30} max={300} value={Math.round(eff.s * 100)} onChange={(e) => patch({ s: Number(e.target.value) / 100 })} className="w-full accent-eu-navy" /></label>
      {device === "mobile" && (el.mobile?.x !== undefined || el.mobile?.y !== undefined || el.mobile?.s !== undefined || el.mobile?.rot !== undefined || el.mobile?.w !== undefined) && (
        <button type="button" onClick={() => onCommit({ ...el, mobile: undefined })} className={`${chip} justify-self-start !text-eu-ink-3`}>Επαναφορά θέσης στα στοιχεία υπολογιστή</button>
      )}
      <label className="grid gap-1"><span className={lbl}>Κίνηση (σε βρόχο)</span>
        <select value={el.anim ?? ""} onChange={(e) => onCommit({ ...el, anim: e.target.value || undefined })} className="w-full rounded-lg border border-eu-line px-2.5 min-h-11 md:min-h-9 text-[length:var(--fs-14)]">
          <option value="">Καμία</option>
          {Object.entries(ELEMENT_ANIMS).map(([k, a]) => <option key={k} value={k}>{a.label}</option>)}
        </select>
      </label>
      <div className="grid gap-1"><span className={lbl}>Στρώση</span>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => onMoveLayer(1)} className={chip}><ArrowUp className="size-4" aria-hidden /> Μπροστά</button>
          <button type="button" onClick={() => onMoveLayer(-1)} className={chip}><ArrowDown className="size-4" aria-hidden /> Πίσω</button>
        </div>
      </div>
    </div>
  );
}

export function HeroCanvasEditor({ elements, onChange, canUpload, stickers, selId, onSelectId, device, bgColor, onBgColor }: { /** χρώμα φόντου όλου του slide· null = το σκούρο μπλε του hero */ bgColor: string | null; onBgColor: (c: string | null) => void; elements: HeroCanvasElement[]; onChange: (next: HeroCanvasElement[]) => void; canUpload: boolean; /** η συλλογή stickers (/admin/stickers), φορτωμένη μία φορά στον γονιό */ stickers: Record<string, StickerParams>; /** κοινή επιλογή με την προεπισκόπηση δεξιά (το ίδιο CinematicHero είναι πλέον ο καμβάς) */ selId: string | null; onSelectId: (id: string | null) => void; /** ποια συσκευή δείχνει τώρα η προεπισκόπηση — θέση/περιστροφή/κλίμακα/πλάτος μπορούν να διαφέρουν στο κινητό */ device: "desktop" | "mobile" }) {
  const [picker, setPicker] = useState<"image" | "video" | null>(null);
  const [pickingProduct, setPickingProduct] = useState(false);
  const [pickingSticker, setPickingSticker] = useState<"new" | string | null>(null);
  const [productMeta, setProductMeta] = useState<Record<string, ProductInfo>>({});
  const [cuttingProduct, setCuttingProduct] = useState(false);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  const sel = elements.find((e) => e.id === selId) ?? null;
  const meta = sel?.productId ? productMeta[sel.productId] : undefined;
  const commit = (next: HeroCanvasElement) => onChange(elements.map((e) => (e.id === next.id ? next : e)));
  const add = (kind: CanvasKind) => {
    if (kind === "image" || kind === "video") { setPicker(kind); return; }
    if (kind === "sticker") { setPickingSticker("new"); return; }
    const e = newElement(kind, elements);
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
  const addProduct = (id: string, p: ProductInfo) => {
    setProductMeta((m) => ({ ...m, [id]: p }));
    const e = newProductElement(id, p, elements);
    onChange([...elements, e]);
    onSelectId(e.id);
    setPickingProduct(false);
  };
  const remove = (id: string) => { onChange(elements.filter((e) => e.id !== id)); if (selId === id) onSelectId(null); };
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
    if (!sel.assetId) return;
    start(async () => {
      setMsg(null);
      const r = await removeBackgroundAction(sel.assetId!);
      if (r.ok) commit({ ...sel, content: r.asset.url, assetId: r.asset.id, cutout: true });
      else setMsg(r.error);
    });
  };

  return (
    <div className="grid gap-2 min-w-0">
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => add("text")} className={chip}><Type className="size-4" aria-hidden /> Κείμενο</button>
        <button type="button" onClick={() => add("image")} className={chip}><ImagePlus className="size-4" aria-hidden /> Εικόνα</button>
        <button type="button" onClick={() => setPickingProduct(true)} className={chip}><Package className="size-4" aria-hidden /> Προϊόν</button>
        <button type="button" onClick={() => add("video")} className={chip}><Video className="size-4" aria-hidden /> Βίντεο</button>
        <button type="button" onClick={() => add("sticker")} className={chip}><Sticker className="size-4" aria-hidden /> Sticker</button>
        <button type="button" onClick={() => add("button")} className={chip}><Link2 className="size-4" aria-hidden /> Κουμπί</button>
      </div>
      <div data-help="slides.canvas-bg" className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xl border border-eu-line bg-white px-3 py-2">
        <PaintBucket className="size-4 text-eu-ink-3" aria-hidden />
        <span className="font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Φόντο όλου του slide</span>
        <button type="button" aria-pressed={!bgColor} onClick={() => onBgColor(null)} className={`${chip} cursor-pointer ${!bgColor ? "!border-eu-navy bg-eu-chip text-eu-navy" : ""}`}>Μπλε του hero</button>
        {["#05060f", "#122a58", "#f1c400", "#de3220", "#ffffff"].map((c) => { const b = sx({ background: c }); return <button key={c} type="button" aria-label={`Χρώμα φόντου ${c}`} aria-pressed={bgColor === c} onClick={() => onBgColor(c)} className={`size-9 rounded-lg border-2 cursor-pointer ${b.className} ${bgColor === c ? "border-eu-blue ring-2 ring-eu-blue/40" : "border-eu-line"}`}>{b.node}</button>; })}
        <label className="inline-flex items-center gap-1.5 text-eu-ink-2 text-[length:var(--fs-13)] cursor-pointer"><input type="color" value={bgColor ?? "#122a58"} onChange={(e) => onBgColor(e.target.value)} className="size-9 rounded-lg border border-eu-line p-0.5 bg-white cursor-pointer" />Άλλο χρώμα</label>
        <span className="basis-full text-eu-ink-3 text-[length:var(--fs-12)]">Με δικό σου χρώμα φεύγει το μπλε πέπλο και η φωτογραφία φόντου μένει αχνή από πάνω του. Ο τίτλος του slide είναι λευκός: σε ανοιχτό χρώμα δεν διαβάζεται.</span>
      </div>
      {elements.length > 0 && (
        <div data-help="slides.canvas-list" className="grid gap-1 rounded-xl border border-eu-line bg-white p-2">
          <span className="px-1 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Στοιχεία του slide <span className="font-normal text-eu-ink-3">· {elements.length} · πρώτο το πιο μπροστά · πάτα ένα για να το επιλέξεις, Delete για να το σβήσεις</span></span>
          <ul className="m-0 p-0 list-none grid gap-1">
            {[...elements].sort((a, b) => b.z - a.z).map((e) => { const Icon = e.productId ? Package : KIND_ICON[e.kind], on = e.id === selId; return (
              <li key={e.id} className={`flex items-center gap-1 rounded-lg border ${on ? "border-eu-blue bg-eu-chip" : "border-transparent hover:bg-eu-surface"}`}>
                <button type="button" aria-pressed={on} onClick={() => onSelectId(e.id)} className="flex flex-1 min-w-0 items-center gap-2 px-2 min-h-11 md:min-h-9 text-left cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-eu-blue">
                  {e.kind === "image" ? <img src={e.content} alt="" className="size-7 shrink-0 rounded object-contain bg-[repeating-conic-gradient(#cfd5df_0_25%,#fff_0_50%)] bg-[length:8px_8px]" /> : <Icon className="size-4 shrink-0 text-eu-ink-3 mx-1.5" aria-hidden />}
                  <span className="shrink-0 font-bold text-eu-ink text-[length:var(--fs-13)]">{kindOf(e)}</span>
                  <span className="min-w-0 truncate text-eu-ink-3 text-[length:var(--fs-13)]">{nameOf(e)}</span>
                  {e.locked && <Lock className="size-3.5 shrink-0 text-eu-ink-3 ml-auto" aria-label="Κλειδωμένο" />}
                </button>
                <button type="button" onClick={() => remove(e.id)} aria-label={`Διαγραφή: ${kindOf(e)} ${nameOf(e)}`} title="Διαγραφή" className={`${iconBtn} hover:!bg-eu-red/10 hover:!text-eu-red cursor-pointer`}><Trash2 className="size-4" aria-hidden /></button>
              </li>
            ); })}
          </ul>
        </div>
      )}
      {msg && <p role="alert" className="m-0 text-eu-red text-[length:var(--fs-13)] font-bold">{msg}</p>}

      {sel ? <Panel el={sel} device={device} onCommit={commit} onDelete={del} onCutout={cutout} cutting={pending} onPickSticker={() => setPickingSticker(sel.id)} onMoveLayer={moveLayer} stickers={stickers} /> : <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)] rounded-xl border border-dashed border-eu-line p-3">Δεν έχεις επιλέξει στοιχείο. Κλίκαρε ένα πάνω στην προεπισκόπηση ή στη λίστα «Στοιχεία του slide», ή πρόσθεσε νέο από τα κουμπιά πάνω.</p>}

      {picker && (
        <MediaPickerDialog accept={[picker]} canWrite={canUpload} onClose={() => setPicker(null)} onSelect={(a) => { const x = a[0]; if (x) { const e = newElement(picker, elements, { url: x.url, id: x.id }); onChange([...elements, e]); onSelectId(e.id); } setPicker(null); }} />
      )}

      {pickingProduct && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-eu-ink/45 p-4" onPointerDown={(e) => { if (e.target === e.currentTarget) setPickingProduct(false); }}>
          <div className="w-[min(28rem,100%)] rounded-xl bg-white p-3 grid gap-2 shadow-[var(--shadow-overlay)]">
            <div className="flex items-center justify-between">
              <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Προσθήκη προϊόντος</span>
              <button type="button" onClick={() => setPickingProduct(false)} aria-label="Κλείσιμο" className={iconBtn}><X className="size-4" aria-hidden /></button>
            </div>
            <ProductSearch autoFocus onPick={addProduct} />
          </div>
        </div>
      )}

      {cuttingProduct && sel?.productId && (
        <ProductCutoutDialog id={sel.productId} title={meta?.title ?? "το προϊόν"} photo={sel.cutout ? null : meta?.photo ?? null} saved={sel.cutout ? sel.content : null}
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
