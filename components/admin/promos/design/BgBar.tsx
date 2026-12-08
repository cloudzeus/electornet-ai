"use client";
import { useEffect, useRef, useState } from "react";
import { BANNER_ANIMS, BG_FITS, BG_ZOOMS, type BgZoom, type BannerDesign } from "@/lib/promo/banner-design";
import { frameZoom } from "@/lib/promo/bg-frame";
import { ImageUrlField } from "../ImageUrlField";

/** Πόση μεγέθυνση κρύβει το περιθώριο που έχει η εικόνα μέσα στο αρχείο της· null = δεν έχει ή δεν διαβάζεται. */
async function frameOf(url: string): Promise<BgZoom | null> {
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = url;
    await img.decode();
    const k = Math.min(1, 400 / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const ctx = cv.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    return frameZoom(ctx.getImageData(0, 0, w, h).data, w, h);
  } catch { return null; }
}

/** Το φόντο του banner σε μία γραμμή, δίπλα στον καμβά: χρώμα, εικόνα, μεγέθυνση, κίνηση.
 * Εικόνα με δικό της περιθώριο (λευκό πλαίσιο μέσα στο αρχείο): νέα εικόνα μεγεθύνεται μόνη της· σε ήδη σωσμένη βγαίνει κουμπί. */
export function BgBar({ bg, onChange, posts = false }: { bg: BannerDesign["bg"]; onChange: (p: Partial<BannerDesign["bg"]>) => void; /** σχέδιο με κάρτες προϊόντων: η εικόνα μπαίνει σε κάθε κάρτα ή σε όλο το banner */ posts?: boolean }) {
  const [need, setNeed] = useState<{ url: string; zoom: BgZoom } | null>(null);
  const prev = useRef(bg.image), change = useRef(onChange);
  useEffect(() => { change.current = onChange; });
  useEffect(() => {
    // «νέα εικόνα» = άλλαξε όσο είναι ανοιχτή η σελίδα (όχι το πρώτο άνοιγμα, ούτε η διπλή εκτέλεση του dev)
    const url = bg.image, picked = prev.current !== url;
    prev.current = url;
    if (!url) return;
    let on = true;
    void frameOf(url).then((zoom) => { if (!on || !zoom) return; setNeed({ url, zoom }); if (picked) change.current({ zoom }); });
    return () => { on = false; };
  }, [bg.image]);
  const fill = need && need.url === bg.image && need.zoom > (bg.zoom ?? 100) ? need.zoom : null;
  return (
    <div data-help="bd.bg" className="grid gap-2.5 rounded-xl bg-eu-surface p-3 text-[length:var(--fs-13)]">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
        <label className="inline-flex items-center gap-2 font-bold text-eu-ink">Background
          <input type="color" aria-label="Χρώμα background" value={bg.color} onChange={(e) => onChange({ color: e.target.value })} className="size-10 rounded-lg border-2 border-eu-line bg-white p-0.5 cursor-pointer" />
        </label>
        <ImageUrlField hideLabel noCutout label="Εικόνα background" value={bg.image ?? ""} onChange={(v) => onChange({ image: v || null })} />
      </div>
      <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(9.5rem,1fr))]">
        {bg.image && <label className="grid gap-1 font-bold text-eu-ink-2">Μεγέθυνση
          <select data-help="bd.bg-zoom" value={bg.zoom ?? 100} onChange={(e) => onChange({ zoom: Number(e.target.value) as BgZoom })} className="w-full rounded-xl border-2 border-eu-line bg-white pl-3 pr-8 min-h-10 font-bold text-eu-ink cursor-pointer">
            {BG_ZOOMS.map((z) => <option key={z} value={z}>{z} %</option>)}
          </select>
        </label>}
        {bg.image && <label className="grid gap-1 font-bold text-eu-ink-2">Γέμισμα
          <select data-help="bd.bg-fit" value={bg.fit ?? "cover"} onChange={(e) => onChange({ fit: e.target.value === "cover" ? undefined : (e.target.value as "fill" | "contain") })} className="w-full rounded-xl border-2 border-eu-line bg-white pl-3 pr-8 min-h-10 font-bold text-eu-ink cursor-pointer">
            {BG_FITS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
          </select>
        </label>}
        {bg.image && posts && <label className="grid gap-1 font-bold text-eu-ink-2">Η εικόνα μπαίνει σε
          <select data-help="bd.bg-scope" value={bg.scope ?? "tile"} onChange={(e) => onChange({ scope: e.target.value === "banner" ? "banner" : undefined })} className="w-full rounded-xl border-2 border-eu-line bg-white pl-3 pr-8 min-h-10 font-bold text-eu-ink cursor-pointer">
            <option value="tile">Κάθε κάρτα</option><option value="banner">Όλο το banner</option>
          </select>
        </label>}
        <label className="grid gap-1 font-bold text-eu-ink-2">Κίνηση φόντου
          <select value={bg.anim} onChange={(e) => onChange({ anim: e.target.value as BannerDesign["bg"]["anim"] })} className="w-full rounded-xl border-2 border-eu-line bg-white pl-3 pr-8 min-h-10 font-bold text-eu-ink cursor-pointer">
            {BANNER_ANIMS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
          </select>
        </label>
      </div>
      {fill && <p role="status" className="m-0 flex flex-wrap items-center gap-2 rounded-lg bg-eu-yellow/25 px-3 py-2 text-eu-ink">
        <span className="flex-1 basis-56">Η εικόνα έχει περιθώριο γύρω γύρω μέσα στο αρχείο της, γι' αυτό δεν γεμίζει το banner.</span>
        <button type="button" onClick={() => onChange({ zoom: fill })} className="rounded-full bg-eu-navy text-white px-4 min-h-10 font-extrabold hover:bg-eu-blue cursor-pointer">Γέμισε το πλαίσιο</button>
      </p>}
    </div>
  );
}
