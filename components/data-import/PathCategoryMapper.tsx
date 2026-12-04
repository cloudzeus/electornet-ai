"use client";
import { useState } from "react";
import { Ban, Check, FolderTree, History, Lightbulb, Undo2 } from "lucide-react";
import { ChoiceSelect, Tag, toneBg, type Choice, type Tone } from "./ChoiceSelect";
import { Notice } from "./ColumnQuestions";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";

/** Μία διαδρομή του προμηθευτή με τις υποψήφιες κατηγορίες της (καλύτερη πρώτη). `evidence` = είδη τεκμηρίων (chips), `why` = 1–3 προτάσεις. */
export type PathItem = {
  key: string; trail: string[]; rows: number; names: string[];
  candidates: { id: string; label: string; share: number; evidence: string[]; why: string[]; /** κάλυψη χαρακτηριστικών: ετικέτες των ειδών που υπάρχουν στην ομάδα της */ coverage?: { hit: number; of: number } }[];
  /** η πρώτη υποψήφια είναι βέβαιη (εφαρμόζεται ως προεπιλογή) · από μνήμη */
  sure: boolean; memory?: boolean;
  /** παρόμοια προηγούμενη απόφαση (μνήμη RAG, οποιουδήποτε προμηθευτή): μόνο πρόταση, δεν εφαρμόζεται ποτέ μόνη της */
  similar?: { decision: "category" | "exclude" | "none"; categoryId: string | null; label: string | null; path: string; file: string | null; at: string; score: number; more: number };
};
type State = "memory" | "sure" | "picked" | "maybe" | "none" | "skipped" | "excluded";
const TONE: Record<State, Tone> = { memory: "memory", sure: "sure", picked: "sure", maybe: "maybe", none: "none", skipped: "muted", excluded: "muted" };
const ORDER: State[] = ["memory", "sure", "picked", "maybe", "none", "skipped", "excluded"];
const n = (x: number) => x.toLocaleString("el-GR");

/**
 * Κατηγορία ανά διαδρομή, όχι ανά είδος. `value`: κλειδί → id κατηγορίας, null = «Αφήνω χωρίς κατηγορία», απουσία = δεν
 * αποφασίστηκε. Οι βέβαιες τις προεπιλέγει το project (φαίνονται ως «Βέβαιη» και αλλάζουν)· οι αβέβαιες ποτέ χωρίς επιλογή.
 */
