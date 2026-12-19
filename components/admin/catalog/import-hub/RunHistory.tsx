"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ChevronDown, FileSpreadsheet, Info, Loader2, MinusCircle, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { BTN, di } from "@/components/data-import/tokens";
import { runStatus, whenLabel, AUTO_NO_UNDO, type RunTone } from "@/lib/catalog/import-hub/history-core";
import type { RunSummary, RunItem, UndoResult, UndoSkip } from "@/lib/catalog/import-hub/history";

/** Τα τρία χρώματα της μπάρας (ελέγχθηκαν για αχρωματοψία· το «απενεργοποιήθηκε» είναι σκόπιμα ουδέτερο γκρι) — πάντα με υπόμνημα και αριθμό. */
const C = { upd: "var(--eu-blue-light)", new: "var(--eu-green)", off: "#8a8f99", back: "var(--eu-green)", skip: "#d39a2c" };
const n = (x: number) => x.toLocaleString("el-GR");
const plural = (x: number, one: string, many: string) => `${n(x)} ${x === 1 ? one : many}`;
const CHIP: Record<RunTone, React.CSSProperties> = {
  ok: { background: di.okSoft, color: di.okInk }, part: { background: di.warnSoft, color: di.warnInk },
  done: { background: "var(--eu-line-2)", color: "var(--eu-ink-3)" }, none: { background: "var(--eu-line-2)", color: "var(--eu-ink-3)" },
};

type Actions = {
  loadWrites: (jobId: string) => Promise<{ items: RunItem[]; total: number } | { error: string }>;
  undo: (jobId: string, from?: number | null) => Promise<UndoResult | { error: string }>;
};

/**
 * Ιστορικό εκτελέσεων του κέντρου εισαγωγής: μία γραμμή ανά εκτέλεση (αρχείο, ποιος, πότε, τι άλλαξε), με κλικ οι αλλαγές
 * ανά είδος, και «Επαναφορά» με διάλογο που λέει ακριβώς τι θα γίνει. Τα δεδομένα έρχονται από τη σελίδα (server)·
 * μετά την επαναφορά η σελίδα ανανεώνεται.
 */
