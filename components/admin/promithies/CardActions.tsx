"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { BellRing, Check, FileUp, Loader2, NotebookPen, Pencil, Send } from "lucide-react";
import { close, note, plan, remindOne, resend, write } from "@/app/admin/(shell)/promithies/actions";
import { btn } from "@/components/synergaton/ui";
import { ACCEPT, FILE_MB, KIND_LABEL, KINDS, TYPES_TEXT } from "@/lib/suppliers/core";
import { Finish } from "./Finish";
import { field, small } from "./ui";

type Out = { ok: boolean; error?: string; warning?: string };
/** Μία κίνηση τη φορά, με το αποτέλεσμά της γραμμένο δίπλα της. */
export function useRun() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const run = (fn: () => Promise<Out>, done: string, after?: () => void) => start(async () => {
    setMsg(null);
    const r = await fn().catch(() => ({ ok: false, error: "Κάτι πήγε στραβά. Δοκίμασε ξανά." }) as Out);
    setMsg({ ok: r.ok && !r.warning, text: r.ok ? r.warning ?? done : r.error ?? "Κάτι πήγε στραβά." });
    if (r.ok) after?.();
  });
  return { msg, setMsg, busy, start, run };
}
export const Msg = ({ m }: { m: { ok: boolean; text: string } | null }) => <p role="status" className={`m-0 font-bold text-[length:var(--fs-14)] empty:hidden ${m?.ok ? "text-eu-green" : "text-[#b3261e]"}`}>{m?.text}</p>;
export const label = "grid gap-1 font-bold text-eu-ink-2 text-[length:var(--fs-14)]";

/** Το κύριο βήμα της καρτέλας: ό,τι πρέπει να γίνει τώρα, με το κουμπί του. */
export function TurnActions({ id, status, turn, canRemind, minDay, startDay, nonce }: { id: string; status: string; turn: "us" | "supplier" | "none"; canRemind: boolean; minDay: string; startDay: string; nonce?: string }) {
  const { msg, busy, run } = useRun();
  const [open, setOpen] = useState<"fix" | "remind" | "done" | null>(null);
  const [text, setText] = useState("");
  const [day, setDay] = useState(startDay);
  const done = () => { setOpen(null); setText(""); };
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        {status === "draft" && <button type="button" disabled={busy} onClick={() => run(() => resend(id), "Στάλθηκε.")} className={btn("primary")}><Send className="size-4" aria-hidden />Στείλε το αίτημα</button>}
        {status === "submitted" && <button type="button" aria-expanded={open === "done"} onClick={() => setOpen(open === "done" ? null : "done")} className={btn("primary")}><Check className="size-4" aria-hidden />Όλα καλά, ολοκλήρωσέ το</button>}
        {["submitted", "done"].includes(status) && <button type="button" aria-expanded={open === "fix"} onClick={() => setOpen(open === "fix" ? null : "fix")} className={btn("secondary")}><Pencil className="size-4" aria-hidden />Ζήτα διόρθωση</button>}
        {turn === "supplier" && canRemind && <button type="button" aria-expanded={open === "remind"} onClick={() => setOpen(open === "remind" ? null : "remind")} className={btn("primary")}><BellRing className="size-4" aria-hidden />Στείλε υπενθύμιση</button>}
        {["sent", "opened", "needs-fix"].includes(status) && <button type="button" disabled={busy} onClick={() => run(() => close(id, "done"), "Ολοκληρώθηκε.")} className={btn("ghost")}>Κλείσε το ως ολοκληρωμένο</button>}
        {turn !== "none" && <button type="button" disabled={busy} onClick={() => { if (window.confirm("Να ακυρωθεί το αίτημα; Ο προμηθευτής δεν θα το βλέπει πια στη σελίδα του.")) run(() => close(id, "cancelled"), "Ακυρώθηκε."); }} className={btn("ghost")}>Ακύρωση αιτήματος</button>}
      </div>
      {open === "done" && <Finish id={id} minDay={minDay} startDay={startDay} nonce={nonce} />}
      {open === "fix" && (
        <form className="grid gap-3 rounded-xl bg-white p-3" onSubmit={(e) => { e.preventDefault(); run(() => write(id, text, day), "Στάλθηκε. Περιμένουμε τη διόρθωση.", done); }}>
          <label className={label}>Τι θέλει διόρθωση<textarea required autoFocus rows={3} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} placeholder="π.χ. Λείπει η λιανική σε 4 μοντέλα, γραμμές 12 έως 15." className={`${field} py-2`} /></label>
          <label className={`${label} max-w-56`}>Νέα προθεσμία<input type="date" required min={minDay} value={day} onChange={(e) => setDay(e.target.value)} className={field} /></label>
          <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy} className={btn("primary")}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}Στείλε στον προμηθευτή</button><button type="button" onClick={done} className={btn("ghost")}>Άκυρο</button></div>
        </form>
      )}
      {open === "remind" && (
        <form className="grid gap-3 rounded-xl bg-white p-3" onSubmit={(e) => { e.preventDefault(); run(() => remindOne(id, text), "Έφυγε η υπενθύμιση.", done); }}>
          <label className={label}>Δικό σου κείμενο (προαιρετικό)<textarea rows={3} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder="Αν το αφήσεις κενό, φεύγει το έτοιμο ευγενικό κείμενο με όσα λείπουν." className={`${field} py-2`} /></label>
          <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy} className={btn("primary")}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}Στείλε υπενθύμιση</button><button type="button" onClick={done} className={btn("ghost")}>Άκυρο</button></div>
        </form>
      )}
      <Msg m={msg} />
    </div>
  );
}

