"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Building2, Loader2, MapPin, Plus, Trash2, UserRound, X } from "lucide-react";
import { b2bAddBranch, b2bAddContact, b2bRemoveContact, regeocodeAddress } from "@/app/admin/(shell)/customers/actions";
import { CONTACT_ROLES } from "@/lib/epaggelmaties/contacts-core";
import type { Peek } from "@/lib/customers/peek";

type B2b = NonNullable<Peek["b2b"]>;
type Branch = B2b["branches"][number];

const field = "w-full rounded-xl border border-eu-line bg-white px-3 min-h-10 text-eu-ink text-[length:var(--fs-14)]";
const label = "grid gap-1 font-bold text-eu-ink-2 text-[length:var(--fs-12)]";
const tag = "rounded-md bg-eu-surface px-1.5 py-0.5 text-eu-ink-3 text-[length:var(--fs-12)] tabular-nums";
const H = ({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-2 mb-1.5"><h4 className="m-0 font-extrabold text-eu-navy text-[length:var(--fs-12)] uppercase tracking-wide">{children}</h4>{right}</div>
);
const addrLine = (a: Branch) => [`${a.street}${a.number ? ` ${a.number}` : ""}`, [a.zip, a.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");

/** Σημείο στον χάρτη: πράσινο όταν υπάρχει, γκρι με κουμπί εύρεσης όταν λείπει. */
function Geo({ a, customerId, onDone }: { a: Branch; customerId: string; onDone: () => void }) {
  const [busy, start] = useTransition();
  if (a.lat != null && a.lng != null)
    return <span className="inline-flex items-center gap-1.5 text-eu-ink-3 text-[length:var(--fs-12)] tabular-nums"><span className="size-2 rounded-full bg-eu-green" aria-hidden />{a.lat.toFixed(5)}, {a.lng.toFixed(5)}{a.geoSource === "manual" ? " · με το χέρι" : ""}</span>;
  return (
    <span className="inline-flex items-center gap-2 text-eu-muted text-[length:var(--fs-12)]">
      <span className="size-2 rounded-full bg-eu-muted" aria-hidden />χωρίς σημείο στον χάρτη
      <button type="button" disabled={busy} onClick={() => start(async () => { await regeocodeAddress(customerId, a.id); onDone(); })} className="rounded-lg border border-eu-line px-2 min-h-7 font-bold text-eu-ink-2 text-[length:var(--fs-12)] disabled:opacity-45 hover:border-eu-blue hover:text-eu-blue">
        {busy ? "Αναζήτηση…" : "Εύρεση"}
      </button>
    </span>
  );
}

/**
 * Η ενότητα «Επαγγελματικά» στο άνοιγμα της γραμμής: έδρα, υποκαταστήματα και επαφές του
 * επαγγελματία. Η εισαγωγή γίνεται με παράθυρο· ό,τι σώζεται πάει και στο SoftOne όταν ο
 * διακόπτης «Αποστολή επαγγελματιών στο SoftOne» είναι ανοιχτός.
 */
export function B2bPeekTab({ customerId, b2b, canWrite, onChange }: { customerId: string; b2b: B2b; canWrite: boolean; onChange: () => void }) {
  const [open, setOpen] = useState<"contact" | "branch" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const done = (text: string) => { setOpen(null); setMsg(text); onChange(); };

  return (
    <div data-help="customers.b2b" className="grid gap-3">
      {msg && <p role="status" className="m-0 rounded-xl bg-eu-surface px-3 py-2 text-eu-ink-2 text-[length:var(--fs-13)]">{msg}</p>}

      <section>
        <H>Έδρα</H>
        {b2b.seat ? (
          <div className="rounded-xl border border-eu-line p-2.5 grid gap-1">
            <b className="text-eu-ink text-[length:var(--fs-13)]">{addrLine(b2b.seat)}</b>
            <Geo a={b2b.seat} customerId={customerId} onDone={onChange} />
          </div>
        ) : <p className="m-0 rounded-xl bg-eu-surface/60 px-2.5 py-2 text-eu-muted text-[length:var(--fs-13)]">Χωρίς διεύθυνση έδρας — μπαίνει με την έγκριση της αίτησης.</p>}
      </section>

      <div className="grid gap-3 @4xl:grid-cols-2">
        <section>
          <H right={canWrite ? <button type="button" onClick={() => setOpen("branch")} className="inline-flex items-center gap-1.5 rounded-xl bg-eu-blue px-3 min-h-9 font-bold text-white text-[length:var(--fs-12)] hover:bg-eu-blue-dark"><Plus className="size-4" aria-hidden />Προσθήκη υποκαταστήματος</button> : null}>Υποκαταστήματα</H>
          {b2b.branches.length ? (
            <ul className="m-0 p-0 list-none grid gap-1.5">
              {b2b.branches.map((a) => (
                <li key={a.id} className="rounded-xl border border-eu-line p-2.5 grid gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="text-eu-ink text-[length:var(--fs-13)]">{a.label || a.city}</b>
                    {a.erpBranch ? <span className="rounded-md bg-eu-chip px-1.5 py-0.5 text-eu-blue text-[length:var(--fs-12)] tabular-nums">SoftOne · γραμμή {a.erpBranch}</span> : <span className="rounded-md bg-eu-red/10 px-1.5 py-0.5 text-eu-red text-[length:var(--fs-12)]">δεν στάλθηκε ακόμη</span>}
                  </div>
                  <span className="text-eu-ink-3 text-[length:var(--fs-12)]">{addrLine(a)}{a.phone ? ` · ${a.phone}` : ""}</span>
                  <Geo a={a} customerId={customerId} onDone={onChange} />
                </li>
              ))}
            </ul>
          ) : <p className="m-0 rounded-xl bg-eu-surface/60 px-2.5 py-2 text-eu-muted text-[length:var(--fs-13)]">Κανένα υποκατάστημα.</p>}
        </section>

        <section>
          <H right={canWrite ? <button type="button" onClick={() => setOpen("contact")} className="inline-flex items-center gap-1.5 rounded-xl bg-eu-blue px-3 min-h-9 font-bold text-white text-[length:var(--fs-12)] hover:bg-eu-blue-dark"><Plus className="size-4" aria-hidden />Προσθήκη επαφής</button> : null}>Επαφές</H>
          {b2b.contacts.length ? (
            <ul className="m-0 p-0 list-none grid gap-1.5">
              {b2b.contacts.map((k) => (
                <li key={k.id} className="rounded-xl border border-eu-line p-2.5 grid gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="text-eu-ink text-[length:var(--fs-13)]">{k.firstName} {k.lastName}</b>
                    {k.role && <span className={tag}>{k.role}</span>}
                    {k.s1Prsn ? <span className="rounded-md bg-eu-chip px-1.5 py-0.5 text-eu-blue text-[length:var(--fs-12)] tabular-nums">PRSN {k.s1Prsn}</span> : <span className="rounded-md bg-eu-red/10 px-1.5 py-0.5 text-eu-red text-[length:var(--fs-12)]">δεν στάλθηκε ακόμη</span>}
                    {canWrite && <button type="button" aria-label={`Διαγραφή επαφής ${k.firstName} ${k.lastName}`} onClick={() => { if (confirm("Διαγραφή της επαφής από το e-shop; Στο SoftOne δεν σβήνεται.")) void b2bRemoveContact(customerId, k.id).then(onChange); }} className="ml-auto size-8 grid place-items-center rounded-lg text-eu-muted hover:bg-eu-surface hover:text-eu-red"><Trash2 className="size-4" aria-hidden /></button>}
                  </div>
                  <span className="text-eu-ink-3 text-[length:var(--fs-12)]">{[k.email, k.mobile, k.phone, k.isPrimary ? "κύρια επαφή" : null].filter(Boolean).join(" · ")}</span>
                  {k.s1Error && <span className="text-eu-red text-[length:var(--fs-12)]">SoftOne: {k.s1Error}</span>}
                </li>
              ))}
            </ul>
          ) : <p className="m-0 rounded-xl bg-eu-surface/60 px-2.5 py-2 text-eu-muted text-[length:var(--fs-13)]">Καμία επαφή.</p>}
        </section>
      </div>

      {open === "contact" && <ContactDialog customerId={customerId} onClose={() => setOpen(null)} onDone={done} />}
      {open === "branch" && <BranchDialog customerId={customerId} onClose={() => setOpen(null)} onDone={done} />}
    </div>
  );
}

function Modal({ title, icon: I, onClose, children }: { title: string; icon: typeof UserRound; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return createPortal(
    <dialog ref={ref} onClose={onClose} aria-label={title} className="m-auto w-[min(34rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-2rem)] rounded-2xl p-0 backdrop:bg-black/40">
      <div className="bg-white p-4 @md:p-5 grid gap-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="m-0 inline-flex items-center gap-2 font-heading font-bold text-eu-ink text-[length:var(--fs-18)]"><I className="size-5 text-eu-blue" aria-hidden />{title}</h3>
          <button type="button" aria-label="Κλείσιμο" onClick={onClose} className="size-10 shrink-0 grid place-items-center rounded-full hover:bg-eu-surface"><X className="size-5" aria-hidden /></button>
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  );
}

const Foot = ({ busy, onClose, text = "Αποθήκευση" }: { busy: boolean; onClose: () => void; text?: string }) => (
  <div className="flex flex-wrap justify-end gap-2 pt-1">
    <button type="button" onClick={onClose} className="rounded-xl border border-eu-line px-4 min-h-10 font-bold text-eu-ink-2 text-[length:var(--fs-13)] hover:bg-eu-surface">Άκυρο</button>
    <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-eu-blue px-4 min-h-10 font-bold text-white text-[length:var(--fs-13)] disabled:opacity-45 hover:bg-eu-blue-dark">{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{text}</button>
  </div>
);

const Err = ({ children }: { children: React.ReactNode }) => <p role="alert" className="m-0 rounded-xl bg-eu-red/10 px-3 py-2 text-eu-red text-[length:var(--fs-13)]">{children}</p>;
const Hint = ({ children }: { children: React.ReactNode }) => <p className="m-0 rounded-xl bg-eu-chip px-3 py-2 text-eu-blue text-[length:var(--fs-12)]">{children}</p>;

/** Το αποτέλεσμα της αποστολής σε λόγια, ίδιο και για τις δύο φόρμες. */
const erpText = (erp: { ok: boolean; error?: string } | null) =>
  erp === null ? "Αποθηκεύτηκε στο e-shop. Η αποστολή στο SoftOne είναι κλειστή — μένει σε ουρά."
    : erp.ok ? "Αποθηκεύτηκε και στάλθηκε στο SoftOne."
      : `Αποθηκεύτηκε στο e-shop. Το SoftOne δεν το δέχτηκε: ${erp.error ?? "άγνωστο σφάλμα"}`;

function ContactDialog({ customerId, onClose, onDone }: { customerId: string; onClose: () => void; onDone: (t: string) => void }) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <Modal title="Προσθήκη επαφής" icon={UserRound} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const g = (k: string) => String(f.get(k) ?? "").trim();
          start(async () => {
            const r = await b2bAddContact(customerId, { firstName: g("firstName"), lastName: g("lastName"), role: g("role") || null, email: g("email") || null, phone: g("phone") || null, mobile: g("mobile") || null, isPrimary: f.get("isPrimary") === "on" });
            if (!r.ok) { setErr(r.error); return; }
            onDone(erpText(r.erp));
          });
        }}
      >
        {err && <Err>{err}</Err>}
        <div className="grid gap-3 @md:grid-cols-2">
          <label className={label}>Όνομα<input name="firstName" required autoFocus className={field} /></label>
          <label className={label}>Επώνυμο<input name="lastName" required className={field} /></label>
        </div>
        <label className={label}>Ιδιότητα<select name="role" defaultValue={CONTACT_ROLES[0]} className={field}>{CONTACT_ROLES.map((r) => <option key={r}>{r}</option>)}</select></label>
        <div className="grid gap-3 @md:grid-cols-2">
          <label className={label}>Κινητό<input name="mobile" inputMode="tel" className={field} /></label>
          <label className={label}>Σταθερό<input name="phone" inputMode="tel" className={field} /></label>
        </div>
        <label className={label}>Email<input name="email" type="email" className={field} /></label>
        <label className="flex items-start gap-2 rounded-xl bg-eu-surface px-3 py-2 text-eu-ink-2 text-[length:var(--fs-13)]">
          <input type="checkbox" name="isPrimary" className="mt-1 size-4" /><span><b className="text-eu-ink">Κύρια επαφή</b> — εμφανίζεται πρώτη στην καρτέλα του πελάτη.</span>
        </label>
        <Hint>Στο SoftOne μπαίνει ως «Επαφή» (PRSNOUT) συνδεδεμένη με τον πελάτη. Το μητρώο προσωπικού δεν αλλάζει.</Hint>
        <Foot busy={busy} onClose={onClose} />
      </form>
    </Modal>
  );
}

