"use client";
import dynamic from "next/dynamic";
import { useCallback, useMemo, useState } from "react";
import { ArrowDown, ArrowRight, Box, CalendarRange, Layers, ListFilter, MousePointerClick, PencilLine, Sparkles, Target } from "lucide-react";
import { DIM_SOURCE, FIELD_COL, dimShort, fmtField, lineCalc, type DataRow, type Policy, type Rule } from "@/lib/softone/pricing-policy-core";
import type { Names, RuleView, Simulation } from "@/lib/softone/pricing-policy";
import { FlowGuide, guideSteps } from "./FlowGuide";
import { DiscountRing } from "./DiscountRing";

const PolicyFlow = dynamic(() => import("./PolicyFlow"), { ssr: false, loading: () => <div className="h-full grid place-items-center text-eu-muted text-[length:var(--fs-13)]">Φόρτωση διαγράμματος…</div> });
const Cascade3D = dynamic(() => import("./Cascade3D"), { ssr: false, loading: () => <div className="h-[640px] rounded-2xl bg-eu-navy grid place-items-center text-eu-on-dark-2 text-[length:var(--fs-13)]">Φόρτωση καταρράκτη…</div> });
const Discount3D = dynamic(() => import("./Discount3D"), { ssr: false, loading: () => <div className="h-[420px] rounded-2xl border border-eu-line grid place-items-center text-eu-muted text-[length:var(--fs-13)]">Φόρτωση 3Δ χάρτη…</div> });

const dmy = (d: string | null) => (d ? d.split("-").reverse().join("/") : "");

