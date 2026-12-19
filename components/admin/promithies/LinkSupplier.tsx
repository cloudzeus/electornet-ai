"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { CircleCheck, Link2, Loader2, Search } from "lucide-react";
import { fileLink } from "@/app/admin/(shell)/promithies/actions";
import { focusRing } from "@/components/synergaton/ui";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/** Ο προμηθευτής όπως τον ψάχνει ο χρήστης εδώ: όνομα και μάρκες — έρχονται από τη λίστα της σελίδας, χωρίς νέα ανάγνωση. */
export type PickOne = { id: string; name: string; code?: string; brands: string[] };
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const tiny = "text-eu-ink-3 text-[length:var(--fs-10)]";
const SHOWN = 40;

/** Ένα αρχείο που δεν δέθηκε με προμηθευτή: ο χρήστης τον ψάχνει με το όνομα ή τη μάρκα του και το δένει. */
export function LinkSupplier({ file, suppliers, onClose }: { file: string; suppliers: PickOne[]; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const shown = useMemo(() => { const k = plain(q.trim()); return k ? suppliers.filter((s) => plain(`${s.name} ${s.code ?? ""} ${s.brands.join(" ")}`).includes(k)) : suppliers; }, [suppliers, q]);

  const pick = (s: PickOne) => start(async () => {
    setMsg(null);
    const r = await fileLink(file, s.id).catch(() => ({ ok: false as const, error: "Δεν έγινε. Δοκίμασε ξανά." }));
    setMsg(r.ok ? { ok: true, text: `Το αρχείο μπήκε στον «${r.supplier}». Θα το βρεις στη γραμμή του.` } : { ok: false, text: r.error });
    if (r.ok) router.refresh();
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent showCloseButton={false} data-help="suppliers.link" className="eu-admin flex max-h-[80dvh] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden rounded-2xl bg-white p-0 text-eu-ink sm:max-w-[34rem]">
        <div className="shrink-0 border-b border-eu-line px-3 py-1.5">
          <DialogTitle className="m-0 font-semibold text-eu-ink text-[length:var(--fs-13)]">Σε ποιον προμηθευτή ανήκει αυτό το αρχείο;</DialogTitle>
          <DialogDescription className={`m-0 truncate ${tiny}`} title={file}>{file}</DialogDescription>
        </div>
        <div className="shrink-0 px-3 py-2">
          <label className="relative block">
            <span className="sr-only">Αναζήτηση προμηθευτή</span>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-eu-muted" aria-hidden />
            <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Όνομα ή μάρκα" autoComplete="off" className={`min-h-7 w-full rounded-lg border border-eu-line bg-white pl-8 pr-2.5 text-eu-ink text-[length:var(--fs-12)] ${focusRing}`} />
          </label>
        </div>
        <ul className="m-0 min-h-0 list-none overflow-y-auto border-y border-eu-line p-0 [scrollbar-width:thin]">
          {shown.slice(0, SHOWN).map((s) => (
            <li key={s.id} className="border-t border-eu-line first:border-t-0">
              <button type="button" disabled={busy} onClick={() => pick(s)} className={`grid min-h-8 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-1 text-left hover:bg-eu-surface disabled:opacity-50 ${focusRing}`}>
                <span className="grid min-w-0"><span className="truncate font-semibold text-eu-ink text-[length:var(--fs-12)]">{s.name}</span><span className={`truncate ${tiny}`}>{s.brands.length > 0 ? `${s.brands.slice(0, 4).join(", ")}${s.brands.length > 4 ? "…" : ""}` : s.code ? `Κωδικός ${s.code}` : ""}</span></span>
                <Link2 className="size-3.5 shrink-0 text-eu-blue" aria-hidden />
              </button>
            </li>
          ))}
          {!shown.length && <li className={`px-3 py-3 ${tiny}`}>Κανένας προμηθευτής με αυτό το όνομα ή μάρκα.</li>}
        </ul>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 bg-eu-surface px-3 py-1.5">
          <p role="status" className={`m-0 flex items-center gap-1.5 font-semibold text-[length:var(--fs-11)] empty:hidden ${msg?.ok ? "text-eu-green" : "text-[#b3261e]"}`}>
            {busy ? <><Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden /><span className="text-eu-ink-3">Το δένω…</span></> : msg ? <>{msg.ok && <CircleCheck className="size-3.5" aria-hidden />}<span className={msg.ok ? "text-eu-ink" : ""}>{msg.text}</span></> : null}
          </p>
          <span className={tiny}>{shown.length > SHOWN ? `Οι πρώτοι ${SHOWN} από ${shown.length}. Γράψε όνομα.` : ""}</span>
          <DialogClose className={`inline-flex min-h-7 items-center justify-center rounded-full border border-eu-blue bg-white px-3 font-semibold text-eu-blue text-[length:var(--fs-11)] hover:bg-eu-chip ${focusRing}`}>Κλείσιμο</DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
