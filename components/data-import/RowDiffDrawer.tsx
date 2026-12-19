"use client";
import type { ReactNode } from "react";
import { ArrowRight, Check, CircleAlert, Clock, ExternalLink, Info, TriangleAlert } from "lucide-react";
import type { DiffGroup, PreviewRow } from "@/lib/data-import/diff";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";
import { di } from "./tokens";
import type { Choice } from "./ChoiceSelect";
import { CategoryTreePicker } from "./CategoryTreePicker";

/** Επιλογή ανά γραμμή που δίνει το project (π.χ. «Εξαίρεση Web»): `disabled` = ο λόγος που δεν αλλάζει, φαίνεται πάντα. */
export type RowChoice = { legend: string; hint?: string; options: { value: string; label: string }[]; value: string; onChange: (v: string) => void; disabled?: string };

const STATE_ICON = { fill: Check, skip: Info, pending: Clock, info: Info } as const;

/**
 * Το άνοιγμα μιας γραμμής: ανά ομάδα (επίπεδο) τα πεδία «Τώρα → Μετά», πηγή, «Πού γράφεται» και «Γιατί». Οι ομάδες που δεν
 * γράφονται (skip / pending) είναι γκρι με τον λόγο. Προαιρετικά: υποψήφιες κατηγορίες με τεκμήρια (`onPickCategory`),
 * μία επιλογή ανά γραμμή (`choice`) και ό,τι άλλο δώσει το project (`extra`). Στο στενό πλάτος κάθε πεδίο γίνεται κάρτα.
 */