/** Συμφωνίες ως διάγραμμα (React Flow), λεπτομέρειες κανόνα με παραδείγματα και 3Δ χάρτης (three.js). */
export function PolicyExplorer({ policies, views, names, usage, sim }: {
  policies: Policy[]; views: RuleView[]; names: Names; usage: Record<number, number>; sim: Simulation | null;
}) {
  const byKey = useMemo(() => Object.fromEntries(views.map((v) => [v.rule.key, v])), [views]);
  const rules = useMemo(() => Object.fromEntries(views.map((v) => [v.rule.key, v.rule])), [views]);
  const rows = useMemo(() => Object.fromEntries(views.map((v) => [v.rule.key, v.stats.rows])), [views]);
  const simPolicy = sim?.customer?.policy ?? null;
  const [pid, setPid] = useState(() => `${simPolicy ? 13 : (policies.find((p) => p.id === 4000) ?? policies[0]).sodtype}:${simPolicy ?? (policies.find((p) => p.id === 4000) ?? policies[0]).id}`);
  const policy = policies.find((p) => `${p.sodtype}:${p.id}` === pid) ?? policies[0];
  const [line, setLine] = useState(0);
  const simLine = sim && simPolicy === policy.id && policy.sodtype === 13 ? sim.lines[line] ?? null : null;
  const firstWithData = [...policy.lines.flat(), ...policy.docRules].map((id) => `${policy.sodtype}:${id}`).find((k) => (rows[k] ?? 0) > 0);
  const [sel, setSel] = useState<string | null>(null);
  const selected = sel && rules[sel] && [...policy.lines.flat(), ...policy.docRules].some((id) => `${policy.sodtype}:${id}` === sel) ? sel : firstWithData ?? null;
  const view = selected ? byKey[selected] : null;
  const name = useCallback((dimId: number, v: number) => names[dimId]?.[v] ?? `#${v}`, [names]);
  const [step, setStep] = useState<number | null>(null);
  const calc = useMemo(() => (simLine ? lineCalc(simLine.trace, simLine.erp ? Number(simLine.erp.PRICE) : null) : null), [simLine]);
  const steps = useMemo(() => guideSteps({ policy, rules, rows, customers: usage[policy.id] ?? 0, names, customer: sim?.customer ?? null, line: simLine, calc }), [policy, rules, rows, usage, names, sim, simLine, calc]);
  const focus = step != null ? steps[step]?.focus ?? null : null;
  const zoom = step != null ? steps[step]?.zoom ?? focus : null;

  return (
    <section className="grid gap-4 min-w-0" data-help="pricing.explorer">
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Συμφωνίες">
        {policies.map((p) => {
          const k = `${p.sodtype}:${p.id}`, on = k === pid;
          return (
            <button key={k} role="tab" aria-selected={on} onClick={() => { setPid(k); setSel(null); setStep(null); }}
              className={`inline-flex items-center gap-2 rounded-full px-4 min-h-11 text-[length:var(--fs-14)] font-bold transition-colors ${on ? "bg-eu-navy text-white" : "bg-white border border-eu-line text-eu-ink hover:border-eu-blue"}`}>
              <span className={`text-[length:var(--fs-12)] font-normal ${on ? "text-eu-on-dark-2" : "text-eu-muted"}`}>{p.sodtype === 12 ? "Προμηθευτές" : "Πελάτες"}</span>
              {p.id} · {p.name}
              <span className={`tabular-nums text-[length:var(--fs-12)] font-normal ${on ? "text-eu-on-dark-2" : "text-eu-muted"}`}>{(usage[p.id] ?? 0).toLocaleString("el-GR")}</span>
            </button>
          );
        })}
      </div>

      {sim?.lines.length && simPolicy === policy.id ? (
        <div className="flex flex-wrap items-center gap-2 text-[length:var(--fs-13)]">
          <span className="text-eu-ink-3">Στο διάγραμμα φαίνεται η διαδρομή για:</span>
          {sim.lines.map((l, i) => (
            <button key={l.mtrl} onClick={() => setLine(i)} className={`rounded-full px-3 min-h-9 font-bold transition-colors ${i === line ? "bg-eu-green text-white" : "bg-white border border-eu-line text-eu-ink hover:border-eu-green"}`}>{l.code}</button>
          ))}
        </div>
      ) : null}

      <div className="grid gap-2 min-w-0">
        <h4 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-18)] inline-flex items-center gap-2"><Sparkles className="size-4 text-eu-blue" aria-hidden /> Ο καταρράκτης: το είδος πέφτει μέσα από τους κανόνες</h4>
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] max-w-[90ch]">Κάθε σειρά της συμφωνίας είναι ένας πύργος και κάθε κανόνας μια πλάκα, πιο χοντρή όσο περισσότερες εγγραφές έχει, διάφανη όταν είναι άδεια. Το είδος περνά από όσους κανόνες δεν το αφορούν και σταματά σε αυτόν που κερδίζει. Δεξιά η γραμμή του παραστατικού μειώνεται βήμα-βήμα.</p>
        <Cascade3D key={`${pid}:${simLine?.mtrl ?? ""}`} policy={policy} rules={rules} rows={rows} traces={simLine?.trace ?? null} calc={calc}
          erpNet={simLine?.erp ? Number(simLine.erp.LINEVAL) : null} item={simLine?.code ?? null} />
      </div>

      <div className="grid grid-cols-1 @5xl:grid-cols-[22rem_minmax(0,1fr)] gap-4 items-start">
        <FlowGuide steps={steps} active={step} onActive={setStep} />
        <div className="grid gap-2 min-w-0">
          <div className="h-[720px] rounded-2xl bg-eu-surface border border-eu-line overflow-hidden" data-help="pricing.flow">
            <PolicyFlow key={pid} policy={policy} rules={rules} rows={rows} customers={usage[policy.id] ?? 0} traces={simLine?.trace ?? null} calc={calc}
              erpNet={simLine?.erp ? Number(simLine.erp.LINEVAL) : null} selected={sel ? selected : null} focus={focus} zoom={zoom} onSelect={setSel} />
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-eu-ink-3 text-[length:var(--fs-12)]">
            <span className="inline-flex items-center gap-1.5"><ArrowDown className="size-3.5" aria-hidden /> Οι κανόνες δοκιμάζονται από πάνω προς τα κάτω</span>
            <span className="inline-flex items-center gap-1.5"><span className="inline-block w-5 border-t-2 border-eu-green" aria-hidden /> Η διαδρομή του είδους ως τον κανόνα που κερδίζει</span>
            <span className="inline-flex items-center gap-1.5"><span className="inline-block w-5 border-t border-dashed border-eu-muted" aria-hidden /> Χωρίς εγγραφές ή δεν εξετάζεται</span>
            <span className="inline-flex items-center gap-1.5"><MousePointerClick className="size-3.5" aria-hidden /> Πάτησε έναν κανόνα για λεπτομέρειες και 3Δ χάρτη · ζουμ με τα κουμπιά κάτω δεξιά</span>
          </div>
        </div>
      </div>

      {view && <RuleDetail view={view} name={name} />}
    </section>
  );
}

