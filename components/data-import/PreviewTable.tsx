"use client";
import { useMemo, useState, type ReactNode } from "react";
import { Check, ChevronDown, CircleAlert, CircleCheck, Search, ShoppingCart, TriangleAlert } from "lucide-react";
import type { PreviewRow, RowStatus, RunOutcome } from "@/lib/data-import/diff";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";
import { STATUS_ORDER, type PreviewFilter } from "./PreviewSummary";
import { RowDiffDrawer } from "./RowDiffDrawer";
import { di, statusColor } from "./tokens";

const PAGE = 100;
const COLS = "grid-cols-[minmax(0,10rem)_minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,5rem)_2rem]";
const written = (r: PreviewRow) => r.groups.filter((g) => g.state !== "skip" && g.state !== "pending" && g.state !== "info" && g.diffs.length);

/**
 * Οι γραμμές της προεπισκόπησης: φίλτρα-chips (ίδια με τη σύνοψη), αναζήτηση, σελίδες των 100 και άνοιγμα κάθε γραμμής
 * στο `RowDiffDrawer` (ή ό,τι δώσει το `renderDrawer`). Προαιρετικά: επιλογή γραμμών για εκτέλεση (`selected`) και
 * σημάδι αποτελέσματος ανά γραμμή (`results`). Στο στενό πλάτος κάθε γραμμή γίνεται κάρτα.
 */
