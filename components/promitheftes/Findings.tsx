"use client";
import { useState } from "react";
import { ArrowRight, Check, ChevronDown, Loader2, MessageSquareText, Pencil, User } from "lucide-react";
import { btn, focusRing } from "@/components/synergaton/ui";
import { inputCls } from "@/components/synergaton/wizard";
import type { Act } from "@/lib/suppliers/check";
import type { Group, Line, Which } from "@/lib/suppliers/trials";

export type Answerer = (which: Which, act: Act, text?: string) => void;
/** `doing`: ποιο κουμπί πατήθηκε, για τον δείκτη φόρτωσης πάνω σε αυτό */
interface Props { g: Group; go: Answerer; busy: boolean; doing: string | null; readOnly: boolean }

const CLEAR: Record<string, string> = { barcode: "Δεν έχω barcode", "same-barcode": "Χωρίς barcode", amount: "Χωρίς τιμή ακόμη", photo: "Χωρίς φωτογραφία", size: "Χωρίς αυτή τη διάσταση" };
const actText = (act: Act, g: Group) => act === "keep" ? (g.rule === "name-col" ? "Στείλτε τα χωρίς όνομα" : g.level === "ask" ? "Είναι σωστό έτσι" : "Κρατώ το δικό μου") : act === "clear" ? CLEAR[g.rule] ?? "Αφήστε το κενό" : "Αφήστε έξω το προϊόν";
export const CellTag = ({ children }: { children: string }) => <span className="inline-flex min-h-7 items-center rounded-lg border border-eu-line bg-eu-surface px-2 py-0.5 font-bold tabular-nums [overflow-wrap:anywhere] text-eu-ink-2 text-[length:var(--fs-14)]">{children}</span>;

/** Πριν και μετά, στοιχισμένα. Μεγάλα κείμενα σπάνε γραμμή αντί να κόβονται. */
export function Change({ before, after }: { before: string; after: string | null }) {
  const box = "min-w-0 rounded-lg px-2.5 py-1 [overflow-wrap:anywhere] text-[length:var(--fs-15)]";
  if (!before && !after) return null;
  return (
    <p className="m-0 flex flex-wrap items-center gap-2">
      <span className={`${box} ${after != null ? "bg-[#fdf3e1] text-[#7a4f0d] line-through decoration-[#7a4f0d]/40" : "bg-eu-surface-2 text-eu-ink"}`}><span className="sr-only">Γράφει: </span>{before || "κενό"}</span>
      {after != null && <><ArrowRight className="size-4 shrink-0 text-eu-muted" aria-hidden /><span className={`${box} bg-[#e8f4ec] font-bold text-[#17623a]`}><span className="sr-only">Γίνεται: </span>{after || "κενό"}</span></>}
    </p>
  );
}

function LineRow({ l, g, go, busy, doing, readOnly }: Props & { l: Line }) {
  const [text, setText] = useState(""), [own, setOwn] = useState(false), ask = g.level === "ask" && !l.take, k = (a: string) => `${l.id}:${a}`;
  const spin = (a: string) => doing === k(a) && <Loader2 className="size-4 animate-spin" aria-hidden />;
  const send = (act: Act, v?: string) => go({ ids: [l.id] }, act, v);
  return (
    <li className="grid gap-3 border-t border-eu-line py-4 first:border-t-0 first:pt-0 last:pb-0">
      <div className="grid gap-1">
        <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1"><CellTag>{l.cell}</CellTag><b className="text-eu-ink text-[length:var(--fs-16)]">{l.title}</b></p>
        {l.product && <p className="m-0 [overflow-wrap:anywhere] font-bold text-eu-ink-2 text-[length:var(--fs-15)]">{l.product}</p>}
        <p className="m-0 max-w-[65ch] text-eu-ink-2 text-[length:var(--fs-15)] leading-relaxed">{l.why}</p>
        {l.by !== "tool" && <p className="m-0 flex items-center gap-1.5 text-eu-blue text-[length:var(--fs-14)]"><MessageSquareText className="size-4 shrink-0" aria-hidden />Το πρότεινε {l.by} από την Euronics</p>}
      </div>
      <Change before={l.before} after={l.after} />
      {!readOnly && (
        <div className="grid gap-2">
          {(ask || own) && l.input && (
            <form className="grid gap-2 sm:grid-cols-[minmax(0,22rem)_auto] sm:items-end sm:justify-start" onSubmit={(e) => { e.preventDefault(); send("own", text); }}>
              <label className="grid gap-1.5 font-bold text-eu-ink text-[length:var(--fs-15)]">{l.input.label}<input value={text} onChange={(e) => setText(e.target.value)} required maxLength={2000} autoFocus={own} inputMode={l.input.type === "barcode" ? "numeric" : l.input.type === "money" || l.input.type === "size" ? "decimal" : l.input.type === "url" ? "url" : "text"} className={inputCls()} /></label>
              <button type="submit" disabled={busy} className={btn("secondary", "lg")}>{spin("own") || <Check className="size-5" aria-hidden />}Αποθήκευση</button>
            </form>
          )}
          <div className="flex flex-wrap gap-2">
            {l.take && <button type="button" disabled={busy} onClick={() => send("take")} className={btn("secondary")}>{spin("take") || <Check className="size-5" aria-hidden />}Δέχομαι</button>}
            {l.take && l.input && !own && <button type="button" disabled={busy} onClick={() => setOwn(true)} className={btn("ghost")}><Pencil className="size-4" aria-hidden />Γράφω άλλο</button>}
            {l.can.map((a) => <button key={a} type="button" disabled={busy} onClick={() => send(a)} className={btn("ghost")}>{spin(a)}{actText(a, g)}</button>)}
          </div>
        </div>
      )}
    </li>
  );
}

