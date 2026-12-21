"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Check, ChevronDown, Download, Eye, FileSpreadsheet, ImageOff, ListChecks, Loader2, Lightbulb, Pencil, Send, Sparkles, User, type LucideIcon } from "lucide-react";
import { testAnswer, testColumn, testEvery, testHeader, testPhotos, testPlain, testSheet, testSubmit, testUndo } from "@/app/promitheftes/actions";
import { btn, Callout, Card, focusRing } from "@/components/synergaton/ui";
import { inputCls } from "@/components/synergaton/wizard";
import { sx } from "@/components/ui/sx";
import { COLUMN_OPTIONS } from "@/lib/suppliers/check";
import { EVERY, products } from "@/lib/suppliers/core";
import type { Trial, Which } from "@/lib/suppliers/trials";
import { Answers, CellTag, GroupCard, type Answerer } from "./Findings";
import { euro, Photo } from "./ProductPreview";

type State = "sent" | "ready" | "fix" | "ask";
const LOOK: Record<State, { icon: LucideIcon; cls: string; bar: string; label: string; aria: string }> = {
  ready: { icon: Check, cls: "border-[#b9dcc7] bg-[#e8f4ec] text-[#17623a]", bar: "bg-[#2e9e62]", label: "Έτοιμα", aria: "έτοιμο" },
  fix: { icon: Pencil, cls: "border-[#f1dcb0] bg-[#fdf3e1] text-[#7a4f0d]", bar: "bg-[#e0a22b]", label: "Με πρόταση", aria: "έχει πρόταση διόρθωσης" },
  ask: { icon: User, cls: "border-[#f5c6c1] bg-[#fdecea] text-[#b3261e]", bar: "bg-[#d1453b]", label: "Θέλουν εσάς", aria: "θέλει απόφασή σας" },
  sent: { icon: Send, cls: "border-[#cfdaf0] bg-eu-chip text-eu-blue", bar: "bg-eu-blue", label: "Στάλθηκαν", aria: "το έχετε στείλει" },
};
const ORDER: State[] = ["sent", "ready", "fix", "ask"];
const h2 = "m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-20)]";
const n = (x: number) => x.toLocaleString("el-GR");
const names = (c: { head: string; cell: string }[]) => `${c.slice(0, 6).map((x) => `«${x.head || x.cell}»`).join(", ")}${c.length > 6 ? " και άλλες" : ""}`;

/** Ένα προϊόν του αρχείου ανά τετράγωνο· σε μεγάλα αρχεία μία μπάρα με τις ίδιες ομάδες. */
function Squares({ squares, feed, href }: { squares: Trial["squares"]; feed: boolean; href: (r: number) => string }) {
  const name = (r: number) => (feed ? `Προϊόν ${r}` : `Γραμμή ${r + 1}`);
  const count = (s: State) => squares.filter((x) => x.s === s).length, parts = ORDER.map((s) => ({ s, c: count(s) })).filter((x) => x.c);
  const bars = parts.map(({ s, c }) => ({ s, x: sx({ flexGrow: c }) }));
  return (
    <div className="grid gap-3">
      {squares.length <= 60 ? (
        <ul aria-label="Ένα προϊόν ανά τετράγωνο" className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5 p-0 md:grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))]">{squares.map(({ r, s }) => { const L = LOOK[s]; return <li key={r}><Link href={href(r)} prefetch={false} title={`${name(r)}: ${L.aria}`} aria-label={`${name(r)}: ${L.aria}. Δείτε το προϊόν`} className={`grid aspect-square w-full place-items-center rounded-lg border transition-transform duration-150 hover:scale-105 motion-reduce:transition-none ${focusRing} ${L.cls}`}><L.icon className="size-4" aria-hidden /></Link></li>; })}</ul>
      ) : (
        <div role="img" aria-label={parts.map(({ s, c }) => `${LOOK[s].label} ${n(c)}`).join(", ")} className="flex h-6 gap-0.5 overflow-hidden rounded-lg">{bars.map(({ s, x }) => <span key={s} className={`min-w-1.5 basis-0 ${LOOK[s].bar} ${x.className}`}>{x.node}</span>)}</div>
      )}
      <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0">{parts.map(({ s, c }) => { const L = LOOK[s]; return <li key={s} className="flex items-center gap-2 text-eu-ink-2 text-[length:var(--fs-15)]"><span className={`grid size-6 place-items-center rounded-md border ${L.cls}`}><L.icon className="size-3.5" aria-hidden /></span>{L.label} <b className="tabular-nums text-eu-ink">{n(c)}</b></li>; })}</ul>
    </div>
  );
}

