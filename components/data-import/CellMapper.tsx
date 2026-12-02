"use client";
import { useState } from "react";
import { ListChecks } from "lucide-react";
import { ChoiceSelect, Tag, type Choice, type Tone } from "./ChoiceSelect";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";

/** Πώς βγήκε η πρόταση μιας ετικέτας (ίδια ονόματα με το `matchLabels` του lib/data-import). */
export type CellHow = "memory" | "exact" | "alias" | "similar";
/** Μία ετικέτα του κελιού: `key` = κανονικοποιημένη ετικέτα (κλειδί της αντιστοίχισης), πλήθος, δείγματα τιμών, πρόταση. */
export type CellLabel = { key: string; label: string; count: number; samples: string[]; suggestion?: { key: string; how: CellHow } };
/** Ομάδα (π.χ. ομάδα χαρακτηριστικών) με τις ετικέτες της και τους στόχους της. */
export type CellGroup = { key: string; title: string; labels: CellLabel[]; targets: Choice[] };

const HOW_TONE: Record<CellHow, Tone> = { memory: "memory", exact: "sure", alias: "sure", similar: "maybe" };
const SHOW = 30;

/**
 * Ετικέτες κελιού → στόχοι, ανά ομάδα. Η πρόταση φαίνεται με την πηγή της· η «παρόμοια» δεν εφαρμόζεται χωρίς «Δέξου».
 * `value`: ομάδα → κλειδί ετικέτας → κλειδί στόχου (ή extraChoice). Ό,τι λείπει από το `value` δεν αντιστοιχίστηκε.
 */
export function CellMapper({ help, groups, extraChoices, value, onChange, labels = LABELS_EL }: {
  /** κλειδί βοήθειας (data-help) */ help?: string;
  groups: CellGroup[]; /** ειδικές επιλογές για κάθε ετικέτα, π.χ. «Αγνόηση», «Στην περιγραφή» */ extraChoices: Choice[];
  value: Record<string, Record<string, string>>; onChange: (group: string, label: string, target: string) => void; labels?: ImportLabels;
}) {
  const L = labels.cells;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const all = groups.reduce((n, g) => n + g.labels.length, 0);
  const done = groups.reduce((n, g) => n + g.labels.filter((l) => value[g.key]?.[l.key]).length, 0);
  return (
    <div data-help={help} className="grid gap-3 min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h4 className="m-0 flex items-center gap-2 font-semibold text-foreground text-[length:var(--fs-18)]"><ListChecks className="size-[18px] text-[var(--di-accent,var(--primary))]" aria-hidden />{L.title}</h4>
        <span className="font-semibold text-[length:var(--fs-14)] tabular-nums" aria-live="polite">{fmt(L.counter, { done, all })}</span>
      </div>
      <p className="m-0 text-muted-foreground text-[length:var(--fs-14)] max-w-[70ch]">{L.hint}</p>
      {!all && <p className="m-0 text-muted-foreground text-[length:var(--fs-14)]">{L.empty}</p>}
      {groups.map((g) => {
        const sorted = [...g.labels].sort((a, b) => b.count - a.count), shown = open[g.key] ? sorted : sorted.slice(0, SHOW);
        const gDone = g.labels.filter((l) => value[g.key]?.[l.key]).length;
        const choices = [...g.targets, ...extraChoices];
        return (
          <section key={g.key} className="rounded-[14px] border bg-background min-w-0" aria-label={fmt(L.group, { g: g.title })}>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b">
              <b className="font-semibold text-foreground text-[length:var(--fs-15)] [overflow-wrap:anywhere]">{fmt(L.group, { g: g.title })}</b>
              <span className="text-muted-foreground text-[length:var(--fs-13)] tabular-nums">{fmt(L.groupCounter, { done: gDone, all: g.labels.length })}</span>
            </div>
            <ul className="m-0 p-0 list-none divide-y min-w-0">
              {shown.map((l) => {
                const v = value[g.key]?.[l.key] ?? "", s = l.suggestion, applied = !!s && v === s.key;
                const target = s ? choices.find((c) => c.key === s.key)?.label ?? s.key : "";
                return (
                  <li key={l.key} className="grid gap-2 px-4 py-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)] sm:items-center min-w-0">
                    <div className="grid gap-0.5 min-w-0">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                        <b className="font-semibold text-foreground text-[length:var(--fs-14)] [overflow-wrap:anywhere]">{l.label}</b>
                        <span className="text-muted-foreground text-[length:var(--fs-13)] tabular-nums">{l.count === 1 ? L.one : fmt(L.count, { n: l.count.toLocaleString("el-GR") })}</span>
                        {applied && <Tag tone={HOW_TONE[s.how]}>{L.how[s.how]}</Tag>}
                      </span>
                      {l.samples.length > 0 && <span className="text-muted-foreground text-[length:var(--fs-13)] truncate">{fmt(L.samples, { s: l.samples.slice(0, 3).join(" · ") })}</span>}
                      {s && !applied && s.how === "similar" && (
                        <span className="flex flex-wrap items-center gap-2 text-[length:var(--fs-13)]">
                          <Tag tone="maybe">{L.how.similar}</Tag><span className="min-w-0 [overflow-wrap:anywhere]">{fmt(L.similar, { t: target })}</span>
                          <button type="button" className="min-h-11 px-2 font-semibold text-[var(--di-accent,var(--primary))] underline-offset-2 hover:underline" onClick={() => onChange(g.key, l.key, s.key)}>{L.accept}</button>
                        </span>
                      )}
                    </div>
                    <ChoiceSelect label={fmt(L.target, { l: l.label })} value={v} onChange={(k) => onChange(g.key, l.key, k)} choices={choices} placeholder={labels.pick.choose} />
                  </li>
                );
              })}
            </ul>
            {sorted.length > SHOW && (
              <button type="button" className="w-full min-h-11 border-t font-semibold text-[var(--di-accent,var(--primary))] text-[length:var(--fs-14)]" onClick={() => setOpen((o) => ({ ...o, [g.key]: !o[g.key] }))}>
                {open[g.key] ? L.less : fmt(L.more, { n: sorted.length })}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}
