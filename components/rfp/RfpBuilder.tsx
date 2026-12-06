"use client";
import { useRef, useState } from "react";
import { Check, Loader2, Minus, Plus, Trash2 } from "lucide-react";
import type { RfpQuestion } from "@/lib/rfp/questions";
import { SPACE_QUESTIONS, SPACE_TEMPLATES } from "@/lib/rfp/questions";
import { btuFor, sizingNote, sqmFrom } from "@/lib/rfp/sizing";
import { MAX_QTY, rid, totalUnits, type RfpSpaceDoc } from "@/lib/rfp/types";
import { NextQuestion } from "./NextQuestion";

/**
 * Όλο το αίτημα σε μία οθόνη: μία λίστα που μεγαλώνει, και δίπλα της ο Ερμής με μία ερώτηση τη φορά.
 * Καμία επιλογή δρόμου στην αρχή και κανένα βήμα — όποιος δεν θέλει τον Ερμή απλώς χτίζει τη λίστα.
 */

export interface RfpView {
  id: string; number: string; status: string; projectKind: string; title: string | null; place: string | null;
  note: string | null; wantedBy: string | null; installation: string | null; budget: string | null;
  spaces: RfpSpaceDoc[]; updatedAt: string;
}
interface Data { rfp: RfpView | null; question: RfpQuestion | null; answered: number; total: number }

const KINDS: [string, string][] = [["hotel", "Ξενοδοχείο"], ["food", "Εστιατόριο / καφέ"], ["office", "Γραφεία"], ["retail", "Κατάστημα"], ["other", "Κάτι άλλο"]];
const AC = /κλιματ/i;

/** Ό,τι μπορούμε να υπολογίσουμε αντί να το ρωτήσουμε — φαίνεται πάντα με την αιτία του και αλλάζει με το χέρι. */
function withDerived(spaces: RfpSpaceDoc[]): RfpSpaceDoc[] {
  for (const s of spaces) {
    const sqm = sqmFrom(s.facts["τετραγωνικά"]);
    const hot = /ναι|πολ/i.test(s.facts["προσανατολισμός"] ?? "");
    for (const it of s.items) if (AC.test(it.title)) it.derived = sqm ? `${btuFor(sqm, { hot }).toLocaleString("el-GR")} BTU` : null;
  }
  return spaces;
}

const sizingWhy = (s: RfpSpaceDoc) => {
  const sqm = sqmFrom(s.facts["τετραγωνικά"]);
  return sqm ? sizingNote(sqm, { hot: /ναι|πολ/i.test(s.facts["προσανατολισμός"] ?? "") }) : null;
};

