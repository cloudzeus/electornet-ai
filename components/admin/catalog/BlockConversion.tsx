"use client";

import { ArrowLeft, ArrowRight, Check, CircleAlert, Layers } from "lucide-react";
import type { BlockSummary } from "@/lib/data-import/block-layout";

const n = (x: number) => x.toLocaleString("el-GR");
const h4 = "m-0 font-bold text-eu-ink text-[length:var(--fs-14)]";
const btn = "inline-flex items-center justify-center gap-2 rounded-full border-2 border-eu-navy px-5 min-h-11 md:min-h-10 font-bold text-[length:var(--fs-14)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eu-blue";
const more = "cursor-pointer font-bold text-eu-blue text-[length:var(--fs-13)] hover:underline list-none [&::-webkit-details-marker]:hidden";

// Κάθε κομμάτι του μπλοκ έχει το χρώμα της στήλης στην οποία πάει (ίδιο στη μπάρα «Πώς θα βρεθούν»: μοντέλο μπλε, EAN πράσινο).
const PART = {
  name: { bar: "bg-eu-navy", label: "τίτλος → όνομα" },
  cat: { bar: "bg-eu-purple", label: "φύλλο → κατηγορία" },
  model: { bar: "bg-eu-blue", label: "κωδικός στον τίτλο → μοντέλο" },
  ean: { bar: "bg-eu-green", label: "γραμμή EAN → barcode" },
  spec: { bar: "bg-eu-yellow", label: "οι υπόλοιπες γραμμές → χαρακτηριστικά" },
} as const;
const under = (k: keyof typeof PART) => `underline decoration-[3px] underline-offset-4 ${{ name: "decoration-eu-navy", cat: "decoration-eu-purple", model: "decoration-eu-blue", ean: "decoration-eu-green", spec: "decoration-eu-yellow" }[k]}`;

/** Ο τίτλος με υπογραμμισμένο τον κωδικό που έγινε μοντέλο. */
function Title({ title, model }: { title: string; model: string }) {
  const i = model ? title.lastIndexOf(model) : -1;
  if (i < 0) return <>{title}</>;
  return <>{title.slice(0, i)}<span className={under("model")}>{model}</span>{title.slice(i + model.length)}</>;
}

/** Δείχνει τα πρώτα `first` και τα υπόλοιπα πίσω από «Δες και τα N ακόμη». */
function Fold<T>({ items, first, render }: { items: T[]; first: number; render: (x: T) => React.ReactNode }) {
  const rest = items.slice(first);
  return (
    <>
      <ul className="m-0 p-0 list-none grid gap-1 min-w-0">{items.slice(0, first).map(render)}</ul>
      {rest.length > 0 && (
        <details className="min-w-0 group">
          <summary className={more}><span className="group-open:hidden">Δες και τα {n(rest.length)} ακόμη</span><span className="hidden group-open:inline">Λιγότερα</span></summary>
          <ul className="m-0 mt-1 p-0 list-none grid gap-1 min-w-0">{rest.map(render)}</ul>
        </details>
      )}
    </>
  );
}

/**
 * Το βήμα «Μετατροπή» του οδηγού, μόνο όταν ο κατάλογος είναι «σε μπλοκ» (τίτλος προϊόντος και από κάτω «χαρακτηριστικό | τιμή»,
 * συχνά σε πολλά φύλλα): ένα προϊόν πριν → μετά, πόσα θα ταιριάξουν και με τι, τα φύλλα που γίνονται κατηγορίες, τα διπλά.
 */