export function RunHistory({ enabled, failed, runs, canUndo, cantWhy, actions }: { enabled: boolean; failed?: boolean; runs: RunSummary[]; canUndo: boolean; cantWhy?: string; actions: Actions }) {
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<RunSummary | null>(null);
  return (
    <section data-help="hub.history" className="grid gap-5 min-w-0 rounded-[18px] border bg-muted/40 p-6">
      <header className="grid gap-1">
        <h2 className="m-0 font-semibold text-eu-ink text-[length:var(--fs-24)] leading-tight">Ιστορικό εκτελέσεων</h2>
        <p className="m-0 max-w-[42rem] text-eu-ink-3 text-[length:var(--fs-14)]">
          {runs.length > 1 ? `Οι τελευταίες ${n(runs.length)} εκτελέσεις. ` : ""}Η «Επαναφορά» γυρίζει τα πεδία στις τιμές πριν την εισαγωγή, μόνο όπου κανείς δεν τα άλλαξε από τότε.
        </p>
        {enabled && !canUndo && cantWhy && <p className="m-0 flex items-start gap-2 text-eu-ink-3 text-[length:var(--fs-14)]"><Info className="size-[18px] shrink-0 mt-0.5" aria-hidden />{cantWhy}</p>}
      </header>
      {!enabled ? (
        <Note>Το ιστορικό δεν έχει ενεργοποιηθεί ακόμη. Οι εισαγωγές δουλεύουν κανονικά· από τη στιγμή που θα ενεργοποιηθεί, κάθε «Εκτέλεση» θα φαίνεται εδώ και θα μπορεί να γυρίσει πίσω.</Note>
      ) : failed ? (
        <Note>Το ιστορικό δεν φορτώθηκε αυτή τη φορά. Ανανεώστε τη σελίδα σε λίγο· οι εισαγωγές δεν επηρεάζονται.</Note>
      ) : !runs.length ? (
        <Note>Καμία εκτέλεση ακόμη. Μόλις γραφτεί μια εισαγωγή στο SoftOne, θα φανεί εδώ.</Note>
      ) : (
        <ul className="m-0 p-0 list-none grid gap-2.5">
          {runs.map((r) => <RunRow key={r.jobId} run={r} open={open === r.jobId} onToggle={() => setOpen(open === r.jobId ? null : r.jobId)} canUndo={canUndo} onUndo={() => setConfirm(r)} loadWrites={actions.loadWrites} />)}
        </ul>
      )}
      {confirm && <UndoDialog run={confirm} undo={actions.undo} onClose={() => setConfirm(null)} />}
    </section>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="m-0 flex items-start gap-2.5 rounded-[10px] bg-eu-chip/60 px-3 py-2.5 text-eu-ink-3 text-[length:var(--fs-14)]"><Info className="size-[18px] shrink-0 mt-0.5" aria-hidden /><span>{children}</span></p>;
}

/** Μπάρα αναλογιών με υπόμνημα που έχει τους αριθμούς — ποτέ μόνο χρώμα. */
function Bar({ parts, label }: { parts: { n: number; color: string; text: string }[]; label: string }) {
  const shown = parts.filter((p) => p.n > 0), total = shown.reduce((s, p) => s + p.n, 0) || 1;
  return (
    <span className="grid gap-1.5 min-w-0">
      <span role="img" aria-label={label} className="flex h-3 overflow-hidden rounded-md bg-eu-line-2">
        {shown.map((p, i) => <span key={i} className={i ? "border-l-2 border-white" : ""} style={{ width: `${(p.n / total) * 100}%`, background: p.color }} />)}
      </span>
      <span className="flex flex-wrap gap-x-4 gap-y-1 text-eu-ink-3 text-[length:var(--fs-13)] tabular-nums">
        {shown.map((p, i) => <span key={i} className="inline-flex items-center gap-1.5"><i aria-hidden className="inline-block size-2.5 rounded-[3px]" style={{ background: p.color }} />{p.text}</span>)}
      </span>
    </span>
  );
}

const runParts = (r: RunSummary) => [
  { n: r.updated, color: C.upd, text: `${n(r.updated)} ενημερώθηκαν` },
  { n: r.created, color: C.new, text: `${n(r.created)} νέα` },
  { n: r.deactivated, color: C.off, text: `${n(r.deactivated)} απενεργοποιήθηκαν` },
];

function notUndoneText(x: RunSummary["notUndone"]) {
  return [
    x.media && plural(x.media, "φωτογραφία ή βίντεο", "φωτογραφίες και βίντεο"),
    x.siteSpecs && plural(x.siteSpecs, "χαρακτηριστικό «Μόνο στο site»", "χαρακτηριστικά «Μόνο στο site»"),
    x.specTable && `${plural(x.specTable, "γραμμή", "γραμμές")} που έγραψε η εισαγωγή στον πίνακα χαρακτηριστικών του SoftOne`,
  ].filter(Boolean) as string[];
}

function RunRow({ run, open, onToggle, canUndo, onUndo, loadWrites }: { run: RunSummary; open: boolean; onToggle: () => void; canUndo: boolean; onUndo: () => void; loadWrites: Actions["loadWrites"] }) {
  const st = runStatus(run);
  const meta = [whenLabel(run.at), run.staff ?? (run.auto ? "Χρονοπρογραμματισμός" : "Χωρίς στοιχεία χρήστη"), plural(run.items, "είδος", "είδη"), plural(run.fields, "πεδίο", "πεδία")].join(" · ");
  const parts = runParts(run);
  return (
    <li className={`grid grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_27rem] gap-x-6 gap-y-3 items-center rounded-[14px] border bg-white p-4 ${open ? "border-eu-blue-light/40" : "border-eu-line"}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="col-span-2 grid grid-cols-subgrid items-center gap-x-6 text-left cursor-pointer rounded-[10px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-eu-blue-light">
        <span className="grid gap-1 min-w-0">
          <span className="flex items-center gap-2 font-semibold text-eu-ink text-[length:var(--fs-15)] [overflow-wrap:anywhere]">
            <FileSpreadsheet className="size-[18px] shrink-0 text-eu-ink-3" aria-hidden />{run.fileName ?? "Εισαγωγή χωρίς όνομα αρχείου"}
            <ChevronDown className={`size-4 shrink-0 text-eu-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
          </span>
          <span className="text-eu-muted text-[length:var(--fs-13)] tabular-nums">{meta}</span>
        </span>
        <Bar parts={parts} label={parts.filter((p) => p.n).map((p) => p.text).join(", ") || "Χωρίς αλλαγές που αναιρούνται"} />
      </button>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span style={CHIP[st.tone]} className="inline-flex items-center rounded-full px-2.5 py-0.5 font-semibold whitespace-nowrap text-[length:var(--fs-13)]">{st.text}</span>
        {run.auto
          ? <p className="m-0 basis-full text-right text-eu-muted text-[length:var(--fs-13)]">{AUTO_NO_UNDO}</p>
          : <Button variant="outline" className={`${BTN} text-[#b3271a] border-[#efc4bd] hover:bg-[#fbe9e6] hover:text-[#8f2414]`} disabled={!st.action || !canUndo} onClick={onUndo}>
              <Undo2 className="size-[18px]" aria-hidden />{st.action ?? "Επαναφορά"}
            </Button>}
      </div>
      {open && <RunDetail run={run} loadWrites={loadWrites} />}
    </li>
  );
}

function RunDetail({ run, loadWrites }: { run: RunSummary; loadWrites: Actions["loadWrites"] }) {
  const [data, setData] = useState<{ items: RunItem[]; total: number } | { error: string } | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let live = true;
    loadWrites(run.jobId).then((d) => { if (live) setData(d); }, () => { if (live) setData({ error: "Οι αλλαγές δεν φορτώθηκαν — ξαναδοκιμάστε." }); });
    return () => { live = false; };
  }, [run.jobId, loadWrites]);
  const nu = notUndoneText(run.notUndone);
  return (
    <div className="col-span-3 grid gap-2.5 border-t border-eu-line pt-3.5">
      {!data ? <p className="m-0 flex items-center gap-2 text-eu-muted text-[length:var(--fs-14)]"><Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />Φορτώνω τις αλλαγές…</p>
        : "error" in data ? <p role="alert" className="m-0 text-destructive text-[length:var(--fs-14)]">{data.error}</p>
        : (
          <>
            <h3 className="m-0 font-semibold text-eu-ink-3 text-[length:var(--fs-14)]">
              Αλλαγές ανά είδος ({all || data.items.length <= 3 ? n(data.items.length) : `3 από ${n(data.total)}`}
              {!all && data.items.length > 3 && <>, <button type="button" className="inline-flex items-center min-h-11 px-1 cursor-pointer font-semibold text-eu-blue underline underline-offset-2" onClick={() => setAll(true)}>όλα</button></>})
              {all && data.total > data.items.length && <span className="font-normal text-eu-muted"> · δείχνω τα πρώτα {n(data.items.length)}</span>}
            </h3>
            <ul className="m-0 p-0 list-none">
              {(all ? data.items : data.items.slice(0, 3)).map((it) => <ItemChanges key={it.mtrl} it={it} />)}
            </ul>
          </>
        )}
      {nu.length > 0 && <Note>Δεν αναιρούνται: <b className="font-semibold">{nu.join(" και ")}</b>.</Note>}
    </div>
  );
}

