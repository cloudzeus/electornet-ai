"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import type { AdvisorAnswer } from "@/lib/advisor/answer";

type Clarify = NonNullable<AdvisorAnswer["clarify"]>;

/** Μία πλήρης ερώτηση από τις επιλογές — χωρίς το προηγούμενο νήμα, ώστε να τη βρίσκει η μνήμη του Ερμή. */
export const clarifyQuestion = (noun: string, says: string[]) => `Θέλω ${[noun, says.join(", ")].filter(Boolean).join(" ")}.`;

/** Έτοιμες διευκρινιστικές ερωτήσεις της κατηγορίας: μία απάντηση ανά ερώτηση (πάτημα ξανά = καμία), και «Δείξε μου». */
export function ClarifyCard({ c, onAsk, disabled }: { c: Clarify; onAsk: (q: string) => void; disabled?: boolean }) {
  const [pick, setPick] = useState<Record<number, number>>({});
  const says = c.qs.flatMap((q, i) => (pick[i] !== undefined ? [q.options[pick[i]].say] : []));
  return (
    <div className="mt-3 grid gap-3 min-w-0">
      {c.qs.map((q, i) => (
        <div key={q.q} role="radiogroup" aria-label={q.q} className="grid gap-1.5">
          <div className="font-bold text-eu-ink text-[length:var(--fs-14)]">{q.q}</div>
          <div className="flex flex-wrap gap-1.5">
            {q.options.map((o, k) => {
              const on = pick[i] === k;
              return (
                <button key={o.label} type="button" role="radio" aria-checked={on} disabled={disabled} onClick={() => setPick((p) => { const n = { ...p }; if (on) delete n[i]; else n[i] = k; return n; })}
                  className={`min-h-11 rounded-full border px-3.5 py-1.5 leading-tight text-left text-[length:var(--fs-14)] transition-colors disabled:opacity-50 ${on ? "border-eu-navy bg-eu-navy text-white" : "border-eu-line bg-white text-eu-ink hover:border-eu-navy"}`}>
                  {o.label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <button type="button" disabled={disabled || !says.length} onClick={() => onAsk(clarifyQuestion(c.noun, says))} className="justify-self-start inline-flex items-center gap-2 min-h-11 rounded-xl bg-eu-blue text-white font-bold px-4 text-[length:var(--fs-14)] hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity">
        <Search className="size-4" aria-hidden />
        {says.length ? "Δείξε μου τα κατάλληλα" : "Διάλεξε μία απάντηση"}
      </button>
    </div>
  );
}
