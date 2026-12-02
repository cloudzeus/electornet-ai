"use client";
import type { ReactNode } from "react";
import { ArrowRight, Check, CircleAlert, FileSpreadsheet, History, Info, List } from "lucide-react";
import type { FileKind } from "@/lib/data-import/detect";
import { Button } from "@/components/ui/button";
import { LABELS_EL, type ImportLabels } from "./labels.el";
import { BTN, di } from "./tokens";

export type DetectedCheck = { tone: "ok" | "info" | "warn"; text: ReactNode };

const KIND: Record<FileKind["kind"], { Icon: typeof FileSpreadsheet; top: string; tile: string; ink: string }> = {
  template: { Icon: FileSpreadsheet, top: di.accentInk, tile: di.accentSoft, ink: di.accentInk },
  foreign: { Icon: FileSpreadsheet, top: "var(--di-accent-2, var(--primary))", tile: di.accentSoft, ink: di.accentInk },
  keys: { Icon: List, top: di.warn, tile: di.warnSoft, ink: di.warnInk },
};
const CHECK = { ok: [Check, di.ok], info: [Info, di.accentInk], warn: [CircleAlert, di.warn] } as const;

/**
 * Η κάρτα αναγνώρισης: τι είναι το αρχείο (`kind` → χρώμα και εικονίδιο), μια γραμμή μεγεθών, προαιρετικά «το έχω ξαναδεί»,
 * οι κουκκίδες ελέγχου, το επόμενο βήμα και δύο ενέργειες. Όλα τα κείμενα έρχονται από τον καλούντα.
 */
export function DetectedFileCard({ kind, title, meta, memory, checks, next, onContinue, onReject, continueLabel, rejectLabel, busy = false, labels = LABELS_EL }: {
  kind: FileKind["kind"]; title: string; meta?: ReactNode; memory?: ReactNode; checks: DetectedCheck[]; next?: ReactNode;
  onContinue?: () => void; onReject?: () => void; continueLabel?: string; rejectLabel?: string; busy?: boolean; labels?: ImportLabels;
}) {
  const k = KIND[kind], L = labels.detected;
  return (
    <article className="grid gap-4 content-start min-w-0 rounded-[14px] border bg-background p-5 @max-2xl:p-4 border-t-4" style={{ borderTopColor: k.top }}>
      <div className="flex gap-3 items-start">
        <span className="grid place-items-center size-11 rounded-xl shrink-0" style={{ background: k.tile, color: k.ink }}><k.Icon className="size-[22px]" aria-hidden /></span>
        <div className="min-w-0">
          <p className="m-0 text-muted-foreground text-[length:var(--fs-14)]">{L.kicker}</p>
          <h3 className="m-0 font-semibold text-foreground text-[length:var(--fs-18)] leading-snug">{title}</h3>
        </div>
      </div>
      {meta && <p className="m-0 font-semibold text-foreground text-[length:var(--fs-15)] tabular-nums [overflow-wrap:anywhere]">{meta}</p>}
      {memory && (
        <div className="flex gap-2.5 rounded-[10px] p-3 text-[length:var(--fs-14)]" style={{ background: di.accentSoft, color: di.accentInk }}>
          <History className="size-4 shrink-0 mt-0.5" aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{memory}</span>
        </div>
      )}
      {checks.length > 0 && (
        <ul className="m-0 p-0 list-none grid gap-2">
          {checks.map((c, i) => { const [Icon, color] = CHECK[c.tone]; return (
            <li key={i} className="flex gap-2.5 items-start text-foreground/90 text-[length:var(--fs-14)]">
              <Icon className="size-4 shrink-0 mt-0.5" style={{ color }} aria-hidden /><span className="min-w-0 [overflow-wrap:anywhere]">{c.text}</span>
            </li>
          ); })}
        </ul>
      )}
      {next && <p className="m-0 border-t pt-3 text-muted-foreground text-[length:var(--fs-14)]">{next}</p>}
      {(onContinue || onReject) && (
        <div className="flex flex-wrap gap-3 items-center">
          {onContinue && <Button className={`${BTN} @max-2xl:flex-1`} disabled={busy} onClick={onContinue}>{continueLabel ?? L.continue}<ArrowRight className="size-[18px]" aria-hidden /></Button>}
          {onReject && <Button variant="ghost" className={`${BTN} px-2 text-[var(--di-accent-ink,var(--primary))]`} disabled={busy} onClick={onReject}>{rejectLabel ?? L.notThis}</Button>}
        </div>
      )}
    </article>
  );
}
