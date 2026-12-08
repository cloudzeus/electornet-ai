"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FolderKanban, ListChecks, Loader2, Mail, Plus, Search, X } from "lucide-react";
import { createFromCampaign, createFromPromotion, createGeneral } from "@/app/admin/(shell)/prosfores/newsletter/actions";

export type NewsletterSource = { kind: "promotion" | "campaign"; id: string; code: string; name: string; note: string };

/**
 * «Νέο newsletter» στη λίστα: διάλεγεις προσφορά ή καμπάνια και φτιάχνεται το πρόχειρο
 * (ίδια διαδρομή με το κουμπί «Newsletter» της καρτέλας τους) — δεν χρειάζεται να τις ψάξεις πρώτα.
 */
export function NewNewsletterButton({ sources }: { sources: NewsletterSource[] }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  const hits = useMemo(() => { const s = q.trim().toLowerCase(); return s ? sources.filter((x) => x.name.toLowerCase().includes(s) || x.code.toLowerCase().includes(s)) : sources; }, [q, sources]);
  const go = (id: string, create: () => Promise<{ ok: true; id: string } | { ok: false; error: string }>) => { setErr(null); setBusyId(id); start(async () => {
    const r = await create();
    if (!r.ok) { setErr(r.error); setBusyId(null); return; }
    router.push(`/admin/prosfores/newsletter/${r.id}`);
  }); };
  const pick = (x: NewsletterSource) => go(x.id, () => (x.kind === "promotion" ? createFromPromotion(x.id) : createFromCampaign(x.id)));
  const group = (kind: NewsletterSource["kind"], label: string, Icon: typeof ListChecks) => {
    const items = hits.filter((x) => x.kind === kind);
    if (!items.length) return null;
    return (
      <section className="grid gap-1">
        <h4 className="m-0 flex items-center gap-1.5 text-eu-muted font-bold text-[length:var(--fs-12)] uppercase tracking-wide"><Icon className="size-3.5" aria-hidden />{label} · {items.length}</h4>
        <ul className="m-0 p-0 list-none grid gap-1">
          {items.map((x) => (
            <li key={x.id}>
              <button type="button" disabled={pending} onClick={() => pick(x)} className="w-full grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-left rounded-xl border border-eu-line bg-white px-3 py-2 hover:border-eu-navy hover:bg-eu-surface/60 disabled:opacity-50">
                <span className="min-w-0 grid"><span className="font-bold text-eu-ink text-[length:var(--fs-14)] break-words">{x.name}</span><span className="text-eu-muted text-[length:var(--fs-12)]"><span className="font-mono">{x.code}</span>{x.note ? ` · ${x.note}` : ""}</span></span>
                {busyId === x.id && <Loader2 className="size-4 animate-spin text-eu-navy" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      </section>
    );
  };
  return (
    <>
      <button type="button" data-help="newsletters.new" onClick={() => { setErr(null); setOpen(true); }} className="inline-flex items-center gap-1.5 rounded-full bg-eu-navy text-white font-bold text-[length:var(--fs-13)] px-3.5 min-h-11 md:min-h-9 hover:bg-eu-blue">
        <Plus className="size-4" aria-hidden /> Νέο newsletter
      </button>
      <dialog ref={ref} onClose={() => setOpen(false)} onClick={(e) => { if (e.target === ref.current && !pending) setOpen(false); }} aria-labelledby="nn-title" className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-2xl p-0 bg-white backdrop:bg-eu-ink/55 shadow-[var(--shadow-overlay)]">
        {open && (
          <div className="grid gap-3 p-5">
            <div className="flex items-start justify-between gap-2">
              <div><h3 id="nn-title" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-18)]">Νέο newsletter</h3><p className="m-0 mt-0.5 text-eu-ink-3 text-[length:var(--fs-13)]">Από προσφορά ή καμπάνια το πρόχειρο φτιάχνεται αυτόματα με εικόνα, κείμενο και προϊόντα· το γενικό ξεκινά κενό.</p></div>
              <button type="button" onClick={() => setOpen(false)} disabled={pending} aria-label="Κλείσιμο" className="rounded-full p-1.5 text-eu-muted hover:bg-eu-surface hover:text-eu-ink"><X className="size-5" aria-hidden /></button>
            </div>
            <label className="relative block"><Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-eu-muted" aria-hidden /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Αναζήτηση με όνομα ή κωδικό…" className="w-full rounded-xl border-2 border-eu-line pl-9 pr-3 min-h-11 text-[length:var(--fs-14)] outline-none focus:border-eu-blue" /></label>
            {err && <p role="alert" className="m-0 rounded-xl bg-eu-red/10 text-eu-red font-bold text-[length:var(--fs-13)] px-3 py-2">{err}</p>}
            {pending && <p role="status" className="m-0 flex items-center gap-2 text-eu-ink-3 text-[length:var(--fs-13)]"><Loader2 className="size-4 animate-spin" aria-hidden /> Ετοιμάζεται πρόχειρο — λίγα δευτερόλεπτα, γράφεται και το κείμενο…</p>}
            <button type="button" disabled={pending} onClick={() => go("general", createGeneral)} className="w-full grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 text-left rounded-xl border border-eu-line bg-eu-surface/60 px-3 py-2.5 hover:border-eu-navy disabled:opacity-50">
              <Mail className="size-4 text-eu-navy" aria-hidden />
              <span className="min-w-0 grid"><span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Γενικό newsletter</span><span className="text-eu-muted text-[length:var(--fs-12)]">Χωρίς προσφορά ή καμπάνια — κενό πρόχειρο, γράφετε εσείς θέμα, κείμενο και προϊόντα.</span></span>
              {busyId === "general" && <Loader2 className="size-4 animate-spin text-eu-navy" aria-hidden />}
            </button>
            <div className="grid gap-3 max-h-[55vh] overflow-y-auto pr-1">
              {group("campaign", "Καμπάνιες", FolderKanban)}
              {group("promotion", "Προσφορές", ListChecks)}
              {!hits.length && <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">Καμία προσφορά ή καμπάνια δεν ταιριάζει — διαλέξτε «Γενικό newsletter» πιο πάνω, ή φτιάξτε πρώτα την προσφορά.</p>}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
