"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Briefcase, Check, Loader2, Send, X } from "lucide-react";
import { b2bApprove, b2bReject, b2bResend } from "@/app/admin/(shell)/customers/actions";
import { b2bBadge } from "@/lib/epaggelmaties/status-core";

export interface B2bInfo {
  status: string | null; appliedAt: string | null; erpTrdr: string | null; erpSyncStatus: string | null; hasPassword: boolean;
  application: { afm: string; company: string; doy: string | null; activity: string | null; street: string | null; zip: string | null; city: string | null; phone: string; flag?: string | null } | null;
}

const TONE = { b2b: "bg-eu-blue text-white", pending: "bg-eu-yellow/25 text-eu-yellow-ink", rejected: "bg-eu-chip text-eu-ink-3" } as const;
const ERP: Record<string, string> = { linked: "συνδεδεμένη καρτέλα", queued: "σε ουρά — τη στέλνει άνθρωπος", failed: "απέτυχε η αποστολή", conflict: "σύγκρουση — δες παρακάτω" };
const day = (iso: string) => new Date(iso).toLocaleDateString("el-GR", { day: "2-digit", month: "2-digit", year: "numeric" });

const row = (k: string, v: string | null) => v ? <div key={k} className="grid grid-cols-[8rem_1fr] gap-3 py-1.5 border-t border-eu-line first:border-0"><dt className="m-0 text-eu-muted text-[length:var(--fs-12)]">{k}</dt><dd className="m-0 text-eu-ink text-[length:var(--fs-13)]">{v}</dd></div> : null;

/** Η ενότητα B2B στην καρτέλα πελάτη: τι ζήτησε, τι λέει το μητρώο, και η απόφαση του προσωπικού. */
export function B2bPanel({ customerId, info, canWrite }: { customerId: string; info: B2bInfo; canWrite: boolean }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const badge = b2bBadge(info.status);
  if (!badge) return null;
  const a = info.application;
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => { const r = await fn(); setMsg(r.ok ? "Έγινε." : r.error ?? "Δεν έγινε."); });

  return (
    <section data-help="b2b-panel" className="rounded-2xl border border-eu-line bg-white p-4 grid gap-3">
      <header className="flex flex-wrap items-center gap-2">
        <Briefcase className="size-5 text-eu-blue" aria-hidden />
        <h3 className="m-0 font-bold text-eu-ink text-[length:var(--fs-15)]">Επαγγελματικός λογαριασμός</h3>
        <span className={`rounded-full px-2 py-0.5 font-bold text-[length:var(--fs-12)] ${TONE[badge.tone]}`}>{badge.label}</span>
        {info.appliedAt && <span className="text-eu-muted text-[length:var(--fs-12)]">αίτηση {day(info.appliedAt)}</span>}
      </header>

      {a?.flag && (
        <p data-help="b2b-flag" className="m-0 flex items-start gap-2 rounded-xl bg-eu-yellow/15 px-3 py-2 text-eu-ink-2 text-[length:var(--fs-13)]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-eu-yellow-ink" aria-hidden />
          <span><b className="text-eu-ink">Προσοχή:</b> {a.flag} Έλεγξε πριν την έγκριση.</span>
        </p>
      )}

      {a ? (
        <dl className="m-0 grid">
          {row("Επωνυμία", a.company)}
          {row("ΑΦΜ", a.afm)}
          {row("Δ.Ο.Υ.", a.doy)}
          {row("Δραστηριότητα", a.activity)}
          {row("Έδρα", [a.street, [a.zip, a.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || null)}
          {row("Τηλέφωνο", a.phone)}
        </dl>
      ) : <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">Δεν βρέθηκαν τα στοιχεία της αίτησης στο ιστορικό του πελάτη.</p>}

      <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">
        SoftOne: {info.erpTrdr ? <b className="text-eu-ink tabular-nums">TRDR {info.erpTrdr}</b> : <span className="text-eu-muted">χωρίς καρτέλα</span>}
        {info.erpSyncStatus ? ` · ${ERP[info.erpSyncStatus] ?? info.erpSyncStatus}` : ""}
      </p>

      {msg && <p role="status" className="m-0 rounded-xl bg-eu-surface px-3 py-2 text-eu-ink-2 text-[length:var(--fs-13)]">{msg}</p>}

      {canWrite && (info.status === "pending" || info.status === "rejected") && (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={pending} onClick={() => act(() => b2bApprove(customerId))} className="inline-flex items-center gap-2 rounded-xl bg-eu-blue px-4 min-h-10 font-bold text-white text-[length:var(--fs-13)] disabled:opacity-45 hover:bg-eu-blue-dark">
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}Έγκριση και σύνδεσμος κωδικού
          </button>
          {info.status === "pending" && (
            <button type="button" disabled={pending} onClick={() => { if (confirm("Απόρριψη της αίτησης; Ο πελάτης θα λάβει ουδέτερο email.")) act(() => b2bReject(customerId)); }} className="inline-flex items-center gap-2 rounded-xl border border-eu-line px-4 min-h-10 font-bold text-eu-ink-2 text-[length:var(--fs-13)] disabled:opacity-45 hover:border-eu-red hover:text-eu-red">
              <X className="size-4" aria-hidden />Απόρριψη
            </button>
          )}
        </div>
      )}
      {canWrite && info.status === "approved" && !info.hasPassword && (
        <button type="button" disabled={pending} onClick={() => act(() => b2bResend(customerId))} className="inline-flex w-fit items-center gap-2 rounded-xl border border-eu-line px-4 min-h-10 font-bold text-eu-ink-2 text-[length:var(--fs-13)] disabled:opacity-45 hover:border-eu-blue hover:text-eu-blue">
          <Send className="size-4" aria-hidden />Νέος σύνδεσμος κωδικού
        </button>
      )}
    </section>
  );
}