function ItemChanges({ it }: { it: RunItem }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)] gap-x-6 gap-y-3 border-b border-eu-line-3 py-2.5 last:border-b-0">
      <div className="min-w-0">
        <div className="font-semibold text-eu-ink text-[length:var(--fs-15)] [overflow-wrap:anywhere]">{it.name ?? it.code ?? `MTRL ${it.mtrl}`}</div>
        <div className="text-eu-muted text-[length:var(--fs-13)]">{it.code ? `Κωδικός ${it.code}` : `MTRL ${it.mtrl}`}{it.created ? " · νέο είδος" : ""}</div>
      </div>
      <dl className="m-0 grid gap-1 text-[length:var(--fs-14)]">
        {it.fields.map((f) => (
          <div key={f.field} className="grid grid-cols-[11.5rem_minmax(0,1fr)] gap-3">
            <dt className="text-eu-muted">{f.label}</dt>
            <dd className="m-0 text-eu-ink [overflow-wrap:anywhere]">
              {f.field === "created"
                ? <>Νέο είδος. Με την επαναφορά <b className="font-semibold">απενεργοποιείται</b>, δεν διαγράφεται.</>
                : !f.undoable ? <>{f.after}<span className="text-eu-muted"> · δεν αναιρείται</span></>
                : <><s className="text-eu-muted">{f.before ?? "κενό"}</s> → {f.after ?? "κενό"}</>}
              {f.undone && <span className="ml-2 text-eu-muted text-[length:var(--fs-13)]">· επανήλθε</span>}
            </dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

const MAX_SKIPS = 8;

/** Επιβεβαίωση με ακριβείς αριθμούς → παρτίδες «Επαναφοράς» (κάθε κλήση έως ~15 είδη) → αποτέλεσμα. */
function UndoDialog({ run, undo, onClose }: { run: RunSummary; undo: Actions["undo"]; onClose: () => void }) {
  const router = useRouter();
  const total = run.left.fields + run.left.created;
  const [phase, setPhase] = useState<"ask" | "run" | "done">("ask");
  const [restored, setRestored] = useState(0);
  const [skipped, setSkipped] = useState<UndoSkip[]>([]);
  const [error, setError] = useState<string | null>(null);
  const nu = notUndoneText(run.notUndone);
  // νέα είδη δεν είναι «πεδία»: το κουμπί λέει και τα δύο
  const what = [run.left.fields && plural(run.left.fields, "πεδίου", "πεδίων"), run.left.created && plural(run.left.created, "νέου είδους", "νέων ειδών")].filter(Boolean).join(" και ");

  async function go() {
    setPhase("run"); setError(null);
    let from: number | null = 0, back = 0;
    const skips: UndoSkip[] = [];
    while (from != null) {
      const r: UndoResult | { error: string } = await undo(run.jobId, from).catch(() => ({ error: "Η σύνδεση διακόπηκε — ό,τι επανήλθε ως εδώ έχει κρατηθεί· ξαναδοκιμάστε με «Επαναφορά υπολοίπων»." }));
      if ("error" in r) { setError(r.error); break; }
      back += r.restored; skips.push(...r.skipped); from = r.next;
      setRestored(back); setSkipped([...skips]);
    }
    setPhase("done");
  }
  const close = () => { if (phase === "run") return; if (phase === "done") router.refresh(); onClose(); };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent data-help="hub.undo" showCloseButton={false} className="eu-dense p-6 gap-4 sm:max-w-[620px] max-w-[calc(100%-1.5rem)] max-h-[92dvh] overflow-y-auto rounded-2xl bg-white text-eu-ink">
        {phase !== "done" ? (
          <>
            <DialogTitle className="m-0 font-semibold text-eu-ink text-[length:var(--fs-20)] leading-snug [overflow-wrap:anywhere]">Επαναφορά της εκτέλεσης «{run.fileName ?? "χωρίς όνομα"}»;</DialogTitle>
            <DialogDescription className="sr-only">Τι θα γίνει με την επαναφορά, σε αριθμούς</DialogDescription>
            <ul className="m-0 p-0 list-none grid gap-2.5">
              {run.left.fields > 0 && <Line icon={<Undo2 className="size-[18px]" />} bg="var(--eu-chip)" fg={C.upd} title={`${plural(run.left.fields, "πεδίο", "πεδία")} σε ${plural(run.left.items, "είδος", "είδη")}`} text="επιστρέφουν στις τιμές πριν την εισαγωγή, στο SoftOne και στο site." />}
              {run.left.created > 0 && <Line icon={<MinusCircle className="size-[18px]" />} bg="var(--eu-line-2)" fg={C.off} title={`${plural(run.left.created, "νέο είδος απενεργοποιείται", "νέα είδη απενεργοποιούνται")}`} text="Δεν διαγράφονται. Μένουν στο SoftOne ανενεργά και κρυφά στο site." />}
              <Line icon={<AlertTriangle className="size-[18px]" />} bg={di.warnSoft} fg={C.skip} title="Όπου κάποιος άλλαξε το πεδίο μετά την εισαγωγή, δεν το πειράζουμε" text="Θα δείτε στο τέλος ποια ήταν." />
              {nu.length > 0 && <Line icon={<Info className="size-[18px]" />} bg="#f3f5f9" fg="var(--eu-ink-3)" title="Δεν αναιρούνται" text={`${nu.join(" και ")}.`} />}
            </ul>
            {phase === "run" && <p role="status" className="m-0 flex items-center gap-2 text-eu-ink-3 text-[length:var(--fs-14)] tabular-nums"><Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />Επαναφορά σε εξέλιξη· {n(restored)} από {n(total)} αλλαγές ως τώρα. Μην κλείσετε τη σελίδα.</p>}
            <div className="flex flex-wrap justify-end gap-2.5">
              <Button variant="outline" className={BTN} disabled={phase === "run"} onClick={close}>Άκυρο</Button>
              <Button className={`${BTN} bg-[#b3271a] hover:bg-[#8f2414] text-white`} disabled={phase === "run" || !total} onClick={go}>
                {phase === "run" ? <Loader2 className="size-[18px] animate-spin motion-reduce:animate-none" aria-hidden /> : <Undo2 className="size-[18px]" aria-hidden />}
                Επαναφορά {what || "0 πεδίων"}
              </Button>
            </div>
          </>
        ) : (
          <>
            <DialogTitle className="m-0 font-semibold text-eu-ink-3 text-[length:var(--fs-16)]">{error ? "Η επαναφορά σταμάτησε" : "Επαναφορά ολοκληρώθηκε"}</DialogTitle>
            <DialogDescription className="sr-only">Αποτέλεσμα της επαναφοράς</DialogDescription>
            <div className="grid gap-1.5">
              <b className="font-semibold text-eu-ink text-[length:var(--fs-32)] leading-none tabular-nums">{n(restored)} από {plural(total, "αλλαγή", "αλλαγές")}</b>
              <Bar label={`${n(restored)} επανήλθαν, ${n(skipped.length)} έμειναν`} parts={[
                { n: restored, color: C.back, text: `${n(restored)} επανήλθαν` },
                { n: skipped.length, color: C.skip, text: `${n(skipped.length)} έμειναν όπως είναι` },
              ]} />
            </div>
            {error && <p role="alert" className="m-0 text-destructive text-[length:var(--fs-14)]">{error}</p>}
            {skipped.length > 0 && (
              <div className="grid gap-2">
                <h3 className="m-0 font-semibold text-eu-ink-3 text-[length:var(--fs-14)]">Έμειναν όπως είναι</h3>
                <ul className="m-0 p-0 list-none grid gap-2">
                  {skipped.slice(0, MAX_SKIPS).map((s, i) => (
                    <li key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-3 rounded-[10px] border border-eu-line bg-white px-3 py-2.5 text-[length:var(--fs-14)]">
                      <span className="[overflow-wrap:anywhere]"><b className="font-semibold">{s.code ?? `MTRL ${s.mtrl}`}</b> · {s.label}</span>
                      <span className="text-eu-ink-3">{s.why}</span>
                    </li>
                  ))}
                </ul>
                {skipped.length > MAX_SKIPS && <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">… και {n(skipped.length - MAX_SKIPS)} ακόμη</p>}
                <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">Μπορείτε να τα ξαναδοκιμάσετε αργότερα με «Επαναφορά υπολοίπων».</p>
              </div>
            )}
            <div className="flex justify-end"><Button className={BTN} onClick={close}>Κλείσιμο</Button></div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Line({ icon, bg, fg, title, text }: { icon: React.ReactNode; bg: string; fg: string; title: string; text: string }) {
  return (
    <li className="flex items-start gap-3">
      <span aria-hidden className="grid place-items-center size-8 shrink-0 rounded-lg" style={{ background: bg, color: fg }}>{icon}</span>
      <div className="grid gap-0.5"><b className="font-semibold text-[length:var(--fs-16)]">{title}</b><p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{text}</p></div>
    </li>
  );
}