export function RfpBuilder({ initial }: { initial: Data }) {
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [sentence, setSentence] = useState("");
  const [adding, setAdding] = useState(false);
  const rfp = data.rfp;
  // η σειρά των αποθηκεύσεων και η τελευταία γνωστή εικόνα: τα κρατάμε σε ref, γιατί το state ενημερώνεται αργότερα
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const stamp = useRef(initial.rfp?.updatedAt ?? null);
  const local = useRef<RfpSpaceDoc[]>(initial.rfp?.spaces ?? []);

  const call = async (url: string, body: object, method = "PATCH") => {
    setBusy(true); setError(null);
    try {
      const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!j.ok) { setError(j.error ?? "Κάτι πήγε στραβά."); return null; }
      if (j.rfp !== undefined) { setData(j); if (j.rfp) { stamp.current = j.rfp.updatedAt; local.current = j.rfp.spaces; } }
      return j;
    } catch { setError("Δεν υπάρχει σύνδεση. Δοκιμάστε ξανά."); return null; } finally { setBusy(false); }
  };

  const save = (patch: object, spaces?: RfpSpaceDoc[]) => {
    if (!rfp) return;
    const id = rfp.id;
    const body = () => ({ id, updatedAt: stamp.current, ...patch, ...(spaces ? { spaces: withDerived(spaces) } : {}) });
    const run = () => call("/api/rfp", body());
    queue.current = queue.current.then(run, run);
    return queue.current;
  };

  /** Αλλαγή στη λίστα: πατά πάνω στην ΤΕΛΕΥΤΑΙΑ εικόνα, όχι σε αυτήν που είχε η οθόνη πριν δύο κλικ. */
  const edit = (fn: (spaces: RfpSpaceDoc[]) => void) => {
    if (!rfp) return;
    const next = structuredClone(local.current);
    fn(next);
    local.current = next;
    void save({}, next);
  };

  const start = async (projectKind?: string) => {
    const r = await call("/api/rfp/start", { sentence: sentence.trim() || undefined, projectKind }, "POST");
    if (r?.ok) { const g = await fetch("/api/rfp").then((x) => x.json()); setData(g); }
  };

  const answer = (q: RfpQuestion, value: string) => {
    if (q.scope === "project") return void save({ answers: { [q.key]: value }, [q.key]: q.key === "wantedBy" ? isoFor(value) : value });
    edit((spaces) => {
      const s = spaces.find((x) => x.id === q.spaceId);
      if (!s) return;
      if (q.scope === "space") s.facts[q.key] = value;
      else { const it = s.items.find((x) => x.id === q.itemId); if (it) it.answers[q.key] = value; }
    });
  };

  const submit = async () => {
    if (!rfp) return;
    const r = await call("/api/rfp", { id: rfp.id }, "POST");
    if (r?.ok) setSent(r.number);
  };

  if (sent) return (
    <div className="grid max-w-[42rem] gap-3 rounded-2xl border border-eu-line bg-white p-6">
      <h1 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-24)]">Λάβαμε το αίτημά σας</h1>
      <p className="m-0 text-eu-ink-3 text-[length:var(--fs-16)]">Ο αριθμός του είναι <strong>{sent}</strong>. Σας στείλαμε email και θα έχετε απάντηση σε 1–2 εργάσιμες.</p>
      <a href="/epaggelmaties/prosfores" className="inline-flex min-h-11 w-fit items-center rounded-xl bg-eu-navy px-5 font-bold text-white text-[length:var(--fs-15)]">Τα αιτήματά μου</a>
    </div>
  );

  if (!rfp) return (
    <div className="mx-auto grid max-w-[38rem] gap-4 py-6">
      <h1 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-28)] leading-[1.2]">Τι θέλετε να εξοπλίσετε;</h1>
      <p className="m-0 text-eu-ink-3 text-[length:var(--fs-16)]">Γράψτε το με δικά σας λόγια ή διαλέξτε. Θα σας στείλουμε προσφορά με επιλογές σε 1–2 εργάσιμες.</p>
      <input value={sentence} onChange={(e) => setSentence(e.target.value)} placeholder="π.χ. ξενοδοχείο 30 δωματίων στο Λουτράκι" aria-label="Τι θέλετε να εξοπλίσετε"
        className="min-h-14 rounded-xl border border-eu-line bg-white px-4 text-[length:var(--fs-17)] outline-none focus:border-eu-blue" />
      <div className="flex flex-wrap gap-2">
        {KINDS.map(([k, label]) => (
          <button key={k} type="button" disabled={busy} onClick={() => void start(k)}
            className="min-h-11 rounded-xl border border-eu-line bg-white px-4 font-medium text-eu-ink text-[length:var(--fs-15)] hover:border-eu-navy disabled:opacity-40">{label}</button>
        ))}
      </div>
      <div>
        <button type="button" disabled={busy} onClick={() => void start()} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-eu-navy px-6 font-bold text-white text-[length:var(--fs-16)] disabled:opacity-50">
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}Ξεκινήστε
        </button>
      </div>
      {error && <p className="m-0 text-eu-red text-[length:var(--fs-14)]">{error}</p>}
      <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">Αποθηκεύεται αυτόματα. Μπορείτε να φύγετε και να γυρίσετε.</p>
    </div>
  );

  const units = totalUnits(rfp.spaces);
  const templates = SPACE_TEMPLATES[rfp.projectKind] ?? SPACE_TEMPLATES.other;
  /** Πόσες ερωτήσεις του χώρου μένουν αναπάντητες — «έτοιμο» σημαίνει απαντημένο, όχι «δεν ρωτάω τώρα». */
  const missingIn = (s: RfpSpaceDoc) =>
    (SPACE_QUESTIONS[rfp?.projectKind ?? "other"] ?? SPACE_QUESTIONS.other).filter((q) => !s.facts[q.key]).length;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_21rem] lg:items-start lg:gap-6">
      <div className="grid gap-3 min-w-0">
        <div className="flex flex-wrap items-baseline gap-2">
          <h1 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-22)]">{rfp.title || "Το αίτημά σας"}</h1>
          {rfp.place && <span className="text-eu-muted text-[length:var(--fs-15)]">{rfp.place}</span>}
          {busy && <Loader2 className="size-4 animate-spin text-eu-muted" aria-label="Αποθήκευση" />}
        </div>

        <ul className="m-0 grid list-none gap-px overflow-hidden rounded-2xl border border-eu-line bg-eu-line-2 p-0">
          {rfp.spaces.map((s) => (
            <li key={s.id} className="bg-white">
              <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="m-0 font-bold text-eu-ink text-[length:var(--fs-16)]">{s.name}</p>
                  <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">
                    {[s.facts["τετραγωνικά"] && `${s.facts["τετραγωνικά"]} τ.μ.`, s.facts["άτομα"] && `${s.facts["άτομα"]} άτομα`, `${s.items.length} είδη`].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="ml-auto flex items-center gap-3">
                  {missingIn(s) ? <span className="font-bold text-eu-amber text-[length:var(--fs-14)]">{data.question?.spaceId === s.id ? "θέλει απάντηση" : `μένουν ${missingIn(s)}`}</span>
                    : <span className="inline-flex items-center gap-1 font-bold text-eu-green text-[length:var(--fs-14)]"><Check className="size-4" aria-hidden />έτοιμο</span>}
                  <Stepper value={s.qty} onChange={(v) => edit((sp) => { const x = sp.find((y) => y.id === s.id); if (x) x.qty = v; })} label={`Πλήθος για ${s.name}`} />
                  <button type="button" aria-label={`Αφαίρεση: ${s.name}`} onClick={() => edit((sp) => { const i = sp.findIndex((y) => y.id === s.id); if (i >= 0) sp.splice(i, 1); })}
                    className="grid size-11 place-items-center rounded-lg text-eu-muted hover:text-eu-red"><Trash2 className="size-4" aria-hidden /></button>
                </div>
              </div>
              <ul className="m-0 grid list-none gap-1 px-4 pb-3 pl-7">
                {s.items.map((it) => (
                  <li key={it.id} className="flex items-start gap-2 text-eu-ink-3 text-[length:var(--fs-15)]">
                    <span className="mt-[0.7em] size-1.5 shrink-0 rounded-full bg-eu-line" aria-hidden />
                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 py-1">
                      <span className="font-medium text-eu-ink">{it.title}</span>
                      {it.qty > 1 && <span className="text-eu-muted">×{it.qty}</span>}
                      {it.derived && <span className="rounded-lg bg-eu-chip px-2 py-0.5 text-eu-blue text-[length:var(--fs-13)]" title={sizingWhy(s) ?? undefined}>{it.derived}</span>}
                      {Object.values(it.answers).length > 0 && <span className="text-eu-muted">{Object.values(it.answers).join(" · ")}</span>}
                    </span>
                    <button type="button" aria-label={`Αφαίρεση: ${it.title}`} onClick={() => edit((sp) => { const x = sp.find((y) => y.id === s.id); if (x) x.items = x.items.filter((i) => i.id !== it.id); })}
                      className="grid size-9 shrink-0 place-items-center rounded-lg text-eu-muted hover:text-eu-red"><Trash2 className="size-4" aria-hidden /></button>
                  </li>
                ))}
                <li>
                  <AddItem spaceId={s.id} suggestions={(templates.find((t) => t.name === s.name)?.items ?? []).map((i) => i.title)}
                    onAdd={(title) => edit((sp) => { const x = sp.find((y) => y.id === s.id); if (x) x.items.push({ id: rid(), categoryId: null, title, qty: 1, answers: {}, derived: null }); })} />
                </li>
              </ul>
            </li>
          ))}
          <li className="bg-white px-4 py-3">
            {adding ? (
              <AddSpace names={templates.map((t) => t.name)} onCancel={() => setAdding(false)}
                onAdd={(name) => { setAdding(false); edit((sp) => sp.push({ id: rid(), name, qty: 1, facts: {}, items: [] })); }} />
            ) : (
              <button type="button" onClick={() => setAdding(true)} className="min-h-11 font-bold text-eu-blue text-[length:var(--fs-15)]">
                + Προσθήκη χώρου <span className="font-normal text-eu-muted">ή είδους χωρίς χώρο</span>
              </button>
            )}
          </li>
        </ul>

        {error && <p className="m-0 rounded-xl bg-eu-red/10 px-3 py-2 text-eu-red text-[length:var(--fs-14)]" role="alert">{error}</p>}

      </div>

      <NextQuestion q={data.question} answered={data.answered} total={data.total} busy={busy} onAnswer={answer} />

      <div className="flex flex-wrap items-center gap-4 border-t border-eu-line pt-4 lg:col-span-2">
        <div>
          <p className="m-0 font-extrabold text-eu-ink text-[length:var(--fs-22)] tabular-nums">{units} τεμάχια</p>
          <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">σε {rfp.spaces.length} {rfp.spaces.length === 1 ? "χώρο" : "χώρους"}</p>
        </div>
        <button type="button" onClick={() => void submit()} disabled={busy || units < 1}
          className="ml-auto inline-flex min-h-12 items-center gap-2 rounded-xl bg-eu-navy px-6 font-bold text-white text-[length:var(--fs-16)] disabled:opacity-40">
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}Στείλτε το αίτημα
        </button>
      </div>
    </div>
  );
}