export function PathCategoryMapper({ help, paths, value, onChange, options, memoryOn, confirmed, onAccept, excluded, onExclude, labels = LABELS_EL }: {
  /** διαδρομές που εξαιρέθηκαν: τα είδη τους δεν εισάγονται · `onExclude(key, true|false)` */ excluded?: Set<string>; onExclude?: (key: string, on: boolean) => void;
  /** κλειδί βοήθειας (data-help) */ help?: string; paths: PathItem[]; value: Record<string, string | null>; onChange: (key: string, id: string | null) => void;
  /** διαδρομές που ο χρήστης επιβεβαίωσε ρητά · «Αποδοχή των βέβαιων» (όλες μαζί) */ confirmed?: Set<string>; onAccept?: (keys: string[]) => void;
  /** όλες οι κατηγορίες για ελεύθερη επιλογή */ options: Choice[]; /** false: η μνήμη δεν είναι ενεργή — οι επιλογές ισχύουν μόνο για αυτό το αρχείο */ memoryOn: boolean; labels?: ImportLabels;
}) {
  const L = labels.paths;
  const [onlyOpen, setOnlyOpen] = useState(false);
  const stateOf = (p: PathItem): State => {
    const v = value[p.key], top = p.candidates[0]?.id;
    if (excluded?.has(p.key)) return "excluded";
    if (v === null) return "skipped";
    if (v === undefined) return p.candidates.length ? "maybe" : "none";
    if (v === top && p.memory) return "memory";
    if (v === top && p.sure) return "sure";
    return "picked";
  };
  const states = paths.map((p) => [p, stateOf(p)] as const);
  const decided = states.filter(([, s]) => s !== "maybe" && s !== "none" && s !== "skipped" && s !== "excluded");
  const items = paths.reduce((a, p) => a + p.rows, 0), itemsDone = decided.reduce((a, [p]) => a + p.rows, 0);
  const open = states.filter(([, s]) => s === "maybe" || s === "none");
  const count = (s: State) => states.filter(([, x]) => x === s);
  const shown = onlyOpen ? open : states;
  const unconfirmed = count("sure").filter(([p]) => !confirmed?.has(p.key)).map(([p]) => p.key);
  return (
    <div data-help={help} className="grid gap-4 min-w-0">
      <div className="grid gap-1">
        <h4 className="m-0 flex items-center gap-2 font-semibold text-foreground text-[length:var(--fs-18)]"><FolderTree className="size-[18px] text-[var(--di-accent,var(--primary))]" aria-hidden />{L.title}</h4>
        <p className="m-0 text-muted-foreground text-[length:var(--fs-14)] max-w-[75ch]">{L.hint}</p>
      </div>
      <div className="grid gap-2 rounded-[14px] border bg-background p-4 min-w-0">
        <div className="flex flex-wrap justify-between gap-2 text-[length:var(--fs-14)]">
          <span className="min-w-0"><b className="text-[length:var(--fs-18)] tabular-nums">{fmt(L.progress, { done: decided.length, all: paths.length, items: n(itemsDone), allItems: n(items) })}</b></span>
          {open.length > 0 && <span className="text-muted-foreground tabular-nums">{fmt(L.left, { n: open.length, items: n(open.reduce((a, [p]) => a + p.rows, 0)) })}</span>}
        </div>
        {/* μπάρα σε είδη (όχι διαδρομές): δείχνει πόσο από το αρχείο έχει πάρει κατηγορία */}
        <div className="flex h-3.5 rounded-full overflow-hidden bg-muted" role="img" aria-label={ORDER.map((s) => `${L.tones[s]} ${count(s).length}`).join(", ")}>
          {ORDER.map((s) => { const r = count(s).reduce((a, [p]) => a + p.rows, 0); return r ? <span key={s} style={{ width: `${(r / items) * 100}%`, background: toneBg[TONE[s]] }} /> : null; })}
        </div>
        <ul className="m-0 p-0 list-none flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-[length:var(--fs-13)]">
          {ORDER.filter((s) => count(s).length).map((s) => <li key={s} className="flex items-center gap-1.5"><i className="inline-block size-2.5 rounded-[3px]" style={{ background: toneBg[TONE[s]] }} aria-hidden />{L.tones[s]} <b className="text-foreground tabular-nums">{count(s).length}</b></li>)}
        </ul>
      </div>
      <Notice tone="info">{memoryOn ? L.memoryNote : L.memoryOff}</Notice>
      <div className="flex flex-wrap items-center justify-between gap-2">
      <div role="radiogroup" aria-label={L.title} className="flex flex-wrap gap-2">
        {[{ v: false, t: fmt(L.showAll, { n: paths.length }) }, { v: true, t: fmt(L.onlyOpen, { n: open.length }) }].map((o) => (
          <button key={String(o.v)} type="button" role="radio" aria-checked={onlyOpen === o.v} onClick={() => setOnlyOpen(o.v)}
            className={`min-h-11 rounded-[10px] border px-3.5 text-[length:var(--fs-14)] ${onlyOpen === o.v ? "font-semibold border-[var(--di-accent,var(--primary))] shadow-[inset_0_0_0_1px_var(--di-accent,var(--primary))]" : ""}`}>{o.t}</button>
        ))}
      </div>
      {onAccept && unconfirmed.length > 0 && (
        <button type="button" onClick={() => onAccept(unconfirmed)} className="min-h-11 inline-flex items-center gap-1.5 rounded-[10px] px-3.5 font-semibold text-white bg-[var(--di-accent,var(--primary))] text-[length:var(--fs-14)]"><Check className="size-4" aria-hidden />{unconfirmed.length === 1 ? L.acceptSureOne : fmt(L.acceptSure, { n: unconfirmed.length })}</button>
      )}
      </div>
      {!shown.length && <p className="m-0 text-muted-foreground text-[length:var(--fs-14)]">{L.empty}</p>}
      <ul className="m-0 p-0 list-none grid gap-2.5 min-w-0">
        {shown.map(([p, s]) => {
          const v = value[p.key], top = p.candidates[0], second = p.candidates[1];
          const leaf = p.trail[p.trail.length - 1] ?? p.key, trail = p.trail.slice(0, -1);
          const choices: Choice[] = [...p.candidates.map((c) => ({ key: c.id, label: c.label, group: L.proposals })), ...options.filter((o) => !p.candidates.some((c) => c.id === o.key)).map((o) => ({ ...o, group: L.all }))];
          const shownCand = p.candidates.find((c) => c.id === v) ?? (v === undefined ? top : undefined);
          return (
            <li key={p.key} className={`grid gap-3 rounded-[14px] border bg-background px-4 py-3.5 min-w-0 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)_auto] md:items-center ${s === "sure" || s === "memory" || s === "picked" ? "border-[var(--di-ok-soft,#cfe3d6)]" : ""} ${s === "excluded" ? "bg-muted/60" : ""}`}>
              <div className="grid gap-0.5 min-w-0">
                {trail.length > 0 && <span className="text-muted-foreground text-[length:var(--fs-13)] [overflow-wrap:anywhere]">{trail.join(" › ")} ›</span>}
                <b className={`font-semibold [overflow-wrap:anywhere] ${s === "excluded" ? "text-muted-foreground line-through" : "text-foreground"}`}>{leaf}</b>
                <span className="text-muted-foreground text-[length:var(--fs-13)] [overflow-wrap:anywhere]">{p.rows === 1 ? L.oneItem : fmt(L.items, { n: n(p.rows) })}{p.names.length ? ` · ${fmt(L.examples, { s: p.names.join(" · ") })}` : ""}</span>
              </div>
              {s === "excluded" ? (
                <div className="grid gap-1.5 min-w-0">
                  <span><Tag tone="muted"><Ban className="size-3.5" aria-hidden />{L.tag.excluded}</Tag></span>
                  <p className="m-0 text-muted-foreground text-[length:var(--fs-13)]">{L.excludedNote}</p>
                </div>
              ) : (
              <div className="grid gap-1.5 min-w-0">
                <ChoiceSelect label={fmt(L.target, { p: p.trail.join(" › ") })} value={v ?? ""} onChange={(id) => onChange(p.key, id)} choices={choices} placeholder={L.choose} />
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <Tag tone={TONE[s]}>{L.tag[s]}</Tag>
                  {s === "sure" && confirmed?.has(p.key) && <Tag tone="sure"><Check className="size-3.5" aria-hidden />{L.confirmed}</Tag>}
                  {/* η πρόταση μία φορά, με το φύλλο έντονο — όχι μπροστά σε κάθε «γιατί» */}
                  {v === undefined && top && (() => { const t = top.label.split(/\s*›\s*/); return <span className="min-w-0 text-[length:var(--fs-14)] [overflow-wrap:anywhere]"><span className="text-muted-foreground">{t.slice(0, -1).join(" › ")}{t.length > 1 ? " › " : ""}</span><b className="font-semibold text-foreground">{t[t.length - 1]}</b></span>; })()}
                </div>
                {shownCand && shownCand.why.length > 0 && (
                  <ul className="m-0 p-0 list-none grid gap-0.5">
                    {shownCand.why.map((w) => <li key={w} className="flex gap-1.5 items-start text-muted-foreground text-[length:var(--fs-13)]"><Check className="size-[15px] shrink-0 mt-0.5 text-[var(--di-ok,#1d5a33)]" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{w}</span></li>)}
                  </ul>
                )}
                {(() => {
                  // κάλυψη χαρακτηριστικών ανά υποψήφια: πράσινη η καλύτερη, γκρι οι υπόλοιπες (και με κείμενο, όχι μόνο χρώμα)
                  const cov = p.candidates.filter((c) => c.coverage && c.coverage.of > 0);
                  if (!cov.length) return null;
                  const best = Math.max(...cov.map((c) => c.coverage!.hit / c.coverage!.of));
                  // καμία ετικέτα δεν ταιριάζει πουθενά: μία πρόταση, όχι μπάρες «0/18» που μοιάζουν με σφάλμα
                  if (best === 0) return <p data-help="foreign.pathcats.coverage" className="m-0 text-muted-foreground text-[length:var(--fs-13)]">{fmt(L.coverageNone, { n: cov[0].coverage!.of })}</p>;
                  return (
                    <div data-help="foreign.pathcats.coverage" className="grid gap-1 min-w-0">
                      <span className="text-muted-foreground text-[length:var(--fs-13)]">{L.coverage}</span>
                      <ul className="m-0 p-0 list-none grid gap-1 min-w-0">
                        {cov.map((c) => {
                          const r = c.coverage!.hit / c.coverage!.of, win = r === best;
                          return (
                            <li key={c.id} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-2 text-[length:var(--fs-13)] min-w-0" aria-label={fmt(L.coverageRow, { c: c.label, h: c.coverage!.hit, o: c.coverage!.of })}>
                              <span className={`truncate ${win ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{c.label.split(/\s*(?:>|›)\s*/).pop()}</span>
                              <span className="block h-2 rounded-full bg-muted overflow-hidden" aria-hidden><span className="block h-full rounded-full" style={{ width: `${Math.max(3, r * 100)}%`, background: win ? toneBg.sure : toneBg.muted }} /></span>
                              <b className={`tabular-nums ${win ? "text-foreground" : "text-muted-foreground font-normal"}`}>{c.coverage!.hit}/{c.coverage!.of}</b>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })()}
                {second && (s === "maybe" || s === "sure") && <p className="m-0 text-muted-foreground text-[length:var(--fs-13)] [overflow-wrap:anywhere]">{fmt(L.second, { c: second.label })}</p>}
                {(() => {
                  // παρόμοια προηγούμενη απόφαση: φαίνεται όσο ο χρήστης δεν έχει αποφασίσει κάτι ίδιο· ποτέ αυτόματη εφαρμογή
                  const h = p.similar, S = L.similar;
                  if (!h || (h.decision === "category" && (!h.categoryId || !h.label || v === h.categoryId)) || (h.decision === "none" && s === "skipped")) return null;
                  const date = h.at ? new Date(h.at).toLocaleDateString("el-GR", { day: "numeric", month: "numeric", timeZone: "Europe/Athens" }) : "";
                  return (
                    <div data-help="foreign.pathcats.similar" className="grid gap-1 rounded-[10px] bg-[var(--di-accent-soft,#eef2f9)] px-3 py-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Tag tone="maybe">{fmt(S.propose[h.decision], { c: h.label ?? "" })}</Tag>
                        <Tag tone="memory"><History className="size-3.5" aria-hidden />{S.tag}</Tag>
                        <span className="text-muted-foreground text-[length:var(--fs-13)] tabular-nums">{fmt(S.score, { p: Math.round(h.score * 100) })}</span>
                        {h.decision === "category" && <button type="button" onClick={() => onChange(p.key, h.categoryId)} className="ml-auto min-h-9 inline-flex items-center gap-1.5 rounded-[10px] border bg-background px-3 font-semibold text-[length:var(--fs-13)]"><Check className="size-4" aria-hidden />{S.use}</button>}
                      </div>
                      <p className="m-0 flex gap-1.5 items-start text-[var(--di-accent-ink,#17356e)] text-[length:var(--fs-13)]"><Lightbulb className="size-[15px] shrink-0 mt-0.5" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{fmt(S.why[h.decision], { p: h.path, c: h.label ?? "" })}{h.file || date ? fmt(S.from, { f: h.file ?? "", d: date }).replace("(, ", "(").replace(", )", ")") : ""}{h.more ? fmt(S.more, { n: h.more }) : ""}. {S.note}</span></p>
                    </div>
                  );
                })()}
              </div>
              )}
              <div className="flex flex-wrap gap-2 md:flex-col md:items-stretch">
                {(s === "maybe" || (s === "sure" && onAccept && !confirmed?.has(p.key))) && top && <button type="button" onClick={() => onChange(p.key, top.id)} className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 rounded-[10px] border px-3.5 font-semibold text-[length:var(--fs-14)]"><Check className="size-4" aria-hidden />{L.accept}</button>}
                {s !== "skipped" && s !== "excluded" && <button type="button" onClick={() => onChange(p.key, null)} className="flex-1 min-h-11 rounded-[10px] border px-3.5 text-[length:var(--fs-14)]">{L.skip}</button>}
                {onExclude && (s === "excluded"
                  ? <button type="button" onClick={() => onExclude(p.key, false)} className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 rounded-[10px] border px-3.5 font-semibold text-[length:var(--fs-14)]"><Undo2 className="size-4" aria-hidden />{L.restore}</button>
                  : <button type="button" onClick={() => onExclude(p.key, true)} className="flex-1 min-h-11 inline-flex items-center justify-center gap-1.5 rounded-[10px] border px-3.5 text-muted-foreground text-[length:var(--fs-14)]"><Ban className="size-4" aria-hidden />{L.exclude}</button>)}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
