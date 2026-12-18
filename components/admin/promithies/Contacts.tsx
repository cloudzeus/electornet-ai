"use client";
import { useState, useTransition } from "react";
import { Loader2, MailX, Pencil, Phone, Plus, UserRoundCheck } from "lucide-react";
import { saveContact } from "@/app/admin/(shell)/promithies/actions";
import { btn, focusRing } from "@/components/synergaton/ui";
import { SENDS_LABEL } from "@/lib/suppliers/core";
import { field } from "./ui";

export interface ContactRow { id: string; name: string | null; email: string; phone: string | null; sends: string; source: string; active: boolean; lastLoginAt: Date | null }
type Draft = { id?: string; name: string; email: string; phone: string; sends: string; active: boolean };
const EMPTY: Draft = { name: "", email: "", phone: "", sends: "all", active: true };

/** Ποιος λαμβάνει τα αιτήματα: προσθήκη, αλλαγή, παύση, έγκριση επαφής που πρότεινε ο ίδιος ο προμηθευτής. */
export function Contacts({ supplierId, contacts, canWrite }: { supplierId: string; contacts: ContactRow[]; canWrite: boolean }) {
  const [edit, setEdit] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const save = (d: Draft) => start(async () => { setError(null); const r = await saveContact(supplierId, d); if (r.ok) setEdit(null); else setError(r.error); });
  const draft = (c: ContactRow): Draft => ({ id: c.id, name: c.name ?? "", email: c.email, phone: c.phone ?? "", sends: c.sends, active: c.active });
  const label = "grid gap-1 font-bold text-eu-ink-2 text-[length:var(--fs-14)]";
  const live = contacts.filter((c) => c.active).length;
  // η λίστα είναι πυκνή όπως η γραμμή του προμηθευτή· η φόρμα κρατά τα μεγάλα πεδία
  const mini = `inline-flex min-h-7 items-center gap-1 rounded-full border px-2.5 font-semibold text-[length:var(--fs-11)] transition-colors duration-150 disabled:opacity-60 ${focusRing}`;
  return (
    <div className="grid gap-2 min-w-0">
      {!live && <p className="m-0 flex items-center gap-1.5 font-semibold text-[#b3261e] text-[length:var(--fs-11)]"><MailX className="size-3.5 shrink-0" aria-hidden />Λείπει email. Δεν μπορούμε να του στείλουμε.</p>}
      <ul className="m-0 grid list-none gap-1.5 p-0">
        {contacts.map((c) => edit?.id === c.id ? null : (
          <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <div className={`min-w-0 flex-1 basis-56 ${c.active ? "" : "opacity-70"}`}>
              <p className="m-0 break-all font-semibold text-eu-ink text-[length:var(--fs-12)]">{c.name ?? c.email}</p>
              <p className="m-0 break-all text-eu-ink-3 text-[length:var(--fs-10)]">{[c.name && c.email, `στέλνει: ${SENDS_LABEL[c.sends]?.toLowerCase() ?? c.sends}`, c.source === "softone" && "από SoftOne", !c.active && c.source !== "supplier" && "σε παύση"].filter(Boolean).join(" · ")}</p>
              {c.phone && <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} className={`inline-flex min-h-6 items-center gap-1 text-eu-blue text-[length:var(--fs-11)] ${focusRing}`}><Phone className="size-3" aria-hidden />{c.phone}</a>}
            </div>
            {canWrite && (!c.active && c.source === "supplier"
              ? <button type="button" disabled={busy} onClick={() => save({ ...draft(c), active: true })} className={`${mini} border-eu-navy bg-eu-navy text-white hover:bg-eu-blue`}><UserRoundCheck className="size-3.5" aria-hidden />Έγκριση</button>
              : <button type="button" onClick={() => { setError(null); setEdit(draft(c)); }} className={`${mini} border-transparent text-eu-blue hover:bg-eu-chip`} aria-label={`Αλλαγή: ${c.name ?? c.email}`}><Pencil className="size-3" aria-hidden />Αλλαγή</button>)}
          </li>
        ))}
      </ul>
      {edit ? (
        <form className="grid gap-3 rounded-xl bg-eu-surface p-3 @xl:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save(edit); }}>
          <label className={label}>Email<input type="email" required autoFocus value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} className={field} /></label>
          <label className={label}>Όνομα<input value={edit.name} maxLength={120} onChange={(e) => setEdit({ ...edit, name: e.target.value })} className={field} /></label>
          <label className={label}>Τηλέφωνο<input type="tel" value={edit.phone} maxLength={40} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} className={field} /></label>
          <label className={label}>Τι στέλνει<select value={edit.sends} onChange={(e) => setEdit({ ...edit, sends: e.target.value })} className={field}>{Object.entries(SENDS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          {edit.id && <label className="flex min-h-11 cursor-pointer items-center gap-3 text-eu-ink-2 text-[length:var(--fs-14)] @xl:col-span-2"><input type="checkbox" className="size-5 accent-eu-blue" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />Ενεργή: λαμβάνει αιτήματα και μπορεί να μπει στη σελίδα</label>}
          <div className="flex flex-wrap items-center gap-2 @xl:col-span-2"><button type="submit" disabled={busy} className={btn("primary", "sm")}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}Αποθήκευση</button><button type="button" onClick={() => setEdit(null)} className={btn("ghost", "sm")}>Άκυρο</button></div>
        </form>
      ) : canWrite && <div><button type="button" onClick={() => { setError(null); setEdit(EMPTY); }} className={`${mini} ${live ? "border-transparent text-eu-blue hover:bg-eu-chip" : "border-eu-blue bg-white text-eu-blue hover:bg-eu-chip"}`}><Plus className="size-3.5" aria-hidden />Πρόσθεσε επαφή</button></div>}
      {error && <p role="alert" className="m-0 font-semibold text-[#b3261e] text-[length:var(--fs-11)]">{error}</p>}
    </div>
  );
}
