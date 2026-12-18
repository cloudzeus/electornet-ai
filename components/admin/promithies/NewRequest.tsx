"use client";
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { Check, CircleAlert, CircleCheck, Clock, Info, Loader2, MailX, Search, Send } from "lucide-react";
import { create, previewInvite } from "@/app/admin/(shell)/promithies/actions";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { btn, focusRing, Meter } from "@/components/synergaton/ui";
import { KIND_LABEL, KINDS, needsFor, products, recipientsFor, type Gaps, type NeedKind } from "@/lib/suppliers/core";
import type { Via } from "@/lib/suppliers/board";
import { MailFrame } from "./MailFrame";
import { box } from "./ui";

export interface Pick { id: string; name: string; brands: string[]; gaps: Gaps | null; gapCount: number; contacts: { name: string | null; email: string; sends: string; active: boolean }[]; open: { id: string; number: string } | null; via: Via; feedItems: number }
/** Μία επιλογή προθεσμίας: η ημέρα, πώς τη λέμε («Σε δύο εβδομάδες») και πώς γράφεται («Δευτέρα 4 Ιανουαρίου»). */
export interface Due { day: string; label: string; text: string }
type Done = { supplier: string; id?: string; error?: string }[];
type Mode = { live: boolean; testEmail: string | null; reminders: boolean; canSettings: boolean };

const TOP = 12, USUAL = 1;
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const num = (n: number) => n.toLocaleString("el-GR");
const quiet = "text-eu-ink-3 text-[length:var(--fs-11)]";
const tiny = "text-eu-ink-3 text-[length:var(--fs-10)]";
const note = `font-medium text-eu-blue text-[length:var(--fs-10)] underline underline-offset-2 ${focusRing}`;
const head = "m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-15)]";
const strong = "font-semibold text-eu-ink";
const link = `font-semibold text-eu-blue text-[length:var(--fs-11)] underline underline-offset-2 ${focusRing}`;
// όχι το κοινό field: τα δικά του ύψος και μέγεθος θα νικούσαν τα εδώ
const input = `w-full rounded-lg border border-eu-line bg-white px-3 text-eu-ink text-[length:var(--fs-12)] ${focusRing}`;
const cols = "grid grid-cols-[1rem_1.75rem_minmax(0,1fr)_7.5rem] items-center gap-x-2.5 px-3";
/** Πώς μας στέλνει ο καθένας: το χρώμα είναι ίδιο παντού για τον ίδιο τρόπο. */
const VIA: Record<Via, { tag: string; text: string; color: string }> = {
  xlsx: { tag: "XLSX", text: "αρχεία όταν του τα ζητάμε", color: "bg-[#e8f4ec] text-eu-green" },
  xml: { tag: "XML", text: "στέλνει μόνος του", color: "bg-[#fdf1dc] text-[#8a5a0f]" },
  pim: { tag: "PIM", text: "περιεχόμενο από το Keyvoto", color: "bg-eu-chip text-eu-blue" },
};
const Tag = ({ via }: { via: Via }) => <span title={`${VIA[via].tag}: ${VIA[via].text}`} className={`inline-grid h-3.5 min-w-7 place-items-center rounded-[3px] px-1 font-bold leading-none tracking-wide text-[length:var(--fs-8)] ${VIA[via].color}`}>{VIA[via].tag}</span>;
/** Στη γραμμή «Ελλείψεις» χωρά μόνο η σύντομη λέξη· αλλού ισχύει το KIND_LABEL. */
const SHORT: Partial<Record<NeedKind, string>> = { photos: "Φωτογραφίες", content: "Περιγραφές" };

