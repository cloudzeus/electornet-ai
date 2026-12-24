"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Circle, CircleAlert, CircleCheck, Clock, Copy, Download, Eye, FileSpreadsheet, History, ImageOff, Loader2, Mail, RotateCcw, Rows3, Table2, Wand2, type LucideIcon } from "lucide-react";
import { fileDetail, fileIgnore, fileLinks, fileRaw, fileRestore, gapsFile, gapsSend } from "@/app/admin/(shell)/promithies/actions";
import { btn, fmtEur, focusRing, Meter } from "@/components/synergaton/ui";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { FileDetail, Need, Prod, Stop } from "@/lib/suppliers/file-detail-core";
import type { FileRow } from "@/lib/suppliers/overview";
import type { Kind } from "@/lib/suppliers/overview-core";
import type { RawResult } from "@/lib/suppliers/raw";
import { askText, RAW_COLS, type RawView } from "@/lib/suppliers/raw-core";
import { linksLine, type LinkCheck } from "@/lib/suppliers/links-core";
import { VIA } from "./ui";

/**
 * Το παράθυρο ενός αρχείου εισαγωγής: τι δίνει για κάθε είδος, τι το σταματά και τι προτείνουμε να αγνοηθεί, το ιστορικό
 * των προσπαθειών, και ένα προϊόν όπως βγαίνει από τις γραμμές του. Η αγνόηση δεν εκτελεί τίποτα: αλλάζει μόνο την προσπάθεια.
 */
export type FileView = "history" | "product" | "raw";
const tiny = "text-eu-ink-3 text-[length:var(--fs-10)]";
const label = "m-0 font-bold text-eu-ink-3 text-[length:var(--fs-10)]";
const small = `inline-flex min-h-7 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 font-semibold text-[length:var(--fs-11)] transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 ${focusRing}`;
const solid = `${small} bg-eu-navy text-white hover:bg-eu-blue`;
const line = `${small} border border-eu-blue bg-white text-eu-blue hover:bg-eu-chip`;
const num = (n: number) => n.toLocaleString("el-GR");
/** προεπιλεγμένα: όσα προτείνουμε να αγνοηθούν χωρίς να χάνεται κάτι */
const pre = (x: FileDetail) => new Set(x.stops.filter((s) => s.ignore && s.pre).map((s) => s.id));
const DOT: Record<Kind, [LucideIcon, string]> = { done: [CircleCheck, "text-eu-green"], now: [Clock, "text-[#4f6696]"], stuck: [CircleAlert, "text-[#b3261e]"], todo: [Circle, "text-eu-muted"] };

