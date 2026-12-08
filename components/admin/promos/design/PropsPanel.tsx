"use client";

import { useId, useState, type ReactNode } from "react";
import { FolderKanban, LayoutTemplate, MapPin, Minus, Plus, RotateCcw } from "lucide-react";
import { TEXT_FONTS, TEXT_WEIGHTS, type BannerDesign, type TextType } from "@/lib/promo/banner-design";
import { BANNER_PROPS, ORIGIN_LABEL, PROP_GROUPS, getProp, type BannerProps, type PropOrigin, type PropSpec, type PropValue } from "@/lib/promo/banner-props";
import type { StickerTextStyle } from "@/lib/promo/banner-design";
import type { StickerParams } from "@/lib/stickers/model";
import { StickerPicker, StickerThumb, useStickerByKey } from "@/components/admin/stickers/StickerPicker";
import { ImageUrlField } from "../ImageUrlField";

const field = "w-full min-w-0 rounded-xl border-2 border-eu-line bg-white px-3 min-h-11 text-[length:var(--fs-15)] font-normal text-eu-ink outline-none focus-visible:border-eu-blue";
const ORIGIN: Record<PropOrigin, { cls: string; Icon: typeof MapPin; title: string }> = {
  design: { cls: "bg-eu-surface-2 text-eu-ink-3", Icon: LayoutTemplate, title: "Η τιμή έρχεται από το σχέδιο. Αν αλλάξει το σχέδιο, αλλάζει κι εδώ." },
  campaign: { cls: "bg-eu-chip text-eu-navy", Icon: FolderKanban, title: "Το ορίζει η εμφάνιση της καμπάνιας, για όλα τα banners της." },
  here: { cls: "bg-eu-amber/15 text-eu-ink", Icon: MapPin, title: "Το έχεις αλλάξει μόνο σε αυτό το banner. Δεν το πειράζουν αλλαγές στο σχέδιο ή στην καμπάνια." },
};
/** Από πού έρχεται η τιμή: λέξη + εικονίδιο (όχι μόνο χρώμα). */
export function OriginTag({ origin }: { origin: PropOrigin }) {
  const o = ORIGIN[origin];
  return <span title={o.title} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold text-[length:var(--fs-11)] ${o.cls}`}><o.Icon className="size-3" aria-hidden />{ORIGIN_LABEL[origin]}</span>;
}

/** Επιλογή ενός από λίγα (κάθε είδους τιμή), με την εξήγηση της επιλεγμένης από κάτω. */
function Seg({ s, v, set, labelId }: { s: PropSpec; v: PropValue; set: (v: PropValue) => void; labelId: string }) {
  const opts = s.kind === "toggle" ? [{ key: true, label: "Ναι" }, { key: false, label: "Όχι" }] : s.options ?? [];
  const cur = opts.find((o) => o.key === (v ?? null));
  return (
    <div className="grid gap-1 min-w-0">
      <div role="radiogroup" aria-labelledby={labelId} className="flex flex-wrap gap-1">
        {opts.map((o) => <button key={String(o.key)} type="button" role="radio" aria-checked={o === cur} onClick={() => set(o.key)} className={`rounded-lg border-2 px-2.5 min-h-8 font-bold text-[length:var(--fs-12)] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-eu-blue ${o === cur ? "border-eu-navy bg-eu-chip text-eu-navy" : "border-eu-line bg-white text-eu-ink-2 hover:border-eu-navy/50"}`}>{o.label}</button>)}
      </div>
      {cur && "help" in cur && cur.help && <span className="text-eu-muted text-[length:var(--fs-12)] leading-snug">{cur.help}</span>}
    </div>
  );
}

const small = "min-w-0 rounded-lg border-2 border-eu-line bg-white px-2 min-h-9 text-[length:var(--fs-13)] text-eu-ink outline-none focus-visible:border-eu-blue";
/** Τυπογραφία ενός κειμένου: μέγεθος σε px ή rem, βάρος, διάστιχο, διάκενο, σκιά, κεφαλαία. Κενό πεδίο = όπως το στυλ. */
export function TypeControl({ v, set, label }: { v: TextType; set: (v: PropValue) => void; label: string }) {
  const up = (p: Partial<Record<keyof TextType, unknown>>) => { const n = { ...v, ...p } as Record<string, unknown>; for (const k of Object.keys(n)) if (n[k] == null || n[k] === "" || n[k] === false) delete n[k]; set(Object.keys(n).length ? (n as PropValue) : null); };
  const num = (k: "size" | "lh", l: string, o: { min: number; max: number; step: number; ph?: string }) => (
    <label className="grid gap-0.5 text-eu-ink-3 text-[length:var(--fs-12)]">{l}
      <input type="number" inputMode="decimal" aria-label={`${l}: ${label}`} {...o} placeholder={o.ph ?? "Στυλ"} key={`${k}${String(v[k])}${v.unit ?? ""}`} defaultValue={v[k] ?? ""} onBlur={(e) => up({ [k]: e.target.value === "" ? null : Number(e.target.value) })} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className={`${small} w-full tabular-nums`} /></label>
  );
  const rem = v.unit === "rem";
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1.3fr)] items-end gap-1.5 min-w-0">
      {num("size", "Μέγεθος", rem ? { min: 0.5, max: 12, step: 0.05 } : { min: 8, max: 200, step: 1 })}
      <div role="radiogroup" aria-label={`Μονάδα μεγέθους: ${label}`} title="px = σταθερά pixel. rem = ακολουθεί το μέγεθος γραμμάτων του site (1 rem = 16 px)." className="inline-flex rounded-lg border-2 border-eu-line bg-white p-0.5 min-h-9">
        {(["px", "rem"] as const).map((u) => <button key={u} type="button" role="radio" aria-checked={rem === (u === "rem")} onClick={() => { if (rem !== (u === "rem")) up({ unit: u === "rem" ? "rem" : null, size: v.size == null ? null : u === "rem" ? Math.round((v.size / 16) * 100) / 100 : Math.round(v.size * 16) }); }} className={`rounded-md px-2 font-bold text-[length:var(--fs-12)] cursor-pointer ${rem === (u === "rem") ? "bg-eu-navy text-white" : "text-eu-ink-2 hover:bg-eu-surface"}`}>{u}</button>)}
      </div>
      <label className="grid gap-0.5 text-eu-ink-3 text-[length:var(--fs-12)]">Βάρος
        <select aria-label={`Βάρος: ${label}`} value={v.weight ?? ""} onChange={(e) => up({ weight: e.target.value ? Number(e.target.value) : null })} className={`${small} w-full`}><option value="">Στυλ</option>{TEXT_WEIGHTS.map((w) => <option key={w.key} value={w.key}>{w.label} · {w.key}</option>)}</select></label>
      {num("lh", "Διάστιχο", { min: 0.8, max: 2, step: 0.05 })}
      <label className="grid gap-0.5 text-eu-ink-3 text-[length:var(--fs-12)]">Διάκενο %
        <input type="number" inputMode="numeric" aria-label={`Διάκενο γραμμάτων σε % του μεγέθους: ${label}`} min={-5} max={40} step={1} placeholder="0" key={`ls${String(v.ls)}`} defaultValue={v.ls == null ? "" : Math.round(v.ls * 100)} onBlur={(e) => up({ ls: e.target.value === "" ? null : Number(e.target.value) / 100 })} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className={`${small} w-full tabular-nums`} /></label>
      <label className="grid gap-0.5 text-eu-ink-3 text-[length:var(--fs-12)]">Σκιά
        <select aria-label={`Σκιά γραμμάτων: ${label}`} value={v.shadow ?? ""} onChange={(e) => up({ shadow: e.target.value ? Number(e.target.value) : null })} className={`${small} w-full`}><option value="">Καμία</option><option value="1">Απαλή</option><option value="2">Μεσαία</option><option value="3">Έντονη</option></select></label>
      <label className="col-span-2 grid gap-0.5 text-eu-ink-3 text-[length:var(--fs-12)]">Γραμματοσειρά
        <select aria-label={`Γραμματοσειρά: ${label}`} value={v.font ?? ""} onChange={(e) => up({ font: e.target.value || null })} className={`${small} w-full`}><option value="">Του site (Manrope)</option>{TEXT_FONTS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}</select></label>
      <span className="grid gap-0.5 text-eu-ink-3 text-[length:var(--fs-12)]">Χρώμα
        <span className="flex items-center gap-1.5"><input type="color" aria-label={`Χρώμα γραμμάτων: ${label}`} value={v.color ?? "#ffffff"} onChange={(e) => up({ color: e.target.value })} className="size-9 shrink-0 rounded-lg border-2 border-eu-line bg-white p-0.5 cursor-pointer" />{v.color && <button type="button" onClick={() => up({ color: null })} className="text-eu-blue underline cursor-pointer">Του σχεδίου</button>}</span></span>
      <label className="inline-flex items-center gap-1.5 min-h-9 cursor-pointer text-eu-ink-2 font-bold text-[length:var(--fs-12)]"><input type="checkbox" checked={!!v.upper} onChange={(e) => up({ upper: e.target.checked || null })} className="size-4 accent-eu-navy cursor-pointer" />Κεφαλαία</label>
    </div>
  );
}

/** Το sticker του banner: εικόνα και όνομα πάντα ορατά· η λίστα ανοίγει από κάτω μόνο όταν αλλάζεις. */
export function StickerField({ v, set, onSticker, texts, onTexts, style, onStyle }: { v: string | null; set: (v: PropValue) => void; onSticker?: (p: StickerParams | null) => void; /** κείμενο πάνω στο sticker σε αυτό το banner· χωρίς `onTexts` το πεδίο δεν φαίνεται */ texts?: string[]; onTexts?: (t: string[]) => void; style?: StickerTextStyle; onStyle?: (s: StickerTextStyle) => void }) {
  const [open, setOpen] = useState(false);
  const cur = useStickerByKey(v);
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-2 rounded-xl border-2 border-eu-line bg-white p-1.5">
        <span className="grid place-items-center size-11 shrink-0 rounded-lg bg-eu-surface overflow-hidden" aria-hidden>{cur && <StickerThumb o={cur} />}</span>
        <span className="min-w-0 flex-1 font-bold text-eu-ink leading-tight line-clamp-2 text-[length:var(--fs-13)]">{v ? cur?.name ?? v : "Χωρίς sticker"}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex-1 rounded-full border-2 border-eu-navy text-eu-navy px-3 min-h-10 font-extrabold hover:bg-eu-chip cursor-pointer text-[length:var(--fs-13)]">{open ? "Κλείσιμο" : v ? "Αλλαγή" : "Διάλεξε sticker"}</button>
        {v && <button type="button" onClick={() => { set(null); onSticker?.(null); }} className="rounded-full border-2 border-eu-line px-3 min-h-10 font-bold text-eu-red hover:border-eu-red cursor-pointer text-[length:var(--fs-13)]">Αφαίρεση</button>}
      </div>
      {v && onTexts && <div data-help="sticker.text" className="grid gap-1.5">
        {[0, 1].map((i) => <label key={i} className="grid gap-0.5 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">{i ? "Δεύτερη γραμμή" : "Κείμενο πάνω στο sticker"}
          <input value={texts?.[i] ?? ""} maxLength={40} placeholder={cur?.params.lines[i]?.text || (i ? "προαιρετικό" : "π.χ. ΜΟΝΟ ΣΗΜΕΡΑ")} onChange={(e) => { const t = [texts?.[0] ?? "", texts?.[1] ?? ""]; t[i] = e.target.value; onTexts(t); }} className={`${field} min-h-10`} /></label>)}
        <span className="text-eu-muted text-[length:var(--fs-12)]">Κενό = το κείμενο που έχει ήδη το sticker. Ισχύει μόνο σε αυτό το banner.</span>
        {onStyle && <div data-help="sticker.type" className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-eu-ink-2 font-bold text-[length:var(--fs-13)]">
          <label className="col-span-2 flex items-center gap-2">Μέγεθος γραμμάτων<input type="range" min={30} max={100} step={5} value={Math.round((style?.scale ?? 1) * 100)} onChange={(e) => onStyle({ ...style, scale: Number(e.target.value) >= 100 ? undefined : Number(e.target.value) / 100 })} className="flex-1 min-w-0 accent-eu-navy" /><span className="tabular-nums w-10 text-right font-normal">{Math.round((style?.scale ?? 1) * 100)} %</span></label>
          <label className="flex items-center gap-2">Χρώμα<input type="color" value={style?.color ?? cur?.params.color.toLowerCase() ?? "#ffffff"} onChange={(e) => onStyle({ ...style, color: e.target.value })} className="size-9 shrink-0 rounded-lg border-2 border-eu-line bg-white p-0.5 cursor-pointer" /></label>
          <label className="flex items-center gap-2">Πάχος<select value={style?.weight ?? ""} onChange={(e) => onStyle({ ...style, weight: e.target.value ? (Number(e.target.value) as 700 | 800 | 900) : undefined })} className={`${field} min-h-9`}><option value="">Όπως το sticker</option><option value="700">Κανονικό</option><option value="800">Έντονο</option><option value="900">Πολύ έντονο</option></select></label>
          <label className="col-span-2 inline-flex items-center gap-1.5 min-h-9 cursor-pointer"><input type="checkbox" checked={style?.upper ?? cur?.params.lines[0]?.upper ?? false} onChange={(e) => onStyle({ ...style, upper: e.target.checked })} className="size-4 accent-eu-navy cursor-pointer" />Κεφαλαία</label>
          {style && <button type="button" onClick={() => onStyle({})} className="col-span-2 justify-self-start text-eu-blue underline cursor-pointer font-normal">Γράμματα όπως τα έχει το sticker</button>}
        </div>}
      </div>}
      {open && <StickerPicker allowNone={false} value={v} onChange={(k, o) => { set(k); onSticker?.(o?.params ?? null); setOpen(false); }} />}
    </div>
  );
}

function Control({ s, v, set, labelId, onSticker }: { s: PropSpec; v: PropValue; set: (v: PropValue) => void; labelId: string; onSticker?: (p: StickerParams | null) => void }) {
  if (s.kind === "choice" || s.kind === "toggle") return <Seg s={s} v={v} set={set} labelId={labelId} />;
  if (s.kind === "color") return (
    <span className="flex items-center gap-2">
      <input type="color" aria-labelledby={labelId} value={String(v ?? "#000000")} onChange={(e) => set(e.target.value)} className="size-9 shrink-0 rounded-lg border-2 border-eu-line bg-white p-0.5 cursor-pointer" />
      {/* ο κωδικός ελέγχεται όταν φύγεις από το πεδίο· άκυρος γυρίζει στον προηγούμενο */}
      <input aria-labelledby={labelId} key={String(v)} defaultValue={String(v ?? "")} onBlur={(e) => { if (/^#[0-9a-f]{6}$/i.test(e.target.value.trim())) set(e.target.value.trim().toLowerCase()); else e.target.value = String(v ?? ""); }} spellCheck={false} maxLength={7} className={`${field} max-w-28 min-h-9 font-mono text-[length:var(--fs-13)]`} />
    </span>
  );
  if (s.kind === "text") { const t = String(v ?? ""); return <span className="grid gap-0.5"><input aria-labelledby={labelId} value={t} maxLength={s.max} onChange={(e) => set(e.target.value)} className={field} /><span className="justify-self-end tabular-nums text-eu-muted text-[length:var(--fs-12)]">{t.length} / {s.max}</span></span>; }
  if (s.kind === "number") { const n = Number(v) || s.min || 1, lo = s.min ?? 1, hi = s.max ?? 12; return (
    <span className="inline-flex items-center gap-2">
      <button type="button" aria-label={`Λιγότερα: ${s.label}`} disabled={n <= lo} onClick={() => set(n - 1)} className="grid place-items-center size-8 rounded-full border-2 border-eu-line bg-white hover:border-eu-navy cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"><Minus className="size-4" aria-hidden /></button>
      <output aria-labelledby={labelId} className="min-w-7 text-center font-heading font-bold tabular-nums text-eu-ink text-[length:var(--fs-16)]">{n}</output>
      <button type="button" aria-label={`Περισσότερα: ${s.label}`} disabled={n >= hi} onClick={() => set(n + 1)} className="grid place-items-center size-8 rounded-full border-2 border-eu-line bg-white hover:border-eu-navy cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"><Plus className="size-4" aria-hidden /></button>
    </span>
  ); }
  if (s.kind === "px") return (
    <span className="inline-flex items-center gap-1.5">
      <input type="number" inputMode="numeric" aria-labelledby={labelId} min={s.min} max={s.max} step={10} placeholder="Αυτόματο" key={String(v)} defaultValue={v == null ? "" : String(v)} onBlur={(e) => set(e.target.value === "" ? null : Number(e.target.value))} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className={`${field} w-28 min-h-9 tabular-nums`} />
      <span className="text-eu-muted text-[length:var(--fs-13)]">px</span>
    </span>
  );
  if (s.kind === "type") return <TypeControl v={(v ?? {}) as TextType} set={set} label={s.label} />;
  if (s.kind === "image") return <ImageUrlField hideLabel noCutout={s.path === "bg.image"} label={s.label} value={String(v ?? "")} onChange={(x) => set(x || null)} />;
  if (s.kind === "sticker") return <StickerField v={v ? String(v) : null} set={set} onSticker={onSticker} />;
  return null;
}

/**
 * Ο πίνακας των props ενός banner, ίδιος σε σχέδιο, καμπάνια και ζώνη. Με `origin` κάθε γραμμή λέει από πού έρχεται η τιμή
 * της και, όταν είναι «Εδώ», προσφέρει «Επαναφορά». Με `pick` (εμφάνιση καμπάνιας) κάθε prop ανοίγει μόνο αν η καμπάνια το ορίζει.
 */
export function PropsPanel({ d, onChange, paths, origin, onReset, pick, onSticker }: {
  d: BannerDesign; onChange: (p: BannerProps) => void; paths?: string[];
  origin?: (path: string) => PropOrigin | null; onReset?: (path: string) => void;
  pick?: { on: (path: string) => boolean; set: (path: string, on: boolean) => void };
  onSticker?: (p: StickerParams | null) => void;
}) {
  const uid = useId();
  const row = (s: PropSpec): ReactNode => {
    const lid = `${uid}-${s.path}`, o = origin?.(s.path) ?? null, picked = !pick || pick.on(s.path);
    // μικρά controls σε μία γραμμή με την ετικέτα (πυκνή φόρμα)· τα μεγάλα (κείμενο, εικόνα, επιλογές, sticker) από κάτω
    const inline = picked && !pick && (s.kind === "color" || s.kind === "number" || s.kind === "toggle");
    const control = picked ? <Control s={s} v={getProp(d, s.path)} set={(v) => onChange({ [s.path]: v })} labelId={lid} onSticker={onSticker} /> : <span className="text-eu-muted text-[length:var(--fs-13)]">Όπως το έχει το σχέδιο κάθε banner.</span>;
    return (
      <div key={s.path} className={`grid gap-1 min-w-0 rounded-xl px-2.5 py-1.5 ${o === "here" ? "bg-eu-amber/[0.07] ring-1 ring-eu-amber/30" : "bg-eu-surface"}`}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-h-7">
          <span id={lid} className="font-bold text-eu-ink-2 text-[length:var(--fs-13)]">{s.label}</span>
          {o && <OriginTag origin={o} />}
          {o === "here" && onReset && <button type="button" onClick={() => onReset(s.path)} className={`${inline ? "" : "ml-auto "}inline-flex items-center gap-1 rounded-full px-2 min-h-7 font-bold text-eu-blue text-[length:var(--fs-12)] hover:bg-white cursor-pointer focus-visible:outline-2 focus-visible:outline-eu-blue`}><RotateCcw className="size-3.5" aria-hidden />Επαναφορά</button>}
          {pick && <label className="ml-auto inline-flex items-center gap-2 min-h-7 cursor-pointer text-eu-ink-2 text-[length:var(--fs-13)] font-bold"><input type="checkbox" checked={picked} onChange={(e) => pick.set(s.path, e.target.checked)} className="size-5 accent-eu-navy cursor-pointer" />Το ορίζει η καμπάνια</label>}
          {inline && <span className="ml-auto">{control}</span>}
        </div>
        {!inline && control}
        {picked && s.help && <span className="text-eu-muted text-[length:var(--fs-12)] leading-snug">{s.help}</span>}
      </div>
    );
  };
  const show = (s: PropSpec) => s.kind !== "hidden" && (!paths || paths.includes(s.path)) && (pick || !s.when || s.when(d));
  // μόνο η πρώτη ομάδα με περιεχόμενο ανοιχτή — οι άλλες ανοίγουν με ένα κλικ
  const firstKey = PROP_GROUPS.find((g) => BANNER_PROPS.some((s) => s.group === g.key && show(s)))?.key;
  return (
    <div className="grid gap-2 min-w-0">
      {PROP_GROUPS.map((g) => {
        const list = BANNER_PROPS.filter((s) => s.group === g.key && show(s));
        if (!list.length) return null;
        const here = origin ? list.filter((s) => origin(s.path) === "here").length : 0;
        return (
          <details key={g.key} open={g.key === firstKey} className="group rounded-2xl border border-eu-line bg-white">
            <summary className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-4 min-h-12 cursor-pointer list-none [&::-webkit-details-marker]:hidden focus-visible:outline-2 focus-visible:outline-eu-blue rounded-2xl">
              <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">{g.label}</h3>
              <span className="text-eu-muted text-[length:var(--fs-13)]">{g.help}</span>
              {here > 0 && <span className="rounded-full bg-eu-amber/15 px-2 py-0.5 font-bold text-eu-ink text-[length:var(--fs-11)]">{here} εδώ</span>}
              <span aria-hidden className="ml-auto text-eu-muted text-[length:var(--fs-13)] group-open:rotate-180 transition-transform">▾</span>
            </summary>
            <div className="grid gap-1.5 px-2 pb-2">{list.map(row)}</div>
          </details>
        );
      })}
    </div>
  );
}
