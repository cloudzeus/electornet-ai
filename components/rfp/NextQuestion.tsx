"use client";
import { useState } from "react";
import type { RfpQuestion } from "@/lib/rfp/questions";

/**
 * Μία ερώτηση τη φορά, με το «γιατί» από κάτω. Ο επαγγελματίας απαντά πρόθυμα όταν ξέρει τι κερδίζει —
 * και το «Δεν ξέρω» είναι πάντα δεκτή απάντηση, ώστε κανείς να μη κολλάει.
 */
export function NextQuestion({ q, answered, total, onAnswer, busy }: { q: RfpQuestion | null; answered: number; total: number; onAnswer: (q: RfpQuestion, value: string) => void; busy?: boolean }) {
  const [free, setFree] = useState("");
  const pct = total ? Math.round((answered / total) * 100) : 100;
  const left = Math.max(0, total - answered);

  return (
    <aside className="grid gap-3 rounded-2xl border border-eu-line bg-white p-4 lg:sticky lg:top-4" aria-live="polite">
      <p className="m-0 flex items-center gap-2 text-eu-muted text-[length:var(--fs-13)]">
        <span className="grid size-6 place-items-center rounded-lg bg-eu-navy font-bold text-white text-[length:var(--fs-12)]" aria-hidden>Ε</span>
        {q ? "Ο Ερμής ρωτά" : "Ο Ερμής"}
      </p>
      {q ? (
        <>
          <p className="m-0 font-bold text-eu-ink text-[length:var(--fs-17)]">{q.q}</p>
          <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">{q.why}</p>
          {q.free && (
            <form
              onSubmit={(e) => { e.preventDefault(); if (free.trim()) { onAnswer(q, free.trim()); setFree(""); } }}
              className="flex gap-2"
            >
              <input value={free} onChange={(e) => setFree(e.target.value)} placeholder="Η απάντησή σας" aria-label={q.q}
                className="min-h-11 w-full rounded-xl border border-eu-line px-3 text-[length:var(--fs-15)] outline-none focus:border-eu-blue" />
              <button type="submit" disabled={busy || !free.trim()} className="min-h-11 shrink-0 rounded-xl bg-eu-navy px-4 font-bold text-white text-[length:var(--fs-14)] disabled:opacity-40">ΟΚ</button>
            </form>
          )}
          <div className="flex flex-wrap gap-2">
            {[...q.options, "Δεν ξέρω"].map((o) => (
              <button key={o} type="button" disabled={busy} onClick={() => onAnswer(q, o)}
                className="min-h-10 rounded-xl border border-eu-line bg-white px-3 font-medium text-eu-ink text-[length:var(--fs-14)] hover:border-eu-navy disabled:opacity-40">{o}</button>
            ))}
          </div>
        </>
      ) : (
        <p className="m-0 font-bold text-eu-ink text-[length:var(--fs-16)]">Δεν έχω άλλες ερωτήσεις — μπορείτε να στείλετε το αίτημα.</p>
      )}
      <div className="h-1.5 overflow-hidden rounded-full bg-eu-line-2" role="presentation">
        <div className="h-full bg-eu-green transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
      <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">
        {left ? `Μένουν ${left} ${left === 1 ? "ερώτηση" : "ερωτήσεις"}. Μπορείτε να το στείλετε και τώρα — θα πάρετε εύρος τιμής αντί για τελική.` : "Όλα συμπληρωμένα."}
      </p>
    </aside>
  );
}
