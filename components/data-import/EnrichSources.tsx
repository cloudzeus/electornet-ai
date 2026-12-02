"use client";
import { useId } from "react";
import { LABELS_EL, type ImportLabels } from "./labels.el";

export type EnrichSource = { key: string; label: string; hint?: string };

const box = "size-[22px] mt-px shrink-0 accent-[var(--di-accent,var(--primary))] cursor-pointer";

/**
 * Πηγές συμπλήρωσης κενών (π.χ. Icecat / EPREL): ένα κύριο κουτάκι για όλες και ένα ανά πηγή. `value[key]` = ανοιχτή.
 * Το κύριο είναι τσεκαρισμένο όταν είναι όλες, «μισό» όταν είναι μερικές.
 */
export function EnrichSources({ sources, value, onChange, title, hint, labels = LABELS_EL }: {
  sources: EnrichSource[]; value: Record<string, boolean>; onChange: (v: Record<string, boolean>) => void; title?: string; hint?: string; labels?: ImportLabels;
}) {
  const id = useId();
  const on = sources.filter((s) => value[s.key]).length;
  const all = (v: boolean) => onChange(Object.fromEntries(sources.map((s) => [s.key, v])));
  return (
    <fieldset className="m-0 grid gap-3 rounded-[14px] border bg-background p-5 @max-2xl:p-4 min-w-0">
      <legend className="sr-only">{title ?? labels.enrich.title}</legend>
      <label htmlFor={`${id}-all`} className="flex gap-3 items-start min-h-11 cursor-pointer">
        <input id={`${id}-all`} type="checkbox" className={box} checked={on === sources.length && on > 0} ref={(el) => { if (el) el.indeterminate = on > 0 && on < sources.length; }} onChange={(e) => all(e.target.checked)} />
        <span className="grid gap-0.5 min-w-0">
          <span className="font-semibold text-foreground text-[length:var(--fs-16)]">{title ?? labels.enrich.title}</span>
          <span className="text-muted-foreground text-[length:var(--fs-14)]">{hint ?? labels.enrich.hint}</span>
        </span>
      </label>
      <div className="flex flex-wrap gap-x-8 gap-y-2 pl-[34px] @max-2xl:pl-0 @max-2xl:flex-col">
        {sources.map((s) => (
          <label key={s.key} className="flex gap-3 items-start min-h-11 cursor-pointer flex-[1_1_240px] @max-2xl:flex-none">
            <input type="checkbox" className={box} checked={!!value[s.key]} onChange={(e) => onChange({ ...value, [s.key]: e.target.checked })} />
            <span className="grid gap-0.5 min-w-0">
              <span className="font-semibold text-foreground text-[length:var(--fs-15)]">{s.label}</span>
              {s.hint && <span className="text-muted-foreground text-[length:var(--fs-14)]">{s.hint}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
