"use client";
import { useMemo, useState } from "react";
import { FolderTree, Search } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { categoryTree, searchTree, type TreeRoot } from "./category-tree";
import type { Choice } from "./ChoiceSelect";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";

const ring = "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--di-accent,var(--primary))]";
const tiny = "text-muted-foreground text-[length:var(--fs-10)]";

/**
 * Όλο το δέντρο κατηγοριών σε παράθυρο, για όταν καμία πρόταση δεν ταιριάζει: αριστερά οι οικογένειες (ρίζες), δεξιά οι κατηγορίες
 * της οικογένειας ανά φάκελο· η αναζήτηση ψάχνει σε όλες. `choices`: ετικέτα «Ρίζα › Φάκελος › Κατηγορία» — μόνο όσες διαλέγονται.
 */
export function CategoryTreePicker({ choices, onPick, disabled, start, labels = LABELS_EL }: {
  choices: Choice[]; onPick: (key: string) => void; disabled?: boolean; /** ετικέτα κατηγορίας από την οποία ξεκινά (ανοίγει η οικογένειά της) */ start?: string; labels?: ImportLabels;
}) {
  const L = labels.tree;
  const roots = useMemo(() => categoryTree(choices), [choices]);
  const [open, setOpen] = useState(false), [q, setQ] = useState(""), [root, setRoot] = useState<string | null>(null);
  const found = useMemo(() => searchTree(roots, q), [roots, q]);
  const searching = q.trim().length > 0;
  const current = root ?? roots.find((r) => start?.startsWith(r.name))?.name ?? roots[0]?.name;
  const shown = searching ? found : roots.filter((r) => r.name === current);
  const hits = new Map(found.map((r) => [r.name, r.leaves.length]));
  const total = found.reduce((n, r) => n + r.leaves.length, 0);
  const pick = (key: string) => { setOpen(false); setQ(""); onPick(key); };

  return (
    <>
      <button type="button" disabled={disabled} onClick={() => setOpen(true)} data-help="hub.category-tree"
        className={`inline-flex min-h-11 items-center gap-2 rounded-[10px] border bg-background px-4 font-semibold text-[length:var(--fs-14)] text-[var(--di-accent-ink,var(--primary))] enabled:hover:bg-[var(--di-accent-soft,var(--muted))] disabled:opacity-60 ${ring}`}>
        <FolderTree className="size-4" aria-hidden />{L.open}
      </button>
      {open && (
        <Dialog open onOpenChange={(o) => { if (!o) { setOpen(false); setQ(""); } }}>
          <DialogContent showCloseButton={false} className="eu-admin flex h-[min(44rem,92dvh)] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden rounded-2xl bg-background p-0 text-foreground sm:max-w-[60rem]">
            <div className="flex shrink-0 items-center gap-3 border-b px-3 py-2">
              <div className="grid min-w-0 flex-1">
                <DialogTitle className="m-0 font-semibold text-foreground text-[length:var(--fs-13)]">{L.title}</DialogTitle>
                <DialogDescription className={`m-0 ${tiny}`}>{L.hint}</DialogDescription>
              </div>
              <label className="relative flex min-w-0 flex-[0_1_22rem] items-center">
                <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" aria-hidden />
                <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={L.search} aria-label={L.search}
                  className={`h-8 w-full min-w-0 rounded-full border bg-background pl-8 pr-3 text-foreground text-[length:var(--fs-12)] ${ring}`} />
              </label>
              <DialogClose className={`inline-flex min-h-7 items-center rounded-full border px-3 font-semibold text-[length:var(--fs-11)] hover:bg-muted ${ring}`}>{L.close}</DialogClose>
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-[13.5rem_minmax(0,1fr)]">
              <nav aria-label={L.families} className="grid content-start gap-px border-r bg-muted/40 p-1.5">
                <p className={`m-0 px-2 pb-1 font-bold ${tiny}`}>{L.families}</p>
                {roots.map((r) => {
                  const n = searching ? hits.get(r.name) ?? 0 : r.leaves.length, on = !searching && r.name === current;
                  return (
                    <button key={r.name} type="button" aria-current={on || undefined} disabled={searching && !n} onClick={() => { setRoot(r.name); setQ(""); }}
                      className={`flex min-h-7 items-center justify-between gap-2 rounded-md px-2 text-left text-[length:var(--fs-12)] disabled:opacity-40 ${on ? "bg-background font-semibold text-foreground shadow-sm" : "text-foreground/80 enabled:hover:bg-background"} ${ring}`}>
                      <span className="min-w-0 truncate">{r.name}</span><span className={`shrink-0 tabular-nums ${tiny}`}>{n}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="min-h-0 overflow-y-auto px-3 py-2 [scrollbar-gutter:stable] [scrollbar-width:thin]" aria-live="polite">
                {searching && <p className={`m-0 pb-1.5 ${tiny}`}>{total ? fmt(total === 1 ? L.foundOne : L.found, { n: total, q: q.trim() }) : fmt(L.none, { q: q.trim() })}</p>}
                {shown.map((r) => <Family key={r.name} root={r} title={searching} onPick={pick} />)}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

/** Οι κατηγορίες μιας οικογένειας ανά φάκελο, σε στήλες για να φαίνονται όλες μαζί. */
function Family({ root, title, onPick }: { root: TreeRoot; title: boolean; onPick: (key: string) => void }) {
  const groups: { under: string; leaves: TreeRoot["leaves"] }[] = [];
  for (const l of root.leaves) { const g = groups.find((x) => x.under === l.under); if (g) g.leaves.push(l); else groups.push({ under: l.under, leaves: [l] }); }
  return (
    <section className="pb-2">
      {title && <h3 className="m-0 border-b pb-0.5 mb-1.5 font-semibold text-foreground text-[length:var(--fs-12)]">{root.name}</h3>}
      <div className="columns-2 gap-x-4 lg:columns-3">
        {groups.map((g) => (
          <div key={g.under} className="mb-2 break-inside-avoid">
            {g.under && <p className={`m-0 px-2 font-bold ${tiny}`}>{g.under}</p>}
            <ul className="m-0 grid list-none p-0">
              {g.leaves.map((l) => (
                <li key={l.key}>
                  <button type="button" onClick={() => onPick(l.key)}
                    className={`flex min-h-7 w-full items-center rounded-md px-2 text-left text-foreground text-[length:var(--fs-12)] hover:bg-[var(--di-accent-soft,var(--muted))] hover:text-[var(--di-accent-ink,var(--primary))] ${ring}`}>
                    <span className="min-w-0 [overflow-wrap:anywhere]">{l.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