/** Ένα εύρημα, ή πολλά όμοια μαζί: απαντά για όλα με ένα πάτημα, ή ανοίγει τη λίστα και τα βλέπει ένα ένα. */
export function GroupCard(p: Props) {
  const { g, go, busy, doing, readOnly } = p, many = g.n > 1, [open, setOpen] = useState(g.level === "ask" && g.n <= 10);
  if (!many) return <li className="grid border-t border-eu-line px-4 py-5 first:border-t-0 sm:px-6"><ul className="m-0 list-none p-0"><LineRow {...p} l={g.lines[0]} /></ul></li>;
  const all = (a: Act) => `${g.key}:${a}`, spin = (a: Act) => doing === all(a) && <Loader2 className="size-4 animate-spin" aria-hidden />;
  return (
    <li className="grid gap-3 border-t border-eu-line px-4 py-5 first:border-t-0 sm:px-6">
      <div className="grid gap-1"><p className="m-0 flex flex-wrap items-center gap-2"><CellTag>{`${g.n.toLocaleString("el-GR")} φορές`}</CellTag><b className="text-eu-ink text-[length:var(--fs-16)]">{g.title}</b></p>{!open && <p className="m-0 max-w-[65ch] text-eu-ink-2 text-[length:var(--fs-15)]">Για παράδειγμα στο {g.lines[0].cell}: {g.lines[0].why}</p>}</div>
      {!open && <Change before={g.lines[0].before} after={g.lines[0].after} />}
      <div className="flex flex-wrap gap-2">
        {!readOnly && g.takeAll && <button type="button" disabled={busy} onClick={() => go({ group: g.key }, "take")} className={btn("secondary")}>{spin("take") || <Check className="size-5" aria-hidden />}Δέχομαι και τις {g.n.toLocaleString("el-GR")}</button>}
        {!readOnly && g.can.filter((a) => a !== "skip" || g.n <= 40).map((a) => <button key={a} type="button" disabled={busy} onClick={() => go({ group: g.key }, a)} className={btn("ghost")}>{spin(a)}{a === "keep" ? "Κρατώ τα δικά μου" : a === "clear" ? `${actText(a, g)}, σε όλα` : `Αφήστε έξω και τις ${g.n}`}</button>)}
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={btn("ghost")}>{open ? "Μαζέψτε τη λίστα" : "Ένα ένα"}<ChevronDown className={`size-4 transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`} aria-hidden /></button>
      </div>
      {open && <ul className="m-0 grid list-none rounded-xl border border-eu-line bg-white p-4">{g.lines.map((l) => <LineRow key={l.id} {...p} l={l} />)}{g.n > g.lines.length && <li className="border-t border-eu-line pt-3 text-eu-ink-3 text-[length:var(--fs-15)]">Και {(g.n - g.lines.length).toLocaleString("el-GR")} ακόμη. Εμφανίζονται μόλις απαντήσετε σε αυτά.</li>}</ul>}
    </li>
  );
}

const DID: Record<Act, string> = { take: "Δεχτήκατε την πρόταση", own: "Γράψατε δική σας τιμή", keep: "Κρατήσατε το δικό σας", clear: "Το αφήσατε κενό", skip: "Μένει έξω από την υποβολή" };
export function Answers({ answers, total, undo, busy, readOnly }: { answers: { id: string; act: Act; title: string; cell: string; before: string; after: string; by: string }[]; total: number; undo: (ids: string[]) => void; busy: boolean; readOnly: boolean }) {
  return (
    <details className="group rounded-2xl border border-eu-line bg-white">
      <summary className={`flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-2xl px-4 sm:px-6 [&::-webkit-details-marker]:hidden ${focusRing}`}><User className="size-5 shrink-0 text-eu-blue" aria-hidden /><b className="flex-1 text-eu-ink text-[length:var(--fs-17)]">Τι απαντήσατε ({total.toLocaleString("el-GR")})</b><ChevronDown className="size-5 text-eu-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden /></summary>
      <ul className="m-0 grid list-none px-4 pb-4 sm:px-6">{answers.map((a) => (
        <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-eu-line py-3">
          <div className="grid min-w-0 gap-1.5"><p className="m-0 flex flex-wrap items-center gap-2 text-[length:var(--fs-15)]"><CellTag>{a.cell}</CellTag><b>{DID[a.act]}</b><span className="text-eu-ink-3">{a.by}</span></p><p className="m-0 text-eu-ink-2 text-[length:var(--fs-15)]">{a.title}</p>{a.act !== "keep" && a.act !== "skip" && <Change before={a.before} after={a.after} />}</div>
          {!readOnly && <button type="button" disabled={busy} onClick={() => undo([a.id])} className={btn("ghost", "sm")} aria-label={`Αναίρεση: ${a.title}, ${a.cell}`}>Αναίρεση</button>}
        </li>
      ))}{total > answers.length && <li className="border-t border-eu-line pt-3 text-eu-ink-3 text-[length:var(--fs-15)]">Εδώ φαίνονται οι {answers.length} πιο πρόσφατες.</li>}</ul>
    </details>
  );
}