export function FileDialog({ file, view, canImport, feedId, requestId, onView, onClose }: { file: FileRow; view: FileView; canImport: boolean; feedId?: string | null; requestId?: string | null; onView: (v: FileView) => void; onClose: () => void }) {
  const router = useRouter();
  const [d, setD] = useState<FileDetail | null>(null), [err, setErr] = useState(""), [done, setDone] = useState(""), [pick, setPick] = useState<Set<string>>(new Set()), [busy, start] = useTransition();
  const take = (x: FileDetail) => { setD(x); setPick(pre(x)); };
  const { name, jobId, draftId } = file.ref;
  // Η πηγή διαβάζεται μόνο αν τη ζητήσει ο χειριστής: ένα XML feed μπορεί να είναι δεκάδες MB.
  const [raw, setRaw] = useState<RawResult | null>(null);
  useEffect(() => {
    if (view !== "raw" || raw) return;
    let on = true;
    fileRaw({ name, jobId, draftId, feedId }).then((r) => on && setRaw(r)).catch(() => on && setRaw({ note: "Η πηγή δεν διαβάστηκε. Κλείσε και δοκίμασε ξανά." }));
    return () => { on = false; };
  }, [view, raw, name, jobId, draftId, feedId]);
  useEffect(() => {
    let on = true;
    fileDetail({ name, jobId, draftId }).then((x) => { if (on) { setD(x); setPick(pre(x)); } }).catch(() => { if (on) setErr("Το αρχείο δεν φορτώθηκε. Κλείσε και δοκίμασε ξανά."); });
    return () => { on = false; };
  }, [name, jobId, draftId]);

  const chosen = d ? d.stops.filter((s) => pick.has(s.id) && s.ignore) : [], can = canImport && !!d?.open;
  const run = (job: () => Promise<{ detail: FileDetail; n: number; error?: string }>, said: (n: number, x: FileDetail) => string) => start(async () => {
    setErr(""); setDone("");
    try { const r = await job(); take(r.detail); if (r.error) setErr(r.error); else if (r.n) setDone(said(r.n, r.detail)); router.refresh(); } catch { setErr("Δεν έγινε. Δοκίμασε ξανά."); }
  });
  const after = (x: FileDetail) => (x.ready != null ? ` Περνούν τώρα ${num(x.ready)} ${x.ready === 1 ? "γραμμή" : "γραμμές"}.` : "") + (x.stops.length ? ` ${x.stops.length === 1 ? "Μένει 1 θέμα" : `Μένουν ${num(x.stops.length)} θέματα`}.` : " Τίποτα δεν το σταματά πια.");
  const what = (n: number) => (d?.mode === "draft" ? (n === 1 ? "στήλη" : "στήλες") : n === 1 ? "γραμμή" : "γραμμές");
  const ignore = () => run(() => fileIgnore(file.ref, { rows: chosen.flatMap((s) => s.rows), cols: chosen.flatMap((s) => s.cols) }), (n, x) => `${n === 1 ? "Αγνοήθηκε" : "Αγνοήθηκαν"} ${num(n)} ${what(n)}.${after(x)}`);
  const restore = () => run(() => fileRestore(file.ref), (n, x) => `${n === 1 ? "Γύρισε" : "Γύρισαν"} πίσω ${num(n)} ${what(n)}.${after(x)}`);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent showCloseButton={false} data-help="suppliers.file" className="eu-admin flex max-h-[92dvh] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden rounded-2xl bg-white p-0 text-eu-ink sm:max-w-[58rem]">
        <div className="flex shrink-0 items-center gap-3 border-b border-eu-line px-3 py-1.5">
          <div className="grid min-w-0 flex-1">
            <DialogTitle className="m-0 flex min-w-0 items-center gap-1.5 font-semibold text-eu-ink text-[length:var(--fs-13)]"><span className={`inline-grid h-3.5 min-w-7 shrink-0 place-items-center rounded-[3px] px-1 font-bold leading-none tracking-wide text-[length:var(--fs-8)] ${file.ext === "CSV" ? "bg-eu-surface-2 text-eu-ink-2" : VIA.xlsx.color}`}>{file.ext}</span><span className="truncate" title={file.name}>{file.name}</span></DialogTitle>
            <DialogDescription className={`m-0 truncate ${tiny}`}>{file.meta}</DialogDescription>
          </div>
          <div role="group" aria-label="Τι βλέπεις" className="flex shrink-0 rounded-full bg-eu-surface p-0.5">
            {([["history", "Ιστορικό και λύσεις", History], ["raw", "Όπως μας ήρθε", FileSpreadsheet], ["product", "Προϊόν από το αρχείο", Eye]] as const).map(([k, text, Icon]) => (
              <button key={k} type="button" aria-pressed={view === k} onClick={() => onView(k)} className={`${small} min-h-6 px-2.5 ${view === k ? "bg-white text-eu-ink shadow-sm" : "text-eu-ink-3 hover:text-eu-ink"}`}><Icon className="size-3.5" aria-hidden />{text}</button>
            ))}
          </div>
          <DialogClose className={line}>Κλείσιμο</DialogClose>
        </div>

        <div className="min-h-0 overflow-y-auto px-3 py-2 [scrollbar-gutter:stable] [scrollbar-width:thin]">
          {!d && !err && <p role="status" className={`m-0 flex items-center gap-2 py-10 ${tiny} justify-center`}><Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />Διαβάζω το αρχείο και τις προσπάθειές του…</p>}
          {d?.note && <p className="m-0 mb-3 flex items-start gap-1.5 rounded-lg bg-[#fdf3dc] px-2.5 py-1.5 text-[#8a5a0f] text-[length:var(--fs-11)]"><CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />{d.note}</p>}
          {d && view === "history" && (
            <div className="grid gap-3">
              {d.mode !== "own" && !d.note ? (
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-4">
                  <div className="grid content-start gap-3">
                  <section data-help="suppliers.file.needs" className="grid content-start gap-1">
                    <p className={label}>Τι δίνει το αρχείο για κάθε είδος <span className="font-normal">· {d.scope}</span></p>
                    <ul className="m-0 grid list-none border-y border-eu-line p-0">{d.needs.map((x) => <NeedRow key={x.key} x={x} />)}</ul>
                  </section>
                  <Past list={d.history} />
                  </div>
                  <section data-help="suppliers.file.stops" className="grid content-start gap-1">
                    <p className={label}>Τι το σταματά και τι προτείνουμε</p>
                    {d.stops.length === 0 && <p className="m-0 flex items-center gap-1.5 font-semibold text-eu-green text-[length:var(--fs-12)]"><CircleCheck className="size-4" aria-hidden /><span className="text-eu-ink">Τίποτα δεν το σταματά{d.ready != null ? `: περνούν ${num(d.ready)} ${d.ready === 1 ? "γραμμή" : "γραμμές"}` : ""}</span></p>}
                    <ul className="m-0 grid list-none border-y border-eu-line p-0 empty:hidden">{d.stops.map((s) => <StopRow key={s.id} s={s} on={pick.has(s.id)} can={can} toggle={() => setPick((p) => { const q = new Set(p); if (!q.delete(s.id)) q.add(s.id); return q; })} />)}</ul>
                    {d.stops.some((s) => s.ignore) && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" disabled={!can || !chosen.length || busy} onClick={ignore} className={solid}>{busy ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden /> : <Wand2 className="size-3.5" aria-hidden />}{chosen.length ? `Αγνόησε ${chosen.length === 1 ? "το επιλεγμένο" : `τα ${chosen.length} επιλεγμένα`}` : "Διάλεξε τι να αγνοηθεί"}</button>
                        <span className={tiny}>{!canImport ? "Θέλει το δικαίωμα εισαγωγής προϊόντων" : !d.open ? "Έχει ήδη εκτελεστεί: από εδώ δεν αλλάζει" : d.mode === "draft" ? "Δεν εκτελεί εισαγωγή· αλλάζει ξανά στο βήμα «Στήλες»" : "Δεν εκτελεί εισαγωγή· γυρίζει πίσω όποτε θες"}</span>
                      </div>
                    )}
                    {done && <p role="status" className="m-0 flex items-start gap-1.5 rounded-lg bg-[#e8f5ec] px-2.5 py-1.5 font-semibold text-eu-ink text-[length:var(--fs-11)]"><CircleCheck className="mt-0.5 size-3.5 shrink-0 text-eu-green" aria-hidden />{done}</p>}
                    {d.ignored && (
                      <p className={`m-0 flex flex-wrap items-center gap-x-2 gap-y-1 ${tiny}`}><span>Αγνοημένες από εδώ: {num(d.ignored.n)} {d.ignored.n === 1 ? "γραμμή" : "γραμμές"} ({d.ignored.samples.join(", ")}{d.ignored.n > d.ignored.samples.length ? "…" : ""})</span>
                        {can && <button type="button" disabled={busy} onClick={restore} className={`inline-flex items-center gap-1 font-semibold text-eu-blue underline-offset-2 hover:underline ${focusRing}`}><RotateCcw className="size-3" aria-hidden />Επανάφερέ τες</button>}</p>
                    )}
                    {d.auto.length > 0 && (
                      <div className="grid gap-0.5 pt-1"><p className={label}>Το σύστημα αγνόησε ήδη μόνο του</p>{d.auto.map((a) => <p key={a.text} className={`m-0 ${tiny}`}><b className="font-semibold tabular-nums text-eu-ink">{num(a.n)}</b> {a.n === 1 ? "γραμμή" : "γραμμές"} {a.text}</p>)}</div>
                    )}
                  </section>
                </div>
              ) : <Past list={d.history} />}
            </div>
          )}
          {view === "raw" && (raw ? ("view" in raw ? <Raw v={raw.view} fileName={file.name} ask={{ ...file.ref, feedId: feedId ?? null, requestId: requestId ?? null }} /> : <p className={`m-0 py-10 text-center ${tiny}`}>{raw.note}</p>)
            : <p role="status" className={`m-0 flex items-center justify-center gap-2 py-10 ${tiny}`}><Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />Διαβάζω την πηγή…</p>)}
          {d && view === "product" && <Product prods={d.prods} mode={d.mode} total={d.total} />}
          {err && <p role="alert" className="m-0 mt-2 font-semibold text-[#b3261e] text-[length:var(--fs-11)]">{err}</p>}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-eu-line bg-eu-surface px-3 py-1.5">
          <button type="button" onClick={() => onView(view === "history" ? "raw" : view === "raw" ? "product" : "history")} className={line}>{view === "history" ? <><FileSpreadsheet className="size-3.5" aria-hidden />Δες το αρχείο όπως μας ήρθε</> : view === "raw" ? <><Eye className="size-3.5" aria-hidden />Δες ένα προϊόν από το αρχείο</> : <><History className="size-3.5" aria-hidden />Πίσω στο ιστορικό</>}</button>
          {canImport && file.act.href && <Link href={file.act.href} className={`${btn("primary", "sm")} min-h-8 text-[length:var(--fs-12)]`}>{file.act.label}<ArrowRight className="size-3.5" aria-hidden /></Link>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Όλες οι προσπάθειες με το αρχείο, η νεότερη πρώτη. */
function Past({ list }: { list: FileDetail["history"] }) {
  return (
    <section className="grid content-start gap-1">
      <p className={label}>Ιστορικό · {num(list.length)} {list.length === 1 ? "προσπάθεια" : "προσπάθειες"}</p>
      {list.length === 0 && <p className={`m-0 ${tiny}`}>Καμία προσπάθεια τις τελευταίες 90 μέρες</p>}
      <ol className="m-0 list-none border-y border-eu-line p-0">
        {list.map((h, i) => { const [Icon, ink] = DOT[h.kind]; return (
          <li key={i} className="grid grid-cols-[0.875rem_minmax(0,1fr)] items-start gap-x-1.5 border-t border-eu-line py-1 first:border-t-0">
            <Icon className={`mt-0.5 size-3 ${ink}`} aria-hidden />
            <span className="grid min-w-0"><span className="text-wrap text-eu-ink text-[length:var(--fs-11)] leading-snug">{h.text}</span><span className={`truncate tabular-nums ${tiny}`}>{h.at} · {h.by ?? "Άγνωστος χρήστης"}</span></span>
          </li>
        ); })}
      </ol>
    </section>
  );
}

/** Ένα από τα έξι που χρειάζεται ένα είδος: πόσα το έχουν, και τι παθαίνουν όσα δεν το έχουν. */
function NeedRow({ x }: { x: Need }) {
  const full = x.total > 0 && x.have === x.total, lack = x.total - x.have, hard = x.must && !full;
  const Icon = full ? CircleCheck : hard ? CircleAlert : Circle;
  return (
    <li className="grid grid-cols-[0.875rem_6.75rem_2.5rem_2rem_minmax(0,1fr)] items-center gap-x-1.5 border-t border-eu-line py-1 first:border-t-0">
      <Icon className={`size-3 ${full ? "text-eu-green" : hard ? "text-[#c9861a]" : "text-eu-muted"}`} aria-hidden />
      <span className="font-semibold text-eu-ink text-[length:var(--fs-12)]">{x.label}</span>
      <Meter value={x.have} max={Math.max(x.total, 1)} tone={full ? "good" : hard ? "warn" : "blue"} size="sm" label={`${x.label}: ${x.have} από ${x.total}`} />
      <span className="justify-self-end tabular-nums text-eu-ink text-[length:var(--fs-11)]">{num(x.have)}/{num(x.total)}</span>
      <span className={`text-wrap leading-tight ${hard ? "text-[#8a5a0f]" : "text-eu-ink-3"} text-[length:var(--fs-10)]`}>{!full && x.total > 0 ? `${num(lack)} ${x.miss}` : ""}</span>
    </li>
  );
}

/** Κάτι που σταματά το αρχείο, με την πρόταση: ό,τι δεν είναι απαραίτητο αγνοείται με ένα τικ, ο χρήστης διαλέγει. */
function StopRow({ s, on, can, toggle }: { s: Stop; on: boolean; can: boolean; toggle: () => void }) {
  const body = (
    <span className="grid min-w-0 text-wrap leading-snug">
      <span className="font-semibold text-eu-ink text-[length:var(--fs-12)]">{s.title}{s.samples.length > 0 && <span className={`font-normal ${tiny}`} title={s.samples.join(", ")}> · {s.samples.join(", ")}{s.n > s.samples.length ? "…" : ""}</span>}</span>
      {(s.ignore || s.fix) && <span className="text-eu-ink-2 text-[length:var(--fs-10)]">{s.ignore && <><b className="font-semibold text-eu-blue">Αν το αγνοήσεις:</b> {s.ignore}</>}{s.ignore && s.fix ? " · " : ""}{s.fix && <span className="text-[#8a5a0f]">{s.fix}</span>}</span>}
    </span>
  );
  if (!s.ignore) return <li className="grid grid-cols-[0.875rem_minmax(0,1fr)] gap-1.5 border-t border-eu-line bg-[#fdecea] px-1.5 py-1 first:border-t-0"><CircleAlert className="mt-0.5 size-3 text-[#b3261e]" aria-hidden />{body}</li>;
  return (
    <li className="border-t border-eu-line first:border-t-0">
      <label className={`grid cursor-pointer grid-cols-[0.875rem_minmax(0,1fr)] gap-1.5 px-1.5 py-1 transition-colors duration-150 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-eu-blue/40 ${on ? "bg-eu-chip" : "bg-white hover:bg-eu-surface"} ${can ? "" : "cursor-default"}`}>
        <input type="checkbox" checked={on} disabled={!can} onChange={toggle} className="mt-0.5 size-3 accent-eu-blue outline-none" aria-label={`Αγνόησε: ${s.title}`} />
        {body}
      </label>
    </li>
  );
}

function Pic({ src, alt }: { src: string; alt: string }) {
  const [bad, setBad] = useState(false);
  if (bad) return <span className={`grid justify-items-center gap-1 text-center ${tiny}`}><ImageOff className="size-6" aria-hidden />Δεν ανοίγει</span>;
  // eslint-disable-next-line @next/next/no-img-element -- διεύθυνση του προμηθευτή, όχι από τις επιτρεπτές του next/image
  return <img src={src} alt={alt} referrerPolicy="no-referrer" loading="lazy" decoding="async" onError={() => setBad(true)} className="max-h-full max-w-full object-contain" />;
}

/**
 * **Η πηγή ενός προμηθευτή που στέλνει μόνος του** (XML ή Keyvoto): δεν υπάρχει αρχείο με ιστορικό, μόνο το ίδιο το
 * περιεχόμενο. Ίδια εικόνα με το παράθυρο του αρχείου, χωρίς τις καρτέλες που δεν έχουν νόημα εδώ.
 */
export function SourcePreview({ feedId, title, sub, onClose }: { feedId: string; title: string; sub: string; onClose: () => void }) {
  const [raw, setRaw] = useState<RawResult | null>(null);
  useEffect(() => {
    let on = true;
    fileRaw({ name: title, jobId: null, draftId: null, feedId }).then((r) => on && setRaw(r)).catch(() => on && setRaw({ note: "Η πηγή δεν διαβάστηκε. Κλείσε και δοκίμασε ξανά." }));
    return () => { on = false; };
  }, [feedId, title]);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent showCloseButton={false} data-help="suppliers.source" className="eu-admin flex max-h-[92dvh] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden rounded-2xl bg-white p-0 text-eu-ink sm:max-w-[58rem]">
        <div className="flex shrink-0 items-center gap-3 border-b border-eu-line px-3 py-1.5">
          <div className="grid min-w-0 flex-1">
            <DialogTitle className="m-0 truncate font-semibold text-eu-ink text-[length:var(--fs-13)]">{title}</DialogTitle>
            <DialogDescription className={`m-0 truncate ${tiny}`}>{sub}</DialogDescription>
          </div>
          <DialogClose className={line}>Κλείσιμο</DialogClose>
        </div>
        <div className="min-h-0 overflow-y-auto px-3 py-2 [scrollbar-gutter:stable] [scrollbar-width:thin]">
          {raw ? ("view" in raw ? <Raw v={raw.view} fileName={title} /> : <p className={`m-0 py-10 text-center ${tiny}`}>{raw.note}</p>)
            : <p role="status" className={`m-0 flex items-center justify-center gap-2 py-10 ${tiny}`}><Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />Διαβάζω την πηγή…</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * **Τι λείπει, και τι του γράφω.** Ο χειριστής βλέπει κενά κελιά αλλά δεν ξέρει αν είναι δύο ή δύο χιλιάδες, ούτε πώς
 * να το πει. Εδώ μετρημένα σε όλη την πηγή, και από κάτω έτοιμο το μήνυμα: η μισή δουλειά του αιτήματος γίνεται εδώ.
 */
/** ό,τι χρειάζεται το φύλλο και το email: ποιο αρχείο, και σε ποιο αίτημα θα μπει το μήνυμα */
type Ask = { name: string; jobId: string | null; draftId: string | null; feedId: string | null; requestId: string | null };

function Gaps({ v, fileName, ask }: { v: RawView; fileName: string; ask?: Ask }) {
  const [said, setSaid] = useState(false), [show, setShow] = useState(false);
  const [links, setLinks] = useState<LinkCheck | null>(null), [busy, setBusy] = useState(false);
  const line = links && linksLine(links);
  const text = askText(fileName, v, line ? [line] : []);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setSaid(true); setTimeout(() => setSaid(false), 2500); } catch { setShow(true); } };
  const all = v.gaps.filter((g) => g.all).length;
  return (
    <section data-help="suppliers.file.gaps" className="grid gap-1.5 rounded-lg border border-[#e4c98a] bg-[#fdf9ef] p-2.5">
      <p className="m-0 flex items-start gap-1.5 font-semibold text-eu-ink text-[length:var(--fs-12)]"><CircleAlert className="mt-0.5 size-3.5 shrink-0 text-[#c9861a]" aria-hidden />Τι λείπει και μας χρειάζεται{all > 0 ? ` · ${num(all)} ${all === 1 ? "πεδίο ήρθε κενό παντού" : "πεδία ήρθαν κενά παντού"}` : ""}</p>
      <ul className="m-0 grid list-none gap-0.5 p-0">
        {v.gaps.map((g) => (
          <li key={g.head} className="m-0 text-eu-ink text-[length:var(--fs-11)]">
            <b className="font-semibold">«{g.head}»</b>{g.role && <span className="ml-1 rounded-full bg-[#f3e4c2] px-1.5 py-px font-bold text-[#8a5a0f] text-[length:var(--fs-9)]">{g.role}</span>}{g.all ? <> — κενό σε <b className="tabular-nums">όλα</b> τα {num(g.of)} προϊόντα</> : <> — λείπει από <b className="tabular-nums">{num(g.empty)}</b> από τα {num(g.of)}</>}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void copy()} className={solid}>{said ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}{said ? "Αντιγράφηκε" : "Αντίγραψε το μήνυμα για τον προμηθευτή"}</button>
        <button type="button" onClick={() => setShow((x) => !x)} className={`${tiny} font-semibold text-eu-blue underline-offset-2 hover:underline ${focusRing}`}>{show ? "Κρύψ' το" : "Δες τι λέει"}</button>
        {v.photos.length > 0 && !links && <button type="button" disabled={busy} onClick={() => { setBusy(true); void fileLinks(v.photos).then(setLinks).finally(() => setBusy(false)); }} className={`${tiny} font-semibold text-eu-blue underline-offset-2 hover:underline disabled:opacity-60 ${focusRing}`}>{busy ? "Δοκιμάζω τις φωτογραφίες…" : `Δοκίμασε αν ανοίγουν οι φωτογραφίες (${num(v.photos.length)})`}</button>}
      </div>
      {ask && <Send ask={ask} text={text} bad={links?.bad ?? []} />}
      {links && <p className={`m-0 ${links.bad.length ? "font-semibold text-eu-ink" : ""} text-[length:var(--fs-11)]`}>{links.bad.length
        ? <>Από {num(links.tried)} φωτογραφίες που δοκιμάσαμε, <b className="tabular-nums">{num(links.bad.length)}</b> δεν ανοίγουν — το κελί είναι γεμάτο, η διεύθυνση νεκρή: {links.bad.slice(0, 3).map((b) => `${b.url.split("/").pop()} (${b.why})`).join(", ")}{links.bad.length > 3 ? " …" : ""}. Μπήκε και στο μήνυμα.</>
        : <>Δοκιμάσαμε {num(links.tried)} φωτογραφίες και ανοίγουν όλες.</>}</p>}
      {v.skipped > 0 && <p className={`m-0 ${tiny}`}>Άλλα {num(v.skipped)} πεδία του αρχείου ήρθαν κενά, αλλά δεν τα ζητάμε: δεν αντιστοιχούν σε κανένα χαρακτηριστικό που χρησιμοποιούμε.</p>}
      {show && <pre className="m-0 whitespace-pre-wrap rounded-lg border border-eu-line bg-white p-2 font-sans text-eu-ink text-[length:var(--fs-11)] leading-snug">{text}</pre>}
    </section>
  );
}

/**
 * **Το φύλλο των εκκρεμοτήτων.** Το μήνυμα λέει τι λείπει· το Excel το δείχνει ανά προϊόν και γεμίζει με το χέρι του
 * προμηθευτή. Η αποστολή περνά από το αίτημά του, ώστε να μείνει στη συνομιλία και να σέβεται τον διακόπτη αποστολής.
 */
function Send({ ask, text, bad }: { ask: Ask; text: string; bad: LinkCheck["bad"] }) {
  const [busy, setBusy] = useState<"" | "file" | "mail">(""), [sure, setSure] = useState(false), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const ref = { name: ask.name, jobId: ask.jobId, draftId: ask.draftId, feedId: ask.feedId };
  const grab = async () => {
    setBusy("file"); setMsg(null);
    try {
      const r = await gapsFile(ref, bad);
      if ("note" in r) { setMsg({ ok: false, text: r.note }); return; }
      const a = document.createElement("a");
      a.href = `data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,${r.b64}`;
      a.download = r.name; a.click();
      setMsg({ ok: true, text: `${num(r.rows)} προϊόντα, ${num(r.fields)} στήλες να γεμίσει.` });
    } catch { setMsg({ ok: false, text: "Το φύλλο δεν φτιάχτηκε. Δοκίμασε ξανά." }); } finally { setBusy(""); }
  };
  const send = async () => {
    setBusy("mail"); setSure(false); setMsg(null);
    try {
      const r = await gapsSend(ask.requestId!, ref, text, bad);
      setMsg(r.ok ? { ok: true, text: r.warning ?? "Έφυγε, με το Excel συνημμένο. Το μήνυμα μπήκε και στη συνομιλία του αιτήματος." } : { ok: false, text: r.error });
    } catch { setMsg({ ok: false, text: "Το email δεν έφυγε. Δοκίμασε ξανά." }); } finally { setBusy(""); }
  };
  return (
    <div data-help="suppliers.file.gaps-excel" className="grid gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={!!busy} onClick={() => void grab()} className={line}>{busy === "file" ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden /> : <Download className="size-3.5" aria-hidden />}Excel με τα προϊόντα που λείπουν</button>
        {ask.requestId && !sure && <button type="button" disabled={!!busy} onClick={() => setSure(true)} className={line}>{busy === "mail" ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden /> : <Mail className="size-3.5" aria-hidden />}Στείλ' το στον προμηθευτή</button>}
      </div>
      {sure && (
        <p className="m-0 flex flex-wrap items-center gap-2 rounded-lg border border-[#e4c98a] bg-white px-2 py-1.5 text-eu-ink text-[length:var(--fs-11)]">
          <span className="min-w-0 flex-1">Φεύγει email στις επαφές του προμηθευτή, με το μήνυμα από πάνω και το Excel συνημμένο. Μπαίνει και στη συνομιλία του αιτήματος.</span>
          <button type="button" autoFocus onClick={() => void send()} className={solid}>Στείλ' το</button>
          <button type="button" onClick={() => setSure(false)} className={line}>Άκυρο</button>
        </p>
      )}
      {msg && <p role="status" className={`m-0 font-semibold text-[length:var(--fs-11)] ${msg.ok ? "text-eu-ink" : "text-[#b3261e]"}`}>{msg.text}</p>}
    </div>
  );
}

/**
 * **Η πηγή όπως μας ήρθε.** Δύο τρόποι για το ίδιο πράγμα: πίνακας σαν το Excel του προμηθευτή, ή ένα προϊόν τη φορά
 * όταν οι στήλες είναι δεκάδες — στο XML ένας πίνακας 60 στηλών δεν διαβάζεται από κανέναν.
 */
function Raw({ v, fileName, ask }: { v: RawView; fileName: string; ask?: Ask }) {
  const [one, setOne] = useState(v.wide), [at, setAt] = useState(0);
  const i = Math.min(at, Math.max(0, v.rows.length - 1)), row = v.rows[i] ?? [];
  // ο πίνακας κόβεται στο πλάτος της οθόνης· το «ένα-ένα» τα δείχνει όλα, γιατί ο χώρος του είναι κάθετος
  const tcols = v.cols.slice(0, RAW_COLS), hidden = one ? v.moreCols : v.moreCols + v.cols.length - tcols.length;
  const nav = `grid size-6 place-items-center rounded-full border border-eu-line bg-white text-eu-ink hover:bg-eu-surface disabled:opacity-40 ${focusRing}`;
  const filled = row.filter(Boolean).length;
  return (
    <div data-help="suppliers.file.raw" className="grid gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="m-0 text-eu-ink text-[length:var(--fs-11)]"><b className="font-semibold tabular-nums">{num(v.total)}</b> {v.total === 1 ? "προϊόν" : "προϊόντα"} · δείχνω {v.rows.length === 1 ? "το πρώτο" : `τα πρώτα ${num(v.rows.length)}`}{hidden > 0 ? ` · ${num((one ? v.cols.length : tcols.length))} από ${num(v.cols.length + v.moreCols)} στήλες` : ` · ${num(v.cols.length)} ${v.cols.length === 1 ? "στήλη" : "στήλες"}`}</p>
        <div role="group" aria-label="Πώς το βλέπεις" className="ml-auto flex rounded-full bg-eu-surface p-0.5">
          {([[false, "Πίνακας", Table2], [true, "Ένα-ένα", Rows3]] as const).map(([k, text, Icon]) => (
            <button key={text} type="button" aria-pressed={one === k} onClick={() => setOne(k)} className={`${small} min-h-6 px-2.5 ${one === k ? "bg-white text-eu-ink shadow-sm" : "text-eu-ink-3 hover:text-eu-ink"}`}><Icon className="size-3.5" aria-hidden />{text}</button>
          ))}
        </div>
      </div>
      <p className={`m-0 ${tiny}`}>{v.note}</p>
      {v.gaps.length > 0 && <Gaps v={v} fileName={fileName} ask={ask} />}
      {v.rows.length === 0 ? <p className={`m-0 py-8 text-center ${tiny}`}>Η πηγή έχει επικεφαλίδες αλλά καμία γραμμή προϊόντος.</p> : one ? (
        <div className="grid gap-1.5">
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Προηγούμενο" disabled={v.rows.length < 2} onClick={() => setAt((x) => (x - 1 + v.rows.length) % v.rows.length)} className={nav}><ChevronLeft className="size-4" aria-hidden /></button>
            <span className="tabular-nums text-eu-ink text-[length:var(--fs-11)]">Προϊόν {num(i + 1)} από {num(v.rows.length)} · {num(filled)} {filled === 1 ? "πεδίο συμπληρωμένο" : "πεδία συμπληρωμένα"}</span>
            <button type="button" aria-label="Επόμενο" disabled={v.rows.length < 2} onClick={() => setAt((x) => (x + 1) % v.rows.length)} className={nav}><ChevronRight className="size-4" aria-hidden /></button>
          </div>
          <dl className="m-0 grid grid-cols-[minmax(0,13rem)_minmax(0,1fr)] overflow-hidden rounded-lg border border-eu-line text-[length:var(--fs-11)]">
            {v.cols.map((c, k) => (
              <div key={k} className="col-span-2 grid grid-cols-subgrid border-t border-eu-line first:border-t-0">
                <dt className="bg-eu-surface px-2 py-0.5 text-eu-ink-3">{c.ref ? <span className="mr-1 font-bold tabular-nums text-eu-muted">{c.ref}</span> : null}{c.head}</dt>
                <dd className={`m-0 whitespace-pre-line px-2 py-0.5 [overflow-wrap:anywhere] ${row[k] ? "text-eu-ink" : "text-eu-muted"}`}>{row[k] || (c.empty === v.total && v.total > 0 ? "— κενό σε όλα τα προϊόντα" : "— κενό")}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-eu-line">
          <table className="w-full border-collapse text-left text-[length:var(--fs-10)]">
            <thead>
              <tr className="bg-eu-surface">
                <th scope="col" className="w-8 border-b border-eu-line px-1.5 py-1 text-center font-bold text-eu-muted">#</th>
                {tcols.map((c, k) => <th key={k} scope="col" className="border-b border-l border-eu-line px-1.5 py-1 align-bottom font-semibold text-eu-ink"><span className="grid">{c.ref && <span className="font-bold tabular-nums text-eu-muted">{c.ref}</span>}<span className="line-clamp-2 leading-tight">{c.head}</span></span></th>)}
              </tr>
            </thead>
            <tbody>
              {v.rows.map((r, k) => (
                <tr key={k} className="even:bg-eu-surface/60">
                  <td className="border-b border-eu-line px-1.5 py-1 text-center tabular-nums text-eu-muted">{k + 1}</td>
                  {tcols.map((_, c) => <td key={c} className={`max-w-[14rem] truncate border-b border-l border-eu-line px-1.5 py-1 ${r[c] ? "text-eu-ink" : "text-eu-muted"}`} title={r[c] || undefined}>{r[c] || "—"}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {hidden > 0 && <p className={`m-0 ${tiny}`}>Δεν δείχνω {num(hidden)} ακόμη {hidden === 1 ? "στήλη" : "στήλες"}{one ? "" : " — στο «Ένα-ένα» τις βλέπεις σχεδόν όλες"}. Όλες μαζί φαίνονται στην αντιστοίχιση στηλών του οδηγού.</p>}
    </div>
  );
}

/** Το προϊόν όπως βγαίνει από μια γραμμή του αρχείου: ό,τι θα δει ο πελάτης, και τι λείπει ακόμη. */
function Product({ prods, mode, total }: { prods: Prod[]; mode: FileDetail["mode"]; total: number }) {
  const [at, setAt] = useState(0), [pic, setPic] = useState(0);
  if (!prods.length) return <p data-help="suppliers.file.product" className={`m-0 py-8 text-center ${tiny}`}>{mode === "own" ? "Δικό μας αρχείο: τα είδη του είναι ήδη στο SoftOne, δεν έχει προεπισκόπηση" : "Δεν διαβάστηκε κανένα προϊόν από το αρχείο"}</p>;
  const p = prods[Math.min(at, prods.length - 1)], shown = p.images[Math.min(pic, p.images.length - 1)], go = (i: number) => { setAt((i + prods.length) % prods.length); setPic(0); };
  const nav = `grid size-6 place-items-center rounded-full border border-eu-line bg-white text-eu-ink hover:bg-eu-surface disabled:opacity-40 ${focusRing}`;
  return (
    <div data-help="suppliers.file.product" className="grid gap-2">
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Προηγούμενο προϊόν" disabled={prods.length < 2} onClick={() => go(at - 1)} className={nav}><ChevronLeft className="size-4" aria-hidden /></button>
        <span className="tabular-nums text-eu-ink text-[length:var(--fs-11)]">Προϊόν {num(at + 1)} από {num(prods.length)}{total > prods.length ? ` (τα πρώτα από ${num(total)})` : ""} · γραμμή {num(p.rowNo)} του αρχείου</span>
        <button type="button" aria-label="Επόμενο προϊόν" disabled={prods.length < 2} onClick={() => go(at + 1)} className={nav}><ChevronRight className="size-4" aria-hidden /></button>
        {p.fresh != null && <span className={`ml-auto rounded-full px-2 py-0.5 font-bold text-[length:var(--fs-10)] ${p.fresh ? "bg-eu-chip text-eu-blue" : "bg-eu-surface-2 text-eu-ink-2"}`}>{p.fresh ? "Νέο είδος" : "Υπάρχει ήδη, ενημερώνεται"}</span>}
      </div>
      <div className="grid grid-cols-[11rem_minmax(0,1fr)] gap-4">
        <div className="grid content-start gap-2">
          <div className="grid aspect-square place-items-center overflow-hidden rounded-lg border border-eu-line bg-white p-2">{shown ? <Pic key={shown} src={shown} alt={p.title} /> : <span className={`grid justify-items-center gap-1 ${tiny}`}><ImageOff className="size-6" aria-hidden />Χωρίς φωτογραφία</span>}</div>
          {p.images.length > 1 && <div className="flex flex-wrap gap-1.5">{p.images.map((u, i) => <button key={u} type="button" aria-label={`Φωτογραφία ${i + 1}`} aria-pressed={i === pic} onClick={() => setPic(i)} className={`grid size-10 place-items-center overflow-hidden rounded-md border bg-white p-0.5 ${i === pic ? "border-eu-blue" : "border-eu-line"} ${focusRing}`}><Pic src={u} alt="" /></button>)}</div>}
        </div>
        <div className="grid content-start gap-1">
          {p.brand && <p className={`m-0 font-bold uppercase ${tiny}`}>{p.brand}</p>}
          <h4 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-13)] leading-snug">{p.title}</h4>
          <p className={`m-0 ${tiny}`}>{p.category || "Χωρίς κατηγορία"}</p>
          <p className="m-0 flex flex-wrap items-baseline gap-x-2">{p.price != null ? <><span className="font-heading font-bold tabular-nums text-eu-ink text-[length:var(--fs-15)]">{fmtEur(p.price)}</span><span className={tiny}>{p.priceFrom}</span></> : <span className="font-semibold text-[#8a5a0f] text-[length:var(--fs-12)]">Χωρίς τιμή: δεν θα πωλείται</span>}</p>
          {p.desc ? <p className="m-0 text-eu-ink-2 text-[length:var(--fs-11)] leading-snug">{p.desc}</p> : <p className={`m-0 ${tiny}`}>Χωρίς περιγραφή</p>}
          {p.specs.length > 0 && <dl className="m-0 grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] overflow-hidden rounded-lg border border-eu-line text-[length:var(--fs-11)]">{p.specs.map(([k, v]) => <div key={k} className="col-span-2 grid grid-cols-subgrid border-t border-eu-line first:border-t-0"><dt className="bg-eu-surface px-2 py-0.5 text-eu-ink-3">{k}</dt><dd className="m-0 px-2 py-0.5 text-eu-ink">{v}</dd></div>)}</dl>}
          {p.problem && <p className="m-0 flex items-start gap-1.5 rounded-lg bg-[#fdecea] px-2.5 py-1.5 text-[#b3261e] text-[length:var(--fs-11)]"><CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden /><span className="text-eu-ink">Δεν περνά: {p.problem}</span></p>}
          {p.missing.length > 0 ? <p className="m-0 flex items-start gap-1.5 rounded-lg bg-[#fdf3dc] px-2.5 py-1.5 text-[#8a5a0f] text-[length:var(--fs-11)]"><CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden /><span>Το αρχείο δεν δίνει: <b className="font-semibold">{p.missing.join(", ")}</b></span></p>
            : <p className="m-0 flex items-center gap-1.5 text-eu-ink text-[length:var(--fs-11)]"><CircleCheck className="size-3.5 text-eu-green" aria-hidden />Το αρχείο δίνει όλα όσα χρειάζεται</p>}
        </div>
      </div>
    </div>
  );
}
