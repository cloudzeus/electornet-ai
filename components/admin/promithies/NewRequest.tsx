"use client";
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { CircleAlert, CircleCheck, Loader2, MailX, Send } from "lucide-react";
import { create, previewInvite } from "@/app/admin/(shell)/promithies/actions";
import { btn, focusRing, Meter } from "@/components/synergaton/ui";
import { KIND_LABEL, KINDS, needsFor, products, type Gaps, type NeedKind } from "@/lib/suppliers/core";
import { stylesToClasses } from "@/lib/ui/inline-styles";
import { box, field, h3, KIND_ICON, small } from "./ui";

export interface Pick { id: string; name: string; brands: string[]; gaps: Gaps | null; emails: string[]; open: { id: string; number: string } | null }
const HINT: Record<NeedKind, string> = { prices: "Χονδρική, λιανική, διαθεσιμότητα", photos: "Σε όσα έχουν λιγότερες από 3 ή κάτω από 800 pixel", content: "Σε όσα έχουν μικρή περιγραφή ή λιγότερα από 5 χαρακτηριστικά" };
type Done = { supplier: string; id?: string; error?: string }[];

export function NewRequest({ suppliers, minDay, startDay, startPick, nonce, live, testEmail, reminders }: { suppliers: Pick[]; minDay: string; startDay: string; startPick: string | null; nonce?: string; live: boolean; testEmail: string | null; reminders: boolean }) {
  const [kinds, setKinds] = useState<NeedKind[]>(["prices"]);
  const [dueDay, setDue] = useState(startDay);
  const [auto, setAuto] = useState(true);
  const [message, setMessage] = useState("");
  const [picked, setPicked] = useState<string[]>(startPick ? [startPick] : []);
  const [q, setQ] = useState("");
  const [focus, setFocus] = useState<string | null>(startPick);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [busy, start] = useTransition();
  const batch = useRef<string | null>(null);

  const needOf = (s: Pick) => needsFor(kinds, s.gaps);
  const blocked = (s: Pick) => (!s.emails.length ? "Λείπει email" : s.open ? `Έχει ήδη ανοιχτό αίτημα` : kinds.length && !needOf(s).length ? "Δεν του λείπει κάτι από αυτά" : null);
  const plain = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const shown = useMemo(() => suppliers.filter((s) => !q || plain(`${s.name} ${s.brands.join(" ")}`).includes(plain(q))), [suppliers, q]);
  const ready = shown.filter((s) => !blocked(s));
  const chosen = picked.filter((id) => { const s = suppliers.find((x) => x.id === id); return s && !blocked(s); });
  const sample = focus && chosen.includes(focus) ? focus : chosen[0] ?? null;

  const ask = useDeferredValue(JSON.stringify({ supplierId: sample, kinds, dueDay, message }));
  const [mail, setMail] = useState<{ subject: string; html: string } | null>(null);
  useEffect(() => {
    const input = JSON.parse(ask) as { supplierId: string | null; kinds: string[]; dueDay: string; message: string };
    let off = false;
    const t = setTimeout(async () => { const m = input.supplierId && input.kinds.length ? await previewInvite({ ...input, supplierId: input.supplierId }) : null; if (!off) setMail(m); }, 350);
    return () => { off = true; clearTimeout(t); };
  }, [ask]);

  const submit = () => start(async () => {
    setError(null);
    // ίδιος αριθμός αποστολής σε κάθε επανάληψη: δεύτερο πάτημα ή κομμένη σύνδεση δεν στέλνει ξανά σε όσους πήραν
    batch.current ??= crypto.randomUUID();
    const r = await create({ batchId: batch.current, supplierIds: chosen, kinds, dueDay, message, remindersOn: auto });
    if (r.ok) setDone(r.results); else setError(r.error);
  });

  if (done) return <Sent done={done} live={live} testEmail={testEmail} again={() => { batch.current = null; setPicked([]); setDone(null); }} />;
  const label = "grid gap-1 font-bold text-eu-ink-2 text-[length:var(--fs-14)]";
  return (
    <div className="grid items-start gap-4 @5xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
      <div className="grid gap-4">
        <section data-help="suppliers.new.what" className={box}>
          <h3 className={h3}>1. Τι ζητάμε και μέχρι πότε</h3>
          <div className="grid gap-2 @3xl:grid-cols-3">
            {KINDS.map((k) => { const Icon = KIND_ICON[k], on = kinds.includes(k); return (
              <label key={k} className={`grid cursor-pointer grid-cols-[auto_1fr] gap-x-3 rounded-xl border-2 p-3 transition-colors duration-150 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-eu-blue/40 ${on ? "border-eu-blue bg-eu-chip" : "border-eu-line hover:border-eu-blue/50"}`}>
                <input type="checkbox" className="mt-0.5 size-5 accent-eu-blue" checked={on} onChange={(e) => setKinds((p) => (e.target.checked ? KINDS.filter((x) => x === k || p.includes(x)) : p.filter((x) => x !== k)))} />
                <span><span className="flex items-center gap-1.5 font-bold text-eu-ink text-[length:var(--fs-15)]"><Icon className="size-4 shrink-0 text-eu-blue" aria-hidden />{KIND_LABEL[k]}</span><span className={`block ${small}`}>{HINT[k]}</span></span>
              </label>
            ); })}
          </div>
          <div className="grid items-end gap-3 @3xl:grid-cols-[14rem_1fr]">
            <label className={label}>Προθεσμία<input type="date" value={dueDay} min={minDay} onChange={(e) => setDue(e.target.value)} className={field} /></label>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-eu-ink-2 text-[length:var(--fs-14)]"><input type="checkbox" className="size-5 shrink-0 accent-eu-blue" checked={auto} onChange={(e) => setAuto(e.target.checked)} /><span>Υπενθύμιση μόνη της, τρεις ημέρες πριν, την ημέρα και τρεις μετά.{auto && !reminders && <b className="block text-[#8a5a0f]">Είναι κλειστή για όλους στις Ρυθμίσεις αποστολής.</b>}</span></label>
          </div>
          <label className={label}>Δικό σου μήνυμα (προαιρετικό)<textarea value={message} maxLength={2000} rows={3} onChange={(e) => setMessage(e.target.value)} placeholder="π.χ. Θα θέλαμε και τις τιμές των νέων μοντέλων του Ιανουαρίου." className={`${field} py-2`} /></label>
        </section>

        <section data-help="suppliers.new.who" className={box}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><h3 className={h3}>2. Σε ποιους</h3><p className={`m-0 ${small}`}>Όσο πιο γεμάτη η μπάρα, τόσο περισσότερα λείπουν από τα προϊόντα του.</p></div>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Προμηθευτής ή μάρκα" aria-label="Αναζήτηση προμηθευτή" className={`${field} max-w-64`} />
          </div>
          <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 font-bold text-eu-ink-2 text-[length:var(--fs-14)]"><input type="checkbox" className="size-5 accent-eu-blue" disabled={!ready.length} checked={!!ready.length && ready.every((s) => picked.includes(s.id))} onChange={(e) => setPicked((p) => (e.target.checked ? [...new Set([...p, ...ready.map((s) => s.id)])] : p.filter((id) => !ready.some((s) => s.id === id))))} />Όλοι όσοι μπορούν να λάβουν ({ready.length})</label>
          <ul className="m-0 list-none divide-y divide-eu-line border-y border-eu-line p-0">
            {shown.map((s) => {
              const no = blocked(s), on = chosen.includes(s.id), need = needOf(s), g = s.gaps;
              return (
                <li key={s.id} className={`grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 py-3 @3xl:grid-cols-[auto_minmax(0,1.1fr)_minmax(0,1fr)] ${on && sample === s.id ? "bg-eu-chip/60" : ""}`}>
                  <span className="grid min-h-11 w-8 place-items-center">{no ? (no === "Λείπει email" ? <MailX className="size-5 text-[#b3261e]" aria-hidden /> : <CircleAlert className="size-5 text-eu-muted" aria-hidden />) : <input type="checkbox" aria-label={s.name} className="size-5 accent-eu-blue" checked={on} onChange={(e) => { setPicked((p) => (e.target.checked ? [...p, s.id] : p.filter((x) => x !== s.id))); if (e.target.checked) setFocus(s.id); }} />}</span>
                  <div className="min-w-0">
                    <p className="m-0 font-bold text-eu-ink text-[length:var(--fs-15)]">{s.name}</p>
                    <p className={`m-0 break-words ${small}`}>{[s.brands.slice(0, 3).join(", "), g ? products(g.products) : "κανένα ενεργό προϊόν"].filter(Boolean).join(" · ")}</p>
                    {no ? <p className="m-0 text-[length:var(--fs-14)]">{s.open ? <Link href={`/admin/promithies/${s.open.id}`} className="font-bold text-eu-blue underline">{no} ({s.open.number})</Link> : no === "Λείπει email" ? <Link href={`/admin/promithies/promitheutes?q=${encodeURIComponent(s.name)}`} className="font-bold text-[#b3261e] underline">Λείπει email, συμπλήρωσέ το</Link> : <span className="text-eu-muted">{no}</span>}</p>
                      : on && <button type="button" onClick={() => setFocus(s.id)} className={`min-h-9 font-bold text-eu-blue text-[length:var(--fs-14)] underline ${focusRing}`}>{sample === s.id ? "Βλέπεις το email του δεξιά" : "Δες το email του"}</button>}
                  </div>
                  {!no && g && <dl className="m-0 col-start-2 grid content-center gap-1.5 @3xl:col-start-3">{need.map((n) => <div key={n.kind} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 text-[length:var(--fs-14)]"><dt className="text-eu-ink-3">{KIND_LABEL[n.kind]}</dt><dd className="m-0 font-bold text-eu-ink tabular-nums">{n.kind === "prices" ? g.products : `${n.count} από ${g.products}`}</dd>{n.kind !== "prices" && <div className="col-span-2"><Meter size="sm" value={n.count ?? 0} max={g.products} tone="blue" label={`${KIND_LABEL[n.kind]}: λείπουν σε ${n.count} από ${g.products}`} /></div>}</div>)}</dl>}
                </li>
              );
            })}
            {!shown.length && <li className="py-4 text-eu-muted text-[length:var(--fs-15)]">Κανένας προμηθευτής με αυτό το όνομα.</li>}
          </ul>
        </section>
      </div>

      <section data-help="suppliers.new.preview" className={box}>
        <h3 className={h3}>3. Το email που θα λάβει</h3>
        {mail ? <><p className={`m-0 ${small}`}>Θέμα: <b className="text-eu-ink">{mail.subject}</b></p>
          {/* ύψος όσο το email: μία μόνο κάθετη κύλιση στη σελίδα */}
          <iframe title="Το email όπως θα το δει ο προμηθευτής" srcDoc={stylesToClasses(mail.html, nonce)} sandbox="allow-same-origin" scrolling="no" onLoad={(e) => { const d = e.currentTarget.contentDocument; if (d) e.currentTarget.style.height = `${d.documentElement.scrollHeight}px`; }} className="h-[60rem] w-full rounded-xl border border-eu-line bg-white" /></>
          : <p className={`m-0 rounded-xl bg-eu-surface p-4 ${small}`}>{kinds.length ? "Διάλεξε έναν προμηθευτή για να δεις το email με τους δικούς του αριθμούς." : "Διάλεξε πρώτα τι ζητάμε."}</p>}
      </section>

      <div data-help="suppliers.new.send" className="sticky bottom-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-t-2xl border border-eu-line bg-white p-3 shadow-[0_-4px_16px_rgba(18,42,88,0.08)] @5xl:col-span-2">
        <button type="button" onClick={submit} disabled={busy || !chosen.length || !kinds.length || (!live && !testEmail)} className={btn("primary", "lg")}>{busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Send className="size-5" aria-hidden />}{busy ? "Στέλνονται…" : !chosen.length ? "Διάλεξε προμηθευτή" : chosen.length === 1 ? "Στείλε 1 αίτημα" : `Στείλε ${chosen.length} αιτήματα`}</button>
        <p className={`m-0 ${small}`}>{live ? "Φεύγουν αμέσως στους προμηθευτές." : testEmail ? <>Δοκιμή: έρχονται όλα στο <b>{testEmail}</b>.</> : "Γράψε πρώτα email για δοκιμές στις Ρυθμίσεις αποστολής."}</p>
        {error && <p role="alert" className="m-0 font-bold text-[#b3261e] text-[length:var(--fs-14)]">{error}</p>}
      </div>
    </div>
  );
}

function Sent({ done, live, testEmail, again }: { done: Done; live: boolean; testEmail: string | null; again: () => void }) {
  const ok = done.filter((d) => !d.error), bad = done.filter((d) => d.error);
  return (
    <section role="status" className={`${box} max-w-3xl`}>
      <h3 className="m-0 flex items-center gap-2 font-heading font-bold text-eu-ink text-[length:var(--fs-20)]">{ok.length ? <CircleCheck className="size-6 text-eu-green" aria-hidden /> : <CircleAlert className="size-6 text-[#b3261e]" aria-hidden />}{ok.length ? (ok.length === 1 ? "Στάλθηκε 1 αίτημα" : `Στάλθηκαν ${ok.length} αιτήματα`) : "Δεν στάλθηκε κανένα αίτημα"}</h3>
      <div className="grid grid-cols-[10rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-[length:var(--fs-14)]"><span>Στάλθηκαν</span><Meter value={ok.length} max={done.length} tone="good" label={`Στάλθηκαν ${ok.length} από ${done.length}`} /></div>
      {!live && ok.length > 0 && <p className={`m-0 ${small}`}>Δοκιμή: θα τα βρεις στο <b>{testEmail}</b>. Ο προμηθευτής δεν έλαβε τίποτα.</p>}
      {bad.length > 0 && <ul className="m-0 grid list-none gap-1 p-0">{bad.map((b) => <li key={b.supplier} className="text-[length:var(--fs-14)]"><b>{b.supplier}</b>: <span className="text-[#b3261e]">{b.error}</span></li>)}</ul>}
      <div className="flex flex-wrap gap-2"><Link href="/admin/promithies" className={btn("primary")}>Δες ποιος έστειλε</Link><button type="button" onClick={again} className={btn("ghost")}>Νέο αίτημα</button></div>
    </section>
  );
}