/** Μία ερώτηση αριστερά («σε ποιον;»), το αποτέλεσμα δεξιά («τι θα φύγει»). Όλα τα άλλα έχουν ήδη απάντηση. */
export function NewRequest({ suppliers, days, startPick, nonce, live, testEmail, reminders, canSettings }: { suppliers: Pick[]; days: Due[]; startPick: string | null; nonce?: string } & Mode) {
  const [kinds, setKinds] = useState<NeedKind[]>([...KINDS]);
  const [due, setDue] = useState(USUAL);
  const [message, setMessage] = useState("");
  const [msgOn, setMsgOn] = useState(false);
  const [picked, setPicked] = useState<string[]>(startPick ? [startPick] : []);
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const [edit, setEdit] = useState<"what" | "when" | null>(null);
  const [focus, setFocus] = useState<string | null>(startPick);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [busy, start] = useTransition();
  const batch = useRef<string | null>(null);

  const needOf = (s: Pick) => needsFor(kinds, s.gaps);
  const fixed = (s: Pick) => (!s.contacts.some((c) => c.active) ? "mail" : s.open ? "open" : null);
  const reachable = useMemo(() => suppliers.filter((s) => s.contacts.some((c) => c.active)), [suppliers]);
  const noMail = suppliers.length - reachable.length;
  const shown = q ? suppliers.filter((s) => plain(`${s.name} ${s.brands.join(" ")}`).includes(plain(q))) : all ? reachable : reachable.filter((s) => !s.open).filter((s, i) => i < TOP || picked.includes(s.id));
  const sel = picked.flatMap((id) => suppliers.find((s) => s.id === id && !fixed(s)) ?? []);
  const chosen = sel.filter((s) => needOf(s).length);
  const first = chosen.find((s) => s.id === focus) ?? chosen[0] ?? sel[0] ?? null;
  const many = chosen.length > 1;
  const canSend = live || !!testEmail;

  const ask = useDeferredValue(JSON.stringify({ supplierId: first?.id ?? null, kinds, dueDay: days[due].day, message }));
  const [draft, setDraft] = useState<{ of: string; subject: string; html: string } | null>(null);
  useEffect(() => {
    const input = JSON.parse(ask) as { supplierId: string | null; kinds: string[]; dueDay: string; message: string };
    let off = false;
    const t = setTimeout(async () => { const id = input.supplierId, m = id && input.kinds.length ? await previewInvite({ ...input, supplierId: id }) : null; if (!off) setDraft(id && m?.needs ? { of: id, subject: m.subject, html: m.html } : null); }, 350);
    return () => { off = true; clearTimeout(t); };
  }, [ask]);
  // το email άλλου προμηθευτή δεν φαίνεται ποτέ κάτω από το όνομα αυτού που μόλις διάλεξες
  const mail = draft && draft.of === first?.id ? draft : null;

  const submit = () => start(async () => {
    setError(null);
    // ίδιος αριθμός αποστολής σε κάθε επανάληψη: δεύτερο πάτημα ή κομμένη σύνδεση δεν στέλνει ξανά σε όσους πήραν
    batch.current ??= crypto.randomUUID();
    const r = await create({ batchId: batch.current, supplierIds: chosen.map((s) => s.id), kinds, dueDay: days[due].day, message, remindersOn: true });
    if (r.ok) setDone(r.results); else setError(r.error);
  });
  const again = () => { batch.current = null; setPicked([]); setFocus(null); setKinds([...KINDS]); setDue(USUAL); setMessage(""); setMsgOn(false); setEdit(null); setDone(null); };

  if (done) return <Sent done={done} due={days[due].text} live={live} testEmail={testEmail} reminders={reminders} again={again} />;
  const need = first ? needOf(first) : [];
  const to = first ? recipientsFor(first.contacts, need.map((n) => n.kind)) : [];
  const toggle = (k: "what" | "when") => <button type="button" onClick={() => setEdit(edit === k ? null : k)} aria-expanded={edit === k} className={`justify-self-start ${link}`}>{edit === k ? "Έτοιμο" : "Άλλαξε"}</button>;
  return (
    <div className="grid items-start gap-4 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] @4xl:grid-cols-[minmax(0,1fr)_minmax(0,27rem)]">
      <section data-help="suppliers.new.who" className={box}>
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h3 className={head}>Σε ποιον προμηθευτή;</h3>
            <p className={`m-0 ${quiet}`}>{q ? "Όσοι ταιριάζουν με αυτό που έγραψες" : all ? "Όλοι όσοι μπορούν να λάβουν email" : "Πρώτοι όσοι έχουν τα περισσότερα κενά"}</p>
          </div>
          <label className="relative block w-full @3xl:w-64">
            <span className="sr-only">Αναζήτηση προμηθευτή</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-eu-muted" aria-hidden />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Όνομα ή μάρκα" autoComplete="off" className={`${input} min-h-9 pl-9`} />
          </label>
        </div>
        <div className="overflow-hidden rounded-xl border border-eu-line">
          <div className={`${cols} border-b border-eu-line bg-eu-surface py-1.5 font-semibold text-eu-ink-3 text-[length:var(--fs-10)]`} aria-hidden>
            <span /><span /><span>Προμηθευτής</span><span>Προϊόντα με κενά</span>
          </div>
          <ul className="m-0 list-none p-0">
            {shown.map((s) => {
              const no = fixed(s), g = s.gaps, on = chosen.includes(s);
              const lacks = needsFor(["photos", "content"], g).filter((n) => n.count);
              const who = (
                <span className="grid min-w-0">
                  <span className="flex min-w-0 flex-wrap items-baseline gap-x-2"><span className={`${strong} text-[length:var(--fs-12)]`}>{s.name}</span>{s.brands.length > 0 && <span className={`break-words ${tiny}`}>{s.brands.slice(0, 4).join(", ")}</span>}</span>
                  {(lacks.length > 0 || s.feedItems > 0) && <span className={`tabular-nums ${tiny}`}>{lacks.length > 0 && <>Ελλείψεις: {lacks.map((n, i) => <span key={n.kind}>{i ? " · " : ""}{SHORT[n.kind]} {num(n.count!)}</span>)}</>}{lacks.length > 0 && s.feedItems > 0 && " · "}{s.feedItems > 0 && <>Στο {VIA[s.via].tag}: {num(s.feedItems)} είδη</>}</span>}
                </span>
              );
              if (no) return (
                <li key={s.id} className="grid min-h-8 grid-cols-[1rem_1.75rem_minmax(0,1fr)_auto] items-center gap-x-2.5 border-t border-eu-line bg-eu-surface px-3 py-1 first:border-t-0">
                  <span aria-hidden /><Tag via={s.via} />{who}
                  <span className="flex items-center gap-1.5">
                    {no === "open" ? <><Clock className="size-3 shrink-0 text-eu-muted" aria-hidden /><Link href={`/admin/promithies/${s.open!.id}`} className={note}>Έχει ήδη αίτημα ({s.open!.number})</Link></>
                      : <><MailX className="size-3 shrink-0 text-[#b3261e]" aria-hidden /><Link href={`/admin/promithies/promitheutes?q=${encodeURIComponent(s.name)}`} className={`${note} text-[#b3261e]`}>Λείπει email, συμπλήρωσέ το</Link></>}
                  </span>
                </li>
              );
              return (
                <li key={s.id} className="border-t border-eu-line first:border-t-0">
                  <label className={`${cols} min-h-8 cursor-pointer py-1 transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-eu-blue ${on ? "bg-eu-chip" : "hover:bg-eu-surface"}`}>
                    <input type="checkbox" className="size-4 accent-eu-blue outline-none" checked={picked.includes(s.id)} onChange={(e) => { setPicked((p) => (e.target.checked ? [...p, s.id] : p.filter((x) => x !== s.id))); setFocus(e.target.checked ? s.id : null); }} />
                    <Tag via={s.via} />{who}
                    <span className="grid gap-1">
                      {!needOf(s).length ? <span className={tiny}>Δεν του λείπει κάτι από αυτά</span>
                        : !g ? <span className={tiny}>{s.feedItems ? "Κανένα στο site" : "Χωρίς προϊόντα"}</span>
                        : <><span className={`tabular-nums ${tiny}`}><b className={strong}>{num(s.gapCount)}</b> από {num(g.products)}</span><Meter size="sm" tone="warn" value={s.gapCount} max={g.products} label={`Κενά σε ${s.gapCount} από ${g.products} προϊόντα`} /></>}
                    </span>
                  </label>
                </li>
              );
            })}
            {!shown.length && <li className={`px-3 py-2.5 ${quiet}`}>{q ? "Δεν βρέθηκε προμηθευτής με αυτό το όνομα" : "Κανένας προμηθευτής δεν περιμένει αίτημα"}</li>}
          </ul>
        </div>
        <p className={`m-0 flex flex-wrap items-center gap-x-4 gap-y-1 ${tiny}`}>{(Object.keys(VIA) as Via[]).filter((v) => shown.some((s) => s.via === v)).map((v) => <span key={v} className="inline-flex items-center gap-1.5"><Tag via={v} />{VIA[v].text}</span>)}</p>
        {!q && (
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            {all ? <button type="button" onClick={() => setAll(false)} className={link}>Δείξε λιγότερους</button> : reachable.length > shown.length ? <button type="button" onClick={() => setAll(true)} className={link}>Δείξε και τους άλλους {reachable.length - shown.length}</button> : <span />}
            {noMail > 0 && <p className={`m-0 ${quiet}`}>{noMail === 1 ? "1 προμηθευτής δεν έχει email." : `${noMail} προμηθευτές δεν έχουν email.`} <Link href="/admin/promithies/promitheutes?view=xoris-email" className={link}>{noMail === 1 ? "Συμπλήρωσέ το" : "Συμπλήρωσέ τα"}</Link></p>}
          </div>
        )}
      </section>

      <section data-help="suppliers.new.what" className="grid min-w-0 content-start rounded-2xl border border-eu-line bg-white @3xl:sticky @3xl:top-4">
        <h3 className={`${head} px-4 py-2.5`}>Τι θα φύγει</h3>
        <Row k="Πάει σε">
          {!first ? <span className="text-eu-ink-3">Διάλεξε προμηθευτή από τη λίστα</span>
            : many ? <><b className={strong}>{chosen.length} προμηθευτές, ένα email στον καθένα</b><span className={`block ${quiet}`}>{chosen.slice(0, 3).map((s) => s.name).join(", ")}{chosen.length > 3 ? ` και άλλοι ${chosen.length - 3}` : ""}</span></>
            : <><b className={`break-words ${strong}`}>{to.map((c) => c.name || c.email).join(", ")}</b><span className={`block break-words ${quiet}`}>{[...to.filter((c) => c.name).map((c) => c.email), first.name].join(" · ")}</span></>}
        </Row>
        <Row k="Ζητάμε" action={toggle("what")}>
          {edit === "what" ? (
            <div className="grid">{KINDS.map((k) => <label key={k} className="flex min-h-8 cursor-pointer items-center gap-2.5"><input type="checkbox" className="size-4 shrink-0 accent-eu-blue" checked={kinds.includes(k)} onChange={(e) => setKinds((p) => (e.target.checked ? KINDS.filter((x) => x === k || p.includes(x)) : p.filter((x) => x !== k)))} />{KIND_LABEL[k]}</label>)}</div>
          ) : !kinds.length ? <b className="font-semibold text-[#8a5a0f]">Διάλεξε τι ζητάμε</b>
            : first && !need.length ? <b className="font-semibold text-[#8a5a0f]">Δεν του λείπει κάτι από αυτά</b>
            : <ul className="m-0 grid list-none gap-0.5 p-0">{(first && !many ? need : kinds.map((kind) => ({ kind, count: 0 }))).map((n) => <li key={n.kind} className="flex flex-wrap items-baseline justify-between gap-x-3"><span>{KIND_LABEL[n.kind]}</span>{n.count ? <span className={`tabular-nums ${quiet}`}>{n.kind === "prices" ? products(n.count) : `λείπουν σε ${num(n.count)}`}</span> : null}</li>)}</ul>}
        </Row>
        <Row k="Μέχρι" action={toggle("when")}>
          {edit === "when" ? (
            <div className="grid gap-1">{days.map((d, i) => <button key={d.day} type="button" aria-pressed={i === due} onClick={() => { setDue(i); setEdit(null); }} className={`flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg border px-2.5 py-1.5 text-left transition-colors duration-150 ${focusRing} ${i === due ? "border-eu-blue bg-eu-chip" : "border-eu-line bg-white hover:border-eu-blue/50"}`}><span className={strong}>{d.label}{i === USUAL ? " · το συνηθισμένο" : ""}</span><span className={quiet}>{d.text}</span></button>)}</div>
          ) : <><b className={strong}>{days[due].text}</b><span className={`block ${quiet}`}>{reminders ? "Αν αργήσει, του το θυμίζουμε εμείς" : days[due].label}</span></>}
        </Row>
        <Row k="Μήνυμα">
          {msgOn ? <textarea aria-label="Δικό σου μήνυμα" value={message} maxLength={2000} rows={3} autoFocus onChange={(e) => setMessage(e.target.value)} placeholder="π.χ. Μας ενδιαφέρουν τα στενά πλυντήρια, έως 45 εκ." className={`${input} py-2`} />
            : <button type="button" onClick={() => setMsgOn(true)} className={link}>Γράψε του και κάτι δικό σου</button>}
        </Row>
        <div data-help="suppliers.new.preview">
          <Row k="Email" action={mail ? <button type="button" onClick={() => setOpen(true)} className={`justify-self-start ${link}`}>Άνοιξέ το</button> : undefined}>
            {mail ? <><b className={strong}>{mail.subject}</b>{many && <span className={`block ${quiet}`}>Όπως θα το λάβει: {first!.name}</span>}</> : <span className="text-eu-ink-3">{!first ? "Θα το δεις εδώ πριν φύγει" : need.length ? "Ετοιμάζεται…" : "Δεν υπάρχει κάτι να ζητήσουμε"}</span>}
          </Row>
          {mail && (
            <div className="relative mx-4 mb-3 hidden max-h-[clamp(10rem,calc(100dvh-48rem),20rem)] overflow-hidden rounded-xl border border-eu-line [@media(min-height:58rem)]:block">
              <div inert className="w-[133.34%] origin-top-left scale-75"><MailFrame mail={mail} nonce={nonce} bare /></div>
              <span className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white to-transparent" aria-hidden />
              <button type="button" onClick={() => setOpen(true)} aria-label={`Άνοιξε ολόκληρο το email προς ${first!.name}`} className={`absolute inset-0 cursor-pointer rounded-xl ${focusRing}`} />
            </div>
          )}
        </div>
        <div data-help="suppliers.new.send" className="sticky bottom-0 z-[1] grid gap-2 rounded-b-2xl border-t border-eu-line bg-white px-4 py-3">
          <button type="button" onClick={submit} disabled={busy || !chosen.length || !canSend} className={`${btn("primary")} w-full`}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}{busy ? "Στέλνεται…" : !sel.length ? "Διάλεξε προμηθευτή" : many ? `Στείλε ${chosen.length} αιτήματα` : "Στείλε το αίτημα"}</button>
          <p className={`m-0 grid grid-cols-[1rem_minmax(0,1fr)] gap-x-1.5 ${quiet}`}><Info className={`mt-0.5 size-4 ${live ? "text-eu-muted" : "text-eu-amber"}`} aria-hidden /><span>{live ? (many ? "Φεύγουν αμέσως στους προμηθευτές" : "Φεύγει αμέσως στον προμηθευτή") : testEmail ? <>Δοκιμή: θα έρθει στο <b className={`break-all ${strong}`}>{testEmail}</b>, όχι στον προμηθευτή</> : <>Η αποστολή δεν έχει ρυθμιστεί ακόμη. {canSettings ? <Link href="/admin/settings/suppliers" className={link}>Ρυθμίσεις αποστολής</Link> : "Ζήτα το από τον διαχειριστή"}</>}</span></p>
          {error && <p role="alert" className="m-0 font-semibold text-[#b3261e] text-[length:var(--fs-11)]">{error}</p>}
        </div>
        {first && (
          <Dialog open={open && !!mail} onOpenChange={setOpen}>
            {/* ο τίτλος και το «Κλείσιμο» μένουν στη θέση τους· κυλά μόνο το email, μέσα στις στρογγυλές γωνίες */}
            <DialogContent showCloseButton={false} className="flex max-h-[92dvh] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden rounded-2xl bg-white p-0 text-eu-ink sm:max-w-[44rem]">
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-eu-line px-4 py-3">
                <div className="min-w-0"><DialogTitle className={head}>Το email προς {first.name}</DialogTitle><DialogDescription className={`m-0 ${quiet}`}>Έτσι ακριβώς θα το δει</DialogDescription></div>
                <DialogClose className={btn("secondary", "sm")}>Κλείσιμο</DialogClose>
              </div>
              <div className="mb-3 mr-1 mt-3 grid min-h-0 gap-2 overflow-y-auto pl-4 pr-2 [scrollbar-gutter:stable] [scrollbar-width:thin]">
                {mail && <MailFrame mail={mail} nonce={nonce} />}
              </div>
            </DialogContent>
          </Dialog>
        )}
      </section>
    </div>
  );
}

