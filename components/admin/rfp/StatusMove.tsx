"use client";
import { useState, useTransition } from "react";
import { moveStatus } from "@/app/admin/(shell)/rfp/actions";
import { nextRfpStatuses, STATUS_LABEL } from "@/lib/rfp/core";

/**
 * Η κατάσταση του αιτήματος, με κουμπί μόνο για τις νόμιμες επόμενες. Χωρίς αυτό το «κλείστηκε» και το
 * «χάθηκε» ήταν απρόσιτα — ο χειριστής τελείωνε τη δουλειά και το αίτημα έμενε για πάντα ανοιχτό στην ουρά.
 */
export function StatusMove({ id, status }: { id: string; status: string }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const next = nextRfpStatuses(status);
  if (!next.length) return null;

  const go = (to: string) => {
    const note = to === "needs-info" ? window.prompt("Τι λείπει από τον πελάτη;")?.trim() : undefined;
    if (to === "needs-info" && !note) return;
    if ((to === "cancelled" || to === "lost") && !window.confirm(`Σίγουρα «${STATUS_LABEL[to]}»;`)) return;
    start(async () => { const r = await moveStatus(id, to, note); setError(r.ok ? null : r.error); });
  };

  return (
    <div data-help="status" className="grid gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-eu-muted text-[length:var(--fs-13)]">Επόμενο βήμα:</span>
        {next.map((to) => (
          <button key={to} type="button" disabled={busy} onClick={() => go(to)}
            className="min-h-9 rounded-full border border-eu-line px-3 font-bold text-eu-ink-2 text-[length:var(--fs-13)] hover:border-eu-blue disabled:opacity-40">
            {STATUS_LABEL[to] ?? to}
          </button>
        ))}
      </div>
      {error && <p className="m-0 text-eu-red text-[length:var(--fs-13)]">{error}</p>}
    </div>
  );
}
