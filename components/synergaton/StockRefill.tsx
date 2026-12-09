"use client";

import { useState, useTransition } from "react";
import { MapPin, PackagePlus, Truck, Zap } from "lucide-react";
import { confirmRestockProposal, requestStockRestock, withdrawRestock } from "@/app/synergaton/actions";
import { MAX_QTY, SHIP_MODE, type ShipMode } from "@/lib/partner-portal/restock-model";
import { Badge, btn, Callout } from "./ui";

export type RefillItem = { variantId: string; title: string; erpCode: string; stockQty: number; suggested: number };
type OpenRestock = { id: string; number: string; statusLabel: string; statusTone: "good" | "bad" | "warn" | "info" | "neutral"; canCancel: boolean; canConfirm: boolean };

/**
 * Αναπλήρωση από την Euronics χωρίς παραγγελία (manual τρόπος): τα προϊόντα με λίγο/καθόλου απόθεμα
 * έρχονται προεπιλεγμένα με προτεινόμενη ποσότητα· το μέλος διορθώνει και στέλνει το αίτημα.
 */
export function StockRefill({ items, open }: { items: RefillItem[]; open: OpenRestock | null }) {
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries(items.map((i) => [i.variantId, i.suggested])));
  const [mode, setMode] = useState<ShipMode>("bulk");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const picked = items.filter((i) => (qty[i.variantId] ?? 0) > 0).length;

  if (done) return <Callout tone="good" title={`Στάλθηκε το αίτημα ${done}`}>Θα ενημερωθείτε εδώ και με email μόλις το εγκρίνει η Euronics.</Callout>;
  if (open) {
    return (
      <Callout
        tone={open.canConfirm ? "info" : "info"}
        title={<>{open.canConfirm ? "Πρόταση αναπλήρωσης" : "Έχετε ήδη ανοιχτό αίτημα αναπλήρωσης"} <b>{open.number}</b> <Badge tone={open.statusTone}>{open.statusLabel}</Badge></>}
        action={
          open.canConfirm
            ? <span className="flex flex-wrap gap-2">
                <button type="button" disabled={pending} onClick={() => start(async () => { const r = await confirmRestockProposal(open.id); if (!r.ok) setError(r.error); })} className={btn("primary", "sm")}>Επιβεβαίωση & αποστολή</button>
                <button type="button" disabled={pending} onClick={() => start(async () => { const r = await withdrawRestock(open.id); if (!r.ok) setError(r.error); })} className={btn("ghost", "sm")}>Απόρριψη</button>
              </span>
            : open.canCancel ? <button type="button" disabled={pending} onClick={() => start(async () => { const r = await withdrawRestock(open.id); if (!r.ok) setError(r.error); })} className={btn("ghost", "sm")}>Ακύρωση αιτήματος</button> : undefined
        }
      >
        {error ?? (open.canConfirm ? "Το σύστημα πρότεινε αναπλήρωση με βάση το απόθεμά σας. Επιβεβαιώστε για να σταλεί στην Euronics." : "Νέο αίτημα μπορείτε να στείλετε μόλις απαντηθεί ή ακυρωθεί.")}
      </Callout>
    );
  }

  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await requestStockRestock(items.map((i) => ({ variantId: i.variantId, qty: qty[i.variantId] ?? 0 })), mode, note);
          if (!r.ok) { setError(r.error); return; }
          setDone(r.number);
        });
      }}
    >
      {error && <Callout tone="bad">{error}</Callout>}
      <fieldset className="m-0 p-0 border-0 grid gap-1.5">
        <legend className="font-bold text-[length:var(--fs-14)] mb-1 flex items-center gap-2"><PackagePlus className="size-4 text-eu-blue" aria-hidden /> Προϊόντα και ποσότητες</legend>
        {items.map((i) => (
          <label key={i.variantId} className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-2 rounded-lg bg-eu-surface px-3 py-1.5 text-[length:var(--fs-14)]">
            <span className="min-w-0">
              <b className="block break-words">{i.title}</b>
              <span className="text-eu-ink-3 text-[length:var(--fs-12)]">Κωδ. {i.erpCode} · απόθεμά σας: {i.stockQty === 0 ? <b className="text-[#b3261e]">0 — εξαντλημένο</b> : <b>{i.stockQty}</b>}</span>
            </span>
            <input type="number" inputMode="numeric" min={0} max={MAX_QTY} value={qty[i.variantId] ?? 0} aria-label={`Ποσότητα για ${i.title}`} onChange={(e) => setQty((q) => ({ ...q, [i.variantId]: Math.max(0, Math.min(MAX_QTY, Math.floor(Number(e.target.value) || 0))) }))} className="min-h-11 w-full rounded-lg border-2 border-eu-line bg-white px-2 text-right tabular-nums outline-none focus:border-eu-blue" />
          </label>
        ))}
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-12)]">Βάλτε 0 σε όσα δεν χρειάζεστε.</p>
      </fieldset>
      <fieldset className="m-0 p-0 border-0 grid gap-2 lg:grid-cols-3">
        <legend className="font-bold text-[length:var(--fs-14)] mb-1">Πώς να έρθει</legend>
        {(Object.keys(SHIP_MODE) as ShipMode[]).map((k) => {
          const I = k === "express" ? Zap : k === "pickup" ? MapPin : Truck;
          return (
            <label key={k} className={`flex gap-3 items-start rounded-xl border-2 p-3 cursor-pointer min-h-11 ${mode === k ? "border-eu-navy bg-eu-chip" : "border-eu-line bg-white hover:border-eu-navy"}`}>
              <input type="radio" name="refill-mode" value={k} checked={mode === k} onChange={() => setMode(k)} className="mt-1 size-4 accent-[#122a58]" />
              <span className="grid gap-0.5"><b className="flex items-center gap-1.5 text-[length:var(--fs-14)]"><I className="size-4" aria-hidden /> {SHIP_MODE[k].label}</b><span className="text-eu-ink-3 text-[length:var(--fs-13)]">{SHIP_MODE[k].help}</span></span>
            </label>
          );
        })}
      </fieldset>
      <label className="grid gap-1.5">
        <span className="font-bold text-[length:var(--fs-14)]">Σημείωση <span className="text-eu-muted font-normal text-[length:var(--fs-12)]">(προαιρετικό)</span></span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={2} className="rounded-xl border-2 border-eu-line bg-white px-3 py-2 text-[length:var(--fs-15)] outline-none focus:border-eu-blue" placeholder="π.χ. θα λείπω Παρασκευή, όχι παράδοση" />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-eu-ink-3 text-[length:var(--fs-13)]">{picked} προϊόντα στο αίτημα</span>
        <button type="submit" disabled={pending || !picked} className={btn("primary")}>{pending ? "Αποστολή…" : "Αποστολή αιτήματος αναπλήρωσης"}</button>
      </div>
    </form>
  );
}
