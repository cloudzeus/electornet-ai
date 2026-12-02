"use client";
import { useMemo, useState } from "react";
import { summarize, type PreviewRow, type RunOutcome } from "@/lib/data-import/diff";
import type { WebExcludedChoice } from "@/lib/catalog/foreign-import/plan-core";
import { WEB_FLAG_OFF } from "@/lib/softone/web-price-core";
import { PreviewSummary, type PreviewFilter } from "@/components/data-import/PreviewSummary";
import { PreviewTable } from "@/components/data-import/PreviewTable";
import { WritePolicy, type WriteMode } from "@/components/data-import/WritePolicy";
import { RunProgress, type RunIssue } from "@/components/data-import/RunProgress";

export type TemplateResult = RunOutcome & { warnings?: string[]; mtrl?: number };
export const FLAG_OPTIONS: { value: WebExcludedChoice; label: string }[] = [{ value: "keep", label: "Καμία αλλαγή" }, { value: "hide", label: "Κρύψ' τα" }, { value: "show", label: "Εμφάνισέ τα" }];

/**
 * Euronics προσαρμογέας της κοινής προεπισκόπησης για το δικό μας template: ομάδες «Πεδία eshop» / «Τιμή web» /
 * «Χαρακτηριστικά» / «Μόνο στο eshop» (έρχονται έτοιμες από τον server), πολιτική εγγραφής, «Εξαίρεση Web» ανά αρχείο
 * και εκτέλεση σε παρτίδες. Τα δεδομένα και οι κλήσεις μένουν στο SupplierSheets.
 */
export function TemplatePreview({ preview, media, results, progress, batch, mode, onMode, flag, onFlag, flagOn, toSoftone, busy, onRun, onRetry, retry }: {
  preview: PreviewRow[]; media: boolean; results: Record<string, TemplateResult>;
  progress: { done: number; total: number; batch: number; batches: number } | null; batch: number;
  mode: WriteMode; onMode: (m: WriteMode) => void; flag: WebExcludedChoice; onFlag: (c: WebExcludedChoice) => void; flagOn: boolean; toSoftone: boolean;
  busy: boolean; onRun: () => void; onRetry: () => void; retry: number;
}) {
  const [filter, setFilter] = useState<PreviewFilter>(() => (preview.some((r) => r.status === "problem") ? "problem" : "all"));
  const counts = useMemo(() => summarize(preview), [preview]);
  const todo = preview.filter((r) => (r.status === "create" || r.status === "fill" || r.status === "update") && !results[r.key]); // όσες δεν έτρεξαν ακόμη· οι αποτυχημένες πάνε από το «Ξανατρέξε»
  const plan = { create: todo.filter((r) => r.status === "create").length, fill: todo.filter((r) => r.status !== "create").length, total: todo.length, batches: Math.ceil(todo.length / batch) };

  const vals = Object.values(results);
  const ok = vals.filter((r) => r.ok && !r.warnings?.length).length, warned = vals.filter((r) => r.ok && r.warnings?.length).length;
  const phase = progress && progress.done < progress.total ? "running" : vals.length ? "done" : "idle";
  const byKey = new Map(preview.map((r) => [r.key, r]));
  const issues: RunIssue[] = Object.entries(results).filter(([, r]) => !r.ok || r.warnings?.length).map(([k, r]) => {
    const row = byKey.get(k);
    return { key: k, title: row?.title || k, subtitle: row?.subtitle, tone: r.stale ? "stale" : r.ok ? "warned" : "failed", message: r.ok ? r.warnings!.join(" ") : r.message ?? "", href: row?.ref?.href };
  });

  return (
    <div className="grid gap-5 min-w-0 @container">
      <PreviewSummary counts={counts} filter={filter} onFilter={setFilter} aside={!media && (
        <WritePolicy value={mode} onChange={onMode} changedCount={counts.update} disabled={busy}
          recommended={{ mode: "changed", why: "Προτείνεται για δικό μας template: γράφει ό,τι διόρθωσες στο αρχείο." }}
          fileChoice={toSoftone ? {
            legend: "«Εξαίρεση Web» στα είδη που υπάρχουν ήδη", options: FLAG_OPTIONS, value: flag, onChange: (v) => onFlag(v as WebExcludedChoice),
            hint: "«Κρύψ' τα» τα βγάζει από το eshop, «Εμφάνισέ τα» τα βάζει. Τα νέα είδη μπαίνουν πάντα κρυφά.",
            disabled: flagOn ? undefined : `${WEB_FLAG_OFF} Μένει «Καμία αλλαγή».`,
          } : undefined} />
      )} />
      <PreviewTable rows={preview} counts={counts} filter={filter} onFilter={setFilter} results={results} />
      <RunProgress phase={phase} plan={plan} onRun={onRun} blocked={busy && phase === "idle" ? "Περίμενε να τελειώσει ο έλεγχος." : undefined}
        progress={progress ? { ...progress, ok, warned, failed: vals.length - ok - warned } : undefined}
        issues={issues} retry={phase === "done" ? retry : 0} onRetry={onRetry} />
    </div>
  );
}
