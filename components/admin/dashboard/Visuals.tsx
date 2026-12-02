"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Check, CircleAlert, Info, Lightbulb, Minus, TrendingUp, TriangleAlert } from "lucide-react";
import type { Delta, Tone, WidgetData } from "@/lib/dashboard/catalog";
import { sx } from "@/components/ui/sx";

/**
 * Τα γραφήματα και οι λίστες του dashboard. Κανόνες: ήσυχο γκρι περιβάλλον, το χρώμα έχει πάντα νόημα (και συνοδεύεται
 * από εικονίδιο ή κείμενο), κίτρινο = «τώρα», η προηγούμενη περίοδος γκρι διακεκομμένη, λεπτά σημάδια, tooltip στο hover.
 */
export const PALETTE = ["#2F5FB3", "#2E8B57", "#C98A00", "#8A6FC9"];
const MAIN = "#1d428a", PREV = "#AAB1BE", ALT = "#2E8B57", NOW = "#f1c400";
const HEAT = ["#eef2f9", "#c9d6ee", "#8fa9dc", "#4c74c2", "#1d428a"];
const TEXT: Record<Tone, string> = { ok: "text-eu-green", warn: "text-eu-amber", bad: "text-eu-red", info: "text-eu-blue", muted: "text-eu-muted" };
const BAR: Record<Tone, string> = { ok: "bg-eu-green", warn: "bg-eu-amber", bad: "bg-eu-red", info: "bg-eu-blue", muted: "bg-eu-line" };
const NUM = "tabular-nums";

export function ToneIcon({ tone, className = "size-4" }: { tone: Tone; className?: string }) {
  const c = `${className} shrink-0 ${TEXT[tone]}`;
  if (tone === "bad") return <CircleAlert className={c} aria-label="Επείγον" />;
  if (tone === "warn") return <TriangleAlert className={c} aria-label="Θέλει προσοχή" />;
  if (tone === "ok") return <Check className={c} aria-label="Εντάξει" />;
  if (tone === "info") return <Info className={c} aria-label="Πληροφορία" />;
  return <Minus className={c} aria-hidden />;
}

/** «κείμενο με **έντονο**» → React */
function Rich({ text }: { text: string }) {
  return <>{text.split(/(\*\*[^*]+\*\*)/).map((p, i) => (p.startsWith("**") ? <b key={i} className="font-semibold text-eu-ink">{p.slice(2, -2)}</b> : <Fragment key={i}>{p}</Fragment>))}</>;
}

