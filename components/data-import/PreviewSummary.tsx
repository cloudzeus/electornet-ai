"use client";
import type { ReactNode } from "react";
import { ShoppingCart } from "lucide-react";
import type { RowStatus } from "@/lib/data-import/diff";
import { Button } from "@/components/ui/button";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";
import { BTN, statusColor } from "./tokens";

export const STATUS_ORDER: RowStatus[] = ["create", "fill", "update", "unchanged", "problem"];
export type PreviewFilter = RowStatus | "all" | "highlighted";
/** «Χωρίς αλλαγή» με γραμμώσεις: δεν είναι δουλειά, άρα δεν διαβάζεται σαν χρώμα δουλειάς */
const HATCH = "repeating-linear-gradient(135deg,#c9cdd5 0 6px,#b9bec8 6px 12px)";

/**
 * Η μεγάλη εικόνα της προεπισκόπησης: stacked μπάρα ανά κατάσταση και από κάτω κάθε κατάσταση με όνομα, εξήγηση και αριθμό
 * (κανένα χρώμα χωρίς λέξη). Κάθε γραμμή της λεζάντας είναι κουμπί-φίλτρο. Δεξιά (ή από κάτω στο στενό) το `aside`, π.χ.
 * η πολιτική εγγραφής, και το πλαίσιο «θα μπουν στο eshop» όταν `highlighted > 0`.
 */
export function PreviewSummary({ counts, filter, onFilter, aside, labels = LABELS_EL }: {
  counts: Record<RowStatus, number> & { highlighted: number }; filter: PreviewFilter; onFilter: (f: PreviewFilter) => void; aside?: ReactNode; labels?: ImportLabels;
}) {
  const S = labels.statuses, L = labels.summary;
  const parts = STATUS_ORDER.filter((s) => counts[s] > 0);
  const total = STATUS_ORDER.reduce((a, s) => a + counts[s], 0);
  const side = counts.highlighted > 0 || !!aside;
  return (
    <div data-help="hub.summary" className={`grid gap-3 items-start min-w-0 ${side ? "@3xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]" : ""}`}>
      <div className="grid gap-2 min-w-0 rounded-[14px] border bg-background p-3">
        <div role="img" aria-label={parts.map((s) => `${S[s].name} ${counts[s]}`).join(", ")} className="flex gap-0.5 h-3 min-w-0">
          {total === 0 ? <i className="block h-full w-full rounded-sm bg-muted" /> : parts.map((s, i) => (
            <i key={s} title={`${S[s].name}: ${counts[s]}`} className={`block h-full min-w-1.5 ${i === 0 ? "rounded-l-sm" : ""} ${i === parts.length - 1 ? "rounded-r-sm" : ""}`}
              style={{ flex: counts[s], background: s === "unchanged" ? HATCH : statusColor[s] }} />
          ))}
        </div>
        {/* οι καταστάσεις δίπλα δίπλα, όσες χωράνε στη σειρά: η σύνοψη πιάνει μία λωρίδα και ο πίνακας φαίνεται χωρίς κύλιση */}
        <ul className="m-0 p-0 list-none grid grid-cols-[repeat(auto-fit,minmax(10.5rem,1fr))] gap-x-2 gap-y-1">
          {STATUS_ORDER.map((s) => {
            const on = filter === s, n = counts[s];
            return (
              <li key={s} className="min-w-0">
                <button type="button" aria-pressed={on} disabled={!n} onClick={() => onFilter(on ? "all" : s)}
                  className={`w-full h-full grid grid-cols-[auto_minmax(0,1fr)_auto] content-start gap-x-1.5 items-baseline py-1 px-1.5 rounded-md text-left transition-colors disabled:cursor-default ${on ? "bg-[var(--di-accent-soft,var(--muted))]" : "enabled:hover:bg-muted/60"}`}>
                  <span aria-hidden className="size-2.5 rounded-full translate-y-px" style={{ background: s === "unchanged" ? HATCH : statusColor[s] }} />
                  <b className="min-w-0 font-semibold text-foreground text-[length:var(--fs-14)]">{S[s].name}</b>
                  <span className={`font-semibold tabular-nums text-[length:var(--fs-16)] ${n ? "text-foreground" : "text-muted-foreground"}`}>{n}</span>
                  <span className="col-span-3 text-muted-foreground text-[length:var(--fs-12)] leading-snug">{S[s].say}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {side && (
        <div className="grid gap-4 content-start min-w-0">
          {counts.highlighted > 0 && (
            <div className="grid gap-3 rounded-[14px] p-5 @max-2xl:p-4 text-white" style={{ background: "var(--di-accent, var(--primary))" }}>
              <p className="m-0 flex gap-3 items-center font-semibold text-[length:var(--fs-18)]">
                <span className="grid place-items-center size-11 rounded-xl shrink-0 bg-white/15"><ShoppingCart className="size-[22px]" aria-hidden /></span>
                <span className="min-w-0">{fmt(L.highlight, { n: counts.highlighted })}</span>
              </p>
              <Button variant="secondary" className={`${BTN} justify-self-start`} aria-pressed={filter === "highlighted"} onClick={() => onFilter(filter === "highlighted" ? "all" : "highlighted")}>{L.showOnly}</Button>
            </div>
          )}
          {aside}
        </div>
      )}
    </div>
  );
}