export function RowDiffDrawer({ row, onPickCategory, picking, choice, extra, fix, override, labels = LABELS_EL }: {
  row: PreviewRow; onPickCategory?: (id: string) => void; /** id που εφαρμόζεται τώρα */ picking?: string | null; choice?: RowChoice; extra?: ReactNode;
  /** λύση επί τόπου για γραμμή με πρόβλημα: μπαίνει ακριβώς κάτω από το πρόβλημα */ fix?: ReactNode;
  /** όλες οι κατηγορίες που διαλέγονται («Ρίζα › Φάκελος › Κατηγορία»): ανοίγουν σε δέντρο όταν καμία πρόταση δεν ταιριάζει, ή για άλλη κατηγορία μόνο σε αυτό το είδος — μέσω του `onPickCategory` */ override?: Choice[]; labels?: ImportLabels;
}) {
  const L = labels.drawer;
  const cands = row.category?.pending ? row.category.candidates ?? [] : [];
  return (
    <div data-help="hub.diff" className="grid gap-3 border-t bg-muted/30 px-4 pt-4 pb-5 @max-2xl:px-3 min-w-0">
      <div className="flex flex-wrap gap-x-4 gap-y-2 items-center justify-between text-muted-foreground text-[length:var(--fs-14)]">
        <span className="min-w-0">{L.hint}</span>
        {row.ref?.href && <a href={row.ref.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 min-h-11 font-semibold text-[var(--di-accent-ink,var(--primary))] hover:underline">{fmt(L.open, { ref: row.ref.label })}<ExternalLink className="size-4" aria-hidden /></a>}
      </div>

      {row.errors.map((e, i) => <Line key={`e${i}`} tone="bad">{e}</Line>)}
      {fix}

      {cands.length > 0 && (
        <fieldset className="m-0 grid gap-2 rounded-[10px] border p-3 min-w-0" style={{ background: di.why, borderColor: di.whyLine }}>
          <legend className="px-1 font-semibold text-foreground text-[length:var(--fs-15)]">{L.candidates}</legend>
          <p className="m-0 text-foreground/80 text-[length:var(--fs-14)]">{L.candidatesHint}</p>
          <ul className="m-0 p-0 list-none grid gap-2">
            {cands.map((c) => (
              <li key={c.id} className="flex flex-wrap gap-x-3 gap-y-1 items-center justify-between rounded-lg border bg-background px-3 py-2 min-w-0">
                <span className="grid min-w-0 flex-[1_1_14rem]">
                  <b className="font-semibold text-foreground text-[length:var(--fs-15)] [overflow-wrap:anywhere]">{c.label}</b>
                  {c.evidence.length > 0 && <span className="text-muted-foreground text-[length:var(--fs-14)]">{fmt(L.evidence, { e: c.evidence.join(", ") })}</span>}
                </span>
                {onPickCategory && (
                  <button type="button" disabled={!!picking} onClick={() => onPickCategory(c.id)}
                    className="min-h-11 rounded-[10px] border px-4 font-semibold text-[length:var(--fs-14)] text-[var(--di-accent-ink,var(--primary))] enabled:hover:bg-[var(--di-accent-soft,var(--muted))] disabled:opacity-60">
                    {picking === c.id ? L.picked : L.pick}
                  </button>
                )}
              </li>
            ))}
          </ul>
          {override && onPickCategory && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-foreground/80 text-[length:var(--fs-14)]">{L.noneFits}</span>
              <CategoryTreePicker choices={override} onPick={onPickCategory} disabled={!!picking} start={cands[0]?.label} labels={labels} />
            </div>
          )}
        </fieldset>
      )}

      {override && onPickCategory && !cands.length && (
        <fieldset className="m-0 grid gap-2 rounded-[10px] border bg-background p-3 min-w-0" disabled={!!picking}>
          <legend className="px-1 font-semibold text-foreground text-[length:var(--fs-15)]">{row.category?.pending ? L.candidates : L.override}</legend>
          <p className="m-0 text-muted-foreground text-[length:var(--fs-13)]">{row.category?.pending ? L.noCandidates : L.overrideHint}</p>
          <div><CategoryTreePicker choices={override} onPick={onPickCategory} disabled={!!picking} start={row.category?.pending ? undefined : row.category?.label} labels={labels} /></div>
        </fieldset>
      )}

      {choice && (
        <fieldset className="m-0 grid gap-2 rounded-[10px] border bg-background p-3 min-w-0" disabled={!!choice.disabled}>
          <legend className="px-1 font-semibold text-foreground text-[length:var(--fs-15)]">{choice.legend}</legend>
          <div className="flex flex-wrap gap-2">
            {choice.options.map((o) => (
              <label key={o.value} className={`flex gap-2 items-center min-h-11 rounded-[10px] border px-3 text-[length:var(--fs-14)] ${choice.disabled ? "opacity-60" : "cursor-pointer"} ${choice.value === o.value ? "border-[var(--di-accent,var(--primary))] bg-[var(--di-accent-soft,var(--muted))]" : ""}`}>
                <input type="radio" name={`choice-${row.key}`} value={o.value} checked={choice.value === o.value} onChange={() => choice.onChange(o.value)} className="size-5 accent-[var(--di-accent,var(--primary))]" />
                {o.label}
              </label>
            ))}
          </div>
          {(choice.disabled || choice.hint) && <p className="m-0 text-muted-foreground text-[length:var(--fs-14)]">{choice.disabled ?? choice.hint}</p>}
        </fieldset>
      )}

      {row.groups.length > 0 ? (
        <div role="table" aria-label={L.head.field} className="grid rounded-[10px] border bg-background overflow-hidden min-w-0">
          <div role="row" className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_1.5rem_minmax(0,1.3fr)_minmax(0,8rem)_minmax(0,1.3fr)] gap-3 px-3.5 py-2 bg-muted/60 text-muted-foreground font-medium text-[length:var(--fs-14)] @max-3xl:hidden">
            <span role="columnheader">{L.head.field}</span><span role="columnheader">{L.head.before}</span><span aria-hidden /><span role="columnheader">{L.head.after}</span><span role="columnheader">{L.head.where}</span><span role="columnheader">{L.head.why}</span>
          </div>
          {row.groups.map((g) => <Group key={g.key} g={g} labels={labels} />)}
        </div>
      ) : !row.errors.length && <p className="m-0 text-muted-foreground text-[length:var(--fs-14)]">{L.nothing}</p>}

      {row.warnings.map((w, i) => <Line key={`w${i}`} tone="warn">{w}</Line>)}
      {row.notes.map((n, i) => <Line key={`n${i}`} tone="info">{n}</Line>)}
      {extra}
    </div>
  );
}

