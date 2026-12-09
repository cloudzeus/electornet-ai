"use client";

import { useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { bulkSetRestockRules, setPartnerAutoRestock } from "@/app/admin/(shell)/synergates/actions";

const btn = "inline-flex items-center gap-1.5 rounded-full px-3 min-h-9 text-[length:var(--fs-13)] font-bold border cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed";
const MODES: { v: "off" | "propose" | "auto"; label: string; help: string }[] = [
  { v: "off", label: "Κλειστή", help: "Καμία αυτόματη αναπλήρωση." },
  { v: "propose", label: "Πρόταση", help: "Το σύστημα προτείνει· ο συνεργάτης επιβεβαιώνει στην πύλη." },
  { v: "auto", label: "Αυτόματα", help: "Στέλνεται κατευθείαν αίτημα (η Euronics πάντα εγκρίνει χειροκίνητα)." },
];

/** Κεντρικός διαχειριστής: λειτουργία αυτόματης αναπλήρωσης ανά συνεργάτη + μαζικός ορισμός ορίων στα αντιστοιχισμένα. */
export function AutoRestockControl({ partnerId, mode: initial, rules, canWrite }: { partnerId: string; mode: string; rules: number; canWrite: boolean }) {
  const [mode, setMode] = useState(initial);
  const [min, setMin] = useState(1);
  const [target, setTarget] = useState(2);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  const [pending, start] = useTransition();

  return (
    <section data-help="match.restock" className="rounded-xl border border-eu-line bg-white p-4 grid gap-3 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 font-heading text-[length:var(--fs-16)] inline-flex items-center gap-2"><RefreshCw className="size-4 text-eu-blue" aria-hidden /> Αυτόματη αναπλήρωση</h3>
        <span className="text-eu-ink-3 text-[length:var(--fs-13)]">{rules} κανόνες ορίων</span>
      </div>
      {msg && <p className={`m-0 text-[length:var(--fs-13)] ${err ? "text-eu-red font-bold" : "text-eu-green font-bold"}`}>{msg}</p>}

      <fieldset className="m-0 p-0 border-0 grid gap-1.5 sm:grid-cols-3">
        {MODES.map((m) => (
          <label key={m.v} className={`flex gap-2 items-start rounded-xl border-2 p-2.5 ${canWrite ? "cursor-pointer" : "opacity-60"} ${mode === m.v ? "border-eu-navy bg-eu-chip" : "border-eu-line hover:border-eu-navy"}`}>
            <input type="radio" name="autoRestock" value={m.v} checked={mode === m.v} disabled={!canWrite || pending} className="mt-1 size-4 accent-[#122a58]"
              onChange={() => start(async () => { setMsg(null); setErr(false); const r = await setPartnerAutoRestock(partnerId, m.v); if (!r.ok) { setErr(true); setMsg(r.error); return; } setMode(m.v); })} />
            <span className="grid gap-0.5"><b className="text-[length:var(--fs-14)]">{m.label}</b><span className="text-eu-ink-3 text-[length:var(--fs-12)]">{m.help}</span></span>
          </label>
        ))}
      </fieldset>

      {canWrite && (
        <div className="flex flex-wrap items-end gap-3 border-t border-eu-line pt-3">
          <label className="grid gap-1 text-[length:var(--fs-13)]"><span className="text-eu-ink-3">Όριο (κάτω από)</span>
            <input type="number" min={0} max={98} value={min} onChange={(e) => setMin(Math.max(0, Math.floor(Number(e.target.value) || 0)))} className="min-h-9 w-20 rounded-lg border-2 border-eu-line px-2 text-right tabular-nums outline-none focus:border-eu-blue" /></label>
          <label className="grid gap-1 text-[length:var(--fs-13)]"><span className="text-eu-ink-3">Στόχος</span>
            <input type="number" min={1} max={99} value={target} onChange={(e) => setTarget(Math.max(1, Math.floor(Number(e.target.value) || 0)))} className="min-h-9 w-20 rounded-lg border-2 border-eu-line px-2 text-right tabular-nums outline-none focus:border-eu-blue" /></label>
          <button type="button" disabled={pending} className={`${btn} border-eu-navy text-eu-navy hover:bg-eu-chip`}
            onClick={() => start(async () => { setMsg(null); setErr(false); const r = await bulkSetRestockRules(partnerId, min, target); if (!r.ok) { setErr(true); setMsg(r.error); return; } setMsg(`Ορίστηκαν όρια σε ${r.count} αντιστοιχισμένα προϊόντα`); })}>
            {pending ? "…" : "Βάλε όρια σε όλα τα αντιστοιχισμένα"}
          </button>
        </div>
      )}
    </section>
  );
}
