"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Clock, CodeXml, FolderInput, Lightbulb, Loader2, Pencil, User, X } from "lucide-react";
import { openHub, suggest, unsuggest } from "@/app/admin/(shell)/promithies/actions";
import { btn, focusRing } from "@/components/synergaton/ui";
import { sx } from "@/components/ui/sx";
import type { StaffTrial } from "@/lib/suppliers/trials";
import { EVERY, hasPrices } from "@/lib/suppliers/core";
import { label, Msg, useRun } from "./CardActions";
import { box, field, h3, small, when } from "./ui";

const n = (x: number) => x.toLocaleString("el-GR");
const pct = (t: { ready: number; total: number }) => (t.total ? t.ready / t.total : 0);
const ACT: Record<string, string> = { take: "Δέχτηκε", own: "Έγραψε δικό του", keep: "Κράτησε το δικό του", clear: "Το άφησε κενό", skip: "Έμεινε έξω" };

/** Τι λένε οι δοκιμές με μία πρόταση, και τι κάνει ο χρήστης μετά. */
function headline(tests: StaffTrial[], stuck: boolean): string {
  const last = tests.at(-1)!, prev = tests.at(-2);
  if (last.sent) return `Έχει στείλει ${n(last.sent)} από τα ${n(last.total)} προϊόντα αυτού του αρχείου.`;
  if (stuck) return "Τρεις δοκιμές χωρίς βελτίωση. Πρότεινέ του τις διορθώσεις από κάτω, ή πάρ’ τον τηλέφωνο.";
  if (!last.total) return "Δεν βρήκαμε προϊόντα στο αρχείο του. Μάλλον χρειάζεται το δικό μας Excel.";
  if (last.ready === last.total) return "Όλα του τα προϊόντα είναι έτοιμα. Μένει να πατήσει «Υποβολή».";
  return prev && pct(last) > pct(prev) ? "Πλησιάζει: η τελευταία δοκιμή είναι καλύτερη από την προηγούμενη." : `Του μένουν ${n(last.total - last.ready)} προϊόντα για να είναι όλα έτοιμα.`;
}

function Bars({ tests, on, pick }: { tests: StaffTrial[]; on: string; pick: (id: string) => void }) {
  const rows = tests.map((t) => ({ t, w: sx({ width: `${Math.max(pct(t) * 100, t.ready ? 1.5 : 0)}%` }) }));
  return (
    <ol className="m-0 grid list-none gap-1 p-0">{rows.map(({ t, w }) => (
      <li key={t.id}><button type="button" aria-pressed={on === t.id} onClick={() => pick(t.id)} title={`${t.name}, ${when(t.createdAt)}`} className={`grid w-full cursor-pointer grid-cols-[minmax(0,12rem)_minmax(0,1fr)_9rem] items-center gap-3 rounded-lg px-2 py-2 text-left ${focusRing} ${on === t.id ? "bg-eu-chip" : "hover:bg-eu-surface"}`}>
        <span className="min-w-0"><span className="block truncate font-bold text-eu-ink text-[length:var(--fs-14)]">{t.name}</span><span className={small}>{when(t.createdAt)}</span></span>
        <span className="block h-4 overflow-hidden rounded bg-eu-surface-2">{w.node}<span className={`block h-full rounded ${on === t.id ? "bg-eu-blue" : "bg-[#7f9cd1]"} ${w.className}`} /></span>
        <span className="text-eu-ink tabular-nums text-[length:var(--fs-14)]">{t.total ? <><b>{n(t.ready)}</b> από {n(t.total)} έτοιμα</> : "Χωρίς προϊόντα"}</span>
      </button></li>
    ))}</ol>
  );
}

const Values = ({ before, after, hidden }: { before: string; after: string; hidden: boolean }) => hidden ? <span className="text-eu-muted">Τιμή, κρυφή χωρίς δικαίωμα</span> : (
  <span className="flex flex-wrap items-center gap-1.5 [overflow-wrap:anywhere]"><span className={after ? "text-[#8a5a0f]" : "text-eu-ink-2"}>{before.slice(0, 120) || "κενό"}</span>{after && <><ArrowRight className="size-3.5 shrink-0 text-eu-muted" aria-hidden /><b className="text-eu-green">{after.slice(0, 120)}</b></>}</span>
);

