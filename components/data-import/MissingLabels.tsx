"use client";
import { useState } from "react";
import { ClipboardCopy, Check, Globe, PackagePlus } from "lucide-react";
import { Tag } from "./ChoiceSelect";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";

/** Ετικέτα χωρίς χαρακτηριστικό στην ομάδα της (κλειδί = ομάδα + ετικέτα). */
export type MissingItem = { id: string; label: string; groupTitle: string; count: number; /** ήδη «μόνο στο site» */ site?: boolean };

/**
 * «Χαρακτηριστικά που λείπουν από τις ομάδες μας»: λίστα με μπάρες (περισσότερα είδη πρώτα), επιλογή, αντιγραφή σε απλό κείμενο
 * (για αίτημα νέου χαρακτηριστικού αργότερα) και «Κράτα τα μόνο στο site». Δεν γράφει τίποτα αλλού.
 */
export function MissingLabels({ help, items, text, onSite, labels = LABELS_EL }: {
  help?: string; items: MissingItem[]; /** απλό κείμενο των επιλεγμένων για το πρόχειρο */ text: (ids: string[]) => string;
  onSite: (ids: string[]) => void; labels?: ImportLabels;
}) {
  const L = labels.cells.missing;
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);
  if (!items.length) return null;
  const max = Math.max(...items.map((i) => i.count), 1), ids = items.filter((i) => sel.has(i.id)).map((i) => i.id);
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const copy = async () => { try { await navigator.clipboard.writeText(text(ids)); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* χωρίς πρόσβαση στο πρόχειρο */ } };
  const btn = "inline-flex items-center gap-2 min-h-11 rounded-[10px] border bg-background px-3 font-semibold text-foreground text-[length:var(--fs-14)] disabled:opacity-50";
  return (
    <section data-help={help} aria-label={L.title} className="rounded-[14px] border bg-background min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b">
        <div className="grid gap-0.5 min-w-0">
          <b className="flex items-center gap-2 font-semibold text-foreground text-[length:var(--fs-16)]"><PackagePlus className="size-[18px] text-[var(--di-warn,#b5761a)]" aria-hidden />{L.title}</b>
          <span className="text-muted-foreground text-[length:var(--fs-13)]">{L.hint}</span>
        </div>
        <span className="flex gap-1">
          <button type="button" className="min-h-11 px-2 font-semibold text-[var(--di-accent,var(--primary))] text-[length:var(--fs-13)]" onClick={() => setSel(new Set(items.map((i) => i.id)))}>{L.all}</button>
          <button type="button" className="min-h-11 px-2 font-semibold text-[var(--di-accent,var(--primary))] text-[length:var(--fs-13)]" onClick={() => setSel(new Set())}>{L.none}</button>
        </span>
      </div>
      <ul className="m-0 p-0 list-none divide-y min-w-0">
        {items.map((i) => (
          <li key={i.id} className="min-w-0">
            <label className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2 min-h-11 cursor-pointer">
              <input type="checkbox" className="size-5" checked={sel.has(i.id)} onChange={() => toggle(i.id)} aria-label={fmt(L.row, { l: i.label, g: i.groupTitle })} />
              <span className="grid gap-1 min-w-0">
                <span className="min-w-0 text-[length:var(--fs-14)] [overflow-wrap:anywhere]"><b className="font-semibold text-foreground">{i.label}</b> <span className="text-muted-foreground">· {i.groupTitle}</span>{i.site && <> <Tag tone="memory">{L.isSite}</Tag></>}</span>
                <span className="block h-1.5 rounded-full bg-muted overflow-hidden" aria-hidden><span className="block h-full rounded-full bg-[var(--di-warn,#b5761a)]" style={{ width: `${Math.max(3, (i.count / max) * 100)}%` }} /></span>
              </span>
              <span className="font-semibold tabular-nums text-[length:var(--fs-14)]">{fmt(L.items, { n: i.count.toLocaleString("el-GR") })}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="grid gap-2 px-4 py-3 border-t bg-muted/40">
        <span className="text-[length:var(--fs-13)] text-muted-foreground">{fmt(L.selected, { n: ids.length })} {L.approval}</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} disabled={!ids.length} onClick={copy}>{copied ? <Check className="size-4" aria-hidden /> : <ClipboardCopy className="size-4" aria-hidden />}{copied ? L.copied : fmt(L.copy, { n: ids.length })}</button>
          <button type="button" className={btn} disabled={!ids.length} onClick={() => { onSite(ids); setSel(new Set()); }}><Globe className="size-4" aria-hidden />{fmt(L.site, { n: ids.length })}</button>
        </div>
        <span className="text-muted-foreground text-[length:var(--fs-13)]">{labels.cells.siteLine}</span>
      </div>
    </section>
  );
}
