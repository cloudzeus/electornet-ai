"use client";
import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { ImportStatusStrip, type ImportPhase } from "./ImportStatusStrip";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";

/**
 * Το κέλυφος βημάτων: διαδρομή, τίτλος, βήματα (από props) και η λωρίδα «τι έχει γραφτεί». Στο στενό πλάτος (container)
 * τα βήματα γίνονται κουκκίδες με «Βήμα i από n» και μόνο το τρέχον όνομα. Το περιεχόμενο του βήματος είναι τα children.
 */
export function ImportWizard({ title, crumbs, actions, steps, current, status = { phase: "idle" }, children, labels = LABELS_EL }: {
  title: string; crumbs?: ReactNode; actions?: ReactNode; steps: string[]; /** 0 = πρώτο βήμα */ current: number; status?: ImportPhase; children: ReactNode; labels?: ImportLabels;
}) {
  return (
    <section className="@container min-w-0 overflow-hidden rounded-[18px] border bg-muted/40">
      <header className="grid gap-3.5 border-b bg-background px-8 py-4 @max-2xl:px-4 @max-2xl:py-3 @max-2xl:gap-2.5">
        {(crumbs || actions) && (
          <div className="flex flex-wrap gap-x-4 gap-y-2 items-center justify-between">
            {crumbs && <span className="min-w-0 text-muted-foreground text-[length:var(--fs-14)] [overflow-wrap:anywhere]">{crumbs}</span>}
            {actions}
          </div>
        )}
        <h2 className="m-0 font-semibold text-foreground text-[length:var(--fs-24)] @max-2xl:text-[length:var(--fs-20)] leading-tight [overflow-wrap:anywhere]">{title}</h2>
        <div className="flex flex-wrap gap-x-6 gap-y-3 items-center justify-between">
          <ol aria-label={labels.steps.label} className="m-0 p-0 list-none flex flex-wrap items-center gap-x-5 gap-y-1 @max-2xl:gap-x-1.5">
            {steps.map((s, i) => {
              const done = i < current, cur = i === current;
              return (
                <li key={i} aria-current={cur ? "step" : undefined} className={`flex items-center gap-2 min-h-8 text-[length:var(--fs-14)] ${cur ? "font-semibold text-foreground" : done ? "text-foreground/80" : "text-muted-foreground"}`}>
                  <span className={`grid place-items-center size-[26px] rounded-full border-[1.5px] font-semibold text-[length:var(--fs-14)] tabular-nums ${cur ? "border-[var(--di-accent,var(--primary))] bg-[var(--di-accent,var(--primary))] text-white" : done ? "border-[color-mix(in_oklch,var(--di-accent,var(--primary))_25%,transparent)] bg-[var(--di-accent-soft,var(--muted))] text-[var(--di-accent-ink,var(--primary))]" : "border-border bg-background text-muted-foreground"}`}>
                    {done ? <Check className="size-3.5 stroke-[2.5]" aria-label="έγινε" /> : i + 1}
                  </span>
                  <span className={cur ? "" : "@max-2xl:sr-only"}>{s}</span>
                </li>
              );
            })}
            <li aria-hidden className="hidden @max-2xl:block text-muted-foreground text-[length:var(--fs-14)] pl-1">{fmt(labels.steps.of, { i: current + 1, n: steps.length })}</li>
          </ol>
          <ImportStatusStrip state={status} labels={labels} />
        </div>
      </header>
      <div className="grid gap-5 px-8 pt-6 pb-8 @max-2xl:p-4 @max-2xl:gap-4 min-w-0">{children}</div>
    </section>
  );
}
