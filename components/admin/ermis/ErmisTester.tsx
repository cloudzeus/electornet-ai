"use client";

import { useRef, useState, useTransition } from "react";
import { Brain, ExternalLink, Loader2, RotateCcw, Send, Sparkles, ListChecks, Timer } from "lucide-react";
import { askErmis, type TestReply } from "@/app/admin/(shell)/ermis/actions";
import type { AdvisorReply, AdvisorState, Turn } from "@/lib/advisor/engine";
import { SetChecklist } from "@/components/advisor/SetChecklist";
import { ClarifyCard } from "@/components/advisor/ClarifyCard";

type Msg = { role: "user"; text: string } | { role: "advisor"; r: TestReply; ai: boolean };

const SAMPLES = [
  "Θέλω πλυντήριο ρούχων 9 κιλών έως 500 €",
  "Θέλω να εξοπλίσω ένα φοιτητικό σπίτι με το χαμηλότερο κόστος",
  "Θέλω πλυντήριο ρούχων",
  "Τι καιρό θα κάνει αύριο;",
  "Κλιματιστικό για σαλόνι 30 τ.μ., οικονομικό στο ρεύμα",
  "Τηλεόραση 55 ιντσών για PlayStation 5",
  "Πόσο κοστίζουν τα μεταφορικά για Τ.Κ. 26221;",
  "Έχετε κατάστημα στη Λάρισα;",
  "Σε πόσες μέρες μπορώ να επιστρέψω ένα προϊόν;",
  "Πληρώνω με αντικαταβολή; Πόσο χρεώνει;",
];

const eur = (v: number) => `${v.toLocaleString("el-GR", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;

/** Χρόνος απάντησης με νόημα: έως 8″ καλός, έως 15″ ανεκτός, πάνω αργός για πελάτη. */
function Speed({ ms }: { ms: number }) {
  const s = ms / 1000;
  const [cls, word] = s <= 8 ? ["text-eu-green", "γρήγορη"] : s <= 15 ? ["text-eu-amber", "ανεκτή"] : ["text-eu-red", "αργή για πελάτη"];
  return <span className={`inline-flex items-center gap-1 ${cls}`}><Timer className="size-4" aria-hidden />{s.toLocaleString("el-GR", { maximumFractionDigits: 1 })}″ · {word}</span>;
}

function Answer({ r, ai, onAsk, busy }: { r: AdvisorReply; ai: boolean; onAsk: (q: string, fresh?: boolean) => void; busy: boolean }) {
  const links = [...(r.href ? [r.href] : []), ...(r.links ?? [])];
  return (
    <div className="grid gap-3">
      <p className="m-0 whitespace-pre-line text-eu-ink text-[length:var(--fs-15)] leading-relaxed">{r.text}</p>
      {r.products.length > 0 && (
        <ul className="m-0 p-0 list-none grid grid-cols-1 @3xl:grid-cols-3 gap-2">
          {r.products.map((p) => (
            <li key={p.id} className="rounded-xl border border-eu-line bg-white p-3 grid grid-cols-[56px_1fr] gap-3 content-start">
              <div className="size-14 rounded-lg bg-eu-surface overflow-hidden">{p.image && <img src={p.image} alt="" className="size-full object-contain" loading="lazy" />}</div>
              <div className="grid gap-1 min-w-0">
                <div className="font-bold text-eu-ink text-[length:var(--fs-13)] leading-snug line-clamp-2">{p.brand} {p.title}</div>
                <div className="tabular-nums text-[length:var(--fs-14)]"><span className="font-bold text-eu-navy">{eur(p.price)}</span>{p.wasPrice && p.wasPrice > p.price ? <s className="ml-2 text-eu-muted">{eur(p.wasPrice)}</s> : null}</div>
                {p.why && <div className="text-eu-ink-3 text-[length:var(--fs-13)]">{p.why}</div>}
                <a href={`/proion/${p.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-eu-blue font-bold text-[length:var(--fs-13)] hover:underline">Σελίδα προϊόντος <ExternalLink className="size-3.5" aria-hidden /></a>
              </div>
            </li>
          ))}
        </ul>
      )}
      {r.checklist && <div data-help="ermis.checklist"><SetChecklist list={r.checklist} onAsk={(q) => onAsk(q, true)} disabled={busy} /></div>}
      {r.clarify && <div data-help="ermis.clarify"><ClarifyCard c={r.clarify} onAsk={(q) => onAsk(q, true)} disabled={busy} /></div>}
      {links.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {links.map((l) => <a key={l.href + l.label} href={l.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-eu-blue font-bold text-[length:var(--fs-13)] hover:underline">{l.label} <ExternalLink className="size-3.5" aria-hidden /></a>)}
        </div>
      )}
      {r.understood.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[length:var(--fs-13)]">
          <span className="text-eu-muted">Κατάλαβε:</span>
          {r.understood.map((u) => <span key={u} className="rounded-full bg-eu-chip text-eu-ink-2 px-2.5 py-0.5">{u}</span>)}
        </div>
      )}
      <div className="sr-only">{ai ? "Απάντηση με AI" : "Απάντηση με κανόνες"}</div>
    </div>
  );
}

