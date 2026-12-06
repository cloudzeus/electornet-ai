"use client";
import { useState, useTransition } from "react";
import { Mail } from "lucide-react";
import { ask, reply } from "@/app/admin/(shell)/rfp/actions";

/**
 * Αιτήματα ειδικής τιμής: τι ζητήθηκε, από ποιον, τι απάντησε. Προμηθευτής χωρίς email δεν φεύγει σιωπηλά —
 * ζητάμε το email εδώ και το κρατάμε στην καρτέλα του προμηθευτή για την επόμενη φορά.
 */

interface Supplier { id: string; name: string; email: string | null; contactName: string | null }
interface Ask { id: string; toName: string; toEmail: string; status: string; sentAt: Date; repliedAt: Date | null; reply: string | null; lines: unknown }

const STATUS: Record<string, string> = { sent: "στάλθηκε", replied: "απάντησε", declined: "αρνήθηκε", expired: "έληξε" };
const dt = (d: Date) => new Date(d).toLocaleDateString("el-GR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function SupplierAsk({ id, suppliers, asks, lines, canWrite }: { id: string; suppliers: Supplier[]; asks: Ask[]; lines: { dbId: string; label: string; qty: number }[]; canWrite: boolean }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [supplierId, setSupplierId] = useState("");
  const [email, setEmail] = useState("");
  const [contact, setContact] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [deadline, setDeadline] = useState("");
  const sup = suppliers.find((s) => s.id === supplierId);
  const needsEmail = !!sup && !sup.email;
  const field = "rounded-lg border border-eu-line bg-white px-2 min-h-10 text-[length:var(--fs-14)] w-full";

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    start(async () => { setError(null); const r = await fn(); if (r.ok) after?.(); else setError(r.error ?? "Κάτι πήγε στραβά."); });

  return (
    <section data-help="suppliers" className="grid gap-3 rounded-2xl border border-eu-line bg-white p-4">
      <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Ειδικές τιμές από προμηθευτές</h3>

      {asks.length > 0 && (
        <ul className="m-0 grid list-none gap-2 p-0">
          {asks.map((a) => (
            <li key={a.id} className="grid gap-1 rounded-xl border border-eu-line-2 p-3 text-[length:var(--fs-14)]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-eu-ink">{a.toName}</span>
                <span className="text-eu-muted text-[length:var(--fs-13)]">{a.toEmail} · {dt(a.sentAt)}</span>
                <span className={`ml-auto rounded-full px-2 py-0.5 font-bold text-[length:var(--fs-13)] ${a.status === "replied" ? "bg-eu-green/10 text-eu-green" : a.status === "sent" ? "bg-eu-amber/10 text-eu-amber" : "bg-eu-surface text-eu-muted"}`}>{STATUS[a.status] ?? a.status}</span>
              </div>
              {a.reply && <p className="m-0 whitespace-pre-line text-eu-ink-2">{a.reply}</p>}
              {canWrite && a.status === "sent" && (
                <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => reply(id, a.id, String(f.get("text") ?? ""), String(f.get("st")) as "replied" | "declined" | "expired")); }}>
                  <input name="text" placeholder="Τι απάντησε (τιμή ανά τεμάχιο, διαθεσιμότητα)" aria-label="Απάντηση προμηθευτή" className={`${field} flex-1`} />
                  <select name="st" defaultValue="replied" aria-label="Έκβαση" className={`${field} w-36`}>
                    <option value="replied">Απάντησε</option><option value="declined">Αρνήθηκε</option><option value="expired">Δεν απάντησε</option>
                  </select>
                  <button type="submit" disabled={busy} className="min-h-10 rounded-full border border-eu-line px-4 font-bold text-eu-ink-2 text-[length:var(--fs-14)]">Καταγραφή</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      {canWrite && (
        <div className="grid gap-2 rounded-xl bg-eu-surface p-3">
          <div className="flex flex-wrap gap-2">
            <select value={supplierId} onChange={(e) => { setSupplierId(e.target.value); setEmail(""); setContact(""); }} aria-label="Προμηθευτής" className={`${field} max-w-[22rem]`}>
              <option value="">Διαλέξτε προμηθευτή…</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}{s.email ? "" : " — χωρίς email"}</option>)}
            </select>
            <input value={deadline} onChange={(e) => setDeadline(e.target.value)} placeholder="Προθεσμία, π.χ. Παρασκευή 12/12" aria-label="Προθεσμία" className={`${field} max-w-[18rem]`} />
          </div>

          {needsEmail && (
            <div className="grid gap-1 rounded-lg border border-eu-amber/40 bg-eu-amber/10 p-2">
              <p className="m-0 font-bold text-eu-amber text-[length:var(--fs-14)]">Λείπει το email επικοινωνίας — συμπληρώστε το και θα μείνει στην καρτέλα του προμηθευτή.</p>
              <div className="flex flex-wrap gap-2">
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@promitheftis.gr" aria-label="Email προμηθευτή" className={`${field} max-w-[20rem]`} />
                <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Όνομα επαφής (προαιρετικό)" aria-label="Όνομα επαφής" className={`${field} max-w-[16rem]`} />
              </div>
            </div>
          )}

          <fieldset className="m-0 grid gap-1 border-0 p-0">
            <legend className="font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Για ποιες γραμμές</legend>
            {lines.length === 0 && <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">Φτιάξτε πρώτα τις γραμμές της προσφοράς.</p>}
            {lines.map((l) => (
              <label key={l.dbId} className="flex items-center gap-2 text-[length:var(--fs-14)]">
                <input type="checkbox" checked={picked.includes(l.dbId)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, l.dbId] : p.filter((x) => x !== l.dbId)))} className="size-4" />
                {l.label} <span className="text-eu-muted">×{l.qty}</span>
              </label>
            ))}
          </fieldset>

          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Σημείωση για τον προμηθευτή (π.χ. έργο ξενοδοχείου, παράδοση σε δύο φάσεις)" aria-label="Σημείωση" className="rounded-lg border border-eu-line bg-white p-2 text-[length:var(--fs-14)]" />
          {error && <p className="m-0 text-eu-red text-[length:var(--fs-14)]" role="alert">{error}</p>}
          <button type="button" disabled={busy || !supplierId || !picked.length}
            onClick={() => run(() => ask(id, { supplierId, email: email || undefined, contactName: contact || undefined, lineIds: picked, note, deadline }), () => { setPicked([]); setNote(""); setSupplierId(""); })}
            className="inline-flex min-h-11 w-fit items-center gap-2 rounded-full bg-eu-navy px-5 font-bold text-white text-[length:var(--fs-14)] disabled:opacity-40">
            <Mail className="size-4" aria-hidden />Στείλτε αίτημα τιμής
          </button>
        </div>
      )}
    </section>
  );
}