/** Μία γραμμή της σύνοψης: ετικέτα (και το «Άλλαξε» της) σε μία στήλη, η τιμή δίπλα. */
function Row({ k, action, children }: { k: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-start gap-x-3 border-t border-eu-line px-4 py-2 text-eu-ink text-[length:var(--fs-12)]">
      <div className="grid gap-0.5"><span className={quiet}>{k}</span>{action}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function Sent({ done, due, live, testEmail, reminders, again }: { done: Done; due: string; live: boolean; testEmail: string | null; reminders: boolean; again: () => void }) {
  const ok = done.filter((d) => !d.error), bad = done.filter((d) => d.error), one = ok.length === 1 ? ok[0] : null;
  const steps: [string, string][] = [
    ["Σήμερα", live ? (one ? "Πήρε το email με τον σύνδεσμο για τη σελίδα του" : "Πήραν το email με τον σύνδεσμο για τη σελίδα τους") : `Δοκιμή: ${one ? "το email ήρθε" : "τα email ήρθαν"} στο ${testEmail}. ${one ? "Ο προμηθευτής δεν έλαβε" : "Οι προμηθευτές δεν έλαβαν"} τίποτα`],
    [`Μέχρι ${due}`, `${one ? "Ανεβάζει τα αρχεία του" : "Ανεβάζουν τα αρχεία τους"}${reminders ? `. Αν ${one ? "αργήσει, του" : "αργήσουν, τους"} το θυμίζουμε εμείς` : ""}`],
    [one ? "Μόλις απαντήσει" : "Μόλις απαντήσουν", "Θα το δεις στο «Ποιος έστειλε», με τα αρχεία έτοιμα για έλεγχο"],
  ];
  return (
    <section role="status" className={`${box} max-w-2xl text-[length:var(--fs-12)]`}>
      <h3 className={`${head} flex items-center gap-2`}>{ok.length ? <CircleCheck className="size-5 shrink-0 text-eu-green" aria-hidden /> : <CircleAlert className="size-5 shrink-0 text-[#b3261e]" aria-hidden />}{one ? `Το αίτημα έφυγε προς ${one.supplier}` : ok.length ? `Έφυγαν ${ok.length} αιτήματα` : "Δεν έφυγε κανένα αίτημα"}</h3>
      {ok.length > 0 && (
        <>
          <p className="m-0 text-eu-ink-3">Δεν χρειάζεται να κάνεις κάτι άλλο τώρα.</p>
          <ol className="m-0 grid list-none gap-2 p-0">{steps.map(([t, text], i) => <li key={t} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2.5"><span className={`mt-0.5 grid size-5 place-items-center rounded-full font-semibold tabular-nums text-[length:var(--fs-10)] ${i ? "bg-eu-chip text-eu-blue" : "bg-[#e8f4ec] text-eu-green"}`} aria-hidden>{i ? i + 1 : <Check className="size-3" />}</span><span><b className={strong}>{t}</b><span className={`block ${quiet}`}>{text}</span></span></li>)}</ol>
        </>
      )}
      {bad.length > 0 && <ul className="m-0 grid list-none gap-1 p-0">{bad.map((b) => <li key={b.supplier}><b className="font-semibold">{b.supplier}</b>: <span className="text-[#b3261e]">{b.error}</span></li>)}</ul>}
      <div className="flex flex-wrap gap-2">{one?.id ? <Link href={`/admin/promithies/${one.id}`} className={btn("primary")}>Δες το αίτημα</Link> : <Link href="/admin/promithies" className={btn("primary")}>Δες ποιος έστειλε</Link>}<button type="button" onClick={again} className={btn("ghost")}>Νέο αίτημα</button></div>
    </section>
  );
}
