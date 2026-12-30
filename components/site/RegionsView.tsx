import type { ReactNode } from "react";
import { GripVertical, Lock, Plus } from "lucide-react";
import type { BrandBlock, BrandTheme } from "@/lib/cms/brand-store";
import { BLOCK_INFO } from "@/lib/cms/blocks-catalog";
import { colsOf, LAYOUTS, zoneKey, type Region, type RegionLayout } from "@/lib/cms/custom-pages-core";
import { renderBlock, type BlockData } from "@/lib/cms/blocks-render";
import { BrandFrame } from "@/components/brand/BrandFrame";

// σε κινητό οι στήλες μπαίνουν η μία κάτω από την άλλη· το πλάτος μετριέται στη σελίδα (eu-container), όχι στην οθόνη
const GRID: Record<RegionLayout, string> = {
  "1": "",
  "1-1": "@lg:grid-cols-2",
  "2-1": "@lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]",
  "1-2": "@lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]",
  "1-1-1": "@lg:grid-cols-3",
  "1-1-1-1": "@lg:grid-cols-2 @4xl:grid-cols-4",
};
const VALIGN = { top: "items-start", center: "items-center", bottom: "items-end", stretch: "items-stretch" };
const GAP = { m: "gap-6", s: "gap-3", l: "gap-10" };
const BG = { none: "", grey: "eu-region-bg bg-eu-surface", blue: "eu-region-bg bg-eu-chip", yellow: "eu-region-bg bg-eu-yellow/15" };
// αέρας πάνω-κάτω: σε περιοχή με στήλες τον δίνει το πλέγμα· με μία στήλη τα components έχουν ήδη τον δικό τους
const PAD_COLS = { m: "py-4", s: "py-1", l: "py-10" };
const PAD_ONE = { m: "", s: "eu-zone-snug", l: "py-8" };
// «πρώτα η τελευταία στήλη» στο κινητό: η στήλη c από n παίρνει σειρά n − c
const ORDER = ["", "@max-lg:order-1", "@max-lg:order-2", "@max-lg:order-3", "@max-lg:order-4"];

const tab = "px-2 py-0.5 font-bold text-white text-[length:var(--fs-13)] leading-snug";

/**
 * Οι ΠΕΡΙΟΧΕΣ μιας σελίδας από πάνω προς τα κάτω, κάθε περιοχή με τις στήλες της — ίδιες σε κάθε είδος σελίδας (δικές σου,
 * μάρκας, Wellness). `fixed` = τα σταθερά κομμάτια του είδους (π.χ. hero), ήδη ζωγραφισμένα, στη θέση που έχουν στις περιοχές.
 * Περιοχή χωρίς ενεργό component δεν βγάζει τίποτα στους επισκέπτες. `design` (ο καμβάς του editor, μόνο για προσωπικό): κάθε
 * περιοχή, στήλη και component σημαδεμένο με data-pick («region:…», «zone:…», «blk:…», «add:…», «newregion:…», «lay:…») και
 * ορατά τα όρια των στηλών — τα κλικ τα πιάνει ο editor (Designer).
 */
