"use client";
import { useId, useState } from "react";
import { AlertTriangle, Check, Copy, FileText, Globe, Ban, Info, ListChecks, Lightbulb, Loader2 } from "lucide-react";
import { ChoiceSelect, Tag, type Choice, type Tone } from "./ChoiceSelect";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";
import type { Existing, TVGroup, TVLabel, TVTarget, TargetStatus, RestDest } from "@/lib/data-import";

/** Ετικέτα του κελιού (κλειδί = labelNorm) με την πρόταση και το τεκμήριο τιμών της. */
export type CellLabel = TVLabel;
/** Ομάδα χαρακτηριστικών: οι στόχοι της (με τις δικές μας τιμές) και οι ετικέτες του αρχείου. */
/** `options`: επιλογές του χαρακτηριστικού · `memory`: μνήμη τιμών (valueNorm → τιμή) — για το ίδιο «τι θα γραφτεί» με την εγγραφή */
export type CellGroup = Omit<TVGroup, "targets"> & { items?: number; targets: (TVTarget & { existing?: Existing; distinct?: number; options?: string[]; memory?: Record<string, string> })[] };

/** Μία γραμμή στόχου, έτοιμη για εμφάνιση (την υπολογίζει ο καλών από το `targetRows`). `source`: 14e προσθέτει Icecat / EPREL. */
export type TargetView = {
  key: string; name: string; kind: "spec" | "field"; status: TargetStatus; source: "file" | "auto" | "empty" | "icecat" | "eprel";
  /** η ετικέτα του αρχείου (κείμενο) */ label?: string; /** από πού, όταν είναι αυτόματο */ autoText?: string;
  tag?: { tone: Tone; text: string }; /** «τιμή αρχείου» → «τι θα γραφτεί» */ example?: string; /** η τιμή δεν διαβάζεται: τίποτα δεν γράφεται (προειδοποίηση) */ exampleWarn?: boolean; /** τεκμήρια σε απλά ελληνικά */ why: string[];
  /** τρέχουσα ετικέτα (κλειδί) ή "" */ value: string; options: Choice[]; /** πρόταση που θέλει «Δέξου» */ proposalKey?: string;
};
export type RestPill = { key: string; label: string; count: number; /** προορισμός διαφορετικός από τον κοινό */ own?: string };

const NONE = "__none";
const SRC: Record<TargetView["source"], string> = {
  file: "bg-eu-chip text-eu-blue-dark", auto: "bg-eu-surface-2 text-eu-ink-3", empty: "bg-[#fbe9e6] text-[#8f2414]", icecat: "bg-[#e6f2ea] text-[#1d5a33]", eprel: "bg-[#fbf0db] text-[#73480a]",
};
const DEST_ICON = { site: Globe, desc: FileText, ignore: Ban } as const;

/**
 * Μία ομάδα χαρακτηριστικών από τη ΔΙΚΗ ΜΑΣ λίστα: μία γραμμή ανά χαρακτηριστικό (πηγή, παράδειγμα, τεκμήρια, επιλογή ετικέτας) και
 * ένα «υπόλοιπο» για όσες ετικέτες του αρχείου περισσεύουν, με έναν κοινό προορισμό.
 */
/** «Πρόταση AI» της ομάδας: `off` = γιατί δεν γίνεται (κουμπί ανενεργό με τον λόγο) · `note` = αποτέλεσμα ή σφάλμα της τελευταίας κλήσης. */
export type GroupAi = { asks: number; busy: boolean; off?: string | null; note?: string; onAsk: () => void };