/** «Μέσα στον μήνα» → πραγματική ημερομηνία. Ό,τι δεν είναι ημερομηνία μένει μόνο στις answers, δεν γίνεται Date. */
const isoFor = (v: string) => {
  const m = { "Μέσα στον μήνα": 30, "Σε 2–3 μήνες": 75, "Αργότερα": 180 }[v];
  if (m) { const d = new Date(); d.setDate(d.getDate() + m); return d.toISOString(); }
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

function Stepper({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const btn = "grid size-10 place-items-center text-eu-ink-3 hover:bg-eu-surface disabled:opacity-30";
  return (
    <div className="inline-flex items-center overflow-hidden rounded-xl border border-eu-line" role="group" aria-label={label}>
      <button type="button" className={btn} disabled={value <= 1} aria-label="Λιγότερα" onClick={() => onChange(Math.max(1, value - 1))}><Minus className="size-4" aria-hidden /></button>
      <input value={value} inputMode="numeric" aria-label={label} onChange={(e) => onChange(Math.min(MAX_QTY, Math.max(1, Math.round(Number(e.target.value.replace(/\D/g, "")) || 1))))}
        className="h-10 w-12 border-x border-eu-line text-center font-bold text-[length:var(--fs-15)] outline-none" />
      <button type="button" className={btn} aria-label="Περισσότερα" onClick={() => onChange(Math.min(MAX_QTY, value + 1))}><Plus className="size-4" aria-hidden /></button>
    </div>
  );
}

function AddItem({ spaceId, suggestions, onAdd }: { spaceId: string; suggestions: string[]; onAdd: (title: string) => void }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState("");
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="min-h-10 font-bold text-eu-blue text-[length:var(--fs-15)]">+ Προσθήκη είδους</button>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onAdd(v.trim()); setV(""); setOpen(false); } }} className="grid gap-2">
      <div className="flex gap-2">
        <input autoFocus value={v} onChange={(e) => setV(e.target.value)} placeholder="π.χ. Στεγνωτήρας μαλλιών" aria-label={`Νέο είδος στον χώρο ${spaceId}`}
          className="min-h-11 w-full rounded-xl border border-eu-line px-3 text-[length:var(--fs-15)] outline-none focus:border-eu-blue" />
        <button type="submit" className="min-h-11 shrink-0 rounded-xl bg-eu-navy px-4 font-bold text-white text-[length:var(--fs-14)]">Προσθήκη</button>
      </div>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {suggestions.map((s) => <button key={s} type="button" onClick={() => { onAdd(s); setOpen(false); }} className="min-h-9 rounded-lg border border-eu-line px-3 text-eu-ink-3 text-[length:var(--fs-14)] hover:border-eu-navy">{s}</button>)}
        </div>
      )}
    </form>
  );
}

