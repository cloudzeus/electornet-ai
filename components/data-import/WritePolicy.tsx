"use client";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";
import type { RowChoice } from "./RowDiffDrawer";

export type WriteMode = "blank" | "changed";

/**
 * «Τι γράφεται στα υπάρχοντα»: μόνο τα κενά ή ό,τι άλλαξε, με εξήγηση κάτω από κάθε επιλογή. Προαιρετικά μία ακόμη επιλογή
 * για όλο το αρχείο (`fileChoice`, π.χ. «Εξαίρεση Web»)· αν δεν επιτρέπεται, φαίνεται απενεργή με τον λόγο.
 */
export function WritePolicy({ value, onChange, changedCount, recommended, disabled, fileChoice, labels = LABELS_EL }: {
  value: WriteMode; onChange: (v: WriteMode) => void; /** πόσες γραμμές έχουν άλλη τιμή (για το «Γράφει και τις N αλλαγές») */ changedCount?: number;
  /** η προτεινόμενη επιλογή και γιατί, π.χ. «για Excel προμηθευτή» */ recommended?: { mode: WriteMode; why?: string }; disabled?: boolean;
  fileChoice?: RowChoice; labels?: ImportLabels;
}) {
  const L = labels.policy;
  const opts: { v: WriteMode; title: string; hint: string }[] = [
    { v: "blank", title: L.blank, hint: L.blankHint },
    { v: "changed", title: L.changed, hint: changedCount ? `${L.changedHint} ${fmt(L.changedCount, { n: changedCount })}.` : L.changedHint },
  ];
  return (
    <div data-help="hub.policy" className="grid gap-3 rounded-[14px] border bg-background p-5 @max-2xl:p-4 min-w-0">
      <fieldset className="m-0 p-0 border-0 grid gap-2 min-w-0" disabled={disabled}>
        <legend className="mb-2 font-semibold text-foreground text-[length:var(--fs-16)]">{L.title}</legend>
        {opts.map((o) => (
          <label key={o.v} className={`flex gap-3 items-start rounded-[10px] border px-3 py-2.5 min-h-11 cursor-pointer ${value === o.v ? "border-[var(--di-accent,var(--primary))] bg-[var(--di-accent-soft,var(--muted))]" : ""}`}>
            <input type="radio" name="write-policy" value={o.v} checked={value === o.v} onChange={() => onChange(o.v)} className="size-5 mt-0.5 shrink-0 accent-[var(--di-accent,var(--primary))]" />
            <span className="min-w-0 text-[length:var(--fs-14)] text-muted-foreground">
              <b className="block font-semibold text-foreground text-[length:var(--fs-15)]">
                {o.title}
                {recommended?.mode === o.v && <span className="ml-2 rounded-md px-1.5 font-medium text-[length:var(--fs-14)]" style={{ background: "var(--di-reco, #fff6cc)" }}>{L.recommended}</span>}
              </b>
              {o.hint}{recommended?.mode === o.v && recommended.why ? ` ${recommended.why}` : ""}
            </span>
          </label>
        ))}
      </fieldset>
      {fileChoice && (
        <fieldset className="m-0 p-0 border-0 grid gap-2 min-w-0" disabled={disabled || !!fileChoice.disabled}>
          <legend className="mb-1 font-semibold text-foreground text-[length:var(--fs-15)]">{fileChoice.legend}</legend>
          <div className="flex flex-wrap gap-2">
            {fileChoice.options.map((o) => (
              <label key={o.value} className={`flex gap-2 items-center min-h-11 rounded-[10px] border px-3 text-[length:var(--fs-14)] ${fileChoice.disabled ? "opacity-60" : "cursor-pointer"} ${fileChoice.value === o.value ? "border-[var(--di-accent,var(--primary))] bg-[var(--di-accent-soft,var(--muted))]" : ""}`}>
                <input type="radio" name="write-policy-file" value={o.value} checked={fileChoice.value === o.value} onChange={() => fileChoice.onChange(o.value)} className="size-5 accent-[var(--di-accent,var(--primary))]" />
                {o.label}
              </label>
            ))}
          </div>
          {(fileChoice.disabled || fileChoice.hint) && <p className="m-0 text-muted-foreground text-[length:var(--fs-14)]">{fileChoice.disabled ?? fileChoice.hint}</p>}
        </fieldset>
      )}
    </div>
  );
}