export function RegionsView({ regions, blocks, d, design, theme, brandName, fixed = {} }: {
  regions: Region[]; /** μόνο τα ενεργά */ blocks: BrandBlock[]; d: BlockData; design: boolean; theme: BrandTheme; brandName: string; fixed?: Record<string, ReactNode>;
}) {
  const newRegion = (after: string) => design && (
    <button type="button" data-pick={`newregion:${after}`} className="flex w-full items-center justify-center gap-1.5 h-9 my-1 rounded-lg border border-dashed border-eu-ink-3/40 bg-white text-eu-ink-3 font-bold text-[length:var(--fs-14)] hover:border-eu-navy hover:text-eu-navy"><Plus className="size-4" aria-hidden />Νέα περιοχή εδώ</button>
  );
  /** Η ετικέτα μιας περιοχής στον καμβά: λαβή για σύρσιμο με το όνομά της και, αν δέχεται components, οι στήλες της με ένα πάτημα. */
  const head = (r: Region) => (
    <span className="absolute z-10 top-0 left-0 flex items-stretch rounded-br-lg overflow-hidden bg-eu-navy/85">
      <span data-rdrag="" title="Σύρε για να πας την περιοχή πιο πάνω ή πιο κάτω" className={`${tab} cursor-grab inline-flex items-center gap-0.5 pl-0.5 hover:bg-eu-navy`}><GripVertical className="size-4" aria-hidden />{r.name}{r.fixed && <><Lock className="size-3.5 ml-1" aria-hidden /><span className="font-normal">σταθερό κομμάτι</span></>}</span>
      {!r.fixed && (
        <span role="group" aria-label="Στήλες της περιοχής" className="flex items-center gap-0.5 pl-1.5 pr-1 border-l border-white/30">
          <span className="text-white font-bold text-[length:var(--fs-12)] mr-0.5">Στήλες</span>
          {LAYOUTS.map((l) => (
            <button key={l.key} type="button" data-pick={`lay:${r.id}:${l.key}`} aria-pressed={r.layout === l.key} aria-label={l.label} title={l.label} className={`flex gap-px w-7 h-4 p-[3px] rounded-[3px] ${r.layout === l.key ? "bg-white text-eu-navy" : "text-white/60 hover:bg-white/25 hover:text-white"}`}>
              {l.cols.map((w, k) => <span key={k} className={`${w > 1 ? "grow-[2]" : "grow"} basis-0 rounded-[1px] bg-current`} />)}
            </button>
          ))}
        </span>
      )}
    </span>
  );
  const region = (r: Region) => {
    if (r.fixed) {
      const node = fixed[r.fixed];
      if (!design) return node ?? null;
      return (
        <section key={r.id} aria-label={r.name} data-pick={`region:${r.id}`} className="relative pt-7 outline-1 outline-dashed -outline-offset-1 outline-eu-navy/40">
          {head(r)}
          {node || <div className="flex items-center justify-center min-h-20 p-3 bg-eu-surface text-eu-ink-3 text-center text-[length:var(--fs-14)]">{r.name}: δεν έχει ακόμη τι να δείξει. Πάτα εδώ και συμπλήρωσέ το δεξιά.</div>}
        </section>
      );
    }
    const cols = colsOf(r), many = cols.length > 1;
    const cells = cols.map((_, c) => blocks.filter((b) => b.zone === zoneKey(r.id, c)));
    if (!design && cells.every((x) => !x.length)) return null;
    const cell = (c: number) => {
      const z = zoneKey(r.id, c);
      const order = r.mobile === "reverse" ? ORDER[cols.length - c] : "";
      if (!design) return (
        <div key={z} className={`${many ? "eu-zone-tight min-w-0" : ""} ${order}`}>
          {cells[c].length > 0 && <BrandFrame theme={theme}>{cells[c].map((b) => <div key={b.id} data-blk="">{renderBlock(b, d, { brandName })}</div>)}</BrandFrame>}
        </div>
      );
      return (
        <div key={z} data-pick={`zone:${z}`} className={`relative min-w-0 min-h-24 pb-12 outline-1 outline-dashed -outline-offset-1 outline-eu-blue/60 ${many ? "eu-zone-tight" : ""} ${order}`}>
          {many && <span className={`${tab} absolute z-10 top-0 right-0 pointer-events-none rounded-bl-lg bg-eu-blue/80`}>Στήλη {c + 1}</span>}
          <BrandFrame theme={theme}>
            {cells[c].map((b) => (
              <div key={b.id} data-blk="" data-pick={`blk:${b.id}`} className="relative group/blk">
                <span data-drag="" title="Σύρε για να το πας σε άλλη θέση ή στήλη" className="absolute z-10 top-1 left-1 hidden group-hover/blk:inline-flex items-center gap-0.5 cursor-grab rounded-md bg-eu-blue text-white pl-0.5 pr-2 py-1 font-bold text-[length:var(--fs-13)] leading-none shadow"><GripVertical className="size-4" aria-hidden />{BLOCK_INFO[b.type].label}</span>
                {renderBlock(b, d, { brandName })}
                {/* φαίνεται μόνο όταν το component δεν έβγαλε τίποτα (ακολουθεί αμέσως την ετικέτα): αλλιώς θα ήταν αόρατο στον καμβά */}
                <div className="hidden [[data-drag]+&]:flex items-center justify-center min-h-20 mx-1.5 my-1.5 rounded-lg bg-eu-surface text-eu-ink-3 text-center px-3 text-[length:var(--fs-14)]">{BLOCK_INFO[b.type].label}: δεν έχει ακόμη περιεχόμενο. Πάτα εδώ και συμπλήρωσέ το δεξιά.</div>
              </div>
            ))}
          </BrandFrame>
          <button type="button" data-pick={`add:${z}`} className="absolute bottom-1.5 inset-x-1.5 flex items-center justify-center gap-1.5 h-9 rounded-lg border border-dashed border-eu-blue/70 bg-white/90 text-eu-blue font-bold text-[length:var(--fs-14)] hover:bg-eu-chip"><Plus className="size-4" aria-hidden />{cells[c].length ? "Προσθήκη" : "Πρόσθεσε κείμενο, εικόνα, βίντεο ή έτοιμο component"}</button>
        </div>
      );
    };
    const body = many
      ? <div className={`eu-canvas eu-gutter grid grid-cols-1 ${GRID[r.layout]} ${GAP[r.gap ?? "m"]} ${VALIGN[r.valign ?? "top"]} ${PAD_COLS[r.pad ?? "m"]} ${design ? "pt-8" : ""}`}>{cols.map((_, c) => cell(c))}</div>
      : <div className={PAD_ONE[r.pad ?? "m"]}>{cell(0)}</div>;
    return (
      <section key={r.id} aria-label={r.name} data-pick={design ? `region:${r.id}` : undefined} className={`${BG[r.bg ?? "none"]} ${design ? "relative outline-1 outline-dashed -outline-offset-1 outline-eu-navy/40" : ""}`}>
        {design && head(r)}
        {body}
      </section>
    );
  };
  return (
    <>
      {newRegion("")}
      {regions.map((r) => { const n = region(r); return n || design ? <div key={r.id}>{n}{newRegion(r.id)}</div> : null; })}
    </>
  );
}
