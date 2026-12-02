"use client";
import type { ReactNode } from "react";

/** Επιλογή-στόχος: κλειδί, ετικέτα και (προαιρετικά) ομάδα για <optgroup>. */
export type Choice = { key: string; label: string; group?: string };

/**
 * Απλό picker των components εισαγωγής: native <select> (προσβάσιμο, σωστό στο κινητό), με ομάδες με τη σειρά που εμφανίζονται.
 * `value` "" = δεν έχει διαλεχτεί (φαίνεται το `placeholder`).
 */
export function ChoiceSelect({ value, onChange, choices, placeholder, label, invalid, className = "" }: {
  value: string; onChange: (key: string) => void; choices: Choice[]; placeholder: string; /** aria-label */ label: string; invalid?: boolean; className?: string;
}) {
  const groups: { name: string; items: Choice[] }[] = [];
  for (const c of choices) {
    const g = groups.find((x) => x.name === (c.group ?? ""));
    if (g) g.items.push(c); else groups.push({ name: c.group ?? "", items: [c] });
  }
  const opt = (c: Choice) => <option key={c.key} value={c.key}>{c.label}</option>;
  return (
    <select aria-label={label} aria-invalid={invalid || undefined} value={value} onChange={(e) => onChange(e.target.value)}
      className={`w-full min-w-0 min-h-11 rounded-[10px] border bg-background px-3 text-foreground text-[length:var(--fs-14)] font-semibold focus-visible:outline-2 focus-visible:outline-[var(--di-accent,var(--primary))] ${invalid ? "border-[var(--di-problem,var(--destructive))]" : ""} ${className}`}>
      <option value="" disabled>{placeholder}</option>
      {groups.map((g) => (g.name ? <optgroup key={g.name} label={g.name}>{g.items.map(opt)}</optgroup> : g.items.map(opt)))}
    </select>
  );
}

/** Ετικέτα-σήμα με νόημα (πηγή πρότασης, βεβαιότητα): πάντα κείμενο, ποτέ μόνο χρώμα. */
export type Tone = "memory" | "sure" | "maybe" | "none" | "muted";
const TONE: Record<Tone, string> = {
  memory: "bg-[var(--di-accent-soft,#eef2f9)] text-[var(--di-accent-ink,#17356e)]",
  sure: "bg-[var(--di-ok-soft,#e6f2ea)] text-[var(--di-ok-ink,#1d5a33)]",
  maybe: "bg-[var(--di-warn-soft,#fbf0db)] text-[var(--di-warn-ink,#73480a)]",
  none: "bg-[var(--di-bad-soft,#fbe9e6)] text-[var(--di-bad-ink,#8f2414)]",
  muted: "bg-muted text-muted-foreground",
};
export const toneBg: Record<Tone, string> = { memory: "var(--di-accent,#1d428a)", sure: "var(--di-ok,#1e7b3c)", maybe: "var(--di-warn,#b5761a)", none: "var(--di-problem,#de3220)", muted: "var(--di-same,#b9bec8)" };
export function Tag({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold text-[length:var(--fs-13)] ${TONE[tone]}`}>{children}</span>;
}