function RuleDetail({ view, name }: { view: RuleView; name: (dimId: number, v: number) => string }) {
  const { rule, stats, examples, grid, ring } = view;
  const has3d = grid && !ring && stats.distinct[0] <= 12;
  const xName = useCallback((v: number) => name(rule.dims[0].id, v), [name, rule]);
  const yName = useCallback((v: number) => name(rule.dims[1]?.id ?? 0, v), [name, rule]);
  const fmt = useCallback((v: number) => fmtField(rule.fields[0]?.id ?? 9, v), [rule]);
  return (
    <div className="grid gap-4 min-w-0" data-help="pricing.rule">
      <div className="rounded-2xl bg-white border border-eu-line p-5 grid gap-4 min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-20)]">Κανόνας {rule.id} · {rule.name}</h3>
          <span className={`rounded-full px-3 py-1 text-[length:var(--fs-12)] font-bold ${stats.rows ? "bg-eu-green/10 text-eu-green" : "bg-eu-chip text-eu-ink-3"}`}>
            {stats.rows ? `${stats.rows.toLocaleString("el-GR")} ενεργές εγγραφές` : "Καμία ενεργή εγγραφή · δεν επηρεάζει τίποτα σήμερα"}
          </span>
        </div>
        <div className="grid grid-cols-1 @3xl:grid-cols-2 gap-4">
          <div className="grid gap-2 content-start">
            <div className="inline-flex items-center gap-1.5 font-bold text-eu-navy text-[length:var(--fs-14)]"><ListFilter className="size-4" aria-hidden /> Τι ελέγχει (όλα πρέπει να ταιριάζουν)</div>
            <ol className="m-0 pl-5 grid gap-1 text-[length:var(--fs-14)] text-eu-ink">
              {rule.dims.map((d, i) => (
                <li key={d.id}><b>{dimShort(d, rule.sodtype)}</b> <span className="text-eu-ink-3">· {DIM_SOURCE[d.id] ?? d.label}</span>{stats.rows ? <span className="text-eu-muted tabular-nums"> · {stats.distinct[i].toLocaleString("el-GR")} διαφορετικές τιμές</span> : null}</li>
              ))}
            </ol>
          </div>
          <div className="grid gap-2 content-start">
            <div className="inline-flex items-center gap-1.5 font-bold text-eu-navy text-[length:var(--fs-14)]"><PencilLine className="size-4" aria-hidden /> Τι συμπληρώνει στη γραμμή</div>
            <ul className="m-0 pl-5 grid gap-1 text-[length:var(--fs-14)] text-eu-ink">
              {rule.fields.map((f) => <li key={f.id}>{f.label} <span className="font-mono text-eu-muted text-[length:var(--fs-12)]">{FIELD_COL[f.id]?.col}</span></li>)}
            </ul>
            <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)] leading-snug">
              {rule.cascade && rule.fields.filter((f) => FIELD_COL[f.id]?.kind === "pct").length > 1 ? "Διαδοχικά: η 2η έκπτωση υπολογίζεται στο ποσό που μένει μετά την 1η. " : ""}
              {stats.min != null ? `Τιμές από ${fmtField(rule.fields[0].id, stats.min)} έως ${fmtField(rule.fields[0].id, stats.max!)}.` : ""}
            </p>
          </div>
        </div>
        {examples.length > 0 && (
          <div className="grid gap-2 min-w-0">
            <div className="inline-flex items-center gap-1.5 font-bold text-eu-navy text-[length:var(--fs-14)]"><Layers className="size-4" aria-hidden /> Πραγματικά παραδείγματα από το SoftOne</div>
            <ul className="m-0 p-0 list-none grid gap-2">
              {examples.map((ex, i) => <Example key={i} ex={ex} rule={rule} name={name} />)}
            </ul>
          </div>
        )}
      </div>

      {ring && (
        <div className="grid gap-2 min-w-0">
          <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-18)] inline-flex items-center gap-2"><Target className="size-4 text-eu-blue" aria-hidden /> Δαχτυλίδι εκπτώσεων: όλος ο κανόνας {rule.id} σε μια ματιά</h3>
          <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] max-w-[90ch]">Μέσα «{dimShort(rule.dims.find((d) => d.id === ring.groupDim)!, rule.sodtype)}», έξω κάθε «{dimShort(rule.dims.find((d) => d.id === ring.leafDim)!, rule.sodtype)}» ξεχωριστά: όσο πιο σκούρο μπλε, τόσο μεγαλύτερη η έκπτωση. Πέρνα το ποντίκι από ένα τόξο για λεπτομέρειες.</p>
          <DiscountRing ring={ring} name={name} sliceLabel={ring.sliceDim ? dimShort(rule.dims[0], rule.sodtype) : null}
            groupLabel={dimShort(rule.dims.find((d) => d.id === ring.groupDim)!, rule.sodtype)} leafLabel={dimShort(rule.dims.find((d) => d.id === ring.leafDim)!, rule.sodtype)} />
        </div>
      )}

      {has3d && (
        <div className="grid gap-2 min-w-0" data-help="pricing.map3d">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-18)] inline-flex items-center gap-2"><Box className="size-4 text-eu-blue" aria-hidden /> 3Δ χάρτης: {dimShort(rule.dims[0], rule.sodtype)} × {dimShort(rule.dims[1], rule.sodtype)}</h3>
            <span className="text-eu-muted text-[length:var(--fs-12)]">Ύψος = μέση τιμή «{rule.fields[0]?.label}» · οι {grid.ys.length} συχνότερες τιμές · σύρε για περιστροφή</span>
          </div>
          <Discount3D grid={grid} xLabel={dimShort(rule.dims[0], rule.sodtype)} yLabel={dimShort(rule.dims[1], rule.sodtype)} xName={xName} yName={yName} fmt={fmt} />
          <details className="text-[length:var(--fs-13)]">
            <summary className="cursor-pointer text-eu-blue font-bold min-h-11 inline-flex items-center">Δες τον χάρτη ως πίνακα</summary>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse tabular-nums">
                <thead><tr><th className="text-left p-2 border-b border-eu-line">{dimShort(rule.dims[1], rule.sodtype)}</th>{grid.xs.map((x) => <th key={x} className="text-right p-2 border-b border-eu-line">{xName(x)}</th>)}</tr></thead>
                <tbody>{grid.ys.map((y) => (
                  <tr key={y}><td className="p-2 border-b border-eu-line">{yName(y)}</td>{grid.xs.map((x) => { const c = grid.cells.find((c) => c.x === x && c.y === y); return <td key={x} className="text-right p-2 border-b border-eu-line">{c ? fmt(c.avg) : "—"}</td>; })}</tr>
                ))}</tbody>
              </table>
            </div>
          </details>
        </div>
      )}
    </div>
  );
}

