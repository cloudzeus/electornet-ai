"use client";
import { Check, FileSpreadsheet, Search, Zap, Info, Loader2, RefreshCw } from "lucide-react";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";

export type OverviewGroup = { key: string; title: string; meta: string; file: number; icecat: number; eprel: number; auto: number; empty: number; look: number; checked: boolean };
/** Αποτέλεσμα του «Ψάξε τώρα» (μόνο οι μετρητές, όπως τους έδωσε η αναζήτηση — ποτέ υπολογισμένοι εδώ). */
export type SourceResult = {
  total: number; asked: number; icecat?: { asked: number; found: number; none: number; failed: number; late: number }; eprel?: { asked: number; matched: number; none: number; ambiguous: number; failed: number; late: number; noKey?: true };
};
/** Το κουμπί αναζήτησης: `total` είδη των ομάδων (το «σε N είδη» το κόβει ο καλών στο όριο), `result` μετά την αναζήτηση. */
/** `stale`: υπάρχει αποτέλεσμα, αλλά για άλλες κατηγορίες (άλλαξαν στο μεταξύ) — δεν εφαρμόζεται, ζητά νέα αναζήτηση */
export type SourceSearch = { items: number; busy: boolean; result: SourceResult | null; error?: string; stale?: boolean; onSearch: () => void };

// Χρώματα της μπάρας: ένα ανά πηγή (αρχείο / Icecat / EPREL / αυτόματα / θέλει ματιά / κενό), πάντα με αριθμό και υπόμνημα — ποτέ μόνο χρώμα.
const SEG = { file: "bg-eu-blue text-white", icecat: "bg-[#1f7a49] text-white", eprel: "bg-[#8a5a10] text-white", auto: "bg-[#5b6577] text-white", look: "bg-[#f3d9a4] text-[#5c3a08]", empty: "bg-eu-surface-3 text-eu-ink" } as const;
const KEYS = ["file", "eprel", "icecat", "auto", "look", "empty"] as const;

/**
 * Πρώτα η εικόνα: μία πρόταση με το τι θα γίνει, οι πηγές (αρχείο, Icecat, EPREL — η κατάσταση του Κέντρου) και μία μπάρα ανά
 * ομάδα (αρχείο / αυτόματα / κενό). Πατάς μια ομάδα για να την ανοίξεις από κάτω.
 */
