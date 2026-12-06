"use client";
import { useState, useTransition } from "react";
import { Plus, Send, Trash2, Wand2 } from "lucide-react";
import { draftLines, saveLine, send } from "@/app/admin/(shell)/rfp/actions";
import { eur, quoteTotals, TIERS, TIER_LABEL, VAT_PERCENT, type QuoteLineDoc, type QuoteOption } from "@/lib/rfp/quote";

/**
 * Η προσφορά: μία γραμμή ανά είδος, έως τρεις επιλογές. Οι τιμές γράφονται ΧΩΡΙΣ ΦΠΑ και δίπλα φαίνεται η
 * έκπτωση από τη λιανική — κόστος δεν υπάρχει στη βάση, άρα ούτε περιθώριο· η έκπτωση είναι ό,τι βλέπει και ο πελάτης.
 */

type Line = QuoteLineDoc & { dbId: string; pickedAt?: Date | null };
const emptyOption = (tier: string): QuoteOption => ({ tier, variantId: null, title: "", listPrice: 0, offerPrice: 0, note: null });

export function QuotePanel({ id, lines, canWrite, sent }: { id: string; lines: Line[]; canWrite: boolean; sent: boolean }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [days, setDays] = useState(30);
  const [terms, setTerms] = useState("");
  const totals = quoteTotals(lines);
  const off = totals.list > 0 ? Math.round(((totals.list - totals.net) / totals.list) * 100) : 0;

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => { setError(null); const r = await fn(); if (!r.ok) setError(r.error ?? "Κάτι πήγε στραβά."); });
  const patch = (l: Line, over: Partial<QuoteLineDoc>) => run(() => saveLine(id, l.dbId, { label: l.label, qty: l.qty, chosen: l.chosen, options: l.options, ...over }));

  const field = "rounded-lg border border-eu-line bg-white px-2 min-h-10 text-[length:var(--fs-14)] w-full";

  return (
    <section data-help="quote" className="grid gap-3 rounded-2xl border border-eu-line bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Η προσφορά</h3>
        {canWrite && !lines.length && (
          <button type="button" disabled={busy} onClick={() => run(() => draftLines(id))}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-eu-navy px-4 font-bold text-white text-[length:var(--fs-14)] disabled:opacity-40">
            <Wand2 className="size-4" aria-hidden />Σύνταξη από την ανάγκη
          </button>
        )}
        {canWrite && (
          <button type="button" disabled={busy} onClick={() => run(() => saveLine(id, null, { label: "Νέα γραμμή", qty: 1, options: [emptyOption("best")] }))}
            className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-full border border-eu-line px-3 font-bold text-eu-ink-2 text-[length:var(--fs-14)]">
            <Plus className="size-4" aria-hidden />Γραμμή
          </button>
        )}
      </div>

      {error && <p className="m-0 rounded-lg bg-eu-red/10 px-3 py-2 text-eu-red text-[length:var(--fs-14)]" role="alert">{error}</p>}
      {!lines.length && <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">Καμία γραμμή ακόμη. Η «Σύνταξη από την ανάγκη» φτιάχνει μία γραμμή ανά είδος με υποψήφια προϊόντα της κατηγορίας — τα αλλάζεις όλα.</p>}

      <ul className="m-0 grid list-none gap-3 p-0">
        {lines.map((l) => (
          <li key={l.dbId} className="grid gap-2 rounded-xl border border-eu-line p-3">
            <div className="flex flex-wrap items-center gap-2">
              <input defaultValue={l.label} disabled={!canWrite} onBlur={(e) => e.target.value !== l.label && patch(l, { label: e.target.value })}
                aria-label="Τίτλος γραμμής" className={`${field} max-w-[28rem] font-bold`} />
              <label className="flex items-center gap-1 text-eu-muted text-[length:var(--fs-13)]">
                τεμ.
                <input type="number" min={1} defaultValue={l.qty} disabled={!canWrite} onBlur={(e) => Number(e.target.value) !== l.qty && patch(l, { qty: Number(e.target.value) })}
                  aria-label="Ποσότητα" className={`${field} w-20 tabular-nums`} />
              </label>
              {l.pickedAt && <span className="rounded-full bg-eu-green/10 px-2 py-0.5 font-bold text-eu-green text-[length:var(--fs-13)]">ο πελάτης διάλεξε</span>}
              {canWrite && (
                <button type="button" disabled={busy} aria-label={`Διαγραφή: ${l.label}`} onClick={() => run(() => saveLine(id, l.dbId, null))}
                  className="ml-auto grid size-10 place-items-center rounded-lg text-eu-muted hover:text-eu-red"><Trash2 className="size-4" aria-hidden /></button>
              )}
            </div>

            <div className="grid gap-2 @3xl:grid-cols-3">
              {l.options.map((o, i) => {
                const d = o.listPrice > o.offerPrice ? Math.round(((o.listPrice - o.offerPrice) / o.listPrice) * 100) : 0;
                const set = (over: Partial<QuoteOption>) => patch(l, { options: l.options.map((x, j) => (j === i ? { ...x, ...over } : x)) });
                return (
                  <div key={i} className={`grid content-start gap-1.5 rounded-lg border p-2 ${l.chosen === i ? "border-eu-green bg-eu-green/5" : "border-eu-line-2"}`}>
                    <select defaultValue={o.tier} disabled={!canWrite} onChange={(e) => set({ tier: e.target.value })} aria-label="Είδος επιλογής" className={field}>
                      {TIERS.map((t) => <option key={t} value={t}>{TIER_LABEL[t]}</option>)}
                    </select>
                    <input defaultValue={o.title} disabled={!canWrite} onBlur={(e) => e.target.value !== o.title && set({ title: e.target.value })} placeholder="Προϊόν" aria-label="Προϊόν" className={field} />
                    <div className="flex gap-1.5">
                      <label className="grid flex-1 gap-0.5 text-eu-muted text-[length:var(--fs-12)]">
                        Λιανική (χωρίς ΦΠΑ)
                        <input type="number" step="0.01" min={0} defaultValue={o.listPrice} disabled={!canWrite} onBlur={(e) => set({ listPrice: Number(e.target.value) })} className={`${field} tabular-nums`} />
                      </label>
                      <label className="grid flex-1 gap-0.5 text-eu-muted text-[length:var(--fs-12)]">
                        Τιμή προσφοράς
                        <input type="number" step="0.01" min={0} defaultValue={o.offerPrice} disabled={!canWrite} onBlur={(e) => set({ offerPrice: Number(e.target.value) })} className={`${field} tabular-nums font-bold`} />
                      </label>
                    </div>
                    <input defaultValue={o.note ?? ""} disabled={!canWrite} onBlur={(e) => e.target.value !== (o.note ?? "") && set({ note: e.target.value || null })} placeholder="Σημείωση για τον πελάτη" aria-label="Σημείωση" className={field} />
                    <p className="m-0 text-eu-muted text-[length:var(--fs-13)] tabular-nums">
                      {d > 0 ? `έκπτωση ${d}% · ` : ""}σύνολο {eur(o.offerPrice * l.qty)}
                    </p>
                    {canWrite && (
                      <div className="flex gap-2">
                        <button type="button" disabled={busy || l.chosen === i} onClick={() => patch(l, { chosen: i })} className="min-h-10 font-bold text-eu-blue text-[length:var(--fs-13)] disabled:opacity-40">Προτεινόμενη</button>
                        <button type="button" disabled={busy} onClick={() => patch(l, { options: l.options.filter((_, j) => j !== i), chosen: null })} className="ml-auto min-h-10 text-eu-muted text-[length:var(--fs-13)] hover:text-eu-red">Αφαίρεση</button>
                      </div>
                    )}
                  </div>
                );
              })}
              {canWrite && l.options.length < 3 && (
                <button type="button" disabled={busy} onClick={() => patch(l, { options: [...l.options, emptyOption(TIERS[l.options.length] ?? "best")] })}
                  className="grid min-h-24 place-items-center rounded-lg border border-dashed border-eu-line text-eu-muted text-[length:var(--fs-14)] hover:border-eu-blue hover:text-eu-blue">+ Επιλογή</button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {lines.length > 0 && (
        <div className="grid gap-1 border-t border-eu-line pt-3 text-[length:var(--fs-15)] tabular-nums">
          <p className="m-0 flex justify-between gap-2 text-eu-muted"><span>Λιανική</span><span>{eur(totals.list)}</span></p>
          <p className="m-0 flex justify-between gap-2 font-bold text-eu-ink"><span>Σύνολο χωρίς ΦΠΑ</span><span>{eur(totals.net)}{off > 0 && <span className="ml-2 font-normal text-eu-green">−{off}%</span>}</span></p>
          <p className="m-0 flex justify-between gap-2 text-eu-muted"><span>ΦΠΑ {VAT_PERCENT}%</span><span>{eur(totals.vat)}</span></p>
          <p className="m-0 flex justify-between gap-2 font-extrabold text-eu-ink"><span>Τελικό</span><span>{eur(totals.gross)}</span></p>
        </div>
      )}

      {canWrite && lines.length > 0 && (
        <div className="grid gap-2 rounded-xl bg-eu-surface p-3">
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-eu-ink-2 text-[length:var(--fs-13)] font-bold">
              Ισχύει για (ημέρες)
              <input type="number" min={1} max={365} value={days} onChange={(e) => setDays(Number(e.target.value))} className={`${field} w-28 tabular-nums`} />
            </label>
            <button type="button" disabled={busy} onClick={() => run(() => send(id, days, terms))}
              className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-eu-navy px-5 font-bold text-white text-[length:var(--fs-14)] disabled:opacity-40">
              <Send className="size-4" aria-hidden />{sent ? "Ξαναστείλτε την προσφορά" : "Στείλτε την προσφορά"}
            </button>
          </div>
          <label className="grid gap-1 text-eu-ink-2 text-[length:var(--fs-13)] font-bold">
            Όροι (κενό = το τυπικό κείμενο)
            <textarea value={terms} onChange={(e) => setTerms(e.target.value)} rows={2} className="rounded-lg border border-eu-line bg-white p-2 text-[length:var(--fs-14)]" />
          </label>
        </div>
      )}
    </section>
  );
}
