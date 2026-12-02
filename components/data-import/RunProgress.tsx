"use client";
import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, ExternalLink, Info, LoaderCircle, Play, RotateCcw, ShieldCheck, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";
import { BTN, di, statusColor } from "./tokens";

export type RunCounts = { ok: number; warned: number; failed: number };
export type RunIssue = { key: string; title: string; subtitle?: string; message: string; tone: "failed" | "warned" | "stale"; href?: string };
const BAD = "var(--di-problem, var(--destructive))";

/**
 * Το κάτω μέρος της προεπισκόπησης και η εκτέλεση. `idle`: «Τίποτα δεν έχει γραφτεί ακόμη» και το κουμπί με τους αριθμούς.
 * `running`: παρτίδες, μετρητές και τι γράφεται τώρα. `done`: αποτέλεσμα με μπάρα, ό,τι θέλει προσοχή, «Ξανατρέξε τις
 * αποτυχημένες» μόνο για όσες απέτυχαν (όχι για όσες άλλαξαν από την προεπισκόπηση: εκείνες θέλουν νέα προεπισκόπηση) και
 * ξανά «Εκτέλεση» όταν το `plan` έχει γραμμές που δεν έτρεξαν ακόμη.
 */
export function RunProgress({ phase, plan, onRun, blocked, progress, issues = [], retry, onRetry, actions, labels = LABELS_EL }: {
  phase: "idle" | "running" | "done";
  /** τι θα γραφτεί: νέα, συμπληρώσεις (μαζί και οι αλλαγές, αν γράφονται), σύνολο και παρτίδες */
  plan: { create: number; fill: number; total: number; batches: number };
  onRun: () => void; /** λόγος που η εκτέλεση δεν επιτρέπεται τώρα (φαίνεται δίπλα στο κουμπί) */ blocked?: string;
  progress?: RunCounts & { done: number; total: number; batch: number; batches: number; now?: string };
  issues?: RunIssue[]; /** πόσες ξανατρέχουν (μόνο αποτυχημένες, όχι «άλλαξαν») */ retry?: number; onRetry?: () => void;
  actions?: ReactNode; labels?: ImportLabels;
}) {
  const L = labels.run, T = L.tiles;
  const runLabel = fmt(L.button, { create: plan.create, fill: plan.fill });
  const runBtn = <Button className={BTN} disabled={!plan.total || !!blocked} onClick={onRun}><Play className="size-4" aria-hidden />{runLabel}</Button>;

  if (phase === "idle") return (
    <div data-help="hub.run" className="grid gap-4 rounded-[14px] border bg-background p-5 @max-2xl:p-4 min-w-0 @3xl:grid-cols-[minmax(0,1fr)_auto] @3xl:items-center">
      <div className="grid gap-1 min-w-0">
        <p className="m-0 flex gap-2 items-center font-semibold text-[length:var(--fs-15)]" style={{ color: di.ok }}><ShieldCheck className="size-5 shrink-0" aria-hidden />{L.idle}</p>
        <p className="m-0 font-semibold text-foreground text-[length:var(--fs-16)]">{plan.total ? fmt(L.say, { n: plan.total, batches: plan.batches }) : L.nothing}</p>
        <p className="m-0 text-muted-foreground text-[length:var(--fs-14)]">{blocked ?? L.sayHint}</p>
      </div>
      <div className="flex flex-wrap gap-2 @max-2xl:grid">
        {actions}
        {runBtn}
      </div>
    </div>
  );

  const pr = progress ?? { ok: 0, warned: 0, failed: 0, done: 0, total: plan.total, batch: 0, batches: plan.batches };
  const tiles: [string, number, string][] = [[T.ok, pr.ok, statusColor.fill], [T.warned, pr.warned, di.warn], [T.failed, pr.failed, BAD], [T.left, Math.max(0, pr.total - pr.done), statusColor.unchanged]];

  if (phase === "running") return (
    <div data-help="hub.run" className="grid gap-4 min-w-0 @3xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-start">
      <div className="grid gap-4 rounded-[14px] border bg-background p-5 @max-2xl:p-4 min-w-0" aria-live="polite">
        <p className="m-0 font-semibold text-foreground text-[length:var(--fs-28)] tabular-nums">{pr.done} <span className="font-medium text-muted-foreground text-[length:var(--fs-18)]">{fmt(L.of, { n: pr.total })}</span></p>
        <div className="grid gap-1.5">
          <div role="img" aria-label={fmt(L.batches, { done: Math.max(0, pr.batch - 1), of: pr.batches })} className="flex gap-1 h-3">
            {Array.from({ length: Math.max(1, pr.batches) }, (_, i) => (
              <i key={i} className="flex-1 rounded-sm" style={{ background: i < pr.batch - 1 ? statusColor.fill : i === pr.batch - 1 ? `color-mix(in oklch, ${statusColor.fill} 45%, transparent)` : "var(--muted)" }} />
            ))}
          </div>
          <div className="flex justify-between text-muted-foreground text-[length:var(--fs-14)]"><span>{fmt(L.batch, { i: 1 })}</span><span>{fmt(L.batch, { i: pr.batches })}</span></div>
        </div>
        <Tiles tiles={tiles} />
        {pr.now && <p className="m-0 flex gap-2 items-center text-foreground/80 text-[length:var(--fs-14)]"><LoaderCircle className="size-4 animate-spin shrink-0" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{fmt(L.now, { what: pr.now })}</span></p>}
      </div>
      <p className="m-0 flex gap-3 items-start rounded-[14px] p-4 text-[length:var(--fs-14)]" style={{ background: di.warnSoft, color: di.warnInk }}>
        <Info className="size-5 shrink-0" aria-hidden /><span><b className="block font-semibold text-[length:var(--fs-15)]">{L.leave}</b>{L.leaveHint}</span>
      </p>
    </div>
  );

  const n = pr.ok + pr.warned + pr.failed;
  const parts: [number, string, string][] = [[pr.ok, statusColor.fill, L.resultOk], [pr.warned, di.warn, L.resultWarn], [pr.failed, BAD, L.resultFailed]];
  return (
    <div className="grid gap-4 min-w-0">
      <div data-help="hub.run" className="grid gap-4 rounded-[14px] border bg-background p-5 @max-2xl:p-4 min-w-0">
        <h3 className="m-0 font-semibold text-foreground text-[length:var(--fs-18)]">{fmt(L.doneTitle, { ok: pr.ok + pr.warned, n })}</h3>
        <div role="img" aria-label={parts.filter(([v]) => v).map(([v, , t]) => `${v} ${t}`).join(", ")} className="flex gap-0.5 h-7">
          {parts.filter(([v]) => v).map(([v, c], i, a) => <i key={c} className={`block h-full min-w-1.5 ${i === 0 ? "rounded-l-md" : ""} ${i === a.length - 1 ? "rounded-r-md" : ""}`} style={{ flex: v, background: c }} />)}
        </div>
        <ul className="m-0 p-0 list-none flex flex-wrap gap-x-6 gap-y-1 text-[length:var(--fs-14)] text-muted-foreground">
          {parts.map(([v, c, t]) => <li key={t} className="flex gap-2 items-center"><span aria-hidden className="size-2.5 rounded-full" style={{ background: c }} /><b className="font-semibold text-foreground text-[length:var(--fs-16)] tabular-nums">{v}</b>{t}</li>)}
        </ul>
      </div>

      {issues.length > 0 && (
        <div className="grid gap-2 min-w-0">
          <h4 className="m-0 font-semibold text-foreground text-[length:var(--fs-16)]">{fmt(L.attention, { n: issues.length })}</h4>
          <ul className="m-0 p-0 list-none grid rounded-[14px] border bg-background overflow-hidden">
            {issues.map((it) => {
              const [Icon, color] = it.tone === "failed" ? [CircleAlert, BAD] : [TriangleAlert, di.warn];
              return (
                <li key={it.key} className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] gap-3 items-start px-4 py-3 border-t first:border-t-0 text-[length:var(--fs-14)]">
                  <Icon className="size-5 mt-0.5" style={{ color }} aria-hidden />
                  <span className="min-w-0 grid gap-0.5">
                    <b className="font-semibold text-foreground text-[length:var(--fs-15)] [overflow-wrap:anywhere]">{it.title}</b>
                    {it.subtitle && <span className="text-muted-foreground">{it.subtitle}</span>}
                    <span className="text-foreground/85 [overflow-wrap:anywhere]">{it.tone === "stale" ? L.stale : it.message}</span>
                  </span>
                  {it.href ? <a href={it.href} target="_blank" rel="noreferrer" className="grid place-items-center size-11 text-[var(--di-accent-ink,var(--primary))]" aria-label={it.title}><ExternalLink className="size-4" aria-hidden /></a> : <span />}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="grid gap-4 rounded-[14px] border bg-background p-5 @max-2xl:p-4 min-w-0 @3xl:grid-cols-[minmax(0,1fr)_auto] @3xl:items-center">
        <div className="grid gap-1 min-w-0">
          {retry ? <><p className="m-0 font-semibold text-foreground text-[length:var(--fs-16)]">{fmt(L.retrySay, { n: retry })}</p><p className="m-0 text-muted-foreground text-[length:var(--fs-14)]">{L.retryHint}</p></>
            : plan.total ? <><p className="m-0 font-semibold text-foreground text-[length:var(--fs-16)]">{fmt(L.more, { n: plan.total })}</p><p className="m-0 text-muted-foreground text-[length:var(--fs-14)]">{blocked ?? L.moreHint}</p></>
            : <p className="m-0 flex gap-2 items-center font-semibold text-[length:var(--fs-15)]" style={{ color: di.ok }}><CircleCheck className="size-5" aria-hidden />{fmt(L.doneTitle, { ok: pr.ok + pr.warned, n })}</p>}
        </div>
        <div className="flex flex-wrap gap-2 @max-2xl:grid">
          {actions}
          {retry && onRetry ? <Button data-help="hub.retry" className={BTN} variant={plan.total ? "outline" : "default"} disabled={!!blocked} onClick={onRetry}><RotateCcw className="size-4" aria-hidden />{fmt(L.retry, { n: retry })}</Button> : null}
          {/* ξανά «Εκτέλεση» για όσες δεν έτρεξαν ακόμη (νέες επιλογές, ή μετά από διακοπή) — χωρίς να φύγεις από την προεπισκόπηση */}
          {plan.total > 0 && runBtn}
        </div>
      </div>
    </div>
  );
}

function Tiles({ tiles }: { tiles: [string, number, string][] }) {
  return (
    <div className="grid grid-cols-4 gap-3 @max-2xl:grid-cols-2">
      {tiles.map(([l, v, c]) => (
        <div key={l} className="grid gap-1 rounded-[10px] border p-3 min-w-0">
          <span className="flex gap-1.5 items-center text-muted-foreground text-[length:var(--fs-14)]"><span aria-hidden className="size-2.5 rounded-full shrink-0" style={{ background: c }} />{l}</span>
          <span className="font-semibold text-foreground text-[length:var(--fs-22)] tabular-nums">{v}</span>
        </div>
      ))}
    </div>
  );
}
