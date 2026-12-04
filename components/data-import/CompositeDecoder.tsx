"use client";
import { ArrowRight, Check, Puzzle } from "lucide-react";
import type { CompositeDecode } from "@/lib/data-import/composite";
import { ChoiceSelect, Tag, type Choice } from "./ChoiceSelect";
import { Notice } from "./ColumnQuestions";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";

// Ένα χρώμα ανά κομμάτι: ίδιο στο δείγμα και στη θέση του (πάντα με αριθμό «1η / 2η τιμή», όχι μόνο χρώμα)
const tone = (line: string, soft: string) => ({ line, soft, slot: soft, slotLine: `color-mix(in srgb, ${line} 35%, transparent)` });
const PART = [
  tone("var(--di-accent, #3663b4)", "var(--di-accent-soft, #eef2f9)"),
  tone("var(--di-ok, #2f8f5b)", "var(--di-ok-soft, #e6f2ea)"),
  tone("var(--di-warn, #b5761a)", "var(--di-warn-soft, #fbf0db)"),
];
const part = (i: number) => PART[i % PART.length];

/**
 * «Πες μου πώς διαβάζεται»: κελί με πολλές τιμές. Τα δείγματα σπάνε σε κουτάκια ανά κομμάτι· για κάθε κομμάτι στόχος (+ μονάδα
 * όταν το κελί δεν τη γράφει), με ζωντανή προεπισκόπηση. Τίποτα δεν γράφεται πριν από «Αυτή είναι η σειρά» ή «Αγνόησέ τη».
 */
export function CompositeDecoder({ help, column, samples, cellUnits, coverage, targets, unitsFor, value, confirmed, onChange, onConfirm, onIgnore, preview, note, labels = LABELS_EL }: {
  /** κλειδί βοήθειας (data-help) της οθόνης που το φιλοξενεί */ help?: string; column: string; /** τα δείγματα σπασμένα σε κομμάτια */ samples: { cell: string; pieces: string[] }[]; /** η μονάδα κάθε κομματιού όταν τη γράφει το κελί */ cellUnits: (string | undefined)[];
  /** π.χ. «2.812 από 2.876 κελιά έχουν 3 τιμές» */ coverage?: string; targets: Choice[]; /** μονάδες για έναν στόχο ([] = καμία επιλογή μονάδας) */ unitsFor: (target: string) => { key: string; label: string }[];
  value: CompositeDecode; confirmed: boolean; onChange: (d: CompositeDecode) => void; onConfirm: () => void; onIgnore: () => void;
  /** ζωντανή προεπισκόπηση: κελί → «Πλάτος 10,6 εκ. · …» */ preview: (d: CompositeDecode) => { cell: string; result: string }[]; /** π.χ. «το όνομα λέει Package…» */ note?: string; labels?: ImportLabels;
}) {
  const L = labels.composite;
  // κάθε κομμάτι θέλει στόχο· και μονάδα όταν ο στόχος έχει μονάδες και το κελί δεν τη γράφει (καμία σιωπηλή υπόθεση)
  const ready = value.parts.every((p, i) => p.target && (p.target === "ignore" || cellUnits[i] || !unitsFor(p.target).length || p.unit));
  const setPart = (i: number, patch: Partial<CompositeDecode["parts"][number]>) => onChange({ ...value, parts: value.parts.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  return (
    <section data-help={help} className="grid gap-4 rounded-[14px] border bg-background p-4 min-w-0" aria-label={fmt(L.title, { col: column, n: value.parts.length })}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h4 className="m-0 flex flex-wrap items-center gap-2 font-semibold text-foreground text-[length:var(--fs-18)]">
          <Puzzle className="size-[18px] text-[var(--di-accent,var(--primary))]" aria-hidden />
          <span className="[overflow-wrap:anywhere]">{fmt(L.title, { col: `«${column}»`, n: value.parts.length })}</span>
          {confirmed && <Tag tone="sure"><Check className="size-3.5" aria-hidden />{L.confirmed}</Tag>}
        </h4>
        <button type="button" onClick={onIgnore} className="min-h-11 rounded-[10px] border px-4 font-semibold text-[length:var(--fs-14)]">{L.ignore}</button>
      </div>
      <div className="grid gap-2 min-w-0">
        {samples.map((s) => (
          <div key={s.cell} className="flex flex-wrap items-center gap-1.5 font-mono text-[length:var(--fs-14)] min-w-0">
            {s.pieces.map((p, i) => (
              <span key={i} className="flex items-center gap-1.5">
                {i > 0 && <span className="text-muted-foreground" aria-hidden>·</span>}
                <span className="rounded-lg border px-2.5 py-1 [overflow-wrap:anywhere]" style={{ borderColor: part(i).line, background: part(i).soft }}><span className="sr-only">{fmt(L.part, { i: i + 1 })}: </span>{p}</span>
              </span>
            ))}
          </div>
        ))}
        {coverage && <p className="m-0 text-muted-foreground text-[length:var(--fs-13)]">{coverage}</p>}
      </div>
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr))] min-w-0">
        {value.parts.map((p, i) => {
          const units = unitsFor(p.target), own = cellUnits[i];
          return (
            <div key={i} className="grid gap-2 content-start rounded-xl border p-3 min-w-0" style={{ background: part(i).slot, borderColor: part(i).slotLine }}>
              <span className="font-semibold text-muted-foreground text-[length:var(--fs-13)]">{fmt(L.part, { i: i + 1 })}{own ? ` · ${fmt(L.fromCell, { u: own })}` : ""}</span>
              <ChoiceSelect label={fmt(L.target, { i: i + 1 })} value={p.target} onChange={(t) => setPart(i, { target: t })} choices={targets} placeholder={labels.pick.choose} invalid={!p.target} />
              {!own && units.length > 0 && (
                <div role="radiogroup" aria-label={fmt(L.unit, { i: i + 1 })} className="flex flex-wrap gap-1.5">
                  {units.map((u) => (
                    <button key={u.key} type="button" role="radio" aria-checked={p.unit === u.key} onClick={() => setPart(i, { unit: u.key })}
                      className={`min-h-11 rounded-lg border px-3 font-semibold text-[length:var(--fs-13)] ${p.unit === u.key ? "border-[var(--di-accent,var(--primary))] bg-[var(--di-accent,var(--primary))] text-white" : "bg-background"}`}>{u.label}</button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {note && <Notice tone="warn">{note}</Notice>}
      <div className="grid gap-1.5 border-t pt-3 min-w-0">
        <span className="font-semibold text-foreground text-[length:var(--fs-14)]">{L.preview}</span>
        <ul className="m-0 p-0 list-none grid gap-1.5 text-[length:var(--fs-14)]">
          {preview(value).map((r) => (
            <li key={r.cell} className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
              <span className="font-mono [overflow-wrap:anywhere]">{r.cell}</span><ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{r.result || L.nothing}</span>
            </li>
          ))}
        </ul>
      </div>
      {!confirmed && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={!ready} onClick={onConfirm} className="min-h-11 rounded-[10px] px-4 font-semibold text-white text-[length:var(--fs-14)] bg-[var(--di-accent,var(--primary))] disabled:opacity-50">{L.confirm}</button>
          {!ready && <span className="text-muted-foreground text-[length:var(--fs-13)]">{L.missing}</span>}
        </div>
      )}
    </section>
  );
}