export function TestBoard({ t, base }: { t: Trial; base: string }) {
  const router = useRouter(), url = `${base}/aitima/${t.requestId}/dokimi/${t.id}`;
  const [busy, start] = useTransition(), [doing, setDoing] = useState<string | null>(null), [err, setErr] = useState<string | null>(null), [said, setSaid] = useState("");
  const [note, setNote] = useState(""), [done, setDone] = useState<number | null>(null), [header, setHeader] = useState(String(t.headerRow + 1)), [photos, setPhotos] = useState(t.photosLeft);
  const errRef = useRef<HTMLDivElement>(null);
  const run = (key: string, fn: () => Promise<{ ok: true; count?: number } | { ok: false; error: string }>, ok: string, then?: (r: { count?: number }) => void) => {
    setDoing(key); setErr(null);
    start(async () => { const r = await fn(); if (r.ok) { setSaid(ok); then?.(r); } else { setErr(r.error); requestAnimationFrame(() => errRef.current?.focus()); } setDoing(null); });
  };
  const go: Answerer = (which: Which, act, text) => run(`${which.sure ? "sure" : which.group ?? which.ids?.[0]}:${act}`, () => testAnswer(t.id, which, act, text), "Η απάντησή σας γράφτηκε.");

  // οι σύνδεσμοι φωτογραφιών ελέγχονται αφού ανοίξει η σελίδα, λίγοι τη φορά
  useEffect(() => {
    if (!t.photosLeft || !t.open) return;
    let on = true;
    void (async () => { for (let left = t.photosLeft; on && left > 0;) { const r = await testPhotos(t.id).catch(() => ({ left: 0 })); left = r.left < left ? r.left : 0; if (on) setPhotos(left); } if (on) router.refresh(); })();
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- μία φορά ανά δοκιμή
  }, [t.id]);

  const ask = t.groups.filter((g) => g.level === "ask"), fix = t.groups.filter((g) => g.level === "fix"), tips = t.groups.filter((g) => g.level === "tip"), left = t.total - t.ready;
  const sum = (a: typeof ask) => a.reduce((x, g) => x + g.n, 0), known = t.columns.filter((c) => c.key !== "ignore").length, unsure = t.columns.filter((c) => c.unsure), lost = unsure.filter((c) => c.key === "ignore"), columns = [...unsure, ...t.columns.filter((c) => !c.unsure)];
  const shared = { go, busy, doing, readOnly: !t.open };
  const list = (title: string, sub: string, gs: typeof ask, action?: React.ReactNode) => gs.length > 0 && (
    <Card className="overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-eu-line p-4 sm:px-6"><div className="grid gap-0.5"><h2 className={h2}>{title}</h2><p className="m-0 text-eu-ink-3 text-[length:var(--fs-15)]">{sub}</p></div>{action}</div><ul className="m-0 list-none p-0">{gs.map((g) => <GroupCard key={`${g.key}:${g.lines[0].id}`} g={g} {...shared} />)}</ul></Card>
  );

  const col = t.feed ? "πεδίο" : "στήλη", sheets = t.sheets.filter((s) => s.rows || s.name === t.sheet);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
      <p role="status" className="sr-only">{said && `${said} ${t.ready} από τα ${t.total} είναι έτοιμα.`}</p>
      <div className="grid min-w-0 gap-4">
        {err && <div ref={errRef} tabIndex={-1} className="outline-none"><Callout tone="bad" title={err} /></div>}
        {t.problem ? (
          <Callout tone="warn" title={t.problem === "no-key" ? `Δεν βρήκαμε ${col} με barcode ή κωδικό μοντέλου` : t.feed ? "Δεν βρήκαμε προϊόντα στο XML" : "Δεν βρήκαμε προϊόντα σε αυτό το φύλλο"} action={<><a href={`/api/promitheftes/excel?id=${t.requestId}`} className={btn("secondary", "sm")}><Download className="size-4" aria-hidden />Excel με τα προϊόντα σας</a>{t.open && <button type="button" disabled={busy} onClick={() => run("plain", () => testPlain(t.id), "Το αρχείο μπήκε στο αίτημα.", () => router.push(`${base}/aitima/${t.requestId}`))} className={btn("ghost", "sm")}>{doing === "plain" && <Loader2 className="size-4 animate-spin" aria-hidden />}Στείλτε το χωρίς έλεγχο</button>}</>}>
            <p>{t.feed ? "Δείξτε μας από κάτω ποιο πεδίο το έχει. Αν δεν υπάρχει στο XML σας, συμπληρώστε το δικό μας Excel." : <>{sheets.length > 1 ? "Διαλέξτε άλλο φύλλο, ή δείξτε μας από κάτω ποια στήλη το έχει." : "Δείξτε μας από κάτω ποια στήλη το έχει, ή σε ποια γραμμή είναι οι τίτλοι."} Χρειαζόμαστε κάθε προϊόν σε μία γραμμή. Αν τα δικά σας είναι σε στήλες, είναι πιο εύκολο να συμπληρώσετε το δικό μας Excel.</>}</p>
          </Callout>
        ) : (
          <Card className="grid gap-4 p-4 sm:p-4">
            <div className="grid gap-1">
              <p className="m-0 font-heading font-extrabold tabular-nums text-eu-ink text-[length:var(--fs-28)] leading-tight">{n(t.ready)} από τα {n(t.total)} έτοιμα</p>
              <p className="m-0 max-w-[65ch] text-eu-ink-2 text-[length:var(--fs-16)]">{t.ready === t.total ? "Όλα μπορούν να ανέβουν." : [t.fix ? `${t.fix === 1 ? "Ένα γίνεται έτοιμο" : `${n(t.fix)} γίνονται έτοιμα`} αν δεχτείτε τις προτάσεις μας.` : "", t.ask ? `${t.ask === 1 ? "Ένα χρειάζεται" : `${n(t.ask)} χρειάζονται`} κάτι που μόνο εσείς ξέρετε.` : ""].filter(Boolean).join(" ")}{t.total > t.known ? ` ${t.total - t.known === 1 ? "Ένα είναι νέο" : `${n(t.total - t.known)} είναι νέα`} για το euronics.gr.` : ""}</p>
            </div>
            <Squares squares={t.squares} feed={t.feed} href={(r) => `${url}/proion?r=${r + 1}`} />
            {t.open && t.toSend > 0 && <a href="#ypovoli" className={`${btn("primary")} sm:justify-self-start lg:hidden`}><Send className="size-5" aria-hidden />Στείλτε {t.toSend === 1 ? "το έτοιμο" : `τα ${n(t.toSend)} έτοιμα`}</a>}
            {photos > 0 && t.open && <p role="status" className="m-0 flex items-center gap-2 text-eu-ink-3 text-[length:var(--fs-15)]"><Loader2 className="size-4 animate-spin" aria-hidden />Δοκιμάζουμε αν ανοίγουν οι φωτογραφίες. Μένουν {n(photos)}.</p>}
          </Card>
        )}

        {unsure.length > 0 && !t.problem && <Callout tone="info" title={lost.length ? (t.feed ? `Δεν αναγνωρίσαμε ${lost.length === 1 ? "ένα πεδίο" : `${lost.length} πεδία`}` : lost.length === 1 ? "Μία στήλη δεν την αναγνωρίσαμε" : `${lost.length} στήλες δεν τις αναγνωρίσαμε`) : t.feed ? `Διαβάσαμε ${unsure.length === 1 ? "ένα πεδίο" : `${unsure.length} πεδία`} ως χαρακτηριστικά` : unsure.length === 1 ? "Μία στήλη τη διαβάσαμε ως χαρακτηριστικό" : `${unsure.length} στήλες τις διαβάσαμε ως χαρακτηριστικά`} action={<a href="#stiles" onClick={() => { const d = document.getElementById("stiles") as HTMLDetailsElement | null; if (d) d.open = true; }} className={btn("ghost", "sm")}>{lost.length ? "Δείξτε μας τι είναι" : t.feed ? "Δείτε τα πεδία" : "Δείτε τις στήλες"}</a>}><p className="break-words">{names(lost.length ? lost : unsure)}. {lost.length ? (t.feed ? "Μπορείτε να συνεχίσετε και χωρίς αυτά." : "Μπορείτε να συνεχίσετε και χωρίς αυτές.") : t.feed ? "Θα μπουν στη σελίδα του προϊόντος με αυτόν τον τίτλο. Αν κάποιο είναι κάτι άλλο, διορθώστε το." : "Θα μπουν στη σελίδα του προϊόντος με αυτόν τον τίτλο. Αν κάποια είναι κάτι άλλο, διορθώστε την."}</p></Callout>}
        {list(`Θέλουν απόφαση από εσάς (${n(sum(ask))})`, "Δεν μπορούμε να τα μαντέψουμε.", ask)}
        {list(`Προτάσεις διόρθωσης (${n(sum(fix))})`, t.live ? "Αλλάζουν μόνο στο αντίγραφό μας. Διορθώστε τα και στο XML σας, αλλιώς θα ξαναέρθουν λάθος." : "Αλλάζουν μόνο στο αντίγραφό μας, όχι στο αρχείο σας.", fix, t.open && t.sure > 1 && <button type="button" disabled={busy} onClick={() => go({ sure: true }, "take")} className={btn("primary")}>{doing === "sure:take" ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Sparkles className="size-5" aria-hidden />}Δέχομαι τις {n(t.sure)} σίγουρες</button>)}
        {tips.length > 0 && <Card className="overflow-hidden"><h2 className={`${h2} flex items-center gap-2 border-b border-eu-line p-4 sm:px-6`}><Lightbulb className="size-5 shrink-0 text-[#b27a12]" aria-hidden />Για να πουλήσουν περισσότερο</h2><ul className="m-0 list-none p-0">{tips.map((g) => <GroupCard key={g.key} g={g} {...shared} />)}</ul></Card>}
        {!t.problem && !ask.length && !fix.length && <Callout tone="good" title={t.answered ? "Απαντήσατε σε όλα" : "Δεν βρήκαμε λάθη"}>{t.toSend > 0 ? "Μπορείτε να υποβάλετε τα προϊόντα." : "Τα έχετε στείλει όλα."}</Callout>}
        {t.answered > 0 && <Answers answers={t.answers} total={t.answered} undo={(ids) => run("undo", () => testUndo(t.id, ids), "Η απάντηση αναιρέθηκε.")} busy={busy} readOnly={!t.open} />}

        <details id="stiles" open={!!t.problem || lost.length > 0} className="group scroll-mt-4 rounded-2xl border border-eu-line bg-white">
          <summary className={`flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-2 sm:px-6 [&::-webkit-details-marker]:hidden ${focusRing}`}><ListChecks className="size-5 shrink-0 text-eu-blue" aria-hidden /><b className="flex-1 text-eu-ink text-[length:var(--fs-17)]">Πώς διαβάσαμε {t.feed ? "τα πεδία" : "τις στήλες"} σας: {known} από {t.columns.length}</b><ChevronDown className="size-5 text-eu-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden /></summary>
          <div className="grid gap-4 px-4 pb-5 sm:px-6">
            <p className="m-0 max-w-[65ch] text-eu-ink-3 text-[length:var(--fs-15)]">Αν κάτι είναι λάθος, αλλάξτε το εδώ. Την επόμενη φορά θα το θυμόμαστε.</p>
            {sheets.length > 1 && <label className="grid max-w-md gap-1.5 font-bold text-eu-ink text-[length:var(--fs-15)]">Φύλλο του Excel<select value={t.sheet} disabled={busy} onChange={(e) => { const s = e.target.value; setDoing("sheet"); setErr(null); start(async () => { const r = await testSheet(t.id, s); if (r.ok) router.push(`${base}/aitima/${t.requestId}/dokimi/${r.id}`); else setErr(r.error); setDoing(null); }); }} className={inputCls()}>{sheets.map((s) => <option key={s.name} value={s.name}>{s.name} ({products(s.rows)})</option>)}</select></label>}
            {!t.feed && <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run("header", () => testHeader(t.id, Number(header)), "Διαβάσαμε ξανά το αρχείο."); }}>
              <label className="grid gap-1.5 font-bold text-eu-ink text-[length:var(--fs-15)]">Γραμμή με τους τίτλους<input type="number" inputMode="numeric" min={1} max={100} required disabled={!t.open} value={header} onChange={(e) => setHeader(e.target.value)} className={`${inputCls()} max-w-32`} /></label>
              {t.open && Number(header) !== t.headerRow + 1 && <><button type="submit" disabled={busy} className={btn("secondary", "lg")}>{doing === "header" && <Loader2 className="size-4 animate-spin" aria-hidden />}Διαβάστε ξανά</button>{t.answered > 0 && <p className="m-0 self-center text-[#7a4f0d] text-[length:var(--fs-15)]">Οι απαντήσεις σας θα σβηστούν.</p>}</>}
            </form>}
            <ul className="m-0 grid list-none gap-2 p-0">{columns.map((c) => (
              <li key={c.c} className={`grid gap-2 rounded-xl border p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)] sm:items-center ${c.unsure ? "border-[#cfdaf0] bg-eu-chip" : "border-eu-line"}`}>
                <div className="grid min-w-0 gap-1"><p className="m-0 flex flex-wrap items-center gap-2">{c.cell && <CellTag>{c.cell}</CellTag>}<b className="min-w-0 break-words text-eu-ink text-[length:var(--fs-15)]">{c.head || "Χωρίς τίτλο"}</b></p><p className="m-0 truncate text-eu-ink-3 text-[length:var(--fs-14)]">{c.samples.join(" · ") || "Χωρίς τιμές"}</p></div>
                <div className="grid gap-1.5"><select aria-label={`Τι είναι: ${c.head || c.cell}`} value={c.key} disabled={busy || !t.open} onChange={(e) => { const v = e.target.value; run(`col${c.c}`, () => testColumn(t.id, c.c, v), "Η αλλαγή έγινε."); }} className={inputCls()}>{COLUMN_OPTIONS.filter((o) => o.key !== "spec" || c.head).map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select>{c.unsure && t.open && <button type="button" disabled={busy} onClick={() => run(`col${c.c}`, () => testColumn(t.id, c.c, c.key), "Έμεινε όπως ήταν.")} className={`${btn("ghost", "sm")} justify-self-start`}>{doing === `col${c.c}` ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}Σωστά, έτσι είναι</button>}</div>
              </li>
            ))}</ul>
          </div>
        </details>
      </div>

      <aside id="ypovoli" className="grid scroll-mt-4 gap-4 lg:sticky lg:top-6">
        {done != null && <Callout tone="good" title={`Στείλατε ${products(done)}`}>Τα ελέγχουμε και θα σας γράψουμε αν λείπει κάτι.{left > 0 ? ` ${left === 1 ? "Το ένα που μένει σας περιμένει εδώ." : `Τα ${n(left)} που μένουν σας περιμένουν εδώ.`}` : ""}</Callout>}
        {t.open && !t.problem && (
          <Card className="grid gap-4 p-4 sm:p-4">
            <div className="grid gap-1"><h2 className={h2}>{t.toSend ? "Στείλτε όσα είναι έτοιμα" : t.sent ? "Τα έτοιμα έφυγαν" : "Δεν υπάρχουν ακόμη έτοιμα"}</h2><p className="m-0 text-eu-ink-2 text-[length:var(--fs-15)]">{t.toSend ? (left ? `${left === 1 ? "Το ένα που μένει σας περιμένει" : `Τα υπόλοιπα ${n(left)} μένουν`} εδώ και ${left === 1 ? "το" : "τα"} στέλνετε αργότερα.` : "Φεύγουν όλα μαζί.") : t.sent ? `Έχετε στείλει ${products(t.sent)}.` : "Απαντήστε σε όσα ζητούν απόφαση και ξαναδείτε εδώ."}</p></div>
            {t.toSend > 0 && <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); run("submit", () => testSubmit(t.id, note), "Τα προϊόντα στάλθηκαν.", (r) => { setDone(r.count ?? 0); setNote(""); }); }}>
              <label className="grid gap-1.5 font-bold text-eu-ink text-[length:var(--fs-15)]">Μήνυμα (προαιρετικό)<textarea rows={2} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="π.χ. Οι τιμές ισχύουν από 1 Ιανουαρίου." className={`${inputCls()} py-3`} /></label>
              <button type="submit" disabled={busy} className={`${btn("primary", "lg")} w-full`}>{doing === "submit" ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Send className="size-5" aria-hidden />}Υποβολή {n(t.toSend)} {t.toSend === 1 ? "προϊόντος" : "προϊόντων"}</button>
            </form>}
            <a href={`/api/promitheftes/dokimi?id=${t.id}`} className={`${btn("secondary")} w-full`}><Download className="size-5" aria-hidden />{t.feed ? "Τα ίδια σε Excel" : "Διορθωμένο Excel"}</a>
            <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{t.feed ? "Με τις διορθώσεις σας μέσα, για να τις περάσετε στο σύστημά σας." : t.changed ? `Το αρχείο σας με ${t.changed === 1 ? "1 αλλαγή χρωματισμένη" : `${n(t.changed)} αλλαγές χρωματισμένες`}, για να το κρατήσετε.` : "Μόλις δεχτείτε διορθώσεις, θα τις βρείτε εκεί χρωματισμένες."}</p>
          </Card>
        )}
        {t.live && <Card className="grid gap-3 p-4 sm:p-4"><label className="grid gap-1.5 font-bold text-eu-ink text-[length:var(--fs-15)]">Κάθε πότε αλλάζει το XML σας;<select value={t.every ?? ""} disabled={busy || !t.open} onChange={(e) => { const v = e.target.value; if (v) run("every", () => testEvery(t.id, v), "Το σημειώσαμε."); }} className={inputCls()}><option value="" disabled>Διαλέξτε</option>{Object.entries(EVERY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label><p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">Μόλις ελέγξουμε την πρώτη αποστολή, θα το διαβάζουμε μόνοι μας.</p></Card>}
        {t.preview && (
          <Card className="grid gap-4 p-4 sm:p-4">
            <h2 className={h2}>Έτσι θα φαίνεται</h2>
            <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-4">
              <div className="grid aspect-square place-items-center overflow-hidden rounded-xl border border-eu-line bg-white p-1.5">{t.preview.photos[0] || t.preview.shopPhoto ? <Photo src={t.preview.photos[0]?.url ?? t.preview.shopPhoto!} alt="" /> : <ImageOff className="size-7 text-eu-muted" aria-label="Χωρίς φωτογραφία" />}</div>
              <div className="grid min-w-0 gap-1"><b className="line-clamp-3 break-words text-eu-ink text-[length:var(--fs-15)] leading-snug">{t.preview.name?.value ?? t.preview.model?.value ?? "Λείπει το όνομα"}</b>{t.preview.price ? <span className="font-heading font-extrabold tabular-nums text-eu-ink text-[length:var(--fs-22)]">{euro(t.preview.price.value)}</span> : <span className="text-eu-ink-3 text-[length:var(--fs-15)]">Χωρίς τιμή</span>}</div>
            </div>
            <Link href={`${url}/proion`} className={`${btn("secondary")} w-full`}><Eye className="size-5" aria-hidden />Δείτε το προϊόν</Link>
          </Card>
        )}
        <p className="m-0 flex gap-2 px-1 text-eu-ink-3 text-[length:var(--fs-14)] leading-relaxed"><FileSpreadsheet className="mt-0.5 size-4 shrink-0" aria-hidden />Μέχρι να υποβάλετε, το αρχείο μένει εδώ. Η Euronics βλέπει μόνο πόσα είναι έτοιμα και τι ζητά διόρθωση, για να σας βοηθήσει.</p>
      </aside>
    </div>
  );
}