function BranchDialog({ customerId, onClose, onDone }: { customerId: string; onClose: () => void; onDone: (t: string) => void }) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <Modal title="Προσθήκη υποκαταστήματος" icon={Building2} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const g = (k: string) => String(f.get(k) ?? "").trim();
          start(async () => {
            const r = await b2bAddBranch(customerId, { label: g("label"), street: g("street"), number: g("number"), zip: g("zip"), city: g("city"), phone: g("phone"), notes: g("notes") });
            if (!r.ok) { setErr(r.error); return; }
            onDone(`${erpText(r.erp)}${r.geo ? "" : " Το σημείο στον χάρτη δεν βρέθηκε — πάτα «Εύρεση» ή διόρθωσε τη διεύθυνση."}`);
          });
        }}
      >
        {err && <Err>{err}</Err>}
        <label className={label}>Περιγραφή<input name="label" required autoFocus placeholder="π.χ. Ξενοδοχείο Μύκονος" className={field} /></label>
        <div className="grid gap-3 @md:grid-cols-[1fr_6rem]">
          <label className={label}>Διεύθυνση<input name="street" required className={field} /></label>
          <label className={label}>Αριθμός<input name="number" className={field} /></label>
        </div>
        <div className="grid gap-3 @md:grid-cols-[7rem_1fr]">
          <label className={label}>Τ.Κ.<input name="zip" required inputMode="numeric" className={field} /></label>
          <label className={label}>Πόλη<input name="city" required className={field} /></label>
        </div>
        <div className="grid gap-3 @md:grid-cols-2">
          <label className={label}>Τηλέφωνο<input name="phone" inputMode="tel" className={field} /></label>
          <label className={label}>Σημείωση<input name="notes" placeholder="προαιρετικό" className={field} /></label>
        </div>
        <p className="m-0 inline-flex items-start gap-2 text-eu-ink-3 text-[length:var(--fs-12)]"><MapPin className="mt-0.5 size-4 shrink-0 text-eu-muted" aria-hidden />Το σημείο στον χάρτη υπολογίζεται από τη διεύθυνση, με τον ίδιο χάρτη που χρησιμοποιούν τα καταστήματα των συνεργατών.</p>
        <Hint>Στο SoftOne μπαίνει ως υποκατάστημα πελάτη (CUSBRANCH) με διεύθυνση, τηλέφωνο και τις συντεταγμένες.</Hint>
        <Foot busy={busy} onClose={onClose} />
      </form>
    </Modal>
  );
}