export function Tests({ id, tests, stuck, canWrite, canImport, canPrices, open }: { id: string; tests: StaffTrial[]; stuck: boolean; canWrite: boolean; canImport: boolean; canPrices: boolean; open: boolean }) {
  const { msg, busy, run } = useRun();
  const [picked, pick] = useState<string | null>(null), [cell, setCell] = useState(""), [after, setAfter] = useState(""), [why, setWhy] = useState(""), [form, setForm] = useState(false), [all, setAll] = useState(false);
  const t = tests.find((x) => x.id === picked) ?? tests.at(-1)!, rows = all ? t.open : t.open.slice(0, 12), mayFix = canWrite && open && !t.feed;
  const start = (c = "") => { setCell(c); setForm(true); requestAnimationFrame(() => document.getElementById(c ? "protasi-timi" : "protasi-keli")?.focus()); };
  const th = "px-2 py-2 text-left font-bold text-eu-ink-3";
  return (
    <section data-help="suppliers.tests" className={box}>
      <div><h3 className={h3}>Δοκιμές αρχείου</h3><p className={`m-0 ${stuck ? "font-bold text-[#8a5a0f] text-[length:var(--fs-15)]" : small}`}>{headline(tests, stuck)}</p></div>
      <Bars tests={tests} on={t.id} pick={(x) => { pick(x); setAll(false); setForm(false); }} />
      {t.url && <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-eu-chip p-3"><CodeXml className="size-5 shrink-0 text-eu-blue" aria-hidden /><p className="m-0 min-w-0 flex-[1_1_18rem] text-eu-ink-2 text-[length:var(--fs-14)]"><b className="text-eu-ink">Το διαβάσαμε από σύνδεσμο.</b> {t.every ? `Λέει ότι αλλάζει ${EVERY[t.every]?.toLowerCase()}. ` : ""}Όταν είναι σωστό, ρύθμισέ το μία φορά και θα διαβάζεται μόνο του.</p>{canImport && t.feed && (!hasPrices(t.kind) || canPrices) && <Link href={`/admin/catalog/templates/xml?dokimi=${t.id}`} className={btn("secondary", "sm")}>Ρύθμισε μόνιμη ανάγνωση</Link>}</div>}
      {t.open.length > 0 ? (
        <div>
          <table className="w-full table-fixed border-collapse text-[length:var(--fs-14)]">
            <caption className="pb-1 text-left font-bold text-eu-ink text-[length:var(--fs-15)]">Τι μένει στο «{t.name}»</caption>
            <thead><tr className="border-b border-eu-line"><th scope="col" className={`${th} ${t.feed ? "w-44" : "w-24"}`}>{t.feed ? "Πεδίο" : "Κελί"}</th><th scope="col" className={th}>Τι βρήκαμε</th><th scope="col" className={th}>Γράφει, προτείνουμε</th><th scope="col" className={`${th} w-44`}>Περιμένει</th></tr></thead>
            <tbody>{rows.map((f) => { const mine = t.mine.includes(f.id); return (
              <tr key={f.id} className="border-b border-eu-line align-top">
                <td className="px-2 py-2.5 font-bold tabular-nums [overflow-wrap:anywhere]">{f.cell}</td>
                <td className="px-2 py-2.5 [overflow-wrap:anywhere]">{f.title}{f.n > 1 && <span className="text-eu-muted"> ({n(f.n)} προϊόντα)</span>}{f.by !== "tool" && <span className="block text-eu-ink-3">από {f.by}</span>}</td>
                <td className="px-2 py-2.5"><Values {...f} /></td>
                <td className="px-2 py-2.5">{mine && canWrite && open ? <button type="button" disabled={busy} onClick={() => run(() => unsuggest(id, t.id, f.id), "Η πρόταση αποσύρθηκε.")} className={btn("ghost", "sm")}><X className="size-4" aria-hidden />Απόσυρση</button> : f.level === "ask" && mayFix && !f.hidden ? <button type="button" onClick={() => start(f.cell)} className={btn("secondary", "sm")}><Pencil className="size-4" aria-hidden />Πρότεινε</button> : <span className="inline-flex items-center gap-1.5 text-eu-ink-3">{f.level === "ask" ? <User className="size-4" aria-hidden /> : <Clock className="size-4" aria-hidden />}{f.level === "ask" ? "Να απαντήσει" : "Να το δεχτεί"}</span>}</td>
              </tr>); })}</tbody>
          </table>
          {t.open.length > rows.length && <button type="button" onClick={() => setAll(true)} className={btn("ghost", "sm")}>Δείξε και τα {n(t.open.length)}</button>}
        </div>
      ) : t.total > 0 && <p className="m-0 flex items-center gap-2 text-eu-green text-[length:var(--fs-15)]"><Check className="size-4 shrink-0" aria-hidden />Δεν μένει καμία εκκρεμότητα σε αυτό το αρχείο.</p>}
      {t.tips > 0 && <p className={`m-0 flex items-center gap-2 ${small}`}><Lightbulb className="size-4 shrink-0" aria-hidden />{t.tips === 1 ? "Βλέπει και 1 συμβουλή" : `Βλέπει και ${t.tips} συμβουλές`} για να πουλήσουν περισσότερο.</p>}

      {mayFix && t.total > 0 && (form ? (
        <form className="grid gap-3 rounded-xl bg-eu-surface p-3" onSubmit={(e) => { e.preventDefault(); run(() => suggest(id, t.id, { cell, after, why }), "Η πρόταση μπήκε στη δοκιμή του. Θα τη δει μόλις την ανοίξει.", () => { setCell(""); setAfter(""); setWhy(""); setForm(false); }); }}>
          <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3"><label className={label}>Κελί<input id="protasi-keli" required maxLength={8} value={cell} onChange={(e) => setCell(e.target.value)} placeholder="π.χ. H7" className={field} /></label><label className={label}>Να γίνει<input id="protasi-timi" required maxLength={2000} value={after} onChange={(e) => setAfter(e.target.value)} className={field} /></label></div>
          <label className={label}>Γιατί<input required maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="π.χ. Έτσι το γράφει η ετικέτα ενέργειας." className={field} /></label>
          <div className="flex flex-wrap items-center gap-2"><button type="submit" disabled={busy} className={btn("primary", "sm")}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}Πρότεινε τη διόρθωση</button><button type="button" onClick={() => setForm(false)} className={btn("ghost", "sm")}>Άκυρο</button><span className={small}>Δεν φεύγει email. Αποφασίζει ο προμηθευτής.</span></div>
        </form>
      ) : <div><button type="button" onClick={() => start()} className={btn("secondary", "sm")}><Pencil className="size-4" aria-hidden />Πρότεινε δική σου διόρθωση</button></div>)}
      {t.feed && canWrite && open && t.open.length > 0 && <p className={`m-0 ${small}`}>Οι διορθώσεις γίνονται στο δικό του XML. Γράψ’ του στη συνομιλία τι να αλλάξει.</p>}
      <Msg m={msg} />
      {t.answers.length > 0 && (
        <details><summary className={`min-h-11 cursor-pointer content-center rounded-lg font-bold text-eu-blue text-[length:var(--fs-15)] ${focusRing}`}>Τι έχει αποφασίσει ({n(t.answers.length)}{t.answers.length === 100 ? " πιο πρόσφατα" : ""})</summary>
          <ul className="m-0 grid list-none p-0 text-[length:var(--fs-14)]">{t.answers.map((a) => <li key={a.id} className="grid grid-cols-[minmax(5rem,auto)_10rem_minmax(0,1fr)] gap-3 border-t border-eu-line py-2"><b className="max-w-44 tabular-nums [overflow-wrap:anywhere]">{a.cell}</b><span className="text-eu-ink-2">{ACT[a.act]}</span><span className="min-w-0"><span className="block [overflow-wrap:anywhere]">{a.title}</span><Values {...a} /></span></li>)}</ul>
        </details>
      )}
    </section>
  );
}

/** Το αρχείο που έστειλε ανοίγει στον οδηγό εισαγωγής, με τις στήλες του ήδη αντιστοιχισμένες. */
export function OpenInHub({ id, fileId }: { id: string; fileId: string }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  return (
    <span className="grid justify-items-end gap-1">
      <button type="button" disabled={busy} onClick={async () => { setBusy(true); setErr(null); const r = await openHub(id, fileId).catch(() => ({ ok: false as const, error: "Κάτι πήγε στραβά. Δοκίμασε ξανά." })); if (r.ok) router.push(`/admin/catalog/templates/import?draft=${r.id}`); else { setErr(r.error); setBusy(false); } }} className={btn("primary", "sm")}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FolderInput className="size-4" aria-hidden />}Άνοιξε στο Κέντρο εισαγωγής</button>
      {err && <span role="alert" className="font-bold text-[#b3261e] text-[length:var(--fs-14)]">{err}</span>}
    </span>
  );
}
