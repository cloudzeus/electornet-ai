"use client";
import { useState, useTransition } from "react";
import { Loader2, Send, UserPlus } from "lucide-react";
import { colleague, message } from "@/app/promitheftes/actions";
import { btn } from "@/components/synergaton/ui";
import { inputCls } from "@/components/synergaton/wizard";
import { SENDS_LABEL } from "@/lib/suppliers/core";

const label = "grid gap-1.5 font-bold text-eu-ink text-[length:var(--fs-15)]";
const Status = ({ m }: { m: { ok: boolean; text: string } | null }) => <p role="status" className={`m-0 font-bold text-[length:var(--fs-15)] empty:hidden ${m?.ok ? "text-eu-green" : "text-[#b3261e]"}`}>{m?.text}</p>;

export function MessageForm({ id }: { id: string }) {
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  return (
    <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await message(id, text); setMsg(r.ok ? { ok: true, text: "Το λάβαμε." } : { ok: false, text: r.error }); if (r.ok) setText(""); }); }}>
      <label className={label}>Γράψτε μας<textarea rows={3} required maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} className={`${inputCls()} py-3`} /></label>
      <button type="submit" disabled={busy || !text.trim()} className={`${btn("secondary")} justify-self-start`}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}Αποστολή</button>
      <Status m={msg} />
    </form>
  );
}

export function ColleagueForm({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [c, setC] = useState({ name: "", email: "", sends: "all" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  if (!open) return <div className="grid gap-2"><button type="button" onClick={() => { setOpen(true); setMsg(null); }} className={`${btn("ghost")} -ml-4 justify-self-start`}><UserPlus className="size-5" aria-hidden />Προσθέστε συνάδελφο</button><Status m={msg} /></div>;
  return (
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await colleague(id, c); if (r.ok) { setMsg({ ok: true, text: "Ευχαριστούμε. Θα λάβει πρόσκληση μόλις τον εγκρίνουμε." }); setC({ name: "", email: "", sends: "all" }); setOpen(false); } else setMsg({ ok: false, text: r.error }); }); }}>
      <label className={label}>Όνομα<input required autoFocus autoComplete="off" maxLength={120} value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} className={inputCls()} /></label>
      <label className={label}>Email<input type="email" inputMode="email" required autoComplete="off" value={c.email} onChange={(e) => setC({ ...c, email: e.target.value })} className={inputCls()} /></label>
      <label className={label}>Τι στέλνει<select value={c.sends} onChange={(e) => setC({ ...c, sends: e.target.value })} className={inputCls()}>{Object.entries(SENDS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <Status m={msg} />
      <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy} className={btn("secondary")}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}Προσθήκη</button><button type="button" onClick={() => setOpen(false)} className={btn("ghost")}>Άκυρο</button></div>
    </form>
  );
}