export function DeltaPill({ d }: { d: Delta }) {
  const c = d.good === null || d.dir === "flat" ? "bg-eu-surface text-eu-ink-2" : d.good ? "bg-eu-green/10 text-eu-green" : "bg-eu-red/10 text-eu-red";
  const Icon = d.dir === "up" ? ArrowUpRight : d.dir === "down" ? ArrowDownRight : Minus;
  return <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 h-6 font-semibold text-[length:var(--fs-13)] ${NUM} whitespace-nowrap ${c}`}><Icon className="size-3.5" aria-hidden />{d.text}{d.good !== null && d.dir !== "flat" && <span className="sr-only">{d.good ? " (καλό)" : " (κακό)"}</span>}</span>;
}

export function Verdict({ v }: { v: NonNullable<WidgetData["verdict"]> }) {
  return <p className="m-0 flex items-start gap-2 text-eu-ink-2 text-[length:var(--fs-14)] leading-snug"><ToneIcon tone={v.tone} className="size-4 mt-0.5" /><span>{v.text}</span></p>;
}

/* ---------------- δείκτες ---------------- */
export function KpiRow({ kpis }: { kpis: NonNullable<WidgetData["kpis"]> }) {
  const cols = kpis.length >= 6 ? "@xl:grid-cols-3 @6xl:grid-cols-6" : kpis.length === 5 ? "@xl:grid-cols-3 @5xl:grid-cols-5" : kpis.length === 4 ? "@3xl:grid-cols-4" : "@xl:grid-cols-3";
  return (
    <dl className={`m-0 grid grid-cols-1 @xs:grid-cols-2 ${cols} rounded-xl bg-white overflow-hidden border border-eu-line`}>
      {kpis.map((k) => {
        const inner = (
          <>
            <dt className="text-eu-muted text-[length:var(--fs-14)] leading-tight">{k.label}</dt>
            <dd className="m-0 grid gap-1">
              <span className={`font-heading font-semibold text-[length:var(--fs-28)] leading-none ${NUM} ${k.tone === "bad" ? "text-eu-red" : "text-eu-ink"}`}>{k.value}</span>
              {(k.delta || k.vs) && <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-eu-muted text-[length:var(--fs-13)]">{k.delta && <DeltaPill d={k.delta} />}{k.vs && <span className={NUM}>{k.vs}</span>}</span>}
              {k.verdict && <span className={`flex items-start gap-1 text-[length:var(--fs-13)] leading-snug ${k.tone ? TEXT[k.tone] : "text-eu-ink-2"}`}>{k.tone && k.tone !== "muted" && <ToneIcon tone={k.tone} className="size-3.5 mt-px" />}{k.verdict}</span>}
            </dd>
          </>
        );
        return k.href
          ? <Link key={k.label} href={k.href} className="grid content-start gap-2 bg-white p-3 -mr-px -mb-px border-r border-b border-eu-line hover:bg-eu-surface/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-eu-blue">{inner}</Link>
          : <div key={k.label} className="grid content-start gap-2 bg-white p-3 -mr-px -mb-px border-r border-b border-eu-line">{inner}</div>;
      })}
    </dl>
  );
}

/* ---------------- συμπεράσματα ---------------- */
export function Insights({ items }: { items: NonNullable<WidgetData["insights"]> }) {
  return (
    <ul className="m-0 p-0 list-none grid grid-cols-1 @3xl:grid-cols-2 gap-2">
      {items.map((it, i) => (
        <li key={i} className="flex items-start gap-2.5 rounded-xl bg-eu-surface/70 px-3 py-2.5">
          {it.tone === "info" ? <Lightbulb className="size-4 mt-0.5 shrink-0 text-eu-blue" aria-hidden /> : it.tone === "ok" ? <TrendingUp className="size-4 mt-0.5 shrink-0 text-eu-green" aria-hidden /> : <ToneIcon tone={it.tone} className="size-4 mt-0.5" />}
          <span className="grid gap-1 min-w-0 text-eu-ink-2 text-[length:var(--fs-14)] leading-snug">
            <span><Rich text={it.text} /></span>
            {it.href && <Link href={it.href} className="justify-self-start inline-flex items-center gap-1 min-h-8 font-semibold text-eu-blue hover:underline">{it.cta ?? "Άνοιγμα"}<ArrowRight className="size-3.5" aria-hidden /></Link>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ---------------- «Χρειάζονται εσένα» ---------------- */
export function TodoList({ todo, okList, total }: { todo: NonNullable<WidgetData["todo"]>; okList?: string[]; total?: number }) {
  return (
    <div className="grid gap-2" data-help="dash.todo">
      {todo.length > 0 && (
        <ul className="m-0 p-0 list-none grid divide-y divide-eu-line">
          {todo.map((t, i) => (
            <li key={i} className="flex items-center gap-2.5 py-2 min-h-12">
              <ToneIcon tone={t.tone} className="size-[18px]" />
              <span className="grid min-w-0 flex-1">
                <span className="font-semibold text-eu-ink text-[length:var(--fs-14)] leading-snug">{t.title}</span>
                {t.sub && <span className="text-eu-muted text-[length:var(--fs-13)] leading-snug truncate" title={t.sub}>{t.sub}</span>}
              </span>
              {t.href && <Link href={t.href} className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 min-h-9 font-semibold text-[length:var(--fs-13)] whitespace-nowrap ${t.tone === "bad" ? "bg-eu-navy text-white hover:bg-eu-blue" : "border border-eu-line text-eu-navy hover:border-eu-navy"}`}>{t.cta ?? "Άνοιγμα"}<ArrowRight className="size-3.5" aria-hidden /></Link>}
            </li>
          ))}
        </ul>
      )}
      {total && total > todo.length ? <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">και άλλα {total - todo.length} λιγότερο επείγοντα</p> : null}
      {okList && okList.length > 0 && <p className="m-0 flex items-start gap-1.5 text-eu-muted text-[length:var(--fs-13)] leading-snug"><Check className="size-4 shrink-0 text-eu-green" aria-hidden /><span><span className="text-eu-ink-2 font-semibold">Εντάξει:</span> {okList.join(" · ")}</span></p>}
    </div>
  );
}

