"use client";
import { useEffect, useState } from "react";
import { Check, Eye, Loader2, Send, TriangleAlert } from "lucide-react";
import { close, finish, finishPreview, finishStart } from "@/app/admin/(shell)/promithies/actions";
import { btn, focusRing } from "@/components/synergaton/ui";
import { photosText, products } from "@/lib/suppliers/core";
import { label, Msg, useRun } from "./CardActions";
import { MailFrame } from "./MailFrame";
import { field, small } from "./ui";

/** Κλείσιμο του αιτήματος, με ή χωρίς το email «τα προϊόντα σας ενημερώθηκαν». */
export function Finish({ id, minDay, startDay, nonce }: { id: string; minDay: string; startDay: string; nonce?: string }) {
  const { msg, setMsg, busy, start, run } = useRun();
  const [f, setF] = useState<Awaited<ReturnType<typeof finishStart>> | null>(null), [count, setCount] = useState(""), [keep, setKeep] = useState(false), [day, setDay] = useState(startDay), [mail, setMail] = useState<{ subject: string; html: string } | null>(null);
  useEffect(() => { let on = true; finishStart(id).then((x) => { if (on) { setF(x); setCount(x.count ? String(x.count) : ""); } }).catch(() => on && setMsg({ ok: false, text: "Δεν φόρτωσαν τα στοιχεία. Ανανέωσε τη σελίδα." })); return () => { on = false; }; }, [id, setMsg]);
  if (!f) return <div className="grid gap-2 rounded-xl bg-white p-3"><p role="status" className={`m-0 flex items-center gap-2 ${small}`}>{!msg && <><Loader2 className="size-4 animate-spin" aria-hidden />Μετράμε τι έστειλε</>}</p><Msg m={msg} /></div>;
  const x = { count: Number(count), keepUntil: keep ? day : null }, edit = <T,>(set: (v: T) => void) => (v: T) => { set(v); setMail(null); };
  const radio = (on: boolean, text: string, sub: string) => <label className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3 ${keep === on ? "border-eu-blue bg-eu-chip" : "border-eu-line"}`}><input type="radio" name="keep" checked={keep === on} onChange={() => edit(setKeep)(on)} className="mt-0.5 size-5 accent-eu-blue" /><span><b className="block text-eu-ink text-[length:var(--fs-15)]">{text}</b><span className={small}>{sub}</span></span></label>;
  return (
    <form className="grid gap-4 rounded-xl bg-white p-4" onSubmit={(e) => { e.preventDefault(); run(() => finish(id, x), keep ? "Στάλθηκε. Περιμένουμε τα υπόλοιπα." : "Στάλθηκε και έκλεισε."); }}>
      {f.waiting > 0 && <p className="m-0 flex items-start gap-2 rounded-xl bg-[#fdf3e1] p-3 text-[#7a4f0d] text-[length:var(--fs-15)]"><TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />{photosText(f.waiting)} {f.waiting === 1 ? "περιμένει" : "περιμένουν"} ακόμη να {f.waiting === 1 ? "τη" : "τις"} δεις. Βάλ’ τες πρώτα στα προϊόντα, από κάτω.</p>}
      <label className={`${label} max-w-xs`}>Πόσα προϊόντα ενημερώθηκαν;<input type="number" inputMode="numeric" required min={1} max={10000} value={count} onChange={(e) => edit(setCount)(e.target.value)} className={`${field} tabular-nums`} /></label>
      <p className={`m-0 max-w-[75ch] ${small}`}>{f.count ? `Μετρήσαμε ${products(f.count)} που μας έστειλε και πουλάμε στο eshop. Αν δεν πέρασες όλες τις αλλαγές, γράψε όσα πέρασες.` : "Δεν μπορούμε να το μετρήσουμε από τα αρχεία του. Γράψε όσα πέρασες."} Αυτόν τον αριθμό θα διαβάσει ο προμηθευτής.</p>
      {f.left > 0 && <fieldset className="m-0 grid gap-2 border-0 p-0"><legend className="mb-1 p-0 font-bold text-eu-ink-2 text-[length:var(--fs-14)]">Στο τελευταίο αρχείο του {f.left === 1 ? "έμεινε 1 προϊόν" : `έμειναν ${products(f.left)}`} χωρίς υποβολή</legend><div className="grid gap-2 @3xl:grid-cols-2">{radio(false, "Κλείσε το αίτημα", "Δεν τα χρειαζόμαστε τώρα.")}{radio(true, "Ζήτησέ του και τα υπόλοιπα", "Το αίτημα μένει ανοιχτό και του λέμε πόσα μένουν.")}</div>{keep && <label className={`${label} max-w-56`}>Μέχρι πότε<input type="date" required min={minDay} value={day} onChange={(e) => edit(setDay)(e.target.value)} className={field} /></label>}</fieldset>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={busy || !count} className={btn("primary")}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}{keep ? "Στείλε email" : "Στείλε email και κλείσε"}</button>
        <button type="button" disabled={busy || !count} onClick={() => start(async () => { setMsg(null); const r = await finishPreview(id, x); if ("error" in r) setMsg({ ok: false, text: r.error }); else setMail(r); })} className={btn("secondary")}><Eye className="size-4" aria-hidden />Δες το email</button>
        {!keep && <button type="button" disabled={busy} onClick={() => run(() => close(id, "done"), "Έκλεισε χωρίς email.")} className={btn("ghost")}><Check className="size-4" aria-hidden />Κλείσε χωρίς email</button>}
      </div>
      <Msg m={msg} />
      {mail && <div className={`grid gap-2 ${focusRing}`}><MailFrame mail={mail} nonce={nonce} /></div>}
    </form>
  );
}