export function Reply({ id }: { id: string }) {
  const { msg, busy, run } = useRun();
  const [text, setText] = useState("");
  return (
    <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); run(() => write(id, text, null), "Στάλθηκε.", () => setText("")); }}>
      <label className={label}>Γράψε στον προμηθευτή<textarea required rows={3} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} className={`${field} py-2`} /></label>
      <div className="flex flex-wrap items-center gap-3"><button type="submit" disabled={busy || !text.trim()} className={btn("primary", "sm")}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}Αποστολή</button><span className={small}>Το λαμβάνει με email και το βλέπει στη σελίδα του.</span></div>
      <Msg m={msg} />
    </form>
  );
}

export function Note({ id }: { id: string }) {
  const { msg, busy, run } = useRun();
  const [text, setText] = useState("");
  return (
    <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); run(() => note(id, text), "Γράφτηκε.", () => setText("")); }}>
      <label className={label}>Σημείωση για εμάς<input value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder="π.χ. Μίλησα μαζί τους, στέλνουν την Τρίτη." className={field} /></label>
      <div className="flex flex-wrap items-center gap-3"><button type="submit" disabled={busy || !text.trim()} className={btn("secondary", "sm")}><NotebookPen className="size-4" aria-hidden />Κράτα τη σημείωση</button><span className={small}>Δεν τη βλέπει ο προμηθευτής.</span></div>
      <Msg m={msg} />
    </form>
  );
}

export function Plan({ id, dueDay, minDay, remindersOn }: { id: string; dueDay: string; minDay: string; remindersOn: boolean }) {
  const { msg, busy, run } = useRun();
  const [day, setDay] = useState(dueDay);
  return (
    <div className="grid gap-3">
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => plan(id, { dueDay: day }), "Άλλαξε η προθεσμία."); }}>
        <label className={label}>Προθεσμία<input type="date" required min={minDay} value={day} onChange={(e) => setDay(e.target.value)} className={field} /></label>
        {day !== dueDay && <button type="submit" disabled={busy} className={btn("secondary", "sm")}>Άλλαξέ τη</button>}
      </form>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-eu-ink-2 text-[length:var(--fs-14)]"><input type="checkbox" className="size-5 shrink-0 accent-eu-blue" checked={remindersOn} disabled={busy} onChange={(e) => { const on = e.target.checked; run(() => plan(id, { remindersOn: on }), on ? "Οι υπενθυμίσεις φεύγουν μόνες τους." : "Σταμάτησαν οι αυτόματες υπενθυμίσεις."); }} />Υπενθυμίσεις μόνες τους</label>
      <Msg m={msg} />
    </div>
  );
}

/** Αρχείο που ήρθε με email ή στο χέρι: μπαίνει εδώ ώστε το αίτημα να μετρά ως απαντημένο. */
export function StaffUpload({ id }: { id: string }) {
  const { msg, setMsg, busy, start } = useRun();
  const [kind, setKind] = useState<string>("prices");
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const send = (files: File[]) => start(async () => {
    setMsg(null);
    for (const f of files) {
      if (f.size > FILE_MB * 1024 * 1024) { setMsg({ ok: false, text: `«${f.name}»: ξεπερνά τα ${FILE_MB} MB.` }); return; }
      const body = new FormData();
      body.set("requestId", id); body.set("kind", kind); body.set("file", f);
      const res = await fetch("/api/admin/suppliers/files", { method: "POST", body }).catch(() => null);
      if (!res?.ok) { const e = await res?.json().catch(() => null); setMsg({ ok: false, text: `«${f.name}»: ${e?.error ?? "δεν ανέβηκε. Δοκίμασε ξανά."}` }); return; }
    }
    setMsg({ ok: true, text: files.length === 1 ? "Μπήκε στο αίτημα." : `Μπήκαν ${files.length} αρχεία.` });
    if (input.current) input.current.value = "";
    router.refresh();
  });
  return (
    <div className="grid gap-2 border-t border-eu-line pt-3">
      <p className={`m-0 ${small}`}>Σου έστειλε το αρχείο με email; Βάλ’ το εδώ, για να μετρά ως απάντηση.</p>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Τι περιέχει το αρχείο" value={kind} onChange={(e) => setKind(e.target.value)} className={`${field} max-w-64`}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className={btn("secondary", "sm")}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileUp className="size-4" aria-hidden />}Πρόσθεσε αρχείο</button>
        <input ref={input} type="file" multiple accept={ACCEPT} aria-label="Αρχεία του προμηθευτή" className="sr-only" tabIndex={-1} onChange={(e) => { const f = [...(e.target.files ?? [])]; if (f.length) send(f); }} />
      </div>
      <p className={`m-0 ${small}`}>{TYPES_TEXT}, έως {FILE_MB} MB το καθένα.</p>
      <Msg m={msg} />
    </div>
  );
}
