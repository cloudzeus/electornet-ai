"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { BellRing, Loader2, PhoneCall, Send } from "lucide-react";
import { remindMany, remindOne, resend } from "@/app/admin/(shell)/promithies/actions";
import { btn, focusRing } from "@/components/synergaton/ui";
import { products } from "@/lib/suppliers/core";
import type { BoardRow } from "@/lib/suppliers/board";
import { day, Needs, small, StatusBadge, when } from "./ui";

const GAP = 46 * 3600_000;
const recent = (r: BoardRow, now: number) => !!r.lastReminderAt && now - new Date(r.lastReminderAt).getTime() < GAP;
const canRemind = (r: BoardRow, now: number) => r.turn === "supplier" && !recent(r, now);

function detail(r: BoardRow): string {
  if (r.why === "wrote" && r.lastText) return `«${r.lastText.slice(0, 90)}${r.lastText.length > 90 ? "…" : ""}»`;
  if (r.why === "call") return "Τρεις υπενθυμίσεις χωρίς απάντηση";
  if (r.why === "stuck") return "Τρεις δοκιμές του αρχείου χωρίς βελτίωση";
  if (r.status === "draft") return r.hasContact ? "Το email δεν έφυγε" : "Λείπει email επαφής";
  if (r.status === "submitted") return `${r.files} ${r.files === 1 ? "αρχείο" : "αρχεία"}${r.submittedAt ? `, ${when(r.submittedAt)}` : ""}`;
  if (r.status === "opened") return r.openedAt ? `Μπήκε ${when(r.openedAt)}${r.files ? `, ${r.files} αρχεία` : ""}` : "";
  if (r.status === "done" || r.status === "cancelled") return r.closedAt ? when(r.closedAt) : "";
  return r.askedAt ? `Στάλθηκε ${when(r.askedAt)}` : "";
}

