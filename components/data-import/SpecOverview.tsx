"use client";
import { Check, FileSpreadsheet, Search, Zap, Info } from "lucide-react";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";

export type OverviewGroup = { key: string; title: string; meta: string; file: number; auto: number; empty: number; look: number; checked: boolean };

// Χρώματα της μπάρας: ένα ανά ρόλο (αρχείο / αυτόματα / θέλει ματιά / κενό), πάντα με αριθμό και υπόμνημα — ποτέ μόνο χρώμα.
const SEG = { file: "bg-eu-blue text-white", auto: "bg-[#5b6577] text-white", look: "bg-[#f3d9a4] text-[#5c3a08]", empty: "bg-eu-surface-3 text-eu-ink" } as const;

/**
 * Πρώτα η εικόνα: μία πρόταση με το τι θα γίνει, οι πηγές (αρχείο, Icecat, EPREL — η κατάσταση του Κέντρου) και μία μπάρα ανά
 * ομάδα (αρχείο / αυτόματα / κενό). Πατάς μια ομάδα για να την ανοίξεις από κάτω.
 */
export function SpecOverview({ help, summary, lines, fileCount, enrich, barcodeBroken, groups, open, onOpen, labels = LABELS_EL }: {
  help?: string; summary: string; /** δεύτερες γραμμές (ματιά, υπόλοιπο) */ lines: string[]; fileCount: number;
  /** διακόπτες του Κέντρου· null = άγνωστοι (όχι από το Κέντρο) */ enrich: { icecat: boolean; eprel: boolean } | null; barcodeBroken: boolean;
  groups: OverviewGroup[]; open: string | null; onOpen: (key: string) => void; labels?: ImportLabels;
}) {
  const L = labels.cells.overview;
  const tot = groups.reduce((a, g) => ({ file: a.file + g.file, auto: a.auto + g.auto, look: a.look + g.look, empty: a.empty + g.empty }), { file: 0, auto: 0, look: 0, empty: 0 });
  const card = "grid gap-1.5 content-start rounded-[12px] border border-eu-line bg-white p-3 min-w-0";
  const state = (on: boolean | undefined) => <span className={`rounded-md px-2 py-0.5 font-semibold text-[length:var(--fs-13)] ${on ? "bg-[#e6f2ea] text-[#1d5a33]" : "bg-eu-surface-2 text-eu-ink-3"}`}>{on ? L.on : L.off}</span>;
  return (
    <div data-help={help} className="grid gap-3 min-w-0">
      <div className="grid gap-1">
        <h4 className="m-0 font-semibold text-eu-ink text-[length:var(--fs-18)]">{L.title}</h4>
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] max-w-[75ch]">{L.hint}</p>
      </div>
      <div className="grid gap-1 rounded-[12px] bg-eu-chip px-4 py-3">
        <p className="m-0 text-eu-ink text-[length:var(--fs-16)] tabular-nums">{summary}</p>
        {lines.map((l) => <p key={l} className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{l}</p>)}
      </div>
      <div className="grid gap-2 sm:grid-cols-3 min-w-0">
        <div className={card}>
          <span className="flex items-center justify-between gap-2"><b className="flex items-center gap-2 font-semibold text-eu-ink text-[length:var(--fs-15)]"><FileSpreadsheet className="size-4 text-eu-blue" aria-hidden />{L.fileCard}</b><span className="rounded-md bg-eu-chip px-2 py-0.5 font-semibold text-eu-blue-dark text-[length:var(--fs-13)]">{L.always}</span></span>
          <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{fmt(L.fileText, { n: fileCount.toLocaleString("el-GR") })}</p>
        </div>
        <div className={card}>
          <span className="flex items-center justify-between gap-2"><b className="flex items-center gap-2 font-semibold text-eu-ink text-[length:var(--fs-15)]"><Search className="size-4 text-[#1d5a33]" aria-hidden />{L.icecat}</b>{state(enrich?.icecat)}</span>
          <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{enrich?.icecat ? L.later : L.offText}</p>
          {enrich?.icecat && barcodeBroken && <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{L.barcode}</p>}
        </div>
        <div className={card}>
          <span className="flex items-center justify-between gap-2"><b className="flex items-center gap-2 font-semibold text-eu-ink text-[length:var(--fs-15)]"><Zap className="size-4 text-[#73480a]" aria-hidden />{L.eprel}</b>{state(enrich?.eprel)}</span>
          <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{enrich?.eprel ? `${L.eprelText} ${L.later}` : L.offText}</p>
        </div>
      </div>
      <div className="grid gap-2 min-w-0">
        <ul className="m-0 p-0 list-none flex flex-wrap gap-x-4 gap-y-1 text-eu-ink-3 text-[length:var(--fs-13)]" aria-label="Υπόμνημα">
          {([["file", L.legendFile, tot.file], ["auto", L.legendAuto, tot.auto], ["look", L.legendLook, tot.look], ["empty", L.legendEmpty, tot.empty]] as const).map(([k, t, n]) => (
            <li key={k} className="inline-flex items-center gap-1.5"><i className={`inline-block size-3 rounded-[3px] ${SEG[k]} ${k === "empty" ? "border border-eu-muted-3" : ""}`} aria-hidden />{t} <b className="font-semibold text-eu-ink tabular-nums">{n.toLocaleString("el-GR")}</b></li>
          ))}
        </ul>
        <ul className="m-0 p-0 list-none grid gap-1 min-w-0">
          {groups.map((g) => {
            const all = g.file + g.auto + g.look + g.empty, label = fmt(L.bar, { g: g.title, file: g.file, auto: g.auto, look: g.look, empty: g.empty });
            return (
              <li key={g.key}>
                <button type="button" onClick={() => onOpen(g.key)} aria-expanded={open === g.key} aria-label={`${fmt(L.open, { g: g.title })} · ${label}`} title={label}
                  className={`grid w-full gap-2 rounded-[12px] border px-3 py-2 text-left min-h-11 min-w-0 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto] sm:items-center transition-colors ${open === g.key ? "border-eu-blue bg-eu-chip" : "border-eu-line bg-white hover:bg-eu-surface"}`}>
                  <span className="grid min-w-0"><b className="font-semibold text-eu-ink text-[length:var(--fs-14)] [overflow-wrap:anywhere]">{g.title}</b><span className="text-eu-muted text-[length:var(--fs-13)] tabular-nums">{g.meta}</span></span>
                  <span className="flex h-7 gap-0.5 min-w-0" aria-hidden>
                    {all === 0 ? <span className={`flex-1 rounded-[4px] ${SEG.empty}`} /> : ([["file", g.file], ["auto", g.auto], ["look", g.look], ["empty", g.empty]] as const).filter(([, n]) => n > 0).map(([k, n]) => (
                      <span key={k} style={{ flex: n }} className={`flex items-center justify-center rounded-[4px] min-w-6 font-semibold text-[length:var(--fs-13)] tabular-nums ${SEG[k]}`}>{n}</span>
                    ))}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5 text-[length:var(--fs-13)]">
                    {g.look > 0 && <span className="rounded-md bg-[#fbf0db] px-2 py-0.5 font-semibold text-[#73480a]">{fmt(L.lookChip, { n: g.look })}</span>}
                    {g.empty === 0 && g.look === 0 ? <span className="inline-flex items-center gap-1 rounded-md bg-[#e6f2ea] px-2 py-0.5 font-semibold text-[#1d5a33]"><Check className="size-3.5" aria-hidden />{L.full}</span>
                      : g.empty > 0 && <span className="rounded-md bg-[#fbe9e6] px-2 py-0.5 font-semibold text-[#8f2414]">{g.empty === 1 ? L.emptyOne : fmt(L.empties, { n: g.empty })}</span>}
                    {g.checked && <span className="inline-flex items-center gap-1 text-[#1d5a33] font-semibold"><Check className="size-3.5" aria-hidden />{L.checked}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="m-0 flex items-center gap-1.5 text-eu-muted text-[length:var(--fs-13)]"><Info className="size-3.5" aria-hidden />Πατάς μια ομάδα για να δεις ποιο χαρακτηριστικό έρχεται από πού.</p>
      </div>
    </div>
  );
}