/** Μία εγγραφή ως πρόταση: «Αν Τιμολ. κατηγορία = Περιφέρεια και … → Έκπτωση γραμμής 1: 12,45 %». */
function Example({ ex, rule, name }: { ex: DataRow; rule: Rule; name: (dimId: number, v: number) => string }) {
  return (
    <li className="rounded-xl bg-eu-surface px-4 py-3 grid gap-1.5 text-[length:var(--fs-14)] min-w-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-eu-muted">Αν</span>
        {rule.dims.map((d, i) => (
          <span key={d.id} className="inline-flex items-center gap-1 min-w-0">
            {i > 0 && <span className="text-eu-muted">και</span>}
            <span className="text-eu-ink-3">{dimShort(d, rule.sodtype)} =</span>
            <b className="text-eu-ink break-words">{name(d.id, ex.dims[i])}</b>
          </span>
        ))}
        <ArrowRight className="size-4 text-eu-green shrink-0" aria-label="τότε" />
        {rule.fields.map((f, i) => ex.vals[i] ? <span key={f.id} className="rounded-full bg-eu-green/10 text-eu-green font-bold px-2.5 py-0.5 tabular-nums">{f.label.replace(/\s*\(.*\)/, "")}: {fmtField(f.id, ex.vals[i])}</span> : null)}
      </div>
      {(ex.from || ex.to) && <span className="inline-flex items-center gap-1 text-eu-muted text-[length:var(--fs-12)]"><CalendarRange className="size-3.5" aria-hidden /> {ex.to ? `Ισχύει ${dmy(ex.from)} – ${dmy(ex.to)}` : `Ισχύει από ${dmy(ex.from)}, χωρίς λήξη`}</span>}
    </li>
  );
}
