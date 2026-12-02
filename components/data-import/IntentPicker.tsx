"use client";
import type { ReactNode } from "react";
import { CircleAlert, Info } from "lucide-react";
import type { RowStatus } from "@/lib/data-import/diff";
import { LABELS_EL, type ImportLabels } from "./labels.el";
import { di, statusColor } from "./tokens";

export type IntentOption<T extends string> = {
  value: T; title: string; text: ReactNode; icon?: ReactNode;
  /** τι θα σήμαινε για αυτό το αρχείο, όταν είναι γνωστό: κουκκίδα κατάστασης, αριθμός, λέξεις */
  nums?: { status: RowStatus; value: number | string; text: string }[];
  /** «Συνήθως γίνεται με…» — προειδοποίηση κάτω από την επιλογή */
  warn?: string;
};

/**
 * Οι επιλογές «Τι θέλεις να κάνεις»: ολόκληρη η κάρτα πατιέται (radio), η προτεινόμενη έχει σήμα «Προτείνεται» και ο λόγος
 * της πρότασης (`why`) μπαίνει πάνω από τις επιλογές, πριν από οποιοδήποτε κουμπί.
 */
export function IntentPicker<T extends string>({ name, options, value, onChange, recommended, why, labels = LABELS_EL }: {
  name: string; options: IntentOption<T>[]; value: T; onChange: (v: T) => void; recommended?: T; why?: ReactNode; labels?: ImportLabels;
}) {
  const L = labels.intent;
  return (
    <div className="grid gap-4 min-w-0">
      {why && (
        <p className="m-0 flex gap-2.5 rounded-[10px] border p-3 text-foreground/90 text-[length:var(--fs-14)]" style={{ background: di.why, borderColor: di.whyLine }}>
          <Info className="size-4 shrink-0 mt-0.5" style={{ color: di.warnInk }} aria-hidden /><span className="min-w-0">{why}</span>
        </p>
      )}
      <fieldset className="m-0 p-0 border-0 min-w-0 grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))]">
        <legend className="sr-only">{L.legend}</legend>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <label key={o.value} className={`relative grid gap-3 content-start rounded-[14px] border-[1.5px] bg-background p-5 @max-2xl:p-4 cursor-pointer transition-colors has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-[var(--di-accent,var(--primary))] ${on ? "border-[var(--di-accent,var(--primary))] shadow-[inset_0_0_0_1px_var(--di-accent,var(--primary))]" : "border-border hover:border-[color-mix(in_oklch,var(--di-accent,var(--primary))_45%,transparent)]"}`}>
              <input type="radio" name={name} value={o.value} checked={on} onChange={() => onChange(o.value)} className="sr-only" />
              <span className="flex gap-3 items-center">
                {o.icon && <span className="grid place-items-center size-11 rounded-xl shrink-0 [&_svg]:size-[22px]" style={{ background: di.accentSoft, color: di.accentInk }} aria-hidden>{o.icon}</span>}
                {o.value === recommended && <span className="rounded-md border px-2 py-0.5 font-semibold text-[length:var(--fs-14)]" style={{ background: di.reco, borderColor: di.recoLine, color: di.accentInk }}>{L.recommended}</span>}
                <span aria-hidden className={`ml-auto grid place-items-center size-[22px] rounded-full border-2 shrink-0 ${on ? "border-[var(--di-accent,var(--primary))]" : "border-muted-foreground/50"}`}>
                  {on && <span className="size-2.5 rounded-full bg-[var(--di-accent,var(--primary))]" />}
                </span>
              </span>
              <span className="font-semibold text-foreground text-[length:var(--fs-18)] leading-snug">{o.title}</span>
              <span className="text-muted-foreground text-[length:var(--fs-14)]">{o.text}</span>
              {o.nums && o.nums.length > 0 && (
                <span className="grid gap-1.5 rounded-[10px] bg-muted/60 p-3">
                  {o.nums.map((n, i) => (
                    <span key={i} className="flex gap-2 items-center text-[length:var(--fs-14)] text-foreground">
                      <span className="size-2.5 rounded-full shrink-0" style={{ background: statusColor[n.status] }} aria-hidden />
                      <span className="min-w-0"><b className="font-semibold tabular-nums">{n.value}</b> {n.text}</span>
                    </span>
                  ))}
                </span>
              )}
              {o.warn && <span className="flex gap-2 text-[length:var(--fs-14)]" style={{ color: di.warnInk }}><CircleAlert className="size-4 shrink-0 mt-0.5" style={{ color: di.warn }} aria-hidden /><span className="min-w-0">{o.warn}</span></span>}
            </label>
          );
        })}
      </fieldset>
    </div>
  );
}
