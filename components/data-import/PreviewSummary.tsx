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
  return (
    <div data-help="hub.summary" className="grid gap-5 items-start min-w-0 @3xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="grid gap-4 min-w-0 rounded-[14px] border bg-background p-5 @max-2xl:p-4">
        <div role="img" aria-label={parts.map((s) => `${S[s].name} ${counts[s]}`).join(", ")} className="flex gap-0.5 h-9 min-w-0">
          {total === 0 ? <i className="block h-full w-full rounded-md bg-muted" /> : parts.map((s, i) => (
            <i key={s} title={`${S[s].name}: ${counts[s]}`} className={`block h-full min-w-1.5 ${i === 0 ? "rounded-l-md" : ""} ${i === parts.length - 1 ? "rounded-r-md" : ""}`}
              style={{ flex: counts[s], background: s === "unchanged" ? HATCH : statusColor[s] }} />
          ))}
        </div>
        <ul className="m-0 p-0 list-none grid">
          {STATUS_ORDER.map((s) => {
            const on = filter === s, n = counts[s];
            return (
              <li key={s} className="border-b last:border-b-0">
                <button type="button" aria-pressed={on} disabled={!n} onClick={() => onFilter(on ? "all" : s)}
                  className={`w-full grid grid-cols-[1rem_minmax(0,1fr)_auto] gap-2.5 items-baseline py-2 px-1.5 -mx-1.5 rounded-md text-left min-h-11 transition-colors disabled:cursor-default ${on ? "bg-[var(--di-accent-soft,var(--muted))]" : "enabled:hover:bg-muted/60"}`}>
                  <span aria-hidden className="size-2.5 rounded-full translate-y-px" style={{ background: s === "unchanged" ? HATCH : statusColor[s] }} />
                  <span className="min-w-0 text-[length:var(--fs-15)]">
                    <b className="font-semibold text-foreground">{S[s].name}</b>
                    <span className="block text-muted-foreground text-[length:var(--fs-14)]">{S[s].say}</span>
                  </span>
                  <span className={`font-semibold tabular-nums text-[length:var(--fs-18)] ${n ? "text-foreground" : "text-muted-foreground"}`}>{n}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {(counts.highlighted > 0 || aside) && (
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