export function SpecOverview({ help, sourcesHelp, summary, lines, fileCount, enrich, barcodeBroken, search, groups, open, onOpen, labels = LABELS_EL }: {
  help?: string; summary: string; /** δεύτερες γραμμές (ματιά, υπόλοιπο) */ lines: string[]; fileCount: number;
  /** διακόπτες του Κέντρου· null = χωρίς Κέντρο (τότε ψάχνονται και τα δύο, όπως στην προεπισκόπηση) */ enrich: { icecat: boolean; eprel: boolean } | null; barcodeBroken: boolean;
  sourcesHelp?: string; /** «Ψάξε τώρα» (λείπει = χωρίς αναζήτηση στο βήμα) */ search?: SourceSearch;
  groups: OverviewGroup[]; open: string | null; onOpen: (key: string) => void; labels?: ImportLabels;
}) {
  const L = labels.cells.overview;
  const tot = Object.fromEntries(KEYS.map((k) => [k, groups.reduce((a, g) => a + g[k], 0)])) as Record<(typeof KEYS)[number], number>;
  const on = enrich ?? { icecat: true, eprel: true }, res = search?.result, num = (x: number) => x.toLocaleString("el-GR");
  const counts = (parts: [string, number][]) => parts.filter(([, x]) => x > 0).map(([t]) => t).join(" · ");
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
      <div data-help={sourcesHelp} className="grid gap-2 min-w-0">
        <div className="grid gap-2 sm:grid-cols-3 min-w-0">
          <div className={card}>
            <span className="flex items-center justify-between gap-2"><b className="flex items-center gap-2 font-semibold text-eu-ink text-[length:var(--fs-15)]"><FileSpreadsheet className="size-4 text-eu-blue" aria-hidden />{L.fileCard}</b><span className="rounded-md bg-eu-chip px-2 py-0.5 font-semibold text-eu-blue-dark text-[length:var(--fs-13)]">{L.always}</span></span>
            <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{fmt(L.fileText, { n: num(fileCount) })}</p>
          </div>
          <div className={card}>
            <span className="flex items-center justify-between gap-2"><b className="flex items-center gap-2 font-semibold text-eu-ink text-[length:var(--fs-15)]"><Search className="size-4 text-[#1d5a33]" aria-hidden />{L.icecat}</b>{state(on.icecat)}</span>
            {!on.icecat ? <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{L.offText}</p> : res?.icecat ? <>
              <p className="m-0 text-eu-ink text-[length:var(--fs-14)] tabular-nums"><b className="font-semibold text-[length:var(--fs-18)]">{num(res.icecat.found)}</b> {fmt(L.foundOf, { n: num(res.icecat.asked) })}{tot.icecat > 0 && <> · {fmt(L.fills, { n: num(tot.icecat) })}</>}</p>
              <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] tabular-nums">{counts([[fmt(L.none, { n: num(res.icecat.none) }), res.icecat.none], [fmt(L.failed, { n: num(res.icecat.failed) }), res.icecat.failed], [fmt(L.late, { n: num(res.icecat.late) }), res.icecat.late]])}</p>
            </> : <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{L.later}</p>}
            {on.icecat && barcodeBroken && <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{L.barcode}</p>}
          </div>
          <div className={card}>
            <span className="flex items-center justify-between gap-2"><b className="flex items-center gap-2 font-semibold text-eu-ink text-[length:var(--fs-15)]"><Zap className="size-4 text-[#73480a]" aria-hidden />{L.eprel}</b>{state(on.eprel)}</span>
            {!on.eprel ? <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{L.offText}</p> : <>
              {res && (res.eprel?.noKey ? <p className="m-0 text-[#8f2414] text-[length:var(--fs-14)]">{L.eprelNoKey}</p> : res.eprel ? <>
                <p className="m-0 text-eu-ink text-[length:var(--fs-14)] tabular-nums"><b className="font-semibold text-[length:var(--fs-18)]">{num(res.eprel.matched)}</b> {fmt(L.foundOf, { n: num(res.eprel.asked) })}{tot.eprel > 0 && <> · {fmt(L.fills, { n: num(tot.eprel) })}</>}</p>
                <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] tabular-nums">{counts([[fmt(L.none, { n: num(res.eprel.none) }), res.eprel.none], [fmt(L.ambiguous, { n: num(res.eprel.ambiguous) }), res.eprel.ambiguous], [fmt(L.failed, { n: num(res.eprel.failed) }), res.eprel.failed], [fmt(L.late, { n: num(res.eprel.late) }), res.eprel.late]])}</p>
              </> : <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{L.eprelNoGroup}</p>)}
              <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{res ? L.eprelText : `${L.eprelText} ${L.later}`}</p>
            </>}
          </div>
        </div>
        {search && (on.icecat || on.eprel) && search.items > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 min-w-0">
            <button type="button" onClick={search.onSearch} disabled={search.busy} aria-busy={search.busy}
              className="inline-flex items-center gap-2 min-h-11 rounded-[10px] border border-eu-line bg-white px-3 font-semibold text-eu-ink text-[length:var(--fs-14)] hover:bg-eu-surface disabled:opacity-60 disabled:cursor-wait">
              {search.busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : res ? <RefreshCw className="size-4" aria-hidden /> : <Search className="size-4" aria-hidden />}
              {search.busy ? L.searching : res ? L.again : search.items === 1 ? L.searchOne : fmt(L.search, { n: num(search.items) })}
            </button>
            <span className="min-w-0 flex-1 basis-[16rem] text-eu-muted text-[length:var(--fs-13)]" aria-live="polite">
              {search.error ? <span className="text-[#8f2414]">{fmt(L.searchErr, { e: search.error })}</span> : search.stale && !res ? <span role="status" className="text-[#73480a] font-semibold">{L.searchStale}</span> : res && res.asked < res.total ? fmt(L.sample, { n: num(res.asked), all: num(res.total) }) : L.searchHint}
            </span>
          </div>
        )}
        {!enrich && <p className="m-0 flex items-center gap-1.5 text-eu-muted text-[length:var(--fs-13)]"><Info className="size-3.5 shrink-0" aria-hidden />{L.noHub}</p>}
      </div>
      <div className="grid gap-2 min-w-0">
        <ul className="m-0 p-0 list-none flex flex-wrap gap-x-4 gap-y-1 text-eu-ink-3 text-[length:var(--fs-13)]" aria-label="Υπόμνημα">
          {([["file", L.legendFile], ["eprel", L.legendEprel], ["icecat", L.legendIcecat], ["auto", L.legendAuto], ["look", L.legendLook], ["empty", L.legendEmpty]] as const).filter(([k]) => tot[k] > 0 || (k !== "icecat" && k !== "eprel")).map(([k, t]) => [k, t, tot[k]] as const).map(([k, t, n]) => (
            <li key={k} className="inline-flex items-center gap-1.5"><i className={`inline-block size-3 rounded-[3px] ${SEG[k]} ${k === "empty" ? "border border-eu-muted-3" : ""}`} aria-hidden />{t} <b className="font-semibold text-eu-ink tabular-nums">{n.toLocaleString("el-GR")}</b></li>
          ))}
        </ul>
        <ul className="m-0 p-0 list-none grid gap-1 min-w-0">
          {groups.map((g) => {
            const all = KEYS.reduce((a, k) => a + g[k], 0), label = fmt(L.bar, { g: g.title, file: g.file, icecat: g.icecat, eprel: g.eprel, auto: g.auto, look: g.look, empty: g.empty });
            return (
              <li key={g.key}>
                <button type="button" onClick={() => onOpen(g.key)} aria-expanded={open === g.key} aria-label={`${fmt(L.open, { g: g.title })} · ${label}`} title={label}
                  className={`grid w-full gap-2 rounded-[12px] border px-3 py-2 text-left min-h-11 min-w-0 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto] sm:items-center transition-colors ${open === g.key ? "border-eu-blue bg-eu-chip" : "border-eu-line bg-white hover:bg-eu-surface"}`}>
                  <span className="grid min-w-0"><b className="font-semibold text-eu-ink text-[length:var(--fs-14)] [overflow-wrap:anywhere]">{g.title}</b><span className="text-eu-muted text-[length:var(--fs-13)] tabular-nums">{g.meta}</span></span>
                  <span className="flex h-7 gap-0.5 min-w-0" aria-hidden>
                    {all === 0 ? <span className={`flex-1 rounded-[4px] ${SEG.empty}`} /> : KEYS.map((k) => [k, g[k]] as const).filter(([, n]) => n > 0).map(([k, n]) => (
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
