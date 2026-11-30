"use client";

import { useState, useTransition } from "react";
import { Home, Percent, ShoppingCart, ExternalLink } from "lucide-react";
import { setZonePreviewAction } from "@/app/admin/(shell)/prosfores/actions";

const PRESETS = [
  { label: "Αρχική", path: "/", Icon: Home },
  { label: "Προσφορές", path: "/prosfores", Icon: Percent },
  { label: "Καλάθι", path: "/kalathi", Icon: ShoppingCart },
];

/**
 * Ανοίγει μια πραγματική σελίδα του site σε iframe με ενεργή την προεπισκόπηση ζωνών: κάθε διαφημιστική θέση στη σελίδα
 * φαίνεται — άδεια (διακεκομμένο πλαίσιο) ή με banner (ετικέτα με μολύβι) — και πατώντας πας στον editor της, σε νέα καρτέλα.
 */
export function ZonePreviewTool() {
  const [path, setPath] = useState("/");
  const [draft, setDraft] = useState("/");
  const [on, setOn] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [pending, start] = useTransition();

  const open = (p: string) => { setPath(p); setDraft(p); setReloadKey((k) => k + 1); };
  const activate = () => start(async () => { await setZonePreviewAction(true); setOn(true); setReloadKey((k) => k + 1); });
  const stop = () => start(async () => { await setZonePreviewAction(false); setOn(false); setReloadKey((k) => k + 1); });

  return (
    <div className="grid gap-3">
      <div data-help="zones.toolbar" className="flex flex-wrap items-center gap-2 rounded-2xl bg-white border border-eu-line p-3">
        {PRESETS.map((p) => (
          <button key={p.path} type="button" onClick={() => open(p.path)} className={`inline-flex items-center gap-1.5 rounded-full border px-3 min-h-10 font-bold text-[length:var(--fs-13)] ${path === p.path ? "border-eu-navy bg-eu-chip text-eu-navy" : "border-eu-line hover:border-eu-navy"}`}><p.Icon className="size-4" aria-hidden />{p.label}</button>
        ))}
        <form onSubmit={(e) => { e.preventDefault(); open(draft.trim() || "/"); }} className="flex items-center gap-1.5 min-w-[16rem] flex-1">
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="/k/tileoraseis, /proion/<slug>, /etaireia…" aria-label="Διαδρομή σελίδας" className="w-full rounded-full border border-eu-line px-3 min-h-10 text-[length:var(--fs-13)]" />
          <button type="submit" className="shrink-0 inline-flex items-center gap-1 rounded-full border border-eu-line px-3 min-h-10 font-bold text-[length:var(--fs-13)] hover:border-eu-navy">Άνοιγμα</button>
        </form>
        <span className={`ml-auto rounded-full px-3 py-1.5 font-bold text-[length:var(--fs-13)] ${on ? "bg-eu-green/10 text-eu-green" : "bg-eu-surface-2 text-eu-muted"}`}>{pending ? "…" : on ? "Προεπισκόπηση ζωνών: ενεργή" : "Ανενεργή"}</span>
        {on
          ? <button type="button" disabled={pending} onClick={stop} className="shrink-0 rounded-full border border-eu-line px-3 min-h-10 font-bold text-[length:var(--fs-13)] text-eu-red hover:border-eu-red disabled:opacity-50">Τέλος</button>
          : <button type="button" disabled={pending} onClick={activate} className="shrink-0 rounded-full bg-eu-navy text-white px-3 min-h-10 font-bold text-[length:var(--fs-13)] hover:bg-eu-navy-2 disabled:opacity-50">Ενεργοποίηση</button>}
      </div>
      <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">Μπλε διακεκομμένο πλαίσιο = κενή θέση, πάτα για νέο banner. Μπλε ετικέτα <ExternalLink className="inline size-3" aria-hidden /> = υπάρχον banner, πάτα για επεξεργασία. Ανοίγουν σε νέα καρτέλα.</p>
      <iframe data-help="zones.frame" key={reloadKey} src={path} title="Προεπισκόπηση σελίδας" className="w-full h-[75vh] rounded-2xl border border-eu-line bg-white" />
    </div>
  );
}
