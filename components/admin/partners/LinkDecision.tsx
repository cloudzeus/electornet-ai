"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, Search, X } from "lucide-react";
import { decidePartnerLink, runPartnerMatching, searchCatalogForLink } from "@/app/admin/(shell)/synergates/actions";

const btn = "inline-flex items-center gap-1.5 rounded-full px-3 min-h-9 text-[length:var(--fs-13)] font-bold border cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed";

/** «Τρέξε αντιστοίχιση»: διαβάζει το απόθεμα του συνεργάτη από τη μηχανή και ενημερώνει τις συσχετίσεις. */
export function MatchRunButton({ partnerId }: { partnerId: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex items-center gap-2 flex-wrap justify-end">
      {msg && <span className={`text-[length:var(--fs-13)] ${err ? "text-eu-red font-bold" : "text-eu-ink-3"}`}>{msg}</span>}
      <button
        type="button"
        disabled={pending}
        className={`${btn} border-eu-navy bg-eu-navy text-white hover:bg-eu-blue`}
        onClick={() => start(async () => {
          setMsg(null); setErr(false);
          const r = await runPartnerMatching(partnerId);
          if (!r.ok) { setErr(true); setMsg(r.error); return; }
          setMsg(`${r.summary.scanned} κωδικοί · ${r.summary.auto} αυτόματα · ${r.summary.pending} για έλεγχο`);
        })}
      >
        {pending ? "Διαβάζουμε το απόθεμα…" : "Τρέξε αντιστοίχιση"}
      </button>
    </span>
  );
}

export type PendingLink = { id: string; externalSku: string; ean: string | null; mpn: string | null; brand: string | null; title: string | null; suggestion: { variantId: string; erpCode: string; title: string } | null };
type Hit = { variantId: string; erpCode: string; title: string; ean: string | null; brand: string };

/** Μια εκκρεμής συσχέτιση: έγκριση της πρότασης, χειροκίνητη επιλογή από τον κατάλογο, ή απόρριψη. */
export function LinkDecision({ link, canWrite }: { link: PendingLink; canWrite: boolean }) {
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const term = q.trim();
  useEffect(() => {
    if (!searching || term.length < 2) return;
    let on = true;
    const t = setTimeout(() => { void searchCatalogForLink(term).then((r) => { if (on) setHits(r); }).catch(() => {}); }, 250);
    return () => { on = false; clearTimeout(t); };
  }, [term, searching]);

  const decide = (action: "approve" | "reject", variantId?: string) =>
    start(async () => {
      setError(null);
      const r = await decidePartnerLink(link.id, action, variantId);
      if (!r.ok) setError(r.error);
    });

  return (
    <li className="px-4 py-3 grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start">
      <div className="min-w-0 text-[length:var(--fs-14)]">
        <b className="block break-words">{link.title ?? link.externalSku}</b>
        <span className="text-eu-ink-3 text-[length:var(--fs-12)]">Κωδ. συνεργάτη {link.externalSku}{link.ean ? ` · EAN ${link.ean}` : ""}{link.mpn ? ` · MPN ${link.mpn}` : ""}{link.brand ? ` · ${link.brand}` : ""}</span>
        {link.suggestion && <span className="block text-[length:var(--fs-13)] text-eu-ink-2 mt-0.5">Πρόταση: <b>{link.suggestion.title}</b> <span className="text-eu-ink-3">(κωδ. {link.suggestion.erpCode})</span></span>}
        {!link.suggestion && !searching && <span className="block text-[length:var(--fs-13)] text-eu-ink-3 mt-0.5">Καμία πρόταση — ψάξτε τον κατάλογο ή απορρίψτε.</span>}
        {error && <span role="alert" className="block text-eu-red font-bold text-[length:var(--fs-13)] mt-0.5">{error}</span>}
      </div>
      {canWrite && (
        <div className="grid gap-2 justify-start lg:justify-end">
          <span className="flex flex-wrap gap-2 lg:justify-end">
            {link.suggestion && <button type="button" disabled={pending} onClick={() => decide("approve")} className={`${btn} border-eu-green text-eu-green hover:bg-eu-green hover:text-white`}><Check className="size-4" aria-hidden /> Έγκριση πρότασης</button>}
            <button type="button" disabled={pending} onClick={() => { setSearching((v) => !v); setHits([]); setQ(""); }} className={`${btn} border-eu-line text-eu-ink hover:border-eu-navy`} aria-expanded={searching}><Search className="size-4" aria-hidden /> Άλλο προϊόν</button>
            <button type="button" disabled={pending} onClick={() => decide("reject")} className={`${btn} border-eu-line text-eu-ink-3 hover:border-eu-red hover:text-eu-red`}><X className="size-4" aria-hidden /> Δεν υπάρχει</button>
          </span>
          {searching && (
            <div className="grid gap-1 w-full lg:w-96">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Κωδικός, EAN ή τίτλος από τον κατάλογό μας" aria-label={`Αναζήτηση προϊόντος για τον κωδικό ${link.externalSku}`} className="min-h-10 rounded-lg border-2 border-eu-line bg-white px-3 text-[length:var(--fs-13)] outline-none focus:border-eu-blue" />
              {term.length >= 2 && hits.length > 0 && (
                <ul className="m-0 p-1 list-none grid gap-0.5 rounded-xl border border-eu-line bg-white max-h-56 overflow-auto">
                  {hits.map((h) => (
                    <li key={h.variantId}>
                      <button type="button" disabled={pending} onClick={() => decide("approve", h.variantId)} className="w-full text-left rounded-lg px-2.5 py-1.5 cursor-pointer hover:bg-eu-chip grid">
                        <span className="font-bold text-[length:var(--fs-13)] break-words">{h.title}</span>
                        <span className="text-eu-ink-3 text-[length:var(--fs-12)]">{h.brand} · κωδ. {h.erpCode}{h.ean ? ` · EAN ${h.ean}` : ""}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {term.length >= 2 && hits.length === 0 && <span className="text-eu-ink-3 text-[length:var(--fs-12)]">Τίποτα — δοκιμάστε άλλο κωδικό ή λέξη.</span>}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
