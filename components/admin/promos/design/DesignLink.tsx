"use client";

import Link from "next/link";
import { useState } from "react";
import { ExternalLink, FolderKanban, LayoutTemplate, MapPin, RotateCcw, SlidersHorizontal, Sparkles } from "lucide-react";
import type { BannerDesign } from "@/lib/promo/banner-design";
import { BANNER_PROPS, applyProps, baseProps, propOrigin, withoutDesign, type BannerProps, type PropOrigin } from "@/lib/promo/banner-props";
import type { StickerParams } from "@/lib/stickers/model";
import { stickerParamsAction } from "@/app/admin/(shell)/prosfores/actions";
import { PropsPanel } from "./PropsPanel";
import { CopyProps, PasteProps } from "./PropsClipboard";
import { Modal, btn, btnPrimary } from "./ui";

export interface LinkDesign { key: string; name: string; builtIn: boolean; design: BannerDesign }

/**
 * Η γραμμή «Σχέδιο» στον editor ενός banner ζώνης: ποιο κοινό σχέδιο ακολουθεί, πόσα props έρχονται από το σχέδιο, από την
 * καμπάνια και πόσα έχουν αλλάξει μόνο εδώ· «Props του banner» τα δείχνει ένα-ένα με «Επαναφορά», και εδώ γίνεται η αντιγραφή
 * και η επικόλληση props. Όλα αλλάζουν το banner στην οθόνη· γράφονται με το «Αποθήκευση» του editor.
 */
export function DesignLink({ d, bannerId, designs, look, campaign, onChange, onSticker }: { d: BannerDesign; bannerId: string | null; designs: LinkDesign[]; look: BannerProps; campaign: string | null; onChange: (d: BannerDesign) => void; onSticker: (p: StickerParams | null) => void }) {
  const [open, setOpen] = useState(false);
  const lib = designs.find((x) => x.key === d.designKey) ?? null;
  const base = lib ? baseProps(lib.design, look) : null;
  const origin = (path: string): PropOrigin | null => (base ? propOrigin(d, base, look, path) : null);
  const n: Record<PropOrigin, number> = { design: 0, campaign: 0, here: 0 };
  if (base) for (const s of BANNER_PROPS) if (s.kind === "hidden" ? origin(s.path) === "here" : !s.when || s.when(d)) n[origin(s.path)!]++;
  const apply = (p: BannerProps) => { const next = applyProps(d, p); onChange(next); if ("stickerKey" in p && next.stickerKey !== d.stickerKey) void stickerParamsAction(next.stickerKey).then(onSticker).catch(() => {}); };
  const link = (key: string) => onChange(key ? { ...d, designKey: key } : withoutDesign(d));
  const chip = "inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold text-[length:var(--fs-12)]";
  return (
    <section data-help="banner.design" aria-label="Σχέδιο του banner" className="grid gap-2 rounded-xl border border-eu-line bg-white p-3">
      <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
        <label className="grid gap-0.5 basis-72 min-w-0 font-bold text-eu-ink-2 text-[length:var(--fs-13)]"><span className="inline-flex items-center gap-1.5"><LayoutTemplate className="size-4" aria-hidden />Ακολουθεί το σχέδιο</span>
          <select value={lib?.key ?? ""} onChange={(e) => link(e.target.value)} className="w-full rounded-xl border-2 border-eu-line bg-white px-3 min-h-11 font-normal text-eu-ink text-[length:var(--fs-15)] cursor-pointer focus-visible:border-eu-blue outline-none">
            <option value="">Κανένα (μόνο του)</option>
            <optgroup label="Τα σχέδιά μας">{designs.filter((x) => !x.builtIn).map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</optgroup>
            <optgroup label="Έτοιμα">{designs.filter((x) => x.builtIn).map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</optgroup>
          </select>
        </label>
        {lib && (
          <div className="flex flex-wrap items-center gap-1.5 min-h-11" aria-label="Από πού έρχονται τα props">
            <span className={`${chip} bg-eu-surface-2 text-eu-ink-3`}><LayoutTemplate className="size-3.5" aria-hidden />{n.design} από το σχέδιο</span>
            {campaign && <span className={`${chip} bg-eu-chip text-eu-navy`}><FolderKanban className="size-3.5" aria-hidden />{n.campaign} από την καμπάνια</span>}
            <span className={`${chip} ${n.here ? "bg-eu-amber/15 text-eu-ink" : "bg-eu-surface-2 text-eu-muted"}`}><MapPin className="size-3.5" aria-hidden />{n.here} μόνο εδώ</span>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 ml-auto">
          {lib && <button type="button" onClick={() => setOpen(true)} className={btn}><SlidersHorizontal className="size-4" aria-hidden />Props του banner</button>}
          <CopyProps d={d} />
          <PasteProps d={d} onApply={apply} locked={lib ? Object.keys(look) : []} />
        </div>
      </div>
      <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-eu-ink-3 text-[length:var(--fs-13)] leading-snug">
        {lib ? <>Η αλλαγή σχεδίου εδώ δεν αλλάζει την εμφάνιση του banner· ό,τι διαφέρει μετριέται «μόνο εδώ».{campaign && <span>Καμπάνια: <b className="text-eu-ink-2">{campaign}</b></span>}<Link href={`/admin/prosfores/banner-design/${encodeURIComponent(lib.key)}`} className="inline-flex items-center gap-1 font-bold text-eu-blue hover:underline">Άνοιγμα σχεδίου<ExternalLink className="size-3.5" aria-hidden /></Link></>
          : <>Δεν ακολουθεί σχέδιο: αλλαγές σε σχέδια και στην εμφάνιση της καμπάνιας δεν το αγγίζουν. Διάλεξε σχέδιο{bannerId ? <> ή <Link href={`/admin/prosfores/banner-design/new?from=${encodeURIComponent(`b:${bannerId}`)}`} className="inline-flex items-center gap-1 font-bold text-eu-blue hover:underline"><Sparkles className="size-3.5" aria-hidden />κάνε σχέδιο αυτό το banner</Link></> : ""}</>}
      </p>
      {lib && base && (
        <Modal open={open} onClose={() => setOpen(false)} wide title="Props του banner" lead={<>Κάθε γραμμή λέει από πού έρχεται η τιμή: <b>Σχέδιο</b> («{lib.name}»), <b>Καμπάνια</b> ή <b>Εδώ</b>. Ό,τι αλλάξεις γίνεται «Εδώ» και δεν το πειράζουν μελλοντικές αλλαγές στο σχέδιο.</>}
          footer={<>{n.here > 0 && <button type="button" onClick={() => apply(base)} className={btn}><RotateCcw className="size-4" aria-hidden />Όλα όπως το σχέδιο ({n.here})</button>}<button type="button" onClick={() => setOpen(false)} className={btnPrimary}>Έτοιμο</button></>}>
          <div data-help="banner.props"><PropsPanel d={d} onChange={apply} origin={origin} onReset={(p) => apply({ [p]: base[p] })} onSticker={onSticker} /></div>
        </Modal>
      )}
    </section>
  );
}
