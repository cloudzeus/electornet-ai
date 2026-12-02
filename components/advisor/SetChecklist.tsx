"use client";

import { useId, useState } from "react";
import { Search } from "lucide-react";
import type { AdvisorAnswer } from "@/lib/advisor/answer";

type Checklist = NonNullable<AdvisorAnswer["checklist"]>;

/** Η ερώτηση που στέλνει η λίστα — απλά ελληνικά, όπως θα τα έγραφε ο πελάτης (την καταλαβαίνει ο Ερμής ως σετ). */
export const checklistQuestion = (labels: string[], cheapest: boolean) =>
  `Θέλω για το σπίτι: ${labels.join(", ")}${cheapest ? ", με το χαμηλότερο κόστος" : ""}.`;

/** Σετ συσκευών: ο πελάτης τσεκάρει ποιες θέλει και ο Ερμής ξαναψάχνει (το φθηνότερο κάθε μίας, αν το ζητά). */
export function SetChecklist({ list, onAsk, disabled }: { list: Checklist; onAsk: (q: string) => void; disabled?: boolean }) {
  const id = useId();
  const [on, setOn] = useState(() => new Set(list.items.filter((i) => i.on).map((i) => i.label)));
  const [cheapest, setCheapest] = useState(list.cheapest);
  const toggle = (label: string) => setOn((s) => { const n = new Set(s); if (n.has(label)) n.delete(label); else n.add(label); return n; });
  const picked = list.items.filter((i) => on.has(i.label)).map((i) => i.label);
  const box = "size-5 shrink-0 accent-eu-navy";
  const row = "flex items-center gap-2 min-h-11 min-w-0 rounded-full border pl-2.5 pr-3.5 py-1.5 cursor-pointer leading-tight text-[length:var(--fs-14)] transition-colors";
  return (
    <fieldset lang="el" className="mt-3 grid gap-2 border-0 p-0 m-0 min-w-0">
      <legend className="font-bold text-eu-ink text-[length:var(--fs-14)] mb-1">Ποιες συσκευές να ψάξω;</legend>
      <div className="flex flex-wrap gap-1.5">
        {list.items.map((it, k) => (
          <label key={it.label} htmlFor={`${id}-${k}`} className={`${row} ${on.has(it.label) ? "border-eu-navy bg-eu-chip text-eu-ink" : "border-eu-line bg-white text-eu-ink-2"}`}>
            <input id={`${id}-${k}`} type="checkbox" className={box} checked={on.has(it.label)} onChange={() => toggle(it.label)} disabled={disabled} />
            {it.label}
          </label>
        ))}
      </div>
      <label htmlFor={`${id}-cheap`} className={`${row} border-eu-line bg-white text-eu-ink`}>
        <input id={`${id}-cheap`} type="checkbox" className={box} checked={cheapest} onChange={() => setCheapest((v) => !v)} disabled={disabled} />
        <span className="min-w-0 flex-1">Το φθηνότερο από κάθε συσκευή</span>
      </label>
      <button type="button" disabled={disabled || !picked.length} onClick={() => onAsk(checklistQuestion(picked, cheapest))} className="justify-self-start inline-flex items-center gap-2 min-h-11 rounded-xl bg-eu-navy text-white font-bold px-4 text-[length:var(--fs-14)] hover:bg-eu-navy-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
        <Search className="size-4" aria-hidden />
        {picked.length ? `Ψάξε ${picked.length === 1 ? "1 συσκευή" : `${picked.length} συσκευές`}` : "Διάλεξε τουλάχιστον μία"}
      </button>
    </fieldset>
  );
}
