"use client";
import { BANNER_ANIMS, type BannerDesign } from "@/lib/promo/banner-design";
import { ImageUrlField } from "../ImageUrlField";

/** Το φόντο του banner σε μία γραμμή, δίπλα στον καμβά: χρώμα, εικόνα, κίνηση. Οι λεπτές ρυθμίσεις (θέση, μεγέθυνση) μένουν στις «Περισσότερες ρυθμίσεις». */
export function BgBar({ bg, onChange }: { bg: BannerDesign["bg"]; onChange: (p: Partial<BannerDesign["bg"]>) => void }) {
  return (
    <div data-help="bd.bg" className="grid gap-2 rounded-xl bg-eu-surface p-2.5 @2xl:grid-cols-[auto_minmax(0,1fr)_auto] @2xl:items-center text-[length:var(--fs-13)]">
      <label className="inline-flex items-center gap-2 font-bold text-eu-ink">Background <span className="font-normal text-eu-muted">όλο το banner</span>
        <input type="color" aria-label="Χρώμα background" value={bg.color} onChange={(e) => onChange({ color: e.target.value })} className="size-9 rounded-lg border-2 border-eu-line bg-white p-0.5 cursor-pointer" />
      </label>
      <ImageUrlField hideLabel label="Εικόνα background" value={bg.image ?? ""} onChange={(v) => onChange({ image: v || null })} />
      <label className="inline-flex items-center gap-2 font-bold text-eu-ink-2">Κίνηση
        <select value={bg.anim} onChange={(e) => onChange({ anim: e.target.value as BannerDesign["bg"]["anim"] })} className="rounded-full border-2 border-eu-line bg-white pl-3 pr-8 min-h-10 font-bold text-eu-ink cursor-pointer">
          {BANNER_ANIMS.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
        </select>
      </label>
    </div>
  );
}
