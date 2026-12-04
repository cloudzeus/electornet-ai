"use client";
import { CircleCheck, Loader2, ShieldCheck } from "lucide-react";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";

export type ImportPhase = { phase: "idle" } | { phase: "running"; batch: number; of: number } | { phase: "done"; written: number };

/** Η λωρίδα-υπογραφή: λέει πάντα αν έχει γραφτεί κάτι. Στο στενό πλάτος πιάνει όλη τη γραμμή, ώστε να φαίνεται πάντα. */
export function ImportStatusStrip({ state, labels = LABELS_EL }: { state: ImportPhase; labels?: ImportLabels }) {
  const L = labels.status;
  const [Icon, text, tone] =
    state.phase === "running" ? [Loader2, fmt(L.running, { batch: state.batch, of: state.of }), "bg-[var(--di-warn-soft,#fdf5e2)] border-[color-mix(in_oklch,var(--di-warn,#b5761a)_35%,transparent)] text-[var(--di-warn-ink,#5c3d06)]"]
    : state.phase === "done" ? [CircleCheck, fmt(L.done, { n: state.written }), "bg-[color-mix(in_oklch,var(--di-ok,#1e7b3c)_10%,white)] border-[color-mix(in_oklch,var(--di-ok,#1e7b3c)_30%,transparent)] text-[var(--di-ok,#1e7b3c)]"]
    : [ShieldCheck, L.idle, "bg-[var(--di-accent-soft,var(--muted))] border-[color-mix(in_oklch,var(--di-accent,var(--primary))_18%,transparent)] text-[var(--di-accent-ink,var(--primary))]"];
  return (
    <p role="status" className={`m-0 inline-flex items-center gap-2 min-h-9 px-3 py-1.5 rounded-[10px] border font-medium text-[length:var(--fs-14)] max-w-full @max-2xl:w-full ${tone}`}>
      <Icon className={`size-[18px] shrink-0 ${state.phase === "running" ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden />
      <span className="min-w-0">{text}</span>
    </p>
  );
}