export function ErmisTester({ aiAvailable }: { aiAvailable: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [ai, setAi] = useState(aiAvailable);
  const [pending, start] = useTransition();
  const ctx = useRef<{ thread: Turn[]; shown: string[]; state: AdvisorState | null }>({ thread: [], shown: [], state: null });
  const end = useRef<HTMLDivElement>(null);

  /** fresh: πλήρης ερώτηση από λίστα/διευκρινίσεις — χωρίς νήμα, όπως στο site */
  const send = (text: string, fresh = false) => {
    const question = text.trim();
    if (!question || pending) return;
    setQ("");
    setMsgs((m) => [...m, { role: "user", text: question }]);
    const c = fresh ? { thread: [], shown: [], state: null } : ctx.current;
    start(async () => {
      const r = await askErmis({ q: question, thread: c.thread, shown: c.shown, state: c.state, ai });
      if (r.ok) ctx.current = { thread: [...c.thread, { role: "user", text: question }, { role: "advisor", text: r.reply.text, products: r.reply.products.map((p) => p.id) }], shown: r.reply.shown, state: r.reply.state };
      setMsgs((m) => [...m, { role: "advisor", r, ai }]);
      requestAnimationFrame(() => end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
    });
  };
  const reset = () => { setMsgs([]); ctx.current = { thread: [], shown: [], state: null }; };

  const modeBtn = (on: boolean, label: string, sub: string, Icon: typeof Sparkles, disabled = false) => (
    <button type="button" aria-pressed={ai === on} disabled={disabled} onClick={() => setAi(on)} className={`text-left rounded-xl border px-3 py-2 min-h-11 grid grid-cols-[20px_1fr] gap-x-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${ai === on ? "border-eu-navy bg-eu-chip" : "border-eu-line bg-white hover:border-eu-navy"}`}>
      <Icon className="size-5 text-eu-navy mt-0.5" aria-hidden />
      <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">{label}</span>
      <span className="col-start-2 text-eu-ink-3 text-[length:var(--fs-13)]">{sub}</span>
    </button>
  );

  return (
    <div className="grid grid-cols-1 @4xl:grid-cols-[1fr_300px] gap-4 items-start">
      <section data-help="ermis.chat" aria-label="Συζήτηση με τον Ερμή" className="rounded-2xl bg-white border border-eu-line p-4 grid grid-cols-1 gap-4 min-w-0">
        {msgs.length === 0 && <p className="m-0 text-eu-ink-3 text-[length:var(--fs-15)]">Γράψτε μια ερώτηση όπως θα την έγραφε ένας πελάτης, ή διαλέξτε μία από τα παραδείγματα. Ο Ερμής θυμάται τη συζήτηση, οπότε μπορείτε να συνεχίσετε με «κάτι φθηνότερο;» ή «και τα μεταφορικά;».</p>}
        <ol className="m-0 p-0 list-none grid gap-4" aria-live="polite">
          {msgs.map((m, i) => m.role === "user"
            ? <li key={i} className="justify-self-end max-w-[85%] rounded-2xl rounded-br-md bg-eu-navy text-white px-4 py-2 text-[length:var(--fs-15)]">{m.text}</li>
            : (
              <li key={i} className="grid gap-2 border-l-2 border-eu-line pl-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[length:var(--fs-13)] text-eu-muted">
                  <span className="font-bold text-eu-ink-2">Ερμής</span>
                  <span>{m.ai ? "με AI" : "με έτοιμους κανόνες"}</span>
                  <Speed ms={m.r.ms} />
                  {m.r.ok && m.r.reply.fromMemory && <span className="inline-flex items-center gap-1 text-eu-blue"><Brain className="size-4" aria-hidden />{m.r.reply.fromMemory === "answer" ? "από τη μνήμη (ίδια ερώτηση, ίδιες τιμές)" : "κατανόηση από τη μνήμη"}</span>}
                </div>
                {m.r.ok ? <Answer r={m.r.reply} ai={m.ai} onAsk={send} busy={pending} /> : <p role="alert" className="m-0 text-eu-red text-[length:var(--fs-14)]">Δεν απάντησε: {m.r.error}</p>}
              </li>
            ))}
          {pending && <li className="flex items-center gap-2 text-eu-ink-3 text-[length:var(--fs-14)]"><Loader2 className="size-4 animate-spin" aria-hidden />Ο Ερμής ψάχνει στον κατάλογο…</li>}
        </ol>
        <div ref={end} />
        <form onSubmit={(e) => { e.preventDefault(); send(q); }} className="flex gap-2">
          <label htmlFor="ermis-q" className="sr-only">Ερώτηση προς τον Ερμή</label>
          <input id="ermis-q" value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} autoComplete="off" placeholder="π.χ. ψυγείο no frost έως 70 εκ. πλάτος" className="flex-1 min-w-0 min-h-11 rounded-xl border border-eu-line px-3 text-[length:var(--fs-15)] focus:outline-none focus:border-eu-navy focus-visible:ring-2 focus-visible:ring-eu-blue/40" />
          <button type="submit" disabled={pending || !q.trim()} className="min-h-11 rounded-xl bg-eu-navy text-white font-bold px-4 inline-flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-eu-navy-2 transition-colors"><Send className="size-4" aria-hidden />Αποστολή</button>
        </form>
      </section>
      <aside className="grid gap-4">
        <div data-help="ermis.mode" className="grid gap-2">
          <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Τρόπος απάντησης</h3>
          {modeBtn(true, "Με AI", aiAvailable ? "Όπως θα απαντά στο site όταν ανοίξουν οι απαντήσεις με AI" : "Δεν είναι διαθέσιμο τώρα (δείτε επάνω)", Sparkles, !aiAvailable)}
          {modeBtn(false, "Με έτοιμους κανόνες", "Όπως απαντά όταν το AI είναι κλειστό ή εκτός ορίου", ListChecks)}
        </div>
        <div data-help="ermis.samples" className="grid gap-2">
          <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Παραδείγματα</h3>
          {SAMPLES.map((s) => <button key={s} type="button" disabled={pending} onClick={() => send(s)} className="text-left rounded-xl border border-eu-line bg-white px-3 py-2 min-h-11 text-eu-ink text-[length:var(--fs-14)] hover:border-eu-navy disabled:opacity-50 transition-colors">{s}</button>)}
        </div>
        <button type="button" onClick={reset} disabled={pending || !msgs.length} className="justify-self-start inline-flex items-center gap-2 min-h-11 rounded-xl border border-eu-line bg-white px-3 font-bold text-eu-ink text-[length:var(--fs-14)] hover:border-eu-navy disabled:opacity-50 transition-colors"><RotateCcw className="size-4" aria-hidden />Νέα συζήτηση</button>
      </aside>
    </div>
  );
}
