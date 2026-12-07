"use client";

import { useId, type ReactNode } from "react";
import { FolderKanban, LayoutTemplate, MapPin, Minus, Plus, RotateCcw } from "lucide-react";
import type { BannerDesign } from "@/lib/promo/banner-design";
import { BANNER_PROPS, ORIGIN_LABEL, PROP_GROUPS, getProp, type BannerProps, type PropOrigin, type PropSpec, type PropValue } from "@/lib/promo/banner-props";
import type { StickerParams } from "@/lib/stickers/model";
import { StickerPicker } from "@/components/admin/stickers/StickerPicker";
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
  if (s.kind === "image") return <ImageUrlField hideLabel label={s.label} value={String(v ?? "")} onChange={(x) => set(x || null)} />;
  if (s.kind === "sticker") return (
    <details className="group rounded-xl border-2 border-eu-line bg-white">
      <summary className="flex items-center gap-2 px-3 min-h-11 cursor-pointer font-bold text-eu-ink-2 text-[length:var(--fs-14)]">{v ? <>Sticker: <span className="font-mono font-normal">{String(v)}</span></> : "Χωρίς sticker"}<span className="ml-auto text-eu-blue text-[length:var(--fs-13)] group-open:hidden">Αλλαγή</span><span className="ml-auto text-eu-blue text-[length:var(--fs-13)] hidden group-open:inline">Κλείσιμο</span></summary>
      <div className="border-t border-eu-line p-2.5"><StickerPicker value={v ? String(v) : null} onChange={(k, o) => { set(k); onSticker?.(o?.params ?? null); }} /></div>
    </details>
  );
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
