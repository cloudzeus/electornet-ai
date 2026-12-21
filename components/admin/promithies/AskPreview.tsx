"use client";
import Link from "next/link";
import { useState } from "react";
import { CircleAlert, Loader2, Send } from "lucide-react";
import { previewInvite } from "@/app/admin/(shell)/promithies/actions";
import { focusRing } from "@/components/synergaton/ui";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { KINDS } from "@/lib/suppliers/core";
import { MailFrame } from "./MailFrame";

type Mail = NonNullable<Awaited<ReturnType<typeof previewInvite>>>;
const tiny = "text-eu-ink-3 text-[length:var(--fs-10)]";

/**
 * «Στείλε αίτημα» από τη λίστα: πρώτα δείχνει το email που θα φύγει — σε ποιον, τι ζητάμε, μέχρι πότε και το ίδιο το
 * κείμενο — και μόνο μετά ανοίγει τη σελίδα αποστολής. Εδώ δεν στέλνεται τίποτα: η αποστολή μένει ένα μέρος, με τις
 * επιλογές της (τι ζητάμε, προθεσμία, δικό μας μήνυμα). Η προεπισκόπηση δείχνει τις προεπιλογές αυτών.
 */
export function AskPreview({ supplierId, supplier, href, label, dueDay, nonce, className }: {
  supplierId: string; supplier: string; href: string; label: string; dueDay: string; nonce?: string; className: string;
}) {
  const [open, setOpen] = useState(false);
  const [mail, setMail] = useState<Mail | null>(null);
  const [error, setError] = useState<string | null>(null);

  // το email ετοιμάζεται με το πάτημα, όχι σε effect: κάθε άνοιγμα δείχνει φρέσκα κενά και φρέσκους παραλήπτες
  const show = () => {
    setOpen(true); setMail(null); setError(null);
    previewInvite({ supplierId, kinds: [...KINDS], dueDay, message: "" })
      .then((m) => { if (m?.needs) setMail(m); else setError("Δεν υπάρχει κάτι να του ζητήσουμε αυτή τη στιγμή."); })
      .catch(() => setError("Δεν φόρτωσε η προεπισκόπηση. Δοκίμασε ξανά."));
  };

  return (
    <>
      <button type="button" onClick={show} className={className}>{label}</button>
      {open && (
        <Dialog open onOpenChange={(o) => !o && setOpen(false)}>
          <DialogContent showCloseButton={false} data-help="suppliers.ask-preview" className="eu-admin flex max-h-[85dvh] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden rounded-2xl bg-white p-0 text-eu-ink sm:max-w-[40rem]">
            <div className="shrink-0 border-b border-eu-line px-3 py-1.5">
              <DialogTitle className="m-0 font-semibold text-eu-ink text-[length:var(--fs-13)]">Αυτό θα φύγει στον «{supplier}»</DialogTitle>
              <DialogDescription className={`m-0 ${tiny}`}>Προεπισκόπηση — δεν έχει σταλεί τίποτα. Η αποστολή γίνεται στην επόμενη οθόνη.</DialogDescription>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
              {!mail && !error && <p className={`m-0 flex items-center gap-1.5 px-3 py-6 ${tiny}`}><Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden />Ετοιμάζω το email…</p>}
              {error && <p className="m-0 flex items-start gap-1.5 px-3 py-6 font-semibold text-[#b3261e] text-[length:var(--fs-11)]"><CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden />{error}</p>}
              {mail && (
                <>
                  <dl className="m-0 grid grid-cols-[4.5rem_minmax(0,1fr)] items-baseline gap-x-2 gap-y-1 px-3 py-2 text-[length:var(--fs-11)]">
                    <dt className={tiny}>Προς</dt>
                    <dd className="m-0 break-words font-semibold text-eu-ink">{mail.to.length ? mail.to.map((c) => (c.name ? `${c.name} <${c.email}>` : c.email)).join(", ") : "— καμία ενεργή επαφή"}</dd>
                    <dt className={tiny}>Ζητάμε</dt>
                    <dd className="m-0 text-eu-ink-2">{mail.what.join(" · ")}</dd>
                    <dt className={tiny}>Προθεσμία</dt>
                    <dd className="m-0 text-eu-ink-2">{mail.due}</dd>
                  </dl>
                  <div className="border-t border-eu-line px-3 py-2">
                    <MailFrame mail={mail} nonce={nonce} />
                  </div>
                </>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 bg-eu-surface px-3 py-1.5">
              <DialogClose className={`inline-flex min-h-7 items-center justify-center rounded-full border border-eu-blue bg-white px-3 font-semibold text-eu-blue text-[length:var(--fs-11)] hover:bg-eu-chip ${focusRing}`}>Κλείσιμο</DialogClose>
              <Link href={href} className={`inline-flex min-h-7 items-center justify-center gap-1.5 rounded-full bg-eu-navy px-3 font-semibold text-white text-[length:var(--fs-11)] hover:bg-eu-navy/90 ${focusRing}`}><Send className="size-3.5" aria-hidden />Συνέχεια στην αποστολή</Link>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
