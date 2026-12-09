"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Info, Undo2 } from "lucide-react";
import { sectionDef, type HomeSection, type SectionField } from "@/lib/cms/home-sections";
import { LinkField, StringList, Txt } from "./brand/fields";
import { CategoryCellsField } from "./CategoryCellsField";
import { DealsSourceField, HeroInfoField } from "./HomeInfoFields";
import { TickerItemsField } from "./TickerItemsField";
import { ServiceCellsField } from "./ServiceCellsField";
import { FactsField } from "./FactsField";
import { CampaignsField } from "./CampaignsField";
import { OrderToggleField } from "./OrderToggleField";
import { ListChecks } from "lucide-react";
import { StripBannerField } from "./StripBanner";
import { ImageUrlField } from "@/components/admin/promos/ImageUrlField";


/** Φόρμα των ρυθμίσεων μιας ενότητας της αρχικής (κείμενα, πλήθος, καμπάνιες) — τιμή = αλλαγή του διαχειριστή ή η προεπιλογή. */
export function SectionFields({ s, set }: { s: HomeSection; set: (props: Record<string, unknown>) => void }) {
  const d = sectionDef(s.id)!;
  const base = (d.widget?.props ?? {}) as Record<string, unknown>;
  const val = (k: string) => (s.props && k in s.props ? s.props[k] : k === "limit" && d.widget?.query?.limit ? d.widget.query.limit : base[k]);
  const put = (k: string, v: unknown) => set({ ...(s.props ?? {}), [k]: v });
  const field = (f: SectionField) => {
    switch (f.kind) {
      case "text": return <Txt key={f.key} label={f.label} value={String(val(f.key) ?? "")} onChange={(v) => put(f.key, v)} help={f.help} max={f.max} />;
      case "number": {
        const raw = Number(val(f.key) ?? f.min);
        const shown = f.key === "intervalMs" ? Math.round(raw >= 100 ? raw / 1000 : raw) : raw;
        return (
          <label key={f.key} className="grid gap-1 min-w-0">
            <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">{f.label}{f.unit ? ` (${f.unit})` : ""}</span>
            <input type="number" inputMode="numeric" min={f.min} max={f.max} value={shown} onChange={(e) => { const n = Math.min(f.max, Math.max(f.min, Number(e.target.value) || f.min)); put(f.key, n); }} className="w-full max-w-[10rem] rounded-xl border-2 border-eu-line px-3 min-h-12 md:min-h-10 text-[length:var(--fs-16)] bg-white tabular-nums" />
            {f.help && <span className="text-eu-muted text-[length:var(--fs-13)]">{f.help}</span>}
          </label>
        );
      }
      case "lines": return <StringList key={f.key} label={f.label} help={f.help} items={((val(f.key) as string[] | undefined) ?? []).map(String)} onChange={(v) => put(f.key, v)} max={f.max} addLabel="Νέο μήνυμα" />;
      case "link": {
        const l = (val(f.key) as { label?: string; href?: string } | undefined) ?? {};
        return (
          <div key={f.key} className="grid gap-3">
            <Txt label={`${f.label} · κείμενο`} value={l.label ?? ""} onChange={(v) => put(f.key, { ...l, label: v })} max={40} />
            <LinkField label={`${f.label} · σύνδεσμος`} value={l.href ?? ""} onChange={(v) => put(f.key, { ...l, href: v })} />
          </div>
        );
      }
      case "color": {
        const cur = typeof val(f.key) === "string" && /^#[0-9a-f]{6}$/i.test(val(f.key) as string) ? (val(f.key) as string) : "";
        return (
          <div key={f.key} className="grid gap-1 min-w-0">
            <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">{f.label}</span>
            <div className="flex flex-wrap items-center gap-2">
              <input type="color" aria-label={f.label} value={cur || "#122a58"} onChange={(e) => put(f.key, e.target.value)} className="size-11 rounded-lg border-2 border-eu-line bg-white p-0.5 cursor-pointer" />
              <span className="font-mono text-eu-ink-2 text-[length:var(--fs-13)]">{cur || "προεπιλογή"}</span>
              {cur && <button type="button" onClick={() => put(f.key, undefined)} className="rounded-full border border-eu-line px-3 min-h-11 md:min-h-9 font-bold text-eu-ink-2 text-[length:var(--fs-13)] hover:bg-eu-surface">Προεπιλογή</button>}
            </div>
            {f.help && <span className="text-eu-muted text-[length:var(--fs-13)]">{f.help}</span>}
          </div>
        );
      }
      case "image": return <ImageUrlField key={f.key} label={f.label} value={String(val(f.key) ?? "")} onChange={(v) => put(f.key, v || undefined)} help={f.help} />;
      case "choice": {
        const cur = String(val(f.key) ?? "");
        return (
          <fieldset key={f.key} className="m-0 p-0 border-0 grid gap-1.5 min-w-0">
            <legend className="font-bold text-eu-ink text-[length:var(--fs-14)] mb-1">{f.label}</legend>
            <div className="flex flex-wrap gap-1.5">{f.options.map((o) => <button key={o.value} type="button" aria-pressed={cur === o.value} onClick={() => put(f.key, o.value || undefined)} className={`rounded-xl border-2 px-3 min-h-11 md:min-h-9 font-bold text-[length:var(--fs-14)] ${cur === o.value ? "border-eu-navy bg-eu-chip text-eu-navy" : "border-eu-line text-eu-ink-2 hover:border-eu-navy/50"}`}>{o.label}</button>)}</div>
            <span className="text-eu-muted text-[length:var(--fs-13)]">{f.options.find((o) => o.value === cur)?.help ?? f.help}</span>
          </fieldset>
        );
      }
      case "order-toggle": return <OrderToggleField key={f.key} source={f.source} value={val(f.key)} onChange={(v) => put(f.key, v)} label={f.label} />;
      case "service-cells": return <ServiceCellsField key={f.key} props={s.props} set={(patch) => set({ ...(s.props ?? {}), ...patch })} label={f.label} />;
      case "facts": return <FactsField key={f.key} props={s.props} set={(patch) => set({ ...(s.props ?? {}), ...patch })} label={f.label} help={f.help} />;
      case "ticker-items": return <TickerItemsField key={f.key} value={val(f.key)} onChange={(v) => put(f.key, v)} label={f.label} help={f.help} max={f.max} />;
      case "deals-source": return <DealsSourceField key={f.key} props={s.props} set={(patch) => set({ ...(s.props ?? {}), ...patch })} />;
      case "hero-info": return <HeroInfoField key={f.key} />;
      case "category-cells": return <CategoryCellsField key={f.key} props={s.props} set={(patch) => set({ ...(s.props ?? {}), ...patch })} label={f.label} help={f.help} />;
      case "campaigns": return <CampaignsField key={f.key} value={val(f.key)} onChange={(l) => put(f.key, l)} label={f.label} help={f.help} />;
    }
  };
  return (
    <div className="grid gap-4">
      {d.how.length > 0 && <HowBox id={s.id} steps={d.how} />}
      {s.id === "ad-strip" && <StripBannerField />}
      {d.managedAt && s.id !== "hero" && s.id !== "ad-strip" && <p className="m-0 inline-flex items-start gap-2 rounded-xl bg-eu-surface px-3 py-2 text-eu-ink-2 text-[length:var(--fs-14)]"><Info className="size-4 mt-0.5 shrink-0 text-eu-blue" aria-hidden /><span>Το περιεχόμενο ρυθμίζεται στο <a href={d.managedAt.href} className="text-eu-blue underline font-bold">{d.managedAt.label}</a>.</span></p>}
      {d.fields.length ? d.fields.map(field) : !d.managedAt && <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">Αυτή η ενότητα ενημερώνεται αυτόματα — δεν έχει κείμενα για ρύθμιση. Από το «Πότε & σε ποιους» ορίζεις πού και πότε εμφανίζεται.</p>}
      {s.props && Object.keys(s.props).length > 0 && <button type="button" onClick={() => set({})} className="justify-self-start inline-flex items-center gap-1.5 rounded-full border border-eu-line px-3 min-h-11 md:min-h-9 font-bold text-eu-ink-2 text-[length:var(--fs-13)] hover:bg-eu-surface"><Undo2 className="size-3.5" aria-hidden /> Επαναφορά στις αρχικές ρυθμίσεις</button>}
    </div>
  );
}

/** «Πώς το αλλάζω»: ανοιχτό την πρώτη φορά για κάθε ενότητα· μετά μένει κλειστό (ανοίγει με ένα πάτημα). */
const SEEN = "home.how.seen";
/** όσα είδε σε αυτή την επίσκεψη μένουν ανοιχτά μέχρι να ξαναφορτώσει τη σελίδα */
const SHOWN = new Set<string>();
function HowBox({ id, steps }: { id: string; steps: string[] }) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    try {
      const seen = new Set<string>(JSON.parse(localStorage.getItem(SEEN) ?? "[]"));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- η μνήμη ζει μόνο στον browser
      if (seen.has(id) && !SHOWN.has(id)) setOpen(false); else { SHOWN.add(id); seen.add(id); localStorage.setItem(SEEN, JSON.stringify([...seen])); }
    } catch { /* χωρίς localStorage: μένει ανοιχτό */ }
  }, [id]);
  return (
    <details open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)} className="group rounded-xl bg-eu-chip/60">
      <summary className="list-none cursor-pointer flex items-center gap-1.5 px-3 min-h-11 md:min-h-9 font-extrabold text-eu-navy text-[length:var(--fs-13)] uppercase tracking-wide"><ListChecks className="size-4" aria-hidden /> Πώς το αλλάζω<ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180" aria-hidden /></summary>
      <ol className="m-0 pl-8 pr-3 pb-2.5 grid gap-1 text-eu-ink-2 text-[length:var(--fs-14)] leading-snug">{steps.map((h, i) => <li key={i}>{h}</li>)}</ol>
    </details>
  );
}
