"use client";
import { useState } from "react";
import { ArrowRight, AlertTriangle, History, Info } from "lucide-react";
import { ChoiceSelect, type Choice } from "./ChoiceSelect";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";

export type ValueConversion = { id: string; target: string; from: string[]; to: string; ours: number };
export type FreshValue = { id: string; target: string; value: string; options: Choice[]; /** η δική μας τιμή που διάλεξε ο χρήστης, "" = ως νέα, ignoreValue = αγνόηση */ chosen: string; proposal?: string; /** ίδια απόφαση σε άλλη ομάδα με χαρακτηριστικό ίδιου ονόματος — πρόταση, ποτέ αυτόματα */ similar?: { to: string; group?: string; why?: string } };

/**
 * «Τιμές»: πώς θα γραφτούν οι τιμές του αρχείου (με τη μορφή που ήδη έχουμε) και οι νέες τιμές σε χαρακτηριστικά με λίγες τιμές,
 * με «Δέξου ως νέα» (προεπιλογή), «Σε υπάρχουσα…» ή «Αγνόηση» (δεν γράφεται).
 */
export function ValuesPanel({ help, conversions, fresh, onChoose, ignoreValue, memoryOn, labels = LABELS_EL }: {
  help?: string; conversions: ValueConversion[]; fresh: FreshValue[]; /** null = ως νέα */ onChoose: (id: string, value: string | null) => void; /** η τιμή-σήμανση «Αγνόηση» του πεδίου εφαρμογής (SPEC_VALUE_IGNORE) */ ignoreValue: string; memoryOn: boolean; labels?: ImportLabels;
}) {
  const L = labels.cells.values;
  const [picking, setPicking] = useState<Set<string>>(new Set());
  const seg = (on: boolean) => `min-h-11 rounded-[8px] px-3 font-semibold text-[length:var(--fs-14)] ${on ? "bg-eu-navy text-white" : "text-eu-ink-3"}`;
  const rowCls = "grid gap-x-3 gap-y-1 px-4 py-2.5 min-w-0 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto_minmax(0,1fr)_auto] sm:items-center";
  // νέες τιμές: οι επιλογές σε δεύτερη γραμμή, κάτω από την τιμή, ώστε να χωράει και η λίστα των υπαρχουσών
  const freshCls = "grid gap-x-3 gap-y-2 px-4 py-3 min-w-0 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center";
  return (
    <section data-help={help} aria-label={L.title} className="rounded-[14px] border border-eu-line bg-white min-w-0">
      <div className="grid gap-1 px-4 py-3 border-b border-eu-line">
        <h4 className="m-0 font-semibold text-eu-ink text-[length:var(--fs-16)]">{L.title} <span className="font-normal text-eu-ink-3 text-[length:var(--fs-14)] tabular-nums">· {fmt(L.meta, { conv: conversions.length, fresh: fresh.length })}</span></h4>
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] max-w-[75ch]">{L.hint}</p>
      </div>
      {!conversions.length && !fresh.length && <p className="m-0 px-4 py-3 text-eu-ink-3 text-[length:var(--fs-14)]">{L.none}</p>}
      <ul className="m-0 p-0 list-none divide-y divide-eu-line min-w-0">
        {conversions.map((c) => (
          <li key={c.id} className={rowCls}>
            <b className="font-semibold text-eu-ink text-[length:var(--fs-14)] [overflow-wrap:anywhere]">{c.target}</b>
            <span className="text-eu-ink-3 text-[length:var(--fs-14)] [overflow-wrap:anywhere]">{c.from.join(" · ")}</span>
            <ArrowRight className="hidden sm:block size-4 text-eu-muted" aria-hidden />
            <span className="font-semibold text-eu-ink text-[length:var(--fs-14)] [overflow-wrap:anywhere]"><span className="sm:hidden text-eu-muted font-normal">→ </span>{c.to}</span>
            <span className={`justify-self-start rounded-md px-2 py-0.5 font-semibold text-[length:var(--fs-13)] tabular-nums ${c.ours ? "bg-eu-chip text-eu-blue-dark" : "bg-eu-surface-2 text-eu-ink-3"}`}>{c.ours ? fmt(L.ours, { n: c.ours.toLocaleString("el-GR") }) : L.newForm}</span>
          </li>
        ))}
        {fresh.map((f) => {
          const ignored = f.chosen === ignoreValue, existing = !!f.chosen && !ignored;
          const pick = !ignored && (picking.has(f.id) || existing);
          const mode = ignored ? "ignore" : pick ? "existing" : "new";
          const unpick = () => setPicking((s) => { const x = new Set(s); x.delete(f.id); return x; });
          return (
            <li key={f.id} className={`${freshCls} ${ignored ? "bg-eu-surface-2/60" : "bg-[#fbf0db]/40"}`}>
              <b className="font-semibold text-eu-ink text-[length:var(--fs-14)] [overflow-wrap:anywhere]">{f.target}</b>
              <span className={`text-[length:var(--fs-14)] [overflow-wrap:anywhere] ${ignored ? "text-eu-muted line-through" : "text-eu-ink"}`}>{f.value}</span>
              <ArrowRight className="hidden sm:block size-4 text-eu-muted" aria-hidden />
              <span className="grid gap-0.5 min-w-0 text-[length:var(--fs-14)]">
                <span className={ignored ? "text-eu-ink-3" : "text-[#73480a]"}>{ignored ? L.ignored : existing ? `«${f.chosen}»` : L.fresh}</span>
                {f.proposal && mode === "new" && <span className="text-eu-muted text-[length:var(--fs-13)]">{fmt(L.proposal, { p: f.proposal })}</span>}
                {f.similar && mode === "new" && (
                  <span data-help="foreign.specs.values.similar" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-eu-ink-2 text-[length:var(--fs-13)]">
                    <History className="size-3.5 shrink-0 text-eu-blue" aria-hidden />{f.similar.why ? fmt(L.meaning, { why: f.similar.why, v: f.value, to: f.similar.to }) : fmt(L.similar, { g: f.similar.group ?? "", v: f.value, to: f.similar.to })}
                    <button type="button" onClick={() => onChoose(f.id, f.similar!.to)} className="min-h-11 rounded-[10px] border border-eu-line bg-white px-3 font-semibold text-eu-ink hover:bg-eu-surface">{L.similarUse}</button>
                  </span>
                )}
              </span>
              <span className="sm:col-start-2 sm:col-span-3 flex flex-wrap items-center gap-2 min-w-0">
                <span role="group" aria-label={f.value} className="inline-flex rounded-[10px] border border-eu-line bg-white p-0.5">
                  <button type="button" aria-pressed={mode === "new"} className={seg(mode === "new")} onClick={() => { unpick(); onChoose(f.id, null); }}>{L.asNew}</button>
                  <button type="button" aria-pressed={mode === "existing"} className={seg(mode === "existing")} onClick={() => { setPicking((s) => new Set(s).add(f.id)); if (ignored) onChoose(f.id, null); }}>{L.toExisting}</button>
                  <button type="button" aria-pressed={mode === "ignore"} className={seg(mode === "ignore")} onClick={() => { unpick(); onChoose(f.id, ignoreValue); }}>{L.ignore}</button>
                </span>
                {pick && <span className="min-w-[16rem] flex-1 max-w-[24rem]"><ChoiceSelect label={fmt(L.pickExisting, { v: f.value })} value={existing ? f.chosen : ""} placeholder={L.toExisting} choices={f.options} onChange={(v) => onChoose(f.id, v)} /></span>}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="grid gap-2 px-4 py-3 border-t border-eu-line">
        <p className="m-0 flex gap-2 text-eu-ink-3 text-[length:var(--fs-13)]"><AlertTriangle className="size-4 shrink-0 mt-0.5 text-eu-amber" aria-hidden />{L.note}</p>
        <p className="m-0 flex gap-2 text-eu-ink-3 text-[length:var(--fs-13)]"><Info className="size-4 shrink-0 mt-0.5" aria-hidden />{memoryOn ? L.memoryOn : L.memoryOff}</p>
      </div>
    </section>
  );
}