/* ---------------- ροή παραγγελιών ---------------- */
function Fill({ pct, className }: { pct: number; className: string }) {
  const s = sx({ width: `${Math.max(0, Math.min(100, pct))}%` });
  return <span className="block h-1.5 rounded-full bg-eu-surface overflow-hidden" aria-hidden><span className={`block h-full rounded-full ${className} ${s.className}`}>{s.node}</span></span>;
}
export function Flow({ steps }: { steps: NonNullable<WidgetData["flow"]> }) {
  const max = Math.max(1, ...steps.map((s) => s.n));
  return (
    <ol className="m-0 p-0 list-none grid gap-1" data-help="dash.flow">
      {steps.map((s, i) => {
        const inner = (
          <>
            <span className={`w-9 text-right font-heading font-semibold text-[length:var(--fs-20)] leading-none ${NUM} ${s.n ? "text-eu-ink" : "text-eu-muted"}`}>{s.n}</span>
            <span className="grid gap-1 min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-[length:var(--fs-14)] text-eu-ink-2 leading-tight">{s.label}{(s.tone === "warn" || s.tone === "bad") && <ToneIcon tone={s.tone} className="size-3.5" />}</span>
              <Fill pct={(s.n / max) * 100} className={s.tone === "bad" ? BAR.bad : s.tone === "warn" ? BAR.warn : s.tone === "ok" ? BAR.ok : "bg-eu-blue/60"} />
              {s.age && <span className={`text-[length:var(--fs-13)] leading-tight ${s.tone === "bad" ? "text-eu-red" : s.tone === "warn" ? "text-eu-amber" : "text-eu-muted"}`}>{s.age}</span>}
            </span>
          </>
        );
        return <li key={i}>{s.href ? <Link href={s.href} className="flex items-start gap-3 rounded-lg px-1.5 py-1.5 hover:bg-eu-surface/70">{inner}</Link> : <div className="flex items-start gap-3 px-1.5 py-1.5">{inner}</div>}</li>;
      })}
    </ol>
  );
}

