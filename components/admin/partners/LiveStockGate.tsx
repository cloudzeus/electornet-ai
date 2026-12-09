"use client";

import { useState, useTransition } from "react";
import { Check, AlertTriangle, Eye, EyeOff } from "lucide-react";
import { setPartnerLiveStock } from "@/app/admin/(shell)/synergates/actions";

const btn = "inline-flex items-center gap-1.5 rounded-full px-3 min-h-9 text-[length:var(--fs-13)] font-bold border cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed";

export type ReadinessView = {
  matchPct: number; matched: number; resolvable: number;
  lastSeen: string | null; cleanStreak: number; fails7d: number;
  criteria: { match: boolean; runs: boolean; quarantine: boolean; fresh: boolean };
  ready: boolean;
};

function Crit({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className={`flex items-center gap-2 text-[length:var(--fs-13)] ${ok ? "text-eu-ink" : "text-eu-ink-3"}`}>
      {ok ? <Check className="size-4 text-eu-green shrink-0" aria-hidden /> : <AlertTriangle className="size-4 text-eu-amber shrink-0" aria-hidden />}
      {children}
    </li>
  );
}

const ago = (iso: string | null) => {
  if (!iso) return "ποτέ";
  const h = Math.floor((Date.now() - Date.parse(iso)) / 3600_000);
  return h < 1 ? "μόλις τώρα" : h < 24 ? `πριν ${h} ώρ.` : `πριν ${Math.floor(h / 24)} ημ.`;
};

/** Κεντρικός διαχειριστής: κριτήρια ετοιμότητας + «Έναρξη/Διακοπή διάθεσης» ανά συνεργάτη. */
export function LiveStockGate({ partnerId, live, canWrite, r }: { partnerId: string; live: boolean; canWrite: boolean; r: ReadinessView }) {
  const [on, setOn] = useState(live);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const toggle = () =>
    start(async () => {
      setErr(null);
      const res = await setPartnerLiveStock(partnerId, !on);
      if (!res.ok) { setErr(res.error); return; }
      setOn(!on);
    });

  return (
    <section data-help="match.gate" className="rounded-xl border border-eu-line bg-white p-4 grid gap-3 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 font-heading text-[length:var(--fs-16)] inline-flex items-center gap-2">
          {on ? <Eye className="size-4 text-eu-green" aria-hidden /> : <EyeOff className="size-4 text-eu-ink-3" aria-hidden />}
          {on ? "Σε διάθεση στους πελάτες" : "Σε σκιώδη λειτουργία"}
        </h3>
        {canWrite && (
          <button type="button" disabled={pending} onClick={toggle} className={on ? `${btn} border-eu-line text-eu-ink hover:border-eu-red hover:text-eu-red` : `${btn} border-eu-navy bg-eu-navy text-white hover:bg-eu-blue`}>
            {pending ? "…" : on ? "Διακοπή διάθεσης" : "Έναρξη διάθεσης"}
          </button>
        )}
      </div>
      {err && <p className="m-0 text-eu-red font-bold text-[length:var(--fs-13)]">{err}</p>}
      {!on && !r.ready && <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">Μπορείς να ξεκινήσεις τη διάθεση και χωρίς να πληρούνται όλα τα κριτήρια, αλλά ελέγχεται πρώτα το δείγμα παρακάτω.</p>}
      {on && <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">Ορατό στους πελάτες μόνο αν είναι ανοιχτός και ο γενικός διακόπτης (Ρυθμίσεις → Αποστολές) και τα δεδομένα είναι φρέσκα.</p>}
      <ul className="m-0 p-0 list-none grid gap-1.5">
        <Crit ok={r.criteria.match}>Αντιστοίχιση {Math.round(r.matchPct * 100)}% ({r.matched} από {r.resolvable}) — κατώφλι 80%</Crit>
        <Crit ok={r.criteria.runs}>{r.cleanStreak} συνεχόμενα καθαρά ανεβάσματα — κατώφλι 3</Crit>
        <Crit ok={r.criteria.quarantine}>{r.criteria.quarantine ? "Καμία ανοιχτή καραντίνα" : "Υπάρχει ανοιχτή καραντίνα"}{r.fails7d ? ` · ${r.fails7d} προβλήματα το 7ήμερο` : ""}</Crit>
        <Crit ok={r.criteria.fresh}>Τελευταία ενημέρωση {ago(r.lastSeen)}</Crit>
      </ul>
    </section>
  );
}
