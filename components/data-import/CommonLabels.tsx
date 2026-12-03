"use client";
import { Layers } from "lucide-react";
import { ChoiceSelect, Tag, type Choice, type Tone } from "./ChoiceSelect";
import { LABELS_EL, fmt, type ImportLabels } from "./labels.el";

/** Κοινή ετικέτα: εμφανίζεται σε πολλές ομάδες, αντιστοιχίζεται μία φορά. `value` "" = διαφορετικά ανά ομάδα ή καμία επιλογή. */
export type CommonItem = {
  key: string; label: string; items: number; groups: number; choices: Choice[]; value: string;
  /** οι διαφορετικές επιλογές ως τώρα, έτοιμο κείμενο («Εταιρία» σε 9 ομάδες, …) */ before?: string;
  /** πώς διαβάζεται ένα δείγμα με την τωρινή επιλογή («180» → 0,18 κιλά) */ example?: string | null;
  /** σήμα με νόημα (π.χ. «Συνώνυμο: έλεγξέ το») */ tag?: { tone: Tone; text: string };
};

/** «Κοινές σε όλες τις ομάδες»: μία επιλογή ανά ετικέτα για όλες τις ομάδες που την έχουν· η επιλογή ανά ομάδα υπερισχύει. */
export function CommonLabels({ help, items, groups, onChange, labels = LABELS_EL }: {
  help?: string; items: CommonItem[]; /** πόσες ομάδες συνολικά */ groups: number; onChange: (key: string, target: string) => void; labels?: ImportLabels;
}) {
  const L = labels.cells.common;
  if (!items.length) return null;
  return (
    <section data-help={help} aria-label={L.title} className="rounded-[14px] border-2 border-[var(--di-accent,var(--primary))]/40 bg-background min-w-0">
      <div className="grid gap-1 px-4 py-3 border-b">
        <b className="flex items-center gap-2 font-semibold text-foreground text-[length:var(--fs-16)]"><Layers className="size-[18px] text-[var(--di-accent,var(--primary))]" aria-hidden />{L.title}</b>
        <span className="text-muted-foreground text-[length:var(--fs-13)]">{fmt(L.hint, { n: groups })}</span>
      </div>
      <ul className="m-0 p-0 list-none divide-y min-w-0">
        {items.map((c) => (
          <li key={c.key} className="grid gap-2 px-4 py-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)] sm:items-center min-w-0">
            <div className="grid gap-0.5 min-w-0">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                <b className="font-semibold text-foreground text-[length:var(--fs-14)] [overflow-wrap:anywhere]">{c.label}</b>
                <span className="text-muted-foreground text-[length:var(--fs-13)] tabular-nums">{fmt(c.groups === 1 ? L.metaOne : L.meta, { items: c.items.toLocaleString("el-GR"), groups: c.groups })}</span>
                {c.tag && <Tag tone={c.tag.tone}>{c.tag.text}</Tag>}
              </span>
              {c.example && <span className="text-[var(--di-ok-ink,#1d5a33)] text-[length:var(--fs-13)] font-semibold tabular-nums [overflow-wrap:anywhere]">{c.example}</span>}
              {c.before && <span className="text-muted-foreground text-[length:var(--fs-13)] [overflow-wrap:anywhere]">{fmt(L.before, { b: c.before })}</span>}
            </div>
            <ChoiceSelect label={fmt(L.target, { l: c.label })} value={c.value} onChange={(k) => onChange(c.key, k)} choices={c.choices} placeholder={c.before ? L.mixed : labels.pick.choose} />
          </li>
        ))}
      </ul>
    </section>
  );
}
