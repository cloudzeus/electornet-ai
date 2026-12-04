"use client";
import { FolderTree, ScanText } from "lucide-react";
import { Tag } from "./ChoiceSelect";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";

const SHADES = [1, 0.75, 0.55, 0.38, 0.22];

/**
 * Στήλη-υποκατηγορία: γιατί έγινε μέρος διαδρομής, πώς μοιράζεται η μεγαλύτερη τιμή του γονιού στις τιμές της (μία οικογένεια
 * χρώματος, υπόμνημα με πλήθη) και πόσες διαδρομές βγαίνουν με αυτό το επίπεδο.
 */
export function HierarchyHint({ help, parent, childValues, level, top, paths, before, labels = LABELS_EL }: {
  help?: string; /** επικεφαλίδα του γονιού */ parent: string; childValues: number; level: number;
  top: { parent: string; rows: number; parts: { value: string; rows: number }[] }; /** διαδρομές με / χωρίς αυτό το επίπεδο */ paths: number; before: number; labels?: ImportLabels;
}) {
  const L = labels.colHints;
  const main = top.parts.slice(0, 4), rest = top.parts.slice(4).reduce((a, p) => a + p.rows, 0);
  const parts = rest ? [...main, { value: L.rest, rows: rest }] : main;
  const total = Math.max(1, top.rows);
  return (
    <div data-help={help} className="grid gap-1.5 min-w-0 text-[length:var(--fs-13)]">
      <span className="flex flex-wrap items-center gap-2 min-w-0">
        <FolderTree className="size-4 text-[var(--di-accent,var(--primary))] shrink-0" aria-hidden />
        <b className="font-semibold text-foreground">{fmt(L.hierLevel, { k: level })}</b>
        <Tag tone="sure">{L.sure}</Tag>
      </span>
      <span className="text-muted-foreground [overflow-wrap:anywhere]">{fmt(L.hierReason, { n: childValues.toLocaleString("el-GR"), p: parent })}.</span>
      <span className="text-muted-foreground [overflow-wrap:anywhere]">{fmt(L.hierTop, { p: top.parent, n: top.rows.toLocaleString("el-GR") })}</span>
      <span role="img" aria-label={parts.map((p) => `${p.value} ${p.rows}`).join(", ")} className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
        {parts.map((p, i) => <span key={p.value} className="h-full border-r border-background last:border-r-0" style={{ width: `${(p.rows / total) * 100}%`, background: "var(--di-accent,var(--primary))", opacity: SHADES[i] ?? 0.2 }} />)}
      </span>
      <ul className="m-0 p-0 list-none flex flex-wrap gap-x-3 gap-y-0.5 min-w-0" aria-hidden>
        {parts.map((p, i) => (
          <li key={p.value} className="inline-flex items-center gap-1 min-w-0">
            <span className="size-2.5 rounded-sm shrink-0" style={{ background: "var(--di-accent,var(--primary))", opacity: SHADES[i] ?? 0.2 }} />
            <span className="truncate max-w-[14rem]">{p.value}</span><b className="font-semibold tabular-nums">{p.rows.toLocaleString("el-GR")}</b>
          </li>
        ))}
      </ul>
      <span className="text-foreground">{fmt(L.hierNote, { k: level, x: paths.toLocaleString("el-GR"), y: before.toLocaleString("el-GR") })}</span>
    </div>
  );
}

/** Εύρημα από το περιεχόμενο της στήλης: πρόταση σε μία γραμμή, λεπτή μπάρα (γκρι όταν η στήλη θα αγνοηθεί) και Βέβαιη/Πρόταση. */
export function ContentHint({ help, why, meter, sure, ignore, labels = LABELS_EL }: {
  help?: string; why: string; /** 0–1 */ meter: number; sure: boolean; /** ο στόχος είναι η αγνόηση */ ignore: boolean; labels?: ImportLabels;
}) {
  const L = labels.colHints, pct = Math.round(Math.max(0, Math.min(1, meter)) * 100);
  return (
    <div data-help={help} className="grid gap-1 min-w-0 text-[length:var(--fs-13)]">
      <span className="flex items-start gap-2 min-w-0">
        <ScanText className="size-4 text-[var(--di-accent,var(--primary))] shrink-0 mt-0.5" aria-hidden />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          <span className="text-foreground">{why}</span>{" "}
          <Tag tone={sure ? "sure" : "maybe"}>{sure ? L.sure : L.maybe}</Tag>
          {ignore && <span className="text-muted-foreground"> ({L.ignored})</span>}
        </span>
      </span>
      <span role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={fmt(L.meter, { p: pct })} className="block h-1.5 w-full max-w-[16rem] rounded-full bg-muted overflow-hidden">
        <span className="block h-full rounded-full" style={{ width: `${Math.max(4, pct)}%`, background: ignore ? "var(--di-same,#b9bec8)" : "var(--di-accent,var(--primary))" }} />
      </span>
    </div>
  );
}