export function TargetGroup({ help, restHelp, title, meta, rows, counts, checked, onAccept, onPick, rest, restDest, onRestDest, restChoices, onRestLabel, notes, copyText, labelMemoryOn, cross, onRestAll, ai, aiHelp, labels = LABELS_EL }: {
  help?: string; restHelp?: string; title: string; meta: string; rows: TargetView[]; counts: { ready: number; look: number; empty: number; auto: number };
  checked: boolean; onAccept: () => void; /** label null = «Κανένα» */ onPick: (target: string, label: string | null) => void;
  rest: RestPill[]; restDest: RestDest; onRestDest: (d: RestDest) => void; /** επιλογές για μία ετικέτα του υπολοίπου */ restChoices: Choice[]; onRestLabel: (label: string, to: string) => void;
  notes: string[]; copyText: string; /** υπάρχει η μνήμη ΕΤΙΚΕΤΩΝ (όχι τιμών) */ labelMemoryOn?: boolean; labels?: ImportLabels;
  /** μόλις διάλεξες ετικέτα που υπάρχει και σε άλλες ομάδες με τον ίδιο στόχο: ρητή πρόταση να γίνει κι εκεί */ cross?: { text: string; apply: string; onApply: () => void; onDismiss: () => void };
  /** ο κοινός προορισμός του υπολοίπου σε όλες τις ομάδες (μόνο με πολλές ομάδες) */ onRestAll?: () => void; ai?: GroupAi; aiHelp?: string;
}) {
  const L = labels.cells.group, aiId = useId();
  const [all, setAll] = useState(false), [edit, setEdit] = useState<string | null>(null), [copied, setCopied] = useState(false), [restAllDone, setRestAllDone] = useState(false);
  const specs = rows.filter((r) => r.kind === "spec"), fields = rows.filter((r) => r.kind === "field");
  const shown = all ? rest : rest.slice(0, 12), editing = rest.find((r) => r.key === edit);
  const row = (r: TargetView) => (
    <li key={r.key} className={`grid gap-2 px-4 py-3 min-w-0 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_minmax(0,15rem)] md:items-center ${r.status === "look" ? "bg-[#fbf0db]/40" : ""}`}>
      <b className={`font-semibold text-[length:var(--fs-15)] [overflow-wrap:anywhere] ${r.status === "empty" ? "text-eu-muted" : "text-eu-ink"}`}>{r.name}</b>
      <div className="grid gap-1 min-w-0">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 text-[length:var(--fs-14)]">
          <span className={`rounded-md px-2 py-0.5 font-semibold text-[length:var(--fs-13)] ${SRC[r.source]}`}>{r.source === "file" ? L.file : r.source === "auto" ? L.auto : r.source === "empty" ? L.empty : r.source === "icecat" ? "Icecat" : "EPREL"}</span>
          {r.label && <span className="min-w-0 [overflow-wrap:anywhere] text-eu-ink-2">«{r.label}»</span>}
          {r.autoText && <span className="text-eu-ink-3">{r.autoText}</span>}
          {r.source === "empty" && !r.label && <span className="text-eu-muted">{L.emptyText}</span>}
          {r.tag && <Tag tone={r.tag.tone}>{r.tag.text}</Tag>}
        </span>
        {r.example && (r.exampleWarn
          ? <span className="inline-flex items-start gap-1.5 text-[#73480a] text-[length:var(--fs-14)] [overflow-wrap:anywhere] tabular-nums"><AlertTriangle className="size-4 shrink-0 mt-0.5" aria-hidden />{r.example}</span>
          : <span className="text-eu-ink-3 text-[length:var(--fs-14)] [overflow-wrap:anywhere] tabular-nums">{r.example}</span>)}
        {r.why.length > 0 && <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-eu-muted text-[length:var(--fs-13)]">{r.why.map((w) => <span key={w} className="inline-flex items-center gap-1"><Check className="size-3.5 text-eu-green" aria-hidden />{w}</span>)}</span>}
      </div>
      <div className="flex items-center gap-2 min-w-0">
        <ChoiceSelect label={fmt(L.pick, { t: r.name })} value={r.value || (r.status === "look" ? "" : NONE)} placeholder={labels.pick.choose}
          // EPREL: η κλάση γράφεται όταν βρεθεί (διακόπτης του Κέντρου) — «Κανένα» εδώ θα έλεγε ψέματα
          choices={[...(r.source === "eprel" ? [] : [{ key: NONE, label: r.autoText ? L.autoPick : L.none }]), ...r.options]} onChange={(k) => onPick(r.key, k === NONE ? null : k)} />
        {r.proposalKey && <button type="button" onClick={() => onPick(r.key, r.proposalKey!)} className="shrink-0 min-h-11 rounded-[10px] bg-eu-navy px-3 font-semibold text-white text-[length:var(--fs-14)]">{L.acceptOne}</button>}
      </div>
    </li>
  );
  return (
    <section data-help={help} aria-label={title} className="rounded-[14px] border border-eu-line bg-white min-w-0">
      <div className="grid gap-1 px-4 py-3 border-b border-eu-line">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="m-0 flex items-center gap-2 font-semibold text-eu-ink text-[length:var(--fs-16)] [overflow-wrap:anywhere]"><ListChecks className="size-[18px] text-eu-blue" aria-hidden />{title}</h4>
          <button type="button" onClick={onAccept} disabled={checked} className={`inline-flex items-center gap-2 min-h-11 rounded-[10px] px-3 font-semibold text-[length:var(--fs-14)] ${checked ? "bg-[#e6f2ea] text-[#1d5a33]" : "bg-eu-navy text-white"}`}>
            <Check className="size-4" aria-hidden />{checked ? L.accepted : fmt(L.accept, { n: counts.ready })}
          </button>
        </div>
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] tabular-nums" aria-live="polite">{meta} · <b className="font-semibold text-eu-ink">{fmt(L.head, { ready: counts.ready, auto: counts.auto, look: counts.look, empty: counts.empty })}</b></p>
        {ai && (() => {
          const off = ai.off ?? (ai.asks === 0 ? L.aiNothing : null);
          return (
            <div data-help={aiHelp} className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
              <button type="button" onClick={ai.onAsk} disabled={!!off || ai.busy} aria-busy={ai.busy} aria-describedby={aiId}
                className="inline-flex items-center gap-2 min-h-11 rounded-[10px] border border-eu-line bg-white px-3 font-semibold text-eu-ink text-[length:var(--fs-14)] hover:bg-eu-surface disabled:opacity-50 disabled:cursor-not-allowed">
                {ai.busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Lightbulb className="size-4" aria-hidden />}{ai.busy ? L.aiBusy : L.ai}
              </button>
              <span id={aiId} className="min-w-0 flex-1 basis-[14rem] text-eu-muted text-[length:var(--fs-13)]" aria-live="polite">{ai.note ?? off ?? fmt(L.aiHint, { n: ai.asks })}</span>
            </div>
          );
        })()}
        {cross && (
          <div role="status" className="flex flex-wrap items-center gap-2 rounded-[10px] bg-eu-chip px-3 py-2 text-eu-ink text-[length:var(--fs-14)]">
            <span className="flex-1 min-w-[12rem]">{cross.text}</span>
            <button type="button" onClick={cross.onApply} className="min-h-11 rounded-[10px] bg-eu-navy px-3 font-semibold text-white text-[length:var(--fs-14)]">{cross.apply}</button>
            <button type="button" onClick={cross.onDismiss} className="min-h-11 rounded-[10px] border border-eu-line bg-white px-3 font-semibold text-eu-ink text-[length:var(--fs-14)]">{L.crossNo}</button>
          </div>
        )}
        {notes.map((n) => <p key={n} role="status" className="m-0 flex gap-2 rounded-[10px] bg-[#fbf0db] px-3 py-2 text-[#73480a] text-[length:var(--fs-13)]"><Info className="size-4 shrink-0 mt-0.5" aria-hidden />{n}</p>)}
      </div>
      <ul className="m-0 p-0 list-none divide-y divide-eu-line min-w-0">{specs.map(row)}</ul>
      {fields.length > 0 && <>
        <p className="m-0 px-4 pt-3 pb-1 border-t border-eu-line font-semibold text-eu-ink-3 text-[length:var(--fs-14)]">{L.fieldsTitle}</p>
        <ul className="m-0 p-0 list-none divide-y divide-eu-line min-w-0">{fields.map(row)}</ul>
      </>}
      {rest.length > 0 && (
        <div data-help={restHelp} className="grid gap-3 px-4 py-3 border-t border-eu-line bg-eu-surface min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b className="font-semibold text-eu-ink text-[length:var(--fs-15)]">{fmt(L.restTitle, { n: rest.length })}</b>
            <div role="group" aria-label={L.destLabel} className="inline-flex flex-wrap rounded-[10px] border border-eu-line bg-white p-0.5">
              {(["site", "desc", "ignore"] as const).map((d) => { const I = DEST_ICON[d]; return (
                <button key={d} type="button" aria-pressed={restDest === d} onClick={() => onRestDest(d)} className={`inline-flex items-center gap-1.5 min-h-11 rounded-[8px] px-3 font-semibold text-[length:var(--fs-14)] ${restDest === d ? "bg-eu-navy text-white" : "text-eu-ink-3"}`}><I className="size-4" aria-hidden />{L[d]}</button>
              ); })}
            </div>
          </div>
          <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] max-w-[75ch]">{L.restText}</p>
          <div className="flex flex-wrap gap-2 min-w-0">
            {shown.map((p) => (
              <button key={p.key} type="button" aria-expanded={edit === p.key} aria-label={fmt(L.change, { l: p.label })} onClick={() => setEdit(edit === p.key ? null : p.key)}
                className={`min-h-11 max-w-full rounded-full border px-3 text-left text-[length:var(--fs-14)] [overflow-wrap:anywhere] ${edit === p.key ? "border-eu-blue bg-eu-chip" : "border-eu-line bg-white"}`}>
                <span className="text-eu-ink">{p.label}</span> <span className="text-eu-muted tabular-nums">· {p.count.toLocaleString("el-GR")}</span>{p.own && <span className="text-eu-blue-dark font-semibold"> · {p.own}</span>}
              </button>
            ))}
            {rest.length > 12 && <button type="button" onClick={() => setAll(!all)} className="min-h-11 px-3 font-semibold text-eu-blue text-[length:var(--fs-14)]">{all ? L.less : fmt(L.more, { n: rest.length - 12 })}</button>}
          </div>
          {editing && <div className="max-w-md"><ChoiceSelect label={fmt(L.change, { l: editing.label })} value="" placeholder={fmt(L.change, { l: editing.label })} choices={restChoices} onChange={(k) => { onRestLabel(editing.key, k); setEdit(null); }} /></div>}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => { void navigator.clipboard?.writeText(copyText).then(() => setCopied(true)).catch(() => {}); }} className="inline-flex items-center gap-2 min-h-11 rounded-[10px] border border-eu-line bg-white px-3 font-semibold text-eu-ink text-[length:var(--fs-14)]">
              <Copy className="size-4" aria-hidden />{copied ? L.copied : L.copy}
            </button>
            {onRestAll && <button type="button" onClick={() => { onRestAll(); setRestAllDone(true); }} className="inline-flex items-center gap-2 min-h-11 rounded-[10px] border border-eu-line bg-white px-3 font-semibold text-eu-ink text-[length:var(--fs-14)]">
              {restAllDone ? <Check className="size-4 text-eu-green" aria-hidden /> : null}{restAllDone ? L.restAllDone : L.restAll}
            </button>}
            {labelMemoryOn && <span className="text-eu-muted text-[length:var(--fs-13)]">{L.memory}</span>}
          </div>
        </div>
      )}
    </section>
  );
}