function AddSpace({ names, onAdd, onCancel }: { names: string[]; onAdd: (name: string) => void; onCancel: () => void }) {
  const [v, setV] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) onAdd(v.trim()); }} className="grid gap-2">
      <div className="flex gap-2">
        <input autoFocus value={v} onChange={(e) => setV(e.target.value)} placeholder="Όνομα χώρου, π.χ. Δωμάτιο standard" aria-label="Όνομα νέου χώρου"
          className="min-h-11 w-full rounded-xl border border-eu-line px-3 text-[length:var(--fs-15)] outline-none focus:border-eu-blue" />
        <button type="submit" className="min-h-11 shrink-0 rounded-xl bg-eu-navy px-4 font-bold text-white text-[length:var(--fs-14)]">Προσθήκη</button>
        <button type="button" onClick={onCancel} className="min-h-11 shrink-0 px-2 text-eu-muted text-[length:var(--fs-14)]">Άκυρο</button>
      </div>
      <div className="flex flex-wrap gap-2">
        {[...names, "Γενικά"].map((n) => <button key={n} type="button" onClick={() => onAdd(n)} className="min-h-9 rounded-lg border border-eu-line px-3 text-eu-ink-3 text-[length:var(--fs-14)] hover:border-eu-navy">{n}</button>)}
      </div>
    </form>
  );
}