export function PreviewTable({ rows, counts, filter, onFilter, renderDrawer, selected, onSelect, results, labels = LABELS_EL }: {
  rows: PreviewRow[]; counts: Record<RowStatus, number> & { highlighted: number }; filter: PreviewFilter; onFilter: (f: PreviewFilter) => void;
  renderDrawer?: (row: PreviewRow) => ReactNode;
  /** επιλογή για εκτέλεση: χωρίς `onSelect` δεν φαίνονται κουτάκια */
  selected?: ReadonlySet<string>; onSelect?: (next: Set<string>) => void;
  results?: Record<string, RunOutcome>; labels?: ImportLabels;
}) {
  const L = labels.table, S = labels.statuses;
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());

  const shown = useMemo(() => {
    const n = q.trim().toLocaleLowerCase("el");
    return rows.filter((r) =>
      (filter === "all" || (filter === "highlighted" ? !!r.highlight && (r.status === "fill" || r.status === "update") : r.status === filter)) &&
      (!n || [r.title, r.subtitle, r.ref?.label, r.key].some((s) => s?.toLocaleLowerCase("el").includes(n))));
  }, [rows, filter, q]);
  // shortcut: σελίδες των 100 αντί για virtualizer· αν οι γραμμές ξεπερνούν συχνά τις ~2000, βάλε virtualizer
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const p = Math.min(page, pages - 1);
  const slice = shown.slice(p * PAGE, p * PAGE + PAGE);
  const total = STATUS_ORDER.reduce((a, s) => a + counts[s], 0);
  const sel = onSelect ? selected ?? new Set<string>() : null;

  const toggle = (k: string) => setOpen((o) => { const n = new Set(o); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const chip = (f: PreviewFilter, label: string, n: number, dot?: string) => (
    <button key={f} type="button" aria-pressed={filter === f} disabled={!n && filter !== f} onClick={() => { onFilter(f); setPage(0); }}
      className="inline-flex items-center gap-1.5 min-h-8 rounded-full border px-2.5 text-[length:var(--fs-14)] font-medium transition-colors aria-pressed:border-[var(--di-accent,var(--primary))] aria-pressed:bg-[var(--di-accent-soft,var(--muted))] enabled:hover:bg-muted/60 disabled:opacity-50">
      {dot && <span aria-hidden className="size-2.5 rounded-full" style={{ background: dot }} />}{label}<span className="tabular-nums text-muted-foreground">{n}</span>
    </button>
  );

  return (
    <div data-help="hub.rows" className="grid gap-2 min-w-0">
      <div className="flex flex-wrap gap-1.5 items-center" aria-label={L.all}>
        {chip("all", L.all, total)}
        {STATUS_ORDER.map((s) => chip(s, S[s].name, counts[s], statusColor[s]))}
        {counts.highlighted > 0 && chip("highlighted", L.highlighted, counts.highlighted)}
        <label className="relative flex-[1_1_11rem] min-w-0">
          <span className="sr-only">{L.search}</span>
          <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder={L.search}
            className="w-full min-h-8 rounded-[10px] border bg-background pl-9 pr-3 text-[length:var(--fs-14)]" />
        </label>
      </div>

      {sel && onSelect && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 items-center text-[length:var(--fs-14)] text-muted-foreground">
          <span>{fmt(L.selected, { n: sel.size })}</span>
          <button type="button" className="min-h-6 font-semibold text-[var(--di-accent-ink,var(--primary))] hover:underline" onClick={() => onSelect(new Set([...sel, ...shown.map((r) => r.key)]))}>{L.selectAll}</button>
          <button type="button" className="min-h-6 font-semibold text-[var(--di-accent-ink,var(--primary))] hover:underline" onClick={() => { const n = new Set(sel); shown.forEach((r) => n.delete(r.key)); onSelect(n); }}>{L.selectNone}</button>
        </div>
      )}

      <div className="grid rounded-[14px] border bg-background overflow-hidden min-w-0">
        <div className={`grid ${COLS} gap-3 px-4 py-1.5 bg-muted/60 text-muted-foreground font-medium text-[length:var(--fs-12)] @max-3xl:hidden`}>
          <span>{L.head.status}</span><span>{L.head.item}</span><span>{L.head.found}</span><span>{L.head.fields}</span><span />
        </div>
        {slice.length === 0 && <p className="m-0 px-4 py-6 text-muted-foreground text-[length:var(--fs-15)]">{L.empty}</p>}
        {slice.map((r) => {
          const isOpen = open.has(r.key), res = results?.[r.key], lv = written(r);
          const nFields = lv.reduce((a, g) => a + g.diffs.length, 0);
          const found = r.ref ? [r.matchedBy && fmt(L.foundBy, { by: r.matchedBy }), r.ref.label].filter(Boolean).join(" · ") : r.status === "create" ? L.notFound : r.errors[0] ?? "";
          return (
            <div key={r.key} className="border-t first:border-t-0">
              <div className="flex items-stretch min-w-0">
                {sel && onSelect && (
                  <label className="grid place-items-center w-11 shrink-0 cursor-pointer" title={L.select}>
                    <span className="sr-only">{`${L.select}: ${r.title}`}</span>
                    <input type="checkbox" className="size-5 accent-[var(--di-accent,var(--primary))]" checked={sel.has(r.key)}
                      onChange={() => { const n = new Set(sel); if (n.has(r.key)) n.delete(r.key); else n.add(r.key); onSelect(n); }} />
                  </label>
                )}
                <button type="button" aria-expanded={isOpen} onClick={() => toggle(r.key)}
                  className={`flex-1 min-w-0 grid ${COLS} gap-3 items-center px-4 py-1.5 text-left hover:bg-muted/40 @max-3xl:grid-cols-[minmax(0,1fr)_2.75rem] @max-3xl:gap-x-2 @max-3xl:gap-y-1.5 ${sel ? "pl-1" : ""}`}>
                  <span className="@max-3xl:col-start-1 flex flex-wrap gap-1.5 items-center">
                    <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium text-[length:var(--fs-14)]">
                      <span aria-hidden className="size-2.5 rounded-full" style={{ background: statusColor[r.status] }} />{S[r.status].name}
                    </span>
                    {res && <Result res={res} labels={labels} />}
                  </span>
                  <span className="min-w-0 @max-3xl:col-start-1">
                    <b className="block font-semibold text-foreground text-[length:var(--fs-15)] [overflow-wrap:anywhere]">{r.title}</b>
                    {/* κωδικός και σημάνσεις στην ίδια γραμμή: δύο γραμμές ανά είδος αντί για τρεις */}
                    {(r.subtitle || r.highlight || lv.length > 0) && (
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {r.subtitle && <span className="text-muted-foreground text-[length:var(--fs-14)] [overflow-wrap:anywhere]">{r.subtitle}</span>}
                        {r.highlight && <span className="inline-flex items-center gap-1 rounded-md px-2 font-semibold text-white text-[length:var(--fs-14)]" style={{ background: di.accent }}><ShoppingCart className="size-3.5" aria-hidden />{r.highlight}</span>}
                        {lv.map((g) => <span key={g.key} className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 text-foreground/80 text-[length:var(--fs-12)]"><Check className="size-3" style={{ color: di.ok }} aria-hidden />{g.title}</span>)}
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 text-[length:var(--fs-14)] text-foreground/80 @max-3xl:col-start-1">
                    <span className="[overflow-wrap:anywhere]">{found}</span>
                    {r.ref && r.errors[0] && <span className="block font-medium text-destructive [overflow-wrap:anywhere]">{r.errors[0]}</span>}
                    {r.category && (
                      <span className="block text-muted-foreground" style={r.category.pending ? { color: di.warnInk } : undefined}>
                        {r.category.pending && <TriangleAlert className="inline size-3.5 mr-1 -mt-0.5" aria-hidden />}
                        {r.category.pending ? r.category.label : fmt(L.category, { c: r.category.label })}
                        {r.category.source && <span className="ml-1.5 rounded-md bg-muted px-1.5">{r.category.source}</span>}
                      </span>
                    )}
                  </span>
                  <span className="text-muted-foreground text-[length:var(--fs-14)] @max-3xl:col-start-1">{nFields === 0 ? L.noFields : nFields === 1 ? L.oneField : fmt(L.fields, { n: nFields })}</span>
                  <span className="grid place-items-center size-8 @max-3xl:col-start-2 @max-3xl:row-start-1" aria-hidden>
                    <ChevronDown className={`size-5 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </span>
                  <span className="sr-only">{isOpen ? L.close : L.open}</span>
                </button>
              </div>
              {isOpen && (renderDrawer ? renderDrawer(r) : <RowDiffDrawer row={r} labels={labels} />)}
            </div>
          );
        })}
      </div>

      {pages > 1 && (
        <nav aria-label={L.pages} className="flex flex-wrap gap-3 items-center justify-between text-[length:var(--fs-14)] text-muted-foreground">
          <span>{fmt(L.range, { from: p * PAGE + 1, to: Math.min(shown.length, p * PAGE + PAGE), n: shown.length })}</span>
          <span className="flex gap-2">
            <button type="button" disabled={p === 0} onClick={() => setPage(p - 1)} className="min-h-11 rounded-[10px] border px-4 font-semibold disabled:opacity-50">{L.prev}</button>
            <button type="button" disabled={p >= pages - 1} onClick={() => setPage(p + 1)} className="min-h-11 rounded-[10px] border px-4 font-semibold disabled:opacity-50">{L.next}</button>
          </span>
        </nav>
      )}
    </div>
  );
}

function Result({ res, labels }: { res: RunOutcome; labels: ImportLabels }) {
  const L = labels.table;
  const [Icon, color, text] = res.ok ? [CircleCheck, di.ok, L.ok] : res.stale ? [TriangleAlert, di.warn, L.failed] : [CircleAlert, "var(--di-problem, var(--destructive))", L.failed];
  return (
    <span className="inline-flex items-center gap-1 font-medium text-[length:var(--fs-14)]" style={{ color }} title={res.message}>
      <Icon className="size-4" aria-hidden />{text}
    </span>
  );
}
