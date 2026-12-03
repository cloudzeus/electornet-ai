"use client";
import type { ReactNode } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, Check, CircleAlert, HelpCircle, Info } from "lucide-react";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";

/**
 * Οι ερωτήσεις του βήματος «Στήλες»: ό,τι δεν ξεκαθαρίζει μόνο του γίνεται μία σύντομη ερώτηση με δείγματα.
 * Όλα με props/callbacks — το project αποφασίζει τι ρωτά και τι κάνει η απάντηση.
 */
export function QuestionCard({ title, hint, children, help }: { title: string; hint?: string; children: ReactNode; /** data-help */ help?: string }) {
  return (
    <section data-help={help} className="grid gap-2.5 rounded-[14px] border bg-background px-4 py-3.5 min-w-0">
      <h4 className="m-0 flex gap-2 items-start font-semibold text-foreground text-[length:var(--fs-16)]"><HelpCircle className="size-[18px] shrink-0 mt-0.5 text-[var(--di-accent,var(--primary))]" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{title}</span></h4>
      {children}
      {hint && <p className="m-0 text-muted-foreground text-[length:var(--fs-13)]">{hint}</p>}
    </section>
  );
}

const opt = (on: boolean) => `min-h-11 inline-flex items-center gap-2 rounded-[10px] border bg-background px-3.5 text-left text-[length:var(--fs-14)] touch-manipulation transition-colors [overflow-wrap:anywhere] ${on ? "font-semibold border-[var(--di-accent,var(--primary))] shadow-[inset_0_0_0_1px_var(--di-accent,var(--primary))]" : "hover:border-[var(--di-accent-2,var(--primary))]"}`;

/** Μία απάντηση από λίγες (π.χ. «ποια στήλη είναι ο κωδικός μας»). `value` null = καμία δεν διαλέχτηκε ακόμη. */
export function OneOfQuestion({ title, hint, options, value, onChange, help }: { title: string; hint?: string; options: { key: string; label: string }[]; value: string | null; onChange: (key: string) => void; help?: string }) {
  return (
    <QuestionCard title={title} hint={hint} help={help}>
      <div role="radiogroup" aria-label={title} className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o.key} type="button" role="radio" aria-checked={value === o.key} onClick={() => onChange(o.key)} className={opt(value === o.key)}>
            {value === o.key && <Check className="size-4 shrink-0" aria-hidden />}{o.label}
          </button>
        ))}
      </div>
    </QuestionCard>
  );
}

/** Κάθε διαφορετική τιμή μιας στήλης → μία επιλογή (π.χ. «Active» → Ενεργό). Οι άγνωστες σημειώνονται. */
export function ValueMapQuestion({ title, hint, values, choices, value, onChange, help, labels = LABELS_EL }: {
  title: string; hint?: string; values: { value: string; count: number; known: boolean }[]; choices: { key: string; label: string }[];
  value: Record<string, string>; onChange: (v: string, key: string) => void; help?: string; labels?: ImportLabels;
}) {
  const L = labels.questions;
  return (
    <QuestionCard title={title} hint={hint} help={help}>
      <ul className="m-0 p-0 list-none grid gap-2 min-w-0">
        {values.map((v) => (
          <li key={v.value} className="grid gap-1.5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:items-center min-w-0">
            <span className="min-w-0 text-[length:var(--fs-14)]">
              <b className="font-semibold text-foreground [overflow-wrap:anywhere]">«{v.value}»</b>{" "}
              <span className="text-muted-foreground text-[length:var(--fs-13)] tabular-nums">· {fmt(L.times, { n: v.count.toLocaleString("el-GR") })}</span>
              {!v.known && <span className="ml-1.5 text-[var(--di-warn-ink,#73480a)] text-[length:var(--fs-13)]">· {L.statusUnknown}</span>}
            </span>
            <div role="radiogroup" aria-label={fmt(L.statusValue, { v: v.value })} className="flex flex-wrap gap-2">
              {choices.map((c) => (
                <button key={c.key} type="button" role="radio" aria-checked={value[v.value] === c.key} onClick={() => onChange(v.value, c.key)} className={opt(value[v.value] === c.key)}>
                  {value[v.value] === c.key && <Check className="size-4 shrink-0" aria-hidden />}{c.label}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </QuestionCard>
  );
}

/** Σειρά στοιχείων (π.χ. στήλες της διαδρομής κατηγορίας, από τη γενική προς την ειδική) με κουμπιά πάνω/κάτω. */
export function OrderQuestion({ title, hint, items, onMove, help, labels = LABELS_EL }: { title: string; hint?: string; items: { key: string; label: string; sample?: string }[]; onMove: (key: string, dir: -1 | 1) => void; help?: string; labels?: ImportLabels }) {
  const L = labels.questions;
  return (
    <QuestionCard title={title} hint={hint} help={help}>
      <ol className="m-0 p-0 list-none grid gap-2 min-w-0">
        {items.map((it, i) => (
          <li key={it.key} className="flex items-center gap-2 rounded-[10px] border px-3 py-1.5 min-w-0">
            <span className="grid place-items-center size-7 shrink-0 rounded-full bg-muted font-semibold text-[length:var(--fs-13)] tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1 grid">
              <b className="font-semibold text-foreground text-[length:var(--fs-14)] [overflow-wrap:anywhere]">{it.label}</b>
              {it.sample && <span className="text-muted-foreground text-[length:var(--fs-13)] truncate">{it.sample}</span>}
            </span>
            <button type="button" aria-label={`${L.up}: ${it.label}`} disabled={i === 0} onClick={() => onMove(it.key, -1)} className="grid place-items-center size-11 shrink-0 rounded-[10px] border disabled:opacity-40"><ArrowUp className="size-4" aria-hidden /></button>
            <button type="button" aria-label={`${L.down}: ${it.label}`} disabled={i === items.length - 1} onClick={() => onMove(it.key, 1)} className="grid place-items-center size-11 shrink-0 rounded-[10px] border disabled:opacity-40"><ArrowDown className="size-4" aria-hidden /></button>
          </li>
        ))}
      </ol>
    </QuestionCard>
  );
}

const NOTE = {
  warn: { cls: "bg-[var(--di-warn-soft,#fbf0db)] text-[var(--di-warn-ink,#73480a)]", Icon: AlertTriangle },
  bad: { cls: "bg-[var(--di-bad-soft,#fbe9e6)] text-[var(--di-bad-ink,#8f2414)]", Icon: CircleAlert },
  info: { cls: "bg-[var(--di-accent-soft,#eef2f9)] text-[var(--di-accent-ink,#17356e)]", Icon: Info },
} as const;
/** Σημείωση με νόημα: warn (προσοχή), bad (κάτι χάλασε), info (εξήγηση). */
export function Notice({ tone, children, help }: { tone: keyof typeof NOTE; children: ReactNode; help?: string }) {
  const { cls, Icon } = NOTE[tone];
  return <p data-help={help} role={tone === "info" ? undefined : "status"} className={`m-0 flex gap-2.5 items-start rounded-xl px-3.5 py-3 text-[length:var(--fs-14)] ${cls}`}><Icon className="size-[18px] shrink-0 mt-0.5" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{children}</span></p>;
}