export function Board({ rows, canWrite, now }: { rows: BoardRow[]; canWrite: boolean; now: number }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const able = rows.filter((r) => canRemind(r, now)).map((r) => r.id);
  const chosen = picked.filter((id) => able.includes(id));
  const one = (fn: () => Promise<{ ok: boolean; error?: string; warning?: string }>, done: string) => start(async () => { setMsg(null); const r = await fn(); setMsg({ ok: r.ok, text: r.ok ? r.warning ?? done : r.error ?? "Κάτι πήγε στραβά." }); });
  const bulk = () => start(async () => {
    setMsg(null);
    const r = await remindMany(chosen);
    setPicked([]);
    setMsg({ ok: !r.skipped.length, text: `${r.sent === 1 ? "Έφυγε 1 υπενθύμιση" : `Έφυγαν ${r.sent} υπενθυμίσεις`}.${r.skipped.map((s) => ` ${s.number}: ${s.why}`).join("")}` });
  });
  // οι δύο μορφές γράφονται ολόκληρες, αλλιώς το Tailwind δεν τις βρίσκει
  const grid = canWrite ? "@5xl:grid-cols-[2.75rem_minmax(0,1.5fr)_minmax(0,1.2fr)_minmax(0,1.4fr)_7rem_minmax(0,1.1fr)]" : "@5xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1.2fr)_minmax(0,1.4fr)_7rem_minmax(0,1.1fr)]";

  return (
    <section data-help="suppliers.list" aria-label="Αιτήματα προμηθευτών" className="overflow-hidden rounded-2xl border border-eu-line bg-white">
      {canWrite && (
        <div data-help="suppliers.bulk" className="flex min-h-14 flex-wrap items-center gap-3 border-b border-eu-line bg-eu-surface px-4 py-2">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 font-bold text-eu-ink-2 text-[length:var(--fs-14)]">
            <input type="checkbox" className="size-5 accent-eu-blue" disabled={!able.length} checked={!!able.length && chosen.length === able.length} onChange={(e) => setPicked(e.target.checked ? able : [])} />
            {able.length ? `Όσοι δεν έστειλαν (${able.length})` : "Κανείς δεν χρειάζεται υπενθύμιση τώρα"}
          </label>
          {chosen.length > 0 && <button type="button" onClick={bulk} disabled={busy} className={btn("primary")}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <BellRing className="size-4" aria-hidden />}{chosen.length === 1 ? "Στείλε 1 υπενθύμιση" : `Στείλε ${chosen.length} υπενθυμίσεις`}</button>}
          <p role="status" className={`m-0 min-w-0 flex-1 font-bold text-[length:var(--fs-14)] ${msg?.ok ? "text-eu-green" : "text-[#b3261e]"}`}>{msg?.text}</p>
        </div>
      )}
      <div className={`hidden gap-4 border-b border-eu-line px-4 py-2 font-bold text-eu-muted text-[length:var(--fs-14)] @5xl:grid ${grid}`}>
        {canWrite && <span><span className="sr-only">Επιλογή</span></span>}<span>Προμηθευτής</span><span>Τι ζητήσαμε</span><span>Πού βρίσκεται</span><span>Προθεσμία</span><span>Επόμενο βήμα</span>
      </div>
      <ul className="m-0 list-none divide-y divide-eu-line p-0">
        {rows.map((r) => (
          <li key={r.id} className={`grid items-start gap-x-4 gap-y-2 px-4 py-3 ${grid}`}>
            {canWrite && <span className="flex min-h-11 items-center">{able.includes(r.id) && <input type="checkbox" aria-label={`Επιλογή: ${r.supplier}`} className="size-5 accent-eu-blue" checked={chosen.includes(r.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, r.id] : p.filter((x) => x !== r.id)))} />}</span>}
            <div className="min-w-0">
              <Link href={`/admin/promithies/${r.id}`} className={`font-bold text-eu-ink text-[length:var(--fs-16)] hover:text-eu-blue hover:underline ${focusRing}`}>{r.supplier}</Link>
              <p className={`m-0 ${small}`}>{r.brands.slice(0, 3).join(", ")}{r.brands.length > 3 ? ` και ${r.brands.length - 3} ακόμη` : ""}{r.products ? `${r.brands.length ? " · " : ""}${products(r.products)}` : ""}</p>
              <p className="m-0 font-mono text-eu-muted text-[length:var(--fs-14)]">{r.number}</p>
            </div>
            <Needs needs={r.needs} />
            <div className="grid min-w-0 justify-items-start gap-1"><StatusBadge status={r.status} why={r.why} /><p className={`m-0 break-words ${small}`}>{detail(r)}</p></div>
            <div className="text-[length:var(--fs-14)]">
              <span className={r.late ? "font-bold text-[#b3261e]" : "text-eu-ink-2"}>{day(r.dueAt)}</span>
              {r.late && <span className="block text-[#b3261e]">πέρασε</span>}
            </div>
            <div className="grid min-w-0 justify-items-start gap-1">
              <Next r={r} canWrite={canWrite} busy={busy} now={now} remind={() => one(() => remindOne(r.id, ""), `Έφυγε υπενθύμιση: ${r.supplier}`)} send={() => one(() => resend(r.id), `Στάλθηκε: ${r.supplier}`)} />
            </div>
          </li>
        ))}
        {!rows.length && <li className="p-6 text-eu-muted text-[length:var(--fs-15)]">Κανένα αίτημα σε αυτή την προβολή.</li>}
      </ul>
    </section>
  );
}

function Next({ r, canWrite, busy, now, remind, send }: { r: BoardRow; canWrite: boolean; busy: boolean; now: number; remind: () => void; send: () => void }) {
  const go = (label: string) => <Link href={`/admin/promithies/${r.id}`} className={btn("primary", "sm")}>{label}</Link>;
  if (r.turn === "none") return <span className={small}>Τίποτα</span>;
  if (r.why === "draft") return !r.hasContact ? <Link href="/admin/promithies/promitheutes?view=xoris-email" className={btn("secondary", "sm")}>Βάλε email</Link> : canWrite ? <button type="button" disabled={busy} onClick={send} className={btn("primary", "sm")}><Send className="size-4" aria-hidden />Στείλε ξανά</button> : go("Άνοιξε");
  if (r.why === "submitted") return go("Δες τα αρχεία");
  if (r.why === "wrote") return go("Απάντησε");
  if (r.why === "stuck") return go("Βοήθησέ τον");
  if (r.why === "call") return r.phone ? <a href={`tel:${r.phone.replace(/[^\d+]/g, "")}`} className={btn("primary", "sm")}><PhoneCall className="size-4" aria-hidden />{r.phone}</a> : go("Πάρε τηλέφωνο");
  return (
    <>
      {canWrite && canRemind(r, now) ? <button type="button" disabled={busy} onClick={remind} className={btn("secondary", "sm")}><BellRing className="size-4" aria-hidden />Υπενθύμιση</button> : r.lastReminderAt ? <span className={small}>Πήρε υπενθύμιση {day(r.lastReminderAt)}</span> : <span className={small}>Περιμένουμε</span>}
      {r.next && <span className={small}>Μόνη της: {day(r.next)}</span>}
    </>
  );
}
