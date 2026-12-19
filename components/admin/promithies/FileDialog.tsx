"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Circle, CircleAlert, CircleCheck, Clock, Eye, History, ImageOff, Loader2, RotateCcw, Wand2, type LucideIcon } from "lucide-react";
import { fileDetail, fileIgnore, fileRestore } from "@/app/admin/(shell)/promithies/actions";
import { btn, fmtEur, focusRing, Meter } from "@/components/synergaton/ui";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { FileDetail, Need, Prod, Stop } from "@/lib/suppliers/file-detail-core";
import type { FileRow } from "@/lib/suppliers/overview";
import type { Kind } from "@/lib/suppliers/overview-core";
import { VIA } from "./ui";

/**
 * Το παράθυρο ενός αρχείου εισαγωγής: τι δίνει για κάθε είδος, τι το σταματά και τι προτείνουμε να αγνοηθεί, το ιστορικό
 * των προσπαθειών, και ένα προϊόν όπως βγαίνει από τις γραμμές του. Η αγνόηση δεν εκτελεί τίποτα: αλλάζει μόνο την προσπάθεια.
 */
export type FileView = "history" | "product";
const tiny = "text-eu-ink-3 text-[length:var(--fs-10)]";
const label = "m-0 font-bold text-eu-ink-3 text-[length:var(--fs-10)]";
const small = `inline-flex min-h-7 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 font-semibold text-[length:var(--fs-11)] transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 ${focusRing}`;
const solid = `${small} bg-eu-navy text-white hover:bg-eu-blue`;
const line = `${small} border border-eu-blue bg-white text-eu-blue hover:bg-eu-chip`;
const num = (n: number) => n.toLocaleString("el-GR");
/** προεπιλεγμένα: όσα προτείνουμε να αγνοηθούν χωρίς να χάνεται κάτι */
const pre = (x: FileDetail) => new Set(x.stops.filter((s) => s.ignore && s.pre).map((s) => s.id));
const DOT: Record<Kind, [LucideIcon, string]> = { done: [CircleCheck, "text-eu-green"], now: [Clock, "text-[#4f6696]"], stuck: [CircleAlert, "text-[#b3261e]"], todo: [Circle, "text-eu-muted"] };

export function FileDialog({ file, view, canImport, onView, onClose }: { file: FileRow; view: FileView; canImport: boolean; onView: (v: FileView) => void; onClose: () => void }) {
  const router = useRouter();
  const [d, setD] = useState<FileDetail | null>(null), [err, setErr] = useState(""), [done, setDone] = useState(""), [pick, setPick] = useState<Set<string>>(new Set()), [busy, start] = useTransition();
  const take = (x: FileDetail) => { setD(x); setPick(pre(x)); };
  const { name, jobId, draftId } = file.ref;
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
            {([["history", "Ιστορικό και λύσεις", History], ["product", "Προϊόν από το αρχείο", Eye]] as const).map(([k, text, Icon]) => (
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
          {d && view === "product" && <Product prods={d.prods} mode={d.mode} total={d.total} />}
          {err && <p role="alert" className="m-0 mt-2 font-semibold text-[#b3261e] text-[length:var(--fs-11)]">{err}</p>}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-eu-line bg-eu-surface px-3 py-1.5">
          <button type="button" onClick={() => onView(view === "history" ? "product" : "history")} className={line}>{view === "history" ? <><Eye className="size-3.5" aria-hidden />Δες ένα προϊόν από το αρχείο</> : <><History className="size-3.5" aria-hidden />Πίσω στο ιστορικό</>}</button>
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
