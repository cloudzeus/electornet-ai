"use client";
import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { eur, TIER_LABEL, type QuoteLineDoc } from "@/lib/rfp/quote";

/**
 * Οι γραμμές της προσφοράς με τις επιλογές τους. Μία ενέργεια ανά γραμμή («Διαλέγω αυτή») και μία για όλη
 * την προσφορά («Θέλω αλλαγές») — τίποτα δεν κλειδώνει, το won/lost το ορίζει ο χειριστής.
 */
export function QuoteLines({ number, lines, open }: { number: string; lines: (QuoteLineDoc & { dbId: string })[]; open: boolean }) {
  const [picked, setPicked] = useState<Record<string, number>>(Object.fromEntries(lines.flatMap((l) => (l.chosen == null ? [] : [[l.dbId, l.chosen]]))));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const choose = async (lineId: string, index: number) => {
    setBusy(lineId); setError(null);
    const r = await fetch(`/api/rfp/${encodeURIComponent(number)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "choose", lineId, index }) })
      .then((x) => x.json()).catch(() => ({ ok: false, error: "Δεν υπάρχει σύνδεση." }));
    setBusy(null);
    if (r.ok) setPicked((p) => ({ ...p, [lineId]: index })); else setError(r.error ?? "Κάτι πήγε στραβά.");
  };

  return (
    <div className="grid gap-4">
      {error && <p className="m-0 rounded-xl bg-eu-red/10 px-3 py-2 text-eu-red text-[length:var(--fs-14)]" role="alert">{error}</p>}
      {lines.map((l) => (
        <section key={l.dbId} className="grid gap-3 rounded-2xl border border-eu-line bg-white p-4">
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-18)]">{l.label}</h2>
            <span className="text-eu-muted text-[length:var(--fs-15)]">{l.qty} τεμ.</span>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {l.options.map((o, i) => {
              const mine = picked[l.dbId] === i;
              const off = o.listPrice > o.offerPrice ? Math.round(((o.listPrice - o.offerPrice) / o.listPrice) * 100) : 0;
              return (
                <div key={i} className={`grid h-full content-start gap-2 rounded-xl border p-3 ${mine ? "border-eu-green bg-eu-green/5" : "border-eu-line"}`}>
                  <p className="m-0 font-bold uppercase tracking-[0.06em] text-eu-muted text-[length:var(--fs-12)]">{TIER_LABEL[o.tier] ?? "Επιλογή"}</p>
                  <p className="m-0 font-semibold text-eu-ink text-[length:var(--fs-16)]">{o.title}</p>
                  {o.note && <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{o.note}</p>}
                  <p className="m-0 font-extrabold text-eu-ink text-[length:var(--fs-20)] tabular-nums">{eur(o.offerPrice)}</p>
                  <p className="m-0 text-eu-muted text-[length:var(--fs-13)] tabular-nums">
                    ανά τεμάχιο, χωρίς ΦΠΑ{off > 0 && <> · λιανική {eur(o.listPrice)} — έκπτωση {off}%</>}
                  </p>
                  <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] tabular-nums">Σύνολο γραμμής: <strong>{eur(o.offerPrice * l.qty)}</strong></p>
                  {mine ? (
                    <p className="m-0 mt-auto inline-flex items-center gap-1 pt-1 font-bold text-eu-green text-[length:var(--fs-14)]"><Check className="size-4" aria-hidden />Η επιλογή σας</p>
                  ) : open ? (
                    <button type="button" disabled={busy === l.dbId} onClick={() => void choose(l.dbId, i)} data-noprint
                      className="mt-auto inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-eu-navy px-3 font-bold text-eu-navy text-[length:var(--fs-14)] hover:bg-eu-navy hover:text-white disabled:opacity-40">
                      {busy === l.dbId && <Loader2 className="size-4 animate-spin" aria-hidden />}Διαλέγω αυτή
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

export function AskChanges({ number }: { number: string }) {
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  if (state === "sent") return <p className="m-0 rounded-xl bg-eu-green/10 px-4 py-3 text-eu-ink text-[length:var(--fs-15)]">Το στείλαμε στον υπεύθυνο — θα σας απαντήσει σύντομα.</p>;

  return (
    <form data-noprint className="grid gap-2 rounded-2xl border border-eu-line bg-white p-4"
      onSubmit={async (e) => {
        e.preventDefault(); setState("busy"); setError(null);
        const r = await fetch(`/api/rfp/${encodeURIComponent(number)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "changes", text }) })
          .then((x) => x.json()).catch(() => ({ ok: false, error: "Δεν υπάρχει σύνδεση." }));
        if (r.ok) setState("sent"); else { setState("idle"); setError(r.error ?? "Κάτι πήγε στραβά."); }
      }}>
      <label htmlFor="rfp-changes" className="font-bold text-eu-ink text-[length:var(--fs-16)]">Θέλω αλλαγές</label>
      <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">Γράψτε τι θέλετε διαφορετικά — ποσότητα, μοντέλο, χρόνο παράδοσης.</p>
      <textarea id="rfp-changes" value={text} onChange={(e) => setText(e.target.value)} rows={3}
        className="rounded-xl border border-eu-line p-3 text-[length:var(--fs-15)] outline-none focus:border-eu-blue" />
      {error && <p className="m-0 text-eu-red text-[length:var(--fs-14)]" role="alert">{error}</p>}
      <button type="submit" disabled={state === "busy" || text.trim().length < 3}
        className="inline-flex min-h-11 w-fit items-center gap-2 rounded-xl bg-eu-navy px-5 font-bold text-white text-[length:var(--fs-15)] disabled:opacity-40">
        {state === "busy" && <Loader2 className="size-4 animate-spin" aria-hidden />}Στείλτε το
      </button>
    </form>
  );
}