function Group({ g, labels }: { g: DiffGroup; labels: ImportLabels }) {
  const L = labels.drawer, off = g.state === "skip" || g.state === "pending";
  const Icon = g.state ? STATE_ICON[g.state] : null;
  return (
    <div role="rowgroup" className="border-t first:border-t-0">
      <div role="row" className="flex flex-wrap gap-x-2.5 gap-y-0.5 items-baseline px-3.5 py-2.5 bg-muted/50 text-[length:var(--fs-14)]">
        <b role="rowheader" className="font-semibold text-[length:var(--fs-15)] text-[var(--di-accent-ink,var(--primary))]">{g.title}</b>
        {g.state && Icon && (
          <span className={`inline-flex items-center gap-1 rounded-md px-2 font-medium ${off ? "text-muted-foreground border border-dashed" : "text-[var(--di-ok,#1e7b3c)]"}`}>
            <Icon className="size-3.5" aria-hidden />{L.state[g.state]}
          </span>
        )}
        {(g.stateNote || g.hint) && <span className="text-muted-foreground min-w-0 basis-full @3xl:basis-auto @3xl:ml-auto">{g.stateNote ?? g.hint}</span>}
      </div>
      {g.diffs.map((d, i) => {
        const why = [L.reason[d.reason], d.note].filter(Boolean).join(" · ");
        return (
          <div role="row" key={`${d.field}-${i}`} className={`grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_1.5rem_minmax(0,1.3fr)_minmax(0,8rem)_minmax(0,1.3fr)] gap-3 px-3.5 py-3 border-t text-[length:var(--fs-14)] items-start @max-3xl:grid-cols-1 @max-3xl:gap-1.5 ${off ? "bg-muted/30 text-muted-foreground" : ""}`}>
            <span role="cell" className="font-semibold text-foreground text-[length:var(--fs-15)] [overflow-wrap:anywhere]">{d.label}</span>
            <span role="cell" className="min-w-0 [overflow-wrap:anywhere]"><span className="hidden @max-3xl:inline text-muted-foreground">{L.head.before}: </span>{d.before ? <span className={off ? "" : "text-foreground/80"}>{d.before}</span> : <i className="text-muted-foreground">{L.empty}</i>}</span>
            <ArrowRight className="size-4 text-muted-foreground mt-0.5 @max-3xl:hidden" aria-hidden />
            <span role="cell" className="min-w-0 [overflow-wrap:anywhere]">
              <span className="hidden @max-3xl:inline text-muted-foreground">{L.head.after}: </span>
              {off ? <span>{L.keep}</span> : d.after ? <b className="font-semibold text-foreground">{d.after}</b> : <i className="text-muted-foreground">{L.empty}</i>}
              {d.source && <span className="ml-1.5 inline-block rounded-md bg-muted px-1.5 text-muted-foreground">{fmt(L.source, { s: d.source })}</span>}
            </span>
            <span role="cell" className="flex flex-wrap gap-1.5">{d.targets.map((t) => <span key={t} className="rounded-md bg-muted px-2 font-medium text-foreground/80 whitespace-nowrap">{t}</span>)}</span>
            <span role="cell" className="text-muted-foreground min-w-0">{why}</span>
          </div>
        );
      })}
    </div>
  );
}

function Line({ tone, children }: { tone: "bad" | "warn" | "info"; children: ReactNode }) {
  const [Icon, color, bg] = tone === "bad" ? [CircleAlert, "var(--di-problem, var(--destructive))", "color-mix(in oklch, var(--di-problem, #c8321f) 8%, white)"] : tone === "warn" ? [TriangleAlert, di.warn, di.warnSoft] : [Info, di.accentInk, "transparent"];
  return (
    <p className="m-0 flex gap-2 items-start rounded-lg px-3 py-2 text-foreground/90 text-[length:var(--fs-14)]" style={{ background: bg }}>
      <Icon className="size-4 shrink-0 mt-0.5" style={{ color }} aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
    </p>
  );
}