export function BlockConversion({ summary: s, no, ready, onBack, onNext }: { summary: BlockSummary; /** ο αριθμός του βήματος στη σειρά */ no: number; /** πόσες από τις στήλες του πίνακα αναγνωρίστηκαν μόνες τους */ ready: number; onBack: () => void; onNext: () => void }) {
  const ex = s.example;
  const modelOnly = s.products - s.withEan - s.noCode;
  const max = Math.max(1, ...s.sheets.map((x) => x.products));
  const sheets = [...s.sheets].sort((a, b) => b.products - a.products);
  const keys = [
    { k: "ean", num: s.withEan, dot: "bg-eu-green", title: "με EAN", sub: "ταιριάζουν σίγουρα με το barcode" },
    { k: "model", num: modelOnly, dot: "bg-eu-blue", title: "μόνο με μοντέλο", sub: "ταιριάζουν με τον κωδικό από τον τίτλο" },
  ].filter((x) => x.num > 0);
  return (
    <section data-help="foreign.blocks" className="rounded-xl border border-eu-line bg-white p-4 md:p-5 grid gap-5 min-w-0" aria-labelledby="f-blocks">
      <div>
        <h3 id="f-blocks" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)] inline-flex items-center gap-1.5"><Layers className="size-4 text-eu-blue" aria-hidden /> {no}. Μετατροπή σε πίνακα</h3>
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">
          {s.sheets.length === 1 ? "Το φύλλο έγινε" : `Τα ${n(s.sheets.length)} φύλλα έγιναν`} ένας πίνακας με {n(s.products)} γραμμές, μία ανά προϊόν. Δεν γράφτηκε τίποτα· από εδώ ο οδηγός συνεχίζει όπως με κάθε Excel.
        </p>
      </div>

      {ex && (
        <div data-help="foreign.blocks.example" className="grid gap-2 min-w-0">
          <div className="grid lg:grid-cols-[minmax(0,1fr)_1.75rem_minmax(0,2fr)] gap-2.5 items-center min-w-0">
            <div className="grid gap-1.5 min-w-0">
              <span className="text-eu-muted font-bold text-[length:var(--fs-12)]">Στο αρχείο σου</span>
              <div className="rounded-lg border border-eu-line overflow-hidden text-[length:var(--fs-13)] min-w-0">
                <div className="bg-eu-surface border-b border-eu-line px-2.5 py-1.5 font-bold text-eu-ink-3">Φύλλο: <span className={`text-eu-ink ${under("cat")}`}>{ex.category}</span></div>
                <table className="w-full table-fixed border-collapse">
                  <tbody>
                    <tr><td colSpan={2} className="px-2.5 py-1.5 font-bold text-eu-ink [overflow-wrap:anywhere]"><span className={under("name")}><Title title={ex.title} model={ex.model} /></span></td></tr>
                    {ex.pairs.map(([l, v], i) => {
                      const isEan = !!ex.ean && i === ex.pairs.length - 1;
                      return (
                        <tr key={i} className="border-t border-eu-line-3 align-top">
                          <td className={`px-2.5 py-1 w-1/2 text-eu-ink-3 [overflow-wrap:anywhere] ${isEan ? "" : "border-l-[3px] border-eu-yellow"}`}>{l}</td>
                          <td className="px-2.5 py-1 text-eu-ink [overflow-wrap:anywhere]">{isEan ? <span className={`tabular-nums ${under("ean")}`}>{v}</span> : v}</td>
                        </tr>
                      );
                    })}
                    {ex.specs > ex.pairs.length - (ex.ean ? 1 : 0) && <tr className="border-t border-eu-line-3"><td colSpan={2} className="px-2.5 py-1 text-eu-muted">… και {n(ex.specs - (ex.pairs.length - (ex.ean ? 1 : 0)))} ακόμη χαρακτηριστικά</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
            <ArrowRight className="size-6 text-eu-blue justify-self-center rotate-90 lg:rotate-0" aria-hidden />
            <div className="grid gap-1.5 min-w-0">
              <span className="text-eu-muted font-bold text-[length:var(--fs-12)]">Στον οδηγό (μία γραμμή)</span>
              <div className="rounded-lg border border-eu-line overflow-hidden text-[length:var(--fs-13)] min-w-0">
                <table className="w-full table-fixed border-collapse">
                  <thead className="bg-eu-surface text-eu-ink-2 text-[length:var(--fs-12)]">
                    <tr>
                      {([["name", "Όνομα", "w-[28%]"], ["cat", "Κατηγορία", "w-[18%]"], ["model", "Μοντέλο", "w-[19%]"], ["ean", "EAN", "w-[23%]"], ["spec", "Χαρακτ.", ""]] as const).map(([k, l, w]) => (
                        <th key={k} className={`text-left font-bold px-2 pt-1.5 pb-1.5 border-b border-eu-line ${w}`}><span className={`block h-[3px] rounded-full mb-1.5 ${PART[k].bar}`} aria-hidden />{l}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="align-top text-eu-ink">
                      <td className="px-2 py-1.5 [overflow-wrap:anywhere]">{ex.title}</td>
                      <td className="px-2 py-1.5 [overflow-wrap:anywhere]">{ex.category}</td>
                      <td className="px-2 py-1.5 [overflow-wrap:anywhere]">{ex.model || <span className="text-eu-muted">—</span>}</td>
                      <td className="px-2 py-1.5 tabular-nums whitespace-nowrap">{ex.ean || <span className="text-eu-muted">—</span>}</td>
                      <td className="px-2 py-1.5 tabular-nums">{n(ex.specs)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          <ul className="m-0 p-0 list-none flex flex-wrap gap-x-4 gap-y-1 text-eu-ink-3 text-[length:var(--fs-12)]">
            {(Object.keys(PART) as (keyof typeof PART)[]).map((k) => <li key={k} className="inline-flex items-center gap-1.5"><span className={`size-2.5 rounded-sm ${PART[k].bar}`} aria-hidden />{PART[k].label}</li>)}
          </ul>
        </div>
      )}

      <div className="grid lg:grid-cols-[1.1fr_1fr_1fr] gap-6 items-start min-w-0">
        <div data-help="foreign.blocks.counts" className="grid gap-2 min-w-0">
          <h4 className={h4}>Πώς θα βρεθούν στον κατάλογό μας</h4>
          <div role="img" aria-label={`${s.withEan} με EAN, ${modelOnly} μόνο με μοντέλο, ${s.noCode} χωρίς κωδικό`} className="flex h-3.5 gap-0.5 rounded-full overflow-hidden">
            {s.withEan > 0 && <span className="bg-eu-green" style={{ flex: s.withEan }} />}
            {modelOnly > 0 && <span className="bg-eu-blue" style={{ flex: modelOnly }} />}
            {s.noCode > 0 && <span className="bg-eu-amber" style={{ flex: s.noCode }} />}
          </div>
          <ul className="m-0 p-0 list-none grid gap-2">
            {keys.map((x) => (
              <li key={x.k} className="grid grid-cols-[0.75rem_3rem_minmax(0,1fr)] gap-2.5 items-start">
                <span className={`size-3 rounded-[3px] mt-1.5 ${x.dot}`} aria-hidden />
                <span className="font-bold text-eu-ink tabular-nums text-[length:var(--fs-18)] leading-tight">{n(x.num)}</span>
                <span className="grid"><span className="font-bold text-eu-ink text-[length:var(--fs-13-5)]">{x.title}</span><span className="text-eu-muted text-[length:var(--fs-12-5)]">{x.sub}</span></span>
              </li>
            ))}
            {s.noCode > 0 ? (
              <li className="grid grid-cols-[0.75rem_3rem_minmax(0,1fr)] gap-2.5 items-start rounded-lg border border-eu-amber/45 bg-eu-amber/5 px-2.5 py-2">
                <span className="size-3 rounded-[3px] mt-1.5 bg-eu-amber" aria-hidden />
                <span className="font-bold text-eu-amber tabular-nums text-[length:var(--fs-18)] leading-tight">{n(s.noCode)}</span>
                <span className="grid"><span className="font-bold text-eu-ink text-[length:var(--fs-13-5)] inline-flex items-center gap-1"><CircleAlert className="size-3.5 text-eu-amber" aria-hidden />χωρίς κωδικό</span>
                  <span className="text-eu-ink-3 text-[length:var(--fs-12-5)]">θα τα βρω μόνο από το όνομα{s.noCodeTop && s.noCodeTop.count > 1 ? <>· τα περισσότερα ({n(s.noCodeTop.count)}) είναι από «{s.noCodeTop.sheet}»</> : null}. Έλεγξέ τα στην προεπισκόπηση.</span></span>
              </li>
            ) : (
              <li className="inline-flex items-center gap-1.5 text-eu-green font-bold text-[length:var(--fs-13)]"><Check className="size-4" aria-hidden />Όλα έχουν κωδικό</li>
            )}
          </ul>
        </div>

        <div data-help="foreign.blocks.sheets" className="grid gap-2 min-w-0">
          <h4 className={h4}>{n(s.sheets.length)} {s.sheets.length === 1 ? "φύλλο → κατηγορία" : "φύλλα → κατηγορίες"} προμηθευτή <span className="font-normal text-eu-muted">(τις αντιστοιχίζεις στο βήμα «Τιμή & κατηγορία»)</span></h4>
          <Fold items={sheets} first={5} render={(x) => (
            <li key={x.name} className="grid grid-cols-[minmax(0,1fr)_5.5rem_2rem] items-center gap-2 text-[length:var(--fs-13)] min-w-0">
              <span className="truncate text-eu-ink" title={x.name}>{x.name}</span>
              <span className="h-1.5 rounded-full bg-eu-surface overflow-hidden" aria-hidden><span className="block h-full rounded-full bg-eu-purple" style={{ width: `${(x.products / max) * 100}%` }} /></span>
              <span className="text-right tabular-nums text-eu-ink-2">{x.products}</span>
            </li>
          )} />
        </div>

        <div data-help="foreign.blocks.duplicates" className="grid gap-2 min-w-0">
          {s.duplicates.length > 0 ? (
            <>
              <h4 className={h4}>{s.duplicates.length === 1 ? "1 προϊόν υπήρχε" : `${n(s.duplicates.length)} προϊόντα υπήρχαν`} σε δύο φύλλα — κράτησα μία γραμμή</h4>
              <Fold items={s.duplicates} first={3} render={(d) => (
                <li key={d.title} className="text-eu-ink-3 text-[length:var(--fs-13)] [overflow-wrap:anywhere]">{d.title} <span className="text-eu-muted">· {d.sheets.join(", ")}</span></li>
              )} />
              <p className="m-0 text-eu-muted text-[length:var(--fs-12-5)]">Κατηγορία παίρνει το πρώτο φύλλο· τα χαρακτηριστικά ενώνονται.</p>
            </>
          ) : (
            <><h4 className={h4}>Διπλά προϊόντα</h4><p className="m-0 inline-flex items-center gap-1.5 text-eu-green font-bold text-[length:var(--fs-13)]"><Check className="size-4" aria-hidden />Κανένα προϊόν δεν υπάρχει σε δύο φύλλα</p></>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-eu-line pt-4">
        <button type="button" className={`${btn} bg-white text-eu-navy`} onClick={onBack}><ArrowLeft className="size-4" aria-hidden /> Αρχείο</button>
        <span className="inline-flex items-center gap-1.5 text-eu-ink-3 text-[length:var(--fs-13)]">
          {ready >= 5 ? <><Check className="size-4 text-eu-green" aria-hidden />Και οι 5 στήλες αναγνωρίστηκαν μόνες τους</> : <><CircleAlert className="size-4 text-eu-amber" aria-hidden />{ready} από τις 5 στήλες αναγνωρίστηκαν· τις υπόλοιπες τις ορίζεις στο επόμενο βήμα</>}
        </span>
        <button type="button" className={`${btn} bg-eu-navy text-white`} onClick={onNext}>Συνέχεια: Στήλες <ArrowRight className="size-4" aria-hidden /></button>
      </div>
    </section>
  );
}