/* ---------------- γράφημα γραμμών με σύγκριση ---------------- */
const nice = (max: number) => { if (max <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(max))); const n = max / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; };
const money = (v: number, short = false) => (short && v >= 1000 ? `${(v / 1000).toLocaleString("el-GR", { maximumFractionDigits: 1 })} χιλ. €` : v.toLocaleString("el-GR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }));
const LINE_COLOR = { main: MAIN, prev: PREV, alt: ALT } as const;

export function TrendChart({ trend }: { trend: NonNullable<WidgetData["trend"]> }) {
  const [mi, setMi] = useState(0);
  const [hi, setHi] = useState<number | null>(null);
  // πλάτος = του κουτιού (σταθερό ύψος): σε πλήρες πλάτος το γράφημα δεν ψηλώνει, τα γράμματα μένουν ίδια
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(760);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width)))); ro.observe(el); return () => ro.disconnect(); }, []);
  const m = trend.metrics[Math.min(mi, trend.metrics.length - 1)];
  const n = trend.labels.length;
  const H = W < 480 ? 200 : 240, L = 68, R = 14, T = 14, B = 28;
  const max = nice(Math.max(1, ...m.lines.flatMap((l) => l.values.map((v) => v ?? 0))));
  const x = (i: number) => L + (n > 1 ? (i * (W - L - R)) / (n - 1) : (W - L - R) / 2);
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const fmt = (v: number, short = false) => (m.money ? money(v, short) : `${v.toLocaleString("el-GR", { maximumFractionDigits: 1 })}${m.unit ? ` ${m.unit}` : ""}`);
  const step = Math.max(1, Math.ceil(n / Math.max(3, Math.floor((W - L) / 70))));
  const main = m.lines.find((l) => l.style === "main");
  const lastIdx = main ? main.values.reduce<number>((a, v, i) => (v != null ? i : a), -1) : -1;
  const path = (vals: (number | null)[], to: number) => vals.slice(0, to + 1).map((v, i) => (v == null ? "" : `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)).join(" ");
  const ordered = [...m.lines].sort((a, b) => (a.style === "prev" ? -1 : b.style === "prev" ? 1 : 0)); // η σύγκριση από κάτω
  return (
    <figure className="m-0 grid gap-2 min-w-0" data-help="dash.trend">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {trend.metrics.length > 1 && (
          <div role="radiogroup" aria-label="Δείκτης" className="inline-flex rounded-full bg-eu-surface p-0.5">
            {trend.metrics.map((t, i) => <button key={t.key} type="button" role="radio" aria-checked={i === mi} onClick={() => setMi(i)} className={`rounded-full px-3 min-h-8 font-semibold text-[length:var(--fs-13)] ${i === mi ? "bg-white text-eu-navy shadow-sm" : "text-eu-ink-2 hover:text-eu-navy"}`}>{t.label}</button>)}
          </div>
        )}
        <ul className="m-0 p-0 list-none flex flex-wrap gap-x-4 gap-y-1 text-eu-ink-2 text-[length:var(--fs-13)]">
          {m.lines.map((l) => <li key={l.label} className="inline-flex items-center gap-1.5"><svg width="22" height="8" aria-hidden><line x1="1" x2="21" y1="4" y2="4" stroke={LINE_COLOR[l.style]} strokeWidth={2} strokeDasharray={l.style === "prev" ? "4 3" : undefined} strokeLinecap="round" /></svg>{l.label}</li>)}
          {trend.partial && lastIdx >= 0 && <li className="inline-flex items-center gap-1.5"><svg width="10" height="10" aria-hidden><circle cx="5" cy="5" r="4" fill={NOW} stroke={MAIN} strokeWidth={1.5} /></svg>τώρα</li>}
        </ul>
      </div>
      <div ref={box} className="relative" onMouseLeave={() => setHi(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img" aria-label={`${m.label}: ${m.lines.map((l) => l.label).join(" έναντι ")}`}>
          {[0, 0.5, 1].map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t * max)} y2={y(t * max)} stroke="#e6e8ee" strokeWidth={1} /><text x={L - 8} y={y(t * max) + 4} textAnchor="end" fontSize={12} fill="#6b7280" fontFamily="inherit">{fmt(t * max, true)}</text></g>)}
          {trend.labels.map((l, i) => (i % step === 0 || i === n - 1) && (i === n - 1 || n - 1 - i >= step / 2) && <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize={12} fill="#6b7280" fontFamily="inherit">{l}</text>)}
          {ordered.map((l) => {
            const color = LINE_COLOR[l.style];
            const to = l.style === "prev" ? n - 1 : l.values.reduce<number>((a, v, i) => (v != null ? i : a), -1);
            // το τελευταίο, μισό κομμάτι (η ημέρα/ώρα που τρέχει) με τελείες
            const split = trend.partial && l.style !== "prev" && to > 0;
            return (
              <g key={l.label}>
                <path d={path(l.values, split ? to - 1 : to)} fill="none" stroke={color} strokeWidth={2} strokeDasharray={l.style === "prev" ? "5 4" : undefined} strokeLinejoin="round" strokeLinecap="round" />
                {split && <path d={`M${x(to - 1).toFixed(1)},${y(l.values[to - 1] ?? 0).toFixed(1)} L${x(to).toFixed(1)},${y(l.values[to] ?? 0).toFixed(1)}`} fill="none" stroke={color} strokeWidth={2} strokeDasharray="1 4" strokeLinecap="round" />}
              </g>
            );
          })}
          {hi !== null && <line x1={x(hi)} x2={x(hi)} y1={T} y2={H - B} stroke="#9aa3b2" strokeWidth={1} strokeDasharray="3 3" />}
          {hi !== null && m.lines.map((l) => l.values[hi] != null && <circle key={l.label} cx={x(hi)} cy={y(l.values[hi]!)} r={4} fill={LINE_COLOR[l.style]} stroke="#fff" strokeWidth={2} />)}
          {main && lastIdx >= 0 && <circle cx={x(lastIdx)} cy={y(main.values[lastIdx]!)} r={5.5} fill={NOW} stroke={MAIN} strokeWidth={2} />}
          {trend.labels.map((_, i) => <rect key={i} x={x(i) - (W - L - R) / Math.max(1, n - 1) / 2} y={T} width={(W - L - R) / Math.max(1, n - 1)} height={H - T - B} fill="transparent" onMouseEnter={() => setHi(i)} onClick={() => setHi(i)} />)}
        </svg>
        {hi !== null && (
          <div className="pointer-events-none absolute top-1 z-10 min-w-40 rounded-lg border border-eu-line bg-white px-2.5 py-2 shadow-[var(--shadow-overlay)] text-[length:var(--fs-13)]" style={{ left: `${(x(hi) / W) * 100}%`, transform: `translateX(${x(hi) / W > 0.6 ? "calc(-100% - 10px)" : "10px"})` }}>
            <p className="m-0 mb-1 font-semibold text-eu-ink">{trend.full[hi]}</p>
            {m.lines.map((l) => <p key={l.label} className="m-0 flex items-center gap-2"><span className="size-2 rounded-full" aria-hidden style={{ background: LINE_COLOR[l.style] }} /><span className="text-eu-muted flex-1">{l.label}</span><b className={`font-semibold ${NUM}`}>{l.values[hi] == null ? "—" : fmt(l.values[hi]!)}</b></p>)}
          </div>
        )}
      </div>
      <figcaption className="sr-only"><table><thead><tr><th>Περίοδος</th>{m.lines.map((l) => <th key={l.label}>{l.label}</th>)}</tr></thead><tbody>{trend.full.map((f, i) => <tr key={i}><td>{f}</td>{m.lines.map((l) => <td key={l.label}>{l.values[i] == null ? "—" : fmt(l.values[i]!)}</td>)}</tr>)}</tbody></table></figcaption>
    </figure>
  );
}

/* ---------------- στοιβαγμένες στήλες (π.χ. αποστολές ανά courier) ---------------- */
function Seg({ h, color, children }: { h: number; color: string; children?: ReactNode }) {
  const s = sx({ height: `${h}%`, background: color });
  return <span className={`block w-full first:rounded-t-[4px] ${s.className}`}>{s.node}{children}</span>;
}
export function StackBars({ stack }: { stack: NonNullable<WidgetData["stack"]> }) {
  const [hi, setHi] = useState<number | null>(null);
  const n = stack.labels.length;
  const tot = stack.labels.map((_, i) => stack.series.reduce((s, x) => s + x.values[i], 0));
  const max = nice(Math.max(1, ...tot));
  const step = Math.max(1, Math.ceil(n / 8));
  return (
    <figure className="m-0 grid gap-2 min-w-0">
      {stack.series.length > 0 && <ul className="m-0 p-0 list-none flex flex-wrap gap-x-4 gap-y-1 text-eu-ink-2 text-[length:var(--fs-13)]">{stack.series.map((s) => { const c = sx({ background: s.color }); return <li key={s.label} className="inline-flex items-center gap-1.5">{c.node}<span className={`size-2.5 rounded-sm ${c.className}`} aria-hidden />{s.label} <b className={`font-semibold ${NUM}`}>{s.values.reduce((a, b) => a + b, 0)}</b></li>; })}</ul>}
      <div className="relative grid grid-cols-[2.5rem_1fr] gap-1.5" onMouseLeave={() => setHi(null)}>
        <div className="relative h-44 text-eu-muted text-[length:var(--fs-13)] text-right" aria-hidden><span className="absolute right-0 top-0 -translate-y-1/2">{max}</span><span className="absolute right-0 top-1/2 -translate-y-1/2">{max / 2}</span><span className="absolute right-0 bottom-0 translate-y-1/2">0</span></div>
        <div className="relative h-44 flex items-end gap-[2px] border-b border-eu-line" aria-hidden>
          {stack.labels.map((_, i) => (
            <div key={i} className={`relative flex-1 h-full flex justify-center ${hi === i ? "opacity-100" : hi !== null ? "opacity-60" : ""}`} onMouseEnter={() => setHi(i)} onClick={() => setHi(i)}>
              <div className="h-full w-full max-w-14 flex flex-col justify-end gap-[2px]">{[...stack.series].reverse().map((s) => s.values[i] > 0 && <Seg key={s.label} h={(s.values[i] / max) * 100} color={s.color} />)}</div>
            </div>
          ))}
          {hi !== null && (
            <div className="pointer-events-none absolute top-0 z-10 min-w-36 rounded-lg border border-eu-line bg-white px-2.5 py-2 shadow-[var(--shadow-overlay)] text-[length:var(--fs-13)]" style={{ left: `${((hi + 0.5) / n) * 100}%`, transform: `translateX(${(hi + 0.5) / n > 0.6 ? "calc(-100% - 8px)" : "8px"})` }}>
              <p className="m-0 mb-1 font-semibold text-eu-ink">{stack.full[hi]}</p>
              {stack.series.map((s) => <p key={s.label} className="m-0 flex items-center gap-2"><span className="size-2 rounded-sm" aria-hidden style={{ background: s.color }} /><span className="text-eu-muted flex-1">{s.label}</span><b className={`font-semibold ${NUM}`}>{s.values[hi]}</b></p>)}
              <p className="m-0 mt-1 pt-1 border-t border-eu-line flex justify-between"><span className="text-eu-muted">Σύνολο</span><b className={NUM}>{tot[hi]}</b></p>
            </div>
          )}
        </div>
        <span />
        <div className="flex text-eu-muted text-[length:var(--fs-13)]" aria-hidden>{stack.labels.map((l, i) => <span key={i} className={`flex-1 text-center whitespace-nowrap ${i % (step * 2) ? "@max-md:invisible" : ""}`}>{i % step === 0 ? l : ""}</span>)}</div>
      </div>
      <figcaption className="sr-only"><table><tbody>{stack.full.map((f, i) => <tr key={i}><td>{f}</td>{stack.series.map((s) => <td key={s.label}>{s.label}: {s.values[i]}</td>)}</tr>)}</tbody></table></figcaption>
    </figure>
  );
}

/* ---------------- κατάταξη με λεπτές μπάρες ---------------- */
export function RankList({ rank }: { rank: NonNullable<WidgetData["rank"]> }) {
  const max = Math.max(1e-9, ...rank.filter((r) => !r.other).map((r) => r.value));
  return (
    <ol className="m-0 p-0 list-none grid gap-2.5">
      {rank.map((r, i) => {
        const inner = (
          <span className="grid gap-1 min-w-0">
            <span className="flex items-baseline gap-2 min-w-0">
              <span className={`min-w-0 flex-1 truncate text-[length:var(--fs-14)] ${r.other ? "text-eu-muted" : "text-eu-ink"}`} title={r.label}>{r.label}</span>
              {r.share != null && !r.other && <span className={`shrink-0 text-eu-muted text-[length:var(--fs-13)] ${NUM}`}>{Math.round(r.share)}%</span>}
              <span className={`shrink-0 font-semibold text-[length:var(--fs-14)] ${NUM} ${r.tone === "bad" ? "text-eu-red" : r.other ? "text-eu-muted" : "text-eu-ink"}`}>{r.display}</span>
            </span>
            <Fill pct={r.other ? Math.min(100, (r.value / max) * 100) : (r.value / max) * 100} className={r.other ? "bg-[#c4c9d3]" : r.tone === "bad" ? BAR.bad : "bg-eu-blue"} />
            {(r.sub || (r.delta && r.delta.text !== "νέο")) && <span className="flex flex-wrap items-center gap-x-2 text-eu-muted text-[length:var(--fs-13)] leading-tight">{r.tone === "warn" && <ToneIcon tone="warn" className="size-3.5" />}{r.sub}{r.delta && r.delta.text !== "νέο" && <span className={`inline-flex items-center gap-0.5 ${r.delta.good === null || r.delta.dir === "flat" ? "" : r.delta.good ? "text-eu-green" : "text-eu-red"}`}>{r.delta.dir === "up" ? <ArrowUpRight className="size-3.5" aria-hidden /> : r.delta.dir === "down" ? <ArrowDownRight className="size-3.5" aria-hidden /> : null}{r.delta.text}</span>}</span>}
          </span>
        );
        return <li key={i}>{r.href ? <Link href={r.href} className="block rounded-lg hover:bg-eu-surface/60">{inner}</Link> : inner}</li>;
      })}
    </ol>
  );
}

/* ---------------- μερίδια σε μία ράβδο ---------------- */
export function Mix({ mix }: { mix: NonNullable<WidgetData["mix"]> }) {
  const total = mix.reduce((s, m) => s + m.value, 0) || 1;
  const color = (i: number) => (i < PALETTE.length ? PALETTE[i] : "#AAB1BE");
  return (
    <figure className="m-0 grid gap-2.5">
      <div className="flex h-3 gap-[2px] rounded-full overflow-hidden" aria-hidden>
        {mix.map((m, i) => { const s = sx({ flex: m.value, background: color(i) }); return <span key={m.label} className={s.className} title={`${m.label}: ${m.display ?? m.value}`}>{s.node}</span>; })}
      </div>
      <figcaption>
        <ul className="m-0 p-0 list-none grid gap-1.5">
          {mix.map((m, i) => { const s = sx({ background: color(i) }); return <li key={m.label} className="flex items-center gap-2 text-[length:var(--fs-14)]">{s.node}<span className={`size-2.5 rounded-sm shrink-0 ${s.className}`} aria-hidden /><span className="flex-1 min-w-0 truncate text-eu-ink-2">{m.label}</span><span className={`text-eu-muted text-[length:var(--fs-13)] ${NUM}`}>{m.display ?? m.value}</span><b className={`w-11 text-right font-semibold ${NUM}`}>{Math.round((m.value / total) * 100)}%</b></li>; })}
        </ul>
      </figcaption>
    </figure>
  );
}

/* ---------------- θερμικός χάρτης ---------------- */
export function Heat({ heat }: { heat: NonNullable<WidgetData["heat"]> }) {
  const max = Math.max(1, ...heat.values.flat());
  const level = (v: number) => (v <= 0 ? 0 : Math.min(4, Math.ceil((v / max) * 4)));
  return (
    <figure className="m-0 grid gap-2 min-w-0">
      <table className="w-full border-separate border-spacing-[3px] table-fixed text-[length:var(--fs-13)]">
        <thead><tr><th className="w-10" /><>{heat.cols.map((c, i) => <th key={c} scope="col" className="font-normal text-eu-muted text-center px-0"><span className="hidden @lg:inline">{c}</span><span className="@lg:hidden">{i % 2 === 0 ? c.slice(0, 2) : ""}</span></th>)}</></tr></thead>
        <tbody>
          {heat.rows.map((r, ri) => (
            <tr key={r}>
              <th scope="row" className="font-normal text-eu-muted text-left pr-1">{r}</th>
              {heat.values[ri].map((v, ci) => { const s = sx({ background: HEAT[level(v)] }); return <td key={ci} className={`h-7 rounded-[4px] text-center ${NUM} ${level(v) >= 3 ? "text-white" : "text-eu-ink-2"} ${s.className}`} title={`${r} ${heat.cols[ci]}: ${v} ${heat.unit}`}>{s.node}<span className="hidden @2xl:inline">{v || ""}</span><span className="sr-only">{v} {heat.unit}</span></td>; })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex items-center gap-1.5 text-eu-muted text-[length:var(--fs-13)]" aria-hidden>λιγότερες{HEAT.map((c) => { const s = sx({ background: c }); return <span key={c} className={`size-3 rounded-[3px] ${s.className}`}>{s.node}</span>; })}περισσότερες</div>
    </figure>
  );
}

/* ---------------- πίνακας (σε στενό χώρο γίνεται κάρτες) ---------------- */
export function DataTable({ table }: { table: NonNullable<WidgetData["table"]> }) {
  // eslint-disable-next-line @next/next/no-img-element -- μικρογραφία 40px από το CDN μας, ήδη βελτιστοποιημένη
  const thumb = (src?: string) => (src ? <img src={src} alt="" loading="lazy" className="size-10 shrink-0 rounded-md border border-eu-line object-contain bg-white" /> : null);
  const title = (r: NonNullable<WidgetData["table"]>["rows"][number]) => (
    <span className="flex items-center gap-2.5 min-w-0">
      {thumb(r.img)}
      <span className="grid min-w-0">
        <span className="flex items-center gap-1.5 min-w-0"><span className="truncate font-semibold text-eu-ink text-[length:var(--fs-14)]" title={r.title}>{r.title}</span>{r.badge && <span className={`shrink-0 inline-flex items-center gap-0.5 rounded-full px-1.5 h-5 text-[length:var(--fs-13)] font-semibold ${r.tone === "bad" ? "bg-eu-red/10 text-eu-red" : "bg-eu-amber/15 text-eu-amber"}`}>{r.tone === "bad" && <CircleAlert className="size-3" aria-hidden />}{r.badge}</span>}</span>
        {r.sub && <span className="truncate text-eu-muted text-[length:var(--fs-13)]">{r.sub}</span>}
      </span>
    </span>
  );
  return (
    <>
      <table className="hidden @lg:table w-full border-collapse text-[length:var(--fs-14)]">
        <thead><tr className="border-b border-eu-line">{table.head.map((h, i) => <th key={h} scope="col" className={`py-1.5 font-normal text-eu-muted text-[length:var(--fs-13)] ${i ? "text-right pl-3 whitespace-nowrap" : "text-left"}`}>{h}</th>)}</tr></thead>
        <tbody>
          {table.rows.map((r, k) => (
            <tr key={k} className="border-b border-eu-line last:border-0 hover:bg-eu-surface/50">
              <td className="py-1.5 max-w-0 w-full">{r.href ? <Link href={r.href} className="block hover:underline decoration-eu-line">{title(r)}</Link> : title(r)}</td>
              {r.cells.map((c, i) => <td key={i} className={`py-1.5 pl-3 text-right whitespace-nowrap ${NUM} ${i === r.cells.length - 1 && r.tone === "bad" ? "text-eu-red font-semibold" : "text-eu-ink"}`}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="@lg:hidden m-0 p-0 list-none grid divide-y divide-eu-line">
        {table.rows.map((r, k) => (
          <li key={k} className="py-2 grid gap-1">
            {r.href ? <Link href={r.href}>{title(r)}</Link> : title(r)}
            <dl className="m-0 flex flex-wrap gap-x-3 gap-y-0.5 text-[length:var(--fs-13)]">{r.cells.map((c, i) => <div key={i} className="inline-flex gap-1"><dt className="text-eu-muted">{table.head[i + 1]}</dt><dd className={`m-0 font-semibold ${NUM}`}>{c}</dd></div>)}</dl>
          </li>
        ))}
      </ul>
    </>
  );
}
