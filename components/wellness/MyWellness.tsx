"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Download, HeartPulse, Lock, Plus, Settings2, Trash2, TrendingDown, TrendingUp, X } from "lucide-react";
import { sx } from "@/components/ui/sx";

/**
 * My Wellness: προσωπικός πίνακας μετρήσεων. ΟΛΑ τα δεδομένα μένουν στο localStorage της συσκευής —
 * καμία κλήση, καμία αποθήκευση στον server (απόφαση GDPR αρ. 9, 5/12/26). Εξαγωγή CSV και
 * «διαγραφή όλων» γίνονται επίσης τοπικά.
 */

type Entry = { d: string; w: number; fat?: number; mus?: number; wat?: number; waist?: number };
type Store = { v: 1; height: number | null; goal: number | null; entries: Entry[] };

const KEY = "euronics.wellness.v1";
const empty: Store = { v: 1, height: null, goal: null, entries: [] };
const parse = (raw: string | null): Store | null => {
  try {
    const s = JSON.parse(raw ?? "null");
    if (!s || s.v !== 1 || !Array.isArray(s.entries)) return null;
    return { v: 1, height: typeof s.height === "number" ? s.height : null, goal: typeof s.goal === "number" ? s.goal : null, entries: s.entries.filter((e: Entry) => e && typeof e.d === "string" && typeof e.w === "number") };
  } catch { return null; }
};
// εξωτερική «πηγή»: το localStorage — διαβάζεται με useSyncExternalStore (σωστό hydration χωρίς setState σε effect)
let listeners: (() => void)[] = [];
const subscribe = (l: () => void) => { listeners.push(l); return () => { listeners = listeners.filter((x) => x !== l); }; };
const writeStore = (s: Store | null) => { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); listeners.forEach((l) => l()); };
const UNSET = "\u0000unset";
const n1 = (v: number) => v.toLocaleString("el-GR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const dEl = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("el-GR", { day: "numeric", month: "short", year: "numeric" });
const today = () => new Date().toISOString().slice(0, 10);

function Ring({ label, value, color }: { label: string; value: number | undefined; color: string }) {
  const r = 26, c = 2 * Math.PI * r;
  return (
    <div className="grid justify-items-center gap-1">
      <div className="relative grid place-items-center size-16">
        <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90">
          <circle cx="32" cy="32" r={r} fill="none" stroke="var(--wl-sand)" strokeWidth="6" />
          {value != null && <circle cx="32" cy="32" r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(Math.min(100, value) / 100) * c} ${c}`} />}
        </svg>
        <b className="relative tabular-nums text-[var(--wl-ink)] text-[length:var(--fs-14)]">{value != null ? n1(value) : "—"}</b>
      </div>
      <span className="text-[var(--wl-mut)] text-[length:var(--fs-12)] font-semibold">{label}</span>
    </div>
  );
}

const RANGES = [["3μ", 92], ["6μ", 183], ["1έ", 366], ["Όλα", 36600]] as const;

function Chart({ entries }: { entries: Entry[] }) {
  const [days, setDays] = useState<number>(183);
  const [hover, setHover] = useState<number | null>(null);
  const [now] = useState(() => Date.now()); // σταθερό «τώρα» για το φιλτράρισμα (καθαρό render)
  const tipRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const W = 600, H = 200, P = 10;
  const pts = useMemo(() => {
    const min = now - days * 86400_000;
    return [...entries].filter((e) => +new Date(e.d) >= min).sort((a, b) => a.d.localeCompare(b.d));
  }, [entries, days, now]);
  if (pts.length < 2) return <p className="m-0 rounded-xl bg-[var(--wl-bg)] px-4 py-6 text-center text-[var(--wl-mut)] text-[length:var(--fs-14)]">Με δύο ή περισσότερες μετρήσεις θα δεις εδώ την πορεία του βάρους σου.</p>;
  const ws = pts.map((p) => p.w);
  const [lo, hi] = [Math.min(...ws) - 0.6, Math.max(...ws) + 0.6];
  const ts = pts.map((p) => +new Date(p.d));
  const [t0, t1] = [Math.min(...ts), Math.max(...ts)];
  const x = (t: number) => P + ((t - t0) / Math.max(1, t1 - t0)) * (W - 2 * P);
  const y = (w: number) => H - P - ((w - lo) / (hi - lo)) * (H - 2 * P);
  const line = pts.map((p, i) => `${i ? "L" : "M"} ${x(+new Date(p.d)).toFixed(1)} ${y(p.w).toFixed(1)}`).join(" ");
  const area = `${line} L ${x(t1).toFixed(1)} ${H - P} L ${x(t0).toFixed(1)} ${H - P} Z`;
  const move = (e: React.MouseEvent) => {
    const svg = svgRef.current; if (!svg) return;
    const box = svg.getBoundingClientRect();
    const mx = ((e.clientX - box.left) / box.width) * W;
    let best = 0, dist = Infinity;
    pts.forEach((p, i) => { const d = Math.abs(x(+new Date(p.d)) - mx); if (d < dist) { dist = d; best = i; } });
    setHover(best);
    const tip = tipRef.current;
    if (tip) { // θέση tooltip με ref + element.style (το sx δεν είναι για τιμές που αλλάζουν σε κάθε κίνηση)
      tip.style.left = `${(x(+new Date(pts[best].d)) / W) * 100}%`;
      tip.style.top = `${(y(pts[best].w) / H) * 100}%`;
    }
  };
  const hp = hover != null ? pts[hover] : null;
  return (
    <div className="grid gap-2">
      <div className="flex gap-1.5" role="tablist" aria-label="Διάστημα γραφήματος">
        {RANGES.map(([lb, d]) => (
          <button key={lb} type="button" role="tab" aria-selected={days === d} onClick={() => { setDays(d); setHover(null); }}
            className={`rounded-full px-3 min-h-9 font-bold text-[length:var(--fs-13)] ${days === d ? "bg-[var(--wl-deep)] text-white" : "bg-[var(--wl-bg)] text-[var(--wl-ink-2)] hover:bg-[var(--wl-sand)]"}`}>{lb}</button>
        ))}
      </div>
      <div className="relative">
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="w-full rounded-xl bg-[var(--wl-bg)]" onMouseMove={move} onMouseLeave={() => setHover(null)} role="img" aria-label="Πορεία βάρους">
          {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={P} x2={W - P} y1={P + f * (H - 2 * P)} y2={P + f * (H - 2 * P)} stroke="var(--wl-sand-2)" strokeDasharray="3 5" />)}
          <path d={area} fill="var(--wl-accent)" opacity=".12" />
          <path d={line} fill="none" stroke="var(--wl-accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          {hp && <>
            <line x1={x(+new Date(hp.d))} x2={x(+new Date(hp.d))} y1={P} y2={H - P} stroke="var(--wl-mut)" strokeDasharray="3 4" />
            <circle cx={x(+new Date(hp.d))} cy={y(hp.w)} r="5" fill="#fff" stroke="var(--wl-accent)" strokeWidth="3" />
          </>}
        </svg>
        <div ref={tipRef} className={`pointer-events-none absolute -translate-x-1/2 -translate-y-[120%] rounded-lg bg-[var(--wl-ink)] text-white px-2.5 py-1.5 text-[length:var(--fs-12)] whitespace-nowrap ${hp ? "" : "hidden"}`}>
          {hp && <><b className="tabular-nums">{n1(hp.w)} κιλά</b> · {dEl(hp.d)}</>}
        </div>
      </div>
    </div>
  );
}

export function MyWellness() {
  const raw = useSyncExternalStore(subscribe, () => localStorage.getItem(KEY), () => UNSET);
  const store = useMemo(() => (raw === UNSET ? undefined : parse(raw)), [raw]);
  const [form, setForm] = useState<{ d: string; w: string; fat: string; mus: string; wat: string; waist: string }>({ d: today(), w: "", fat: "", mus: "", wat: "", waist: "" });
  const [settings, setSettings] = useState(false);
  const save = writeStore;

  if (store === undefined) return null; // SSR/hydration: ακόμη δεν έχει διαβαστεί η συσκευή

  // πρώτη φορά: ενημέρωση + ρητή έναρξη
  if (store === null) {
    return (
      <div className="eu-wellness grid gap-4 rounded-3xl bg-[var(--wl-deep)] p-6 @3xl:p-8 text-white">
        <span className="inline-flex items-center gap-2 font-bold text-[#8fd4c8] text-[length:var(--fs-13)]"><Lock className="size-4" aria-hidden /> Ιδιωτικό από σχεδιασμό</span>
        <h2 className="m-0 font-heading font-bold text-[length:var(--fs-26)] leading-snug">Οι μετρήσεις σου μένουν μόνο σε αυτή τη συσκευή</h2>
        <ul className="m-0 p-0 list-none grid gap-2 text-white/85 text-[length:var(--fs-15)]">
          <li>· Τίποτα δεν αποθηκεύεται στη Euronics — ούτε εμείς ούτε τρίτοι βλέπουμε βάρος ή μετρήσεις.</li>
          <li>· Το ιστορικό ζει στον browser αυτής της συσκευής. Αν καθαρίσεις τα δεδομένα του, χάνεται.</li>
          <li>· Μπορείς όποτε θες να κατεβάσεις το ιστορικό σου (CSV) ή να τα σβήσεις όλα με ένα κουμπί.</li>
        </ul>
        <button type="button" onClick={() => save(empty)} className="justify-self-start inline-flex items-center gap-2 rounded-full bg-white text-[var(--wl-deep)] px-5 min-h-12 font-extrabold text-[length:var(--fs-15)] hover:bg-[var(--wl-soft)]"><HeartPulse className="size-4" aria-hidden /> Ξεκίνα το My Wellness</button>
      </div>
    );
  }

  const entries = [...store.entries].sort((a, b) => b.d.localeCompare(a.d));
  const [last, prev] = entries;
  const bmi = last && store.height ? last.w / (store.height / 100) ** 2 : null;
  const delta = last && prev ? last.w - prev.w : null;
  const goalPct = last && store.goal && entries.length > 1 && entries[entries.length - 1].w !== store.goal
    ? Math.min(100, Math.max(0, ((entries[entries.length - 1].w - last.w) / (entries[entries.length - 1].w - store.goal)) * 100))
    : null;
  const goalSx = goalPct != null ? sx({ width: `${goalPct.toFixed(0)}%` }) : null;

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const w = parseFloat(form.w.replace(",", "."));
    if (!form.d || !isFinite(w) || w <= 0) return;
    const num = (s: string) => { const v = parseFloat(s.replace(",", ".")); return isFinite(v) && v > 0 ? v : undefined; };
    const entry: Entry = { d: form.d, w, fat: num(form.fat), mus: num(form.mus), wat: num(form.wat), waist: num(form.waist) };
    save({ ...store, entries: [...store.entries.filter((x) => x.d !== form.d), entry] });
    setForm({ d: today(), w: "", fat: "", mus: "", wat: "", waist: "" });
  };
  const csv = () => {
    const rows = [["Ημερομηνία", "Βάρος (κιλά)", "Λίπος (%)", "Μύες (%)", "Νερό (%)", "Μέση (εκ.)"], ...entries.map((e) => [e.d, e.w, e.fat ?? "", e.mus ?? "", e.wat ?? "", e.waist ?? ""])];
    const blob = new Blob(["﻿" + rows.map((r) => r.join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "my-wellness.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const wipe = () => {
    if (!confirm("Να σβηστούν ΟΛΕΣ οι μετρήσεις από αυτή τη συσκευή; Δεν υπάρχει αντίγραφο στη Euronics — δεν αναιρείται.")) return;
    writeStore(null);
  };
  const inputCls = "rounded-xl border-2 border-[var(--wl-sand-2)] bg-white px-3 min-h-11 text-[length:var(--fs-15)] w-full";

  return (
    <div className="eu-wellness grid gap-4">
      <p className="m-0 inline-flex items-center gap-2 rounded-xl bg-[var(--wl-soft)] px-3 py-2 text-[var(--wl-ink-2)] text-[length:var(--fs-13)] font-semibold"><Lock className="size-4 shrink-0 text-[var(--wl-deep)]" aria-hidden /> Όλα μένουν σε αυτή τη συσκευή — τίποτα δεν αποθηκεύεται στη Euronics.</p>

      {/* νέα μέτρηση */}
      <form onSubmit={add} className="grid gap-3 rounded-2xl bg-white border border-[var(--wl-sand-2)] p-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="m-0 font-heading font-bold text-[var(--wl-ink)] text-[length:var(--fs-18)]">Νέα μέτρηση</h2>
          <button type="button" onClick={() => setSettings((v) => !v)} aria-expanded={settings} className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--wl-sand-2)] px-3 min-h-10 font-bold text-[var(--wl-ink-2)] text-[length:var(--fs-13)] hover:border-[var(--wl-green)]"><Settings2 className="size-4" aria-hidden /> Ύψος & στόχος</button>
        </div>
        {settings && (
          <div className="grid @xl:grid-cols-2 gap-3 rounded-xl bg-[var(--wl-bg)] p-3">
            <label className="grid gap-1 text-[length:var(--fs-14)] font-bold text-[var(--wl-ink-2)]">Ύψος (εκ.) — για τον δείκτη BMI
              <input type="number" inputMode="decimal" min={100} max={230} value={store.height ?? ""} onChange={(e) => save({ ...store, height: e.target.value ? +e.target.value : null })} className={inputCls} /></label>
            <label className="grid gap-1 text-[length:var(--fs-14)] font-bold text-[var(--wl-ink-2)]">Στόχος βάρους (κιλά)
              <input type="number" inputMode="decimal" min={30} max={250} step="0.1" value={store.goal ?? ""} onChange={(e) => save({ ...store, goal: e.target.value ? +e.target.value : null })} className={inputCls} /></label>
          </div>
        )}
        <div className="grid grid-cols-2 @3xl:grid-cols-6 gap-2">
          <label className="grid gap-1 text-[length:var(--fs-13)] font-bold text-[var(--wl-ink-2)]">Ημερομηνία<input type="date" required max={today()} value={form.d} onChange={(e) => setForm({ ...form, d: e.target.value })} className={inputCls} /></label>
          <label className="grid gap-1 text-[length:var(--fs-13)] font-bold text-[var(--wl-ink-2)]">Βάρος (κιλά) *<input required inputMode="decimal" placeholder="86,8" value={form.w} onChange={(e) => setForm({ ...form, w: e.target.value })} className={inputCls} /></label>
          <label className="grid gap-1 text-[length:var(--fs-13)] font-bold text-[var(--wl-ink-2)]">Λίπος %<input inputMode="decimal" value={form.fat} onChange={(e) => setForm({ ...form, fat: e.target.value })} className={inputCls} /></label>
          <label className="grid gap-1 text-[length:var(--fs-13)] font-bold text-[var(--wl-ink-2)]">Μύες %<input inputMode="decimal" value={form.mus} onChange={(e) => setForm({ ...form, mus: e.target.value })} className={inputCls} /></label>
          <label className="grid gap-1 text-[length:var(--fs-13)] font-bold text-[var(--wl-ink-2)]">Νερό %<input inputMode="decimal" value={form.wat} onChange={(e) => setForm({ ...form, wat: e.target.value })} className={inputCls} /></label>
          <label className="grid gap-1 text-[length:var(--fs-13)] font-bold text-[var(--wl-ink-2)]">Μέση (εκ.)<input inputMode="decimal" value={form.waist} onChange={(e) => setForm({ ...form, waist: e.target.value })} className={inputCls} /></label>
        </div>
        <button type="submit" className="justify-self-start inline-flex items-center gap-2 rounded-full bg-[var(--wl-deep)] text-white px-5 min-h-11 font-extrabold text-[length:var(--fs-14)] hover:bg-[var(--wl-green)]"><Plus className="size-4" aria-hidden /> Καταχώρηση</button>
      </form>

      {/* σύνοψη */}
      {last && (
        <div className="grid @3xl:grid-cols-[1fr_auto] gap-3 rounded-2xl bg-white border border-[var(--wl-sand-2)] p-4 items-center">
          <div className="grid gap-1">
            <span className="text-[var(--wl-mut)] font-bold text-[length:var(--fs-13)]">Τελευταία μέτρηση · {dEl(last.d)}</span>
            <span className="font-heading font-bold text-[var(--wl-ink)] text-[length:var(--fs-40)] leading-none tabular-nums">{n1(last.w)} <span className="text-[length:var(--fs-18)] font-semibold text-[var(--wl-mut)]">κιλά</span></span>
            <span className="flex flex-wrap gap-x-4 gap-y-1 text-[length:var(--fs-14)] mt-1">
              {delta != null && delta !== 0 && (
                <span className={`inline-flex items-center gap-1 font-bold ${delta < 0 ? "text-[var(--wl-ok)]" : "text-[var(--wl-warn)]"}`}>
                  {delta < 0 ? <TrendingDown className="size-4" aria-hidden /> : <TrendingUp className="size-4" aria-hidden />}{delta > 0 ? "+" : "−"}{n1(Math.abs(delta))} κιλά από την προηγούμενη
                </span>
              )}
              {bmi != null && <span className="text-[var(--wl-ink-2)]">BMI <b className="tabular-nums">{n1(bmi)}</b></span>}
              {!store.height && <button type="button" onClick={() => setSettings(true)} className="text-[var(--wl-green)] font-bold underline">Βάλε ύψος για να βλέπεις BMI</button>}
            </span>
            {goalPct != null && store.goal && goalSx && (
              <div className="grid gap-1 mt-2 max-w-96">
                <span className="flex justify-between text-[length:var(--fs-13)]"><span className="font-semibold text-[var(--wl-ink-2)]">Προς τον στόχο ({n1(store.goal)} κιλά)</span><b className="tabular-nums">{Math.round(goalPct)}%</b></span>
                <span className="block h-2 rounded-full bg-[var(--wl-bg)] overflow-hidden">{goalSx.node}<span className={`block h-full rounded-full bg-[var(--wl-green)] transition-[width] ${goalSx.className}`} /></span>
              </div>
            )}
          </div>
          <div className="flex gap-4 justify-self-center @3xl:justify-self-end">
            <Ring label="Λίπος %" value={last.fat} color="var(--wl-warn)" />
            <Ring label="Μύες %" value={last.mus} color="var(--wl-accent)" />
            <Ring label="Νερό %" value={last.wat} color="#3b82c4" />
          </div>
        </div>
      )}

      {/* γράφημα */}
      <div className="rounded-2xl bg-white border border-[var(--wl-sand-2)] p-4">
        <h2 className="m-0 mb-3 font-heading font-bold text-[var(--wl-ink)] text-[length:var(--fs-18)]">Πορεία βάρους</h2>
        <Chart entries={store.entries} />
      </div>

      {/* ιστορικό + ενέργειες */}
      <div className="grid gap-3 rounded-2xl bg-white border border-[var(--wl-sand-2)] p-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="m-0 font-heading font-bold text-[var(--wl-ink)] text-[length:var(--fs-18)]">Ιστορικό ({entries.length})</h2>
          <div className="flex gap-2">
            <button type="button" onClick={csv} disabled={!entries.length} className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--wl-sand-2)] px-3 min-h-10 font-bold text-[var(--wl-ink-2)] text-[length:var(--fs-13)] hover:border-[var(--wl-green)] disabled:opacity-40"><Download className="size-4" aria-hidden /> CSV</button>
            <button type="button" onClick={wipe} className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--wl-sand-2)] px-3 min-h-10 font-bold text-eu-red text-[length:var(--fs-13)] hover:border-eu-red"><Trash2 className="size-4" aria-hidden /> Διαγραφή όλων</button>
          </div>
        </div>
        {entries.length ? (
          <ul className="m-0 p-0 list-none grid gap-1.5">
            {entries.slice(0, 30).map((e) => (
              <li key={e.d} className="flex items-center gap-3 rounded-xl bg-[var(--wl-bg)] px-3 py-2 text-[length:var(--fs-14)]">
                <span className="w-28 shrink-0 font-bold text-[var(--wl-ink-2)]">{dEl(e.d)}</span>
                <span className="flex flex-wrap gap-x-4 gap-y-0.5 min-w-0 flex-1 text-[var(--wl-ink-2)]">
                  <span>Βάρος <b className="tabular-nums">{n1(e.w)}</b></span>
                  {e.fat != null && <span>Λίπος <b className="tabular-nums">{n1(e.fat)} %</b></span>}
                  {e.mus != null && <span>Μύες <b className="tabular-nums">{n1(e.mus)} %</b></span>}
                  {e.wat != null && <span>Νερό <b className="tabular-nums">{n1(e.wat)} %</b></span>}
                  {e.waist != null && <span>Μέση <b className="tabular-nums">{e.waist} εκ.</b></span>}
                </span>
                <button type="button" onClick={() => save({ ...store, entries: store.entries.filter((x) => x.d !== e.d) })} aria-label={`Διαγραφή μέτρησης ${dEl(e.d)}`} className="shrink-0 size-10 grid place-items-center rounded-full text-eu-red hover:bg-eu-red/10"><X className="size-4" aria-hidden /></button>
              </li>
            ))}
          </ul>
        ) : <p className="m-0 text-[var(--wl-mut)] text-[length:var(--fs-14)]">Καμία μέτρηση ακόμη — καταχώρησε την πρώτη από τη φόρμα πιο πάνω.</p>}
      </div>
    </div>
  );
}
