"use client";

import { useState, type ReactNode } from "react";
import { Flame, Gauge as GaugeIcon, Ruler } from "lucide-react";
import { sx } from "@/components/ui/sx";

/**
 * Υπολογιστές Wellness: BMI με μετρητή-βελόνα, BMR/TDEE (Mifflin–St Jeor) και αναλογία μέσης/ύψους.
 * Όλα υπολογίζονται ζωντανά στη σελίδα — τίποτα δεν αποθηκεύεται, τίποτα δεν φεύγει από τη συσκευή.
 */

const n1 = (v: number) => v.toLocaleString("el-GR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const n0 = (v: number) => Math.round(v).toLocaleString("el-GR");

const C = { ok: "var(--wl-ok)", warn: "var(--wl-warn)", bad: "var(--wl-bad)" };
/** χρώμα «φαναριού» ως κλάση Tailwind (όχι inline style — CSP) */
const toneClass = { ok: "bg-[var(--wl-ok)]", warn: "bg-[var(--wl-warn)]", bad: "bg-[var(--wl-bad)]" } as const;
const bmiTone = (b: number) => (b < 18.5 ? "warn" : b < 25 ? "ok" : b < 30 ? "warn" : "bad") as keyof typeof toneClass;
const bmiLabel = (b: number) => (b < 18.5 ? "Κάτω από το φυσιολογικό" : b < 25 ? "Φυσιολογικό" : b < 30 ? "Αυξημένο" : "Πολύ αυξημένο");

/** Ημικυκλικός μετρητής BMI (15–40) με ζώνες και βελόνα. */
function BmiGauge({ value }: { value: number }) {
  const cx = 110, cy = 104, r = 86;
  const angle = (v: number) => (-180 + (Math.min(40, Math.max(15, v)) - 15) / 25 * 180) * (Math.PI / 180);
  const pt = (v: number, rad = r) => ({ x: cx + rad * Math.cos(angle(v)), y: cy + rad * Math.sin(angle(v)) });
  const arc = (a: number, b: number) => { const p1 = pt(a), p2 = pt(b); return `M ${p1.x} ${p1.y} A ${r} ${r} 0 0 1 ${p2.x} ${p2.y}`; };
  const zones: [number, number, string][] = [[15, 18.35, C.warn], [18.65, 24.85, C.ok], [25.15, 29.85, C.warn], [30.15, 40, C.bad]];
  const tip = pt(value, r - 20);
  return (
    <svg viewBox="0 0 220 116" className="w-full max-w-64 mx-auto" role="img" aria-label={`Δείκτης μάζας σώματος ${n1(value)} — ${bmiLabel(value)}`}>
      {zones.map(([a, b, c]) => <path key={a} d={arc(a, b)} fill="none" stroke={c} strokeWidth="13" strokeLinecap="butt" opacity=".85" />)}
      <line x1={cx} y1={cy} x2={tip.x} y2={tip.y} stroke="var(--wl-ink)" strokeWidth="3" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="5.5" fill="var(--wl-ink)" />
    </svg>
  );
}

function Field({ label, unit, value, min, max, step = 1, onChange }: { label: string; unit: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <label className="grid gap-1.5">
      <span className="flex items-baseline justify-between gap-2">
        <span className="font-bold text-[var(--wl-ink-2)] text-[length:var(--fs-14)]">{label}</span>
        <span className="font-heading font-bold text-[var(--wl-ink)] text-[length:var(--fs-16)] tabular-nums">{step < 1 ? n1(value) : n0(value)} <span className="font-normal text-[var(--wl-mut)] text-[length:var(--fs-13)]">{unit}</span></span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} className="w-full accent-[var(--wl-green)]" aria-label={`${label} (${unit})`} />
    </label>
  );
}

function Card({ icon, title, children, reco }: { icon: ReactNode; title: string; children: ReactNode; reco?: ReactNode }) {
  return (
    <section className="grid gap-4 content-start rounded-3xl bg-white border border-[var(--wl-sand-2)] p-5 @3xl:p-6">
      <h2 className="m-0 flex items-center gap-2.5 font-heading font-bold text-[var(--wl-ink)] text-[length:var(--fs-19)]">
        <span className="grid place-items-center size-9 rounded-xl bg-[var(--wl-soft)] text-[var(--wl-deep)]">{icon}</span> {title}
      </h2>
      {children}
      {reco}
    </section>
  );
}

export function Calculators({ recos }: { recos?: { bmi?: ReactNode; tdee?: ReactNode; whtr?: ReactNode } }) {
  const [h, setH] = useState(172);
  const [w, setW] = useState(78);
  const [waist, setWaist] = useState(88);
  const [age, setAge] = useState(38);
  const [male, setMale] = useState(true);
  const [act, setAct] = useState(1.375);

  const bmi = w / (h / 100) ** 2;
  const range: [number, number] = [18.5 * (h / 100) ** 2, 24.9 * (h / 100) ** 2];
  const bmr = 10 * w + 6.25 * h - 5 * age + (male ? 5 : -161);
  const tdee = bmr * act;
  const ratio = waist / h;
  const ratioLabel = ratio < 0.5 ? "Στο υγιές εύρος" : ratio < 0.6 ? "Αυξημένη — αξίζει προσοχή" : "Πολύ αυξημένη";
  const markerPct = Math.min(100, Math.max(0, (ratio - 0.3) / 0.4 * 100));
  const marker = sx({ left: `${markerPct.toFixed(1)}%` });

  return (
    <div className="grid gap-4">
      <div className="grid @4xl:grid-cols-3 gap-4 items-start">
        {/* BMI */}
        <Card icon={<GaugeIcon className="size-5" aria-hidden />} title="Δείκτης μάζας σώματος (BMI)" reco={recos?.bmi}>
          <BmiGauge value={bmi} />
          <div className="text-center -mt-2">
            <div className="font-heading font-bold text-[var(--wl-ink)] text-[length:var(--fs-34)] leading-none tabular-nums">{n1(bmi)}</div>
            <div className="font-bold text-[length:var(--fs-14)] mt-1" aria-live="polite">
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-white ${toneClass[bmiTone(bmi)]}`}>{bmiLabel(bmi)}</span>
            </div>
          </div>
          <Field label="Ύψος" unit="εκ." value={h} min={140} max={210} onChange={setH} />
          <Field label="Βάρος" unit="κιλά" value={w} min={40} max={180} onChange={setW} />
          <p className="m-0 rounded-xl bg-[var(--wl-bg)] px-3 py-2 text-[var(--wl-ink-2)] text-[length:var(--fs-13)]">
            Για το ύψος σου, εύρος αναφοράς <b className="tabular-nums">{n1(range[0])} – {n1(range[1])} κιλά</b>.
          </p>
        </Card>

        {/* BMR / TDEE */}
        <Card icon={<Flame className="size-5" aria-hidden />} title="Μεταβολισμός & ημερήσιες θερμίδες" reco={recos?.tdee}>
          <div className="flex gap-2" role="radiogroup" aria-label="Φύλο">
            {([["Άνδρας", true], ["Γυναίκα", false]] as const).map(([lb, v]) => (
              <button key={lb} type="button" role="radio" aria-checked={male === v} onClick={() => setMale(v)}
                className={`flex-1 rounded-full min-h-11 font-bold text-[length:var(--fs-14)] ${male === v ? "bg-[var(--wl-deep)] text-white" : "bg-[var(--wl-bg)] text-[var(--wl-ink-2)] hover:bg-[var(--wl-sand)]"}`}>{lb}</button>
            ))}
          </div>
          <Field label="Ηλικία" unit="ετών" value={age} min={18} max={90} onChange={setAge} />
          <label className="grid gap-1.5">
            <span className="font-bold text-[var(--wl-ink-2)] text-[length:var(--fs-14)]">Δραστηριότητα</span>
            <select value={act} onChange={(e) => setAct(+e.target.value)} className="rounded-xl border-2 border-[var(--wl-sand-2)] bg-white px-3 min-h-11 text-[length:var(--fs-15)]">
              <option value={1.2}>Καθιστική (γραφείο, λίγο περπάτημα)</option>
              <option value={1.375}>Ελαφριά (1–3 προπονήσεις/εβδομάδα)</option>
              <option value={1.55}>Μέτρια (3–5 προπονήσεις/εβδομάδα)</option>
              <option value={1.725}>Έντονη (6–7 προπονήσεις/εβδομάδα)</option>
            </select>
          </label>
          <div className="grid gap-2" aria-live="polite">
            {([["Βασικός μεταβολισμός (BMR)", bmr], ["Συντήρηση βάρους (TDEE)", tdee], ["Ήπια απώλεια (−500)", tdee - 500], ["Ήπια αύξηση (+300)", tdee + 300]] as const).map(([lb, v], i) => {
              const bar = sx({ width: `${Math.min(100, v / (tdee + 600) * 100).toFixed(1)}%` });
              return (
                <div key={lb} className="grid gap-1">
                  <span className="flex justify-between text-[length:var(--fs-13)]"><span className="font-semibold text-[var(--wl-ink-2)]">{lb}</span><b className="tabular-nums text-[var(--wl-ink)]">{n0(v)} kcal</b></span>
                  <span className="block h-2 rounded-full bg-[var(--wl-bg)] overflow-hidden">
                    {bar.node}
                    <span className={`block h-full rounded-full transition-[width] duration-300 ${i === 1 ? "bg-[var(--wl-green)]" : "bg-[var(--wl-sand-2)]"} ${bar.className}`} />
                  </span>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Μέση / ύψος */}
        <Card icon={<Ruler className="size-5" aria-hidden />} title="Αναλογία μέσης / ύψους" reco={recos?.whtr}>
          <Field label="Περίμετρος μέσης" unit="εκ." value={waist} min={55} max={150} onChange={setWaist} />
          <p className="m-0 text-[var(--wl-mut)] text-[length:var(--fs-13)]">Το ύψος έρχεται από τον υπολογιστή BMI ({n0(h)} εκ.).</p>
          <div className="text-center">
            <span className="font-heading font-bold text-[length:var(--fs-34)] tabular-nums" aria-live="polite">{ratio.toLocaleString("el-GR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            <div className="mt-1"><span className={`inline-flex rounded-full px-3 py-1 font-bold text-white text-[length:var(--fs-14)] ${toneClass[ratio < 0.5 ? "ok" : ratio < 0.6 ? "warn" : "bad"]}`}>{ratioLabel}</span></div>
          </div>
          <div className="relative mt-1">
            <div className="flex h-3 rounded-full overflow-hidden">
              <span className="basis-1/2 bg-[var(--wl-ok)]/80" /><span className="basis-1/4 bg-[var(--wl-warn)]/80" /><span className="basis-1/4 bg-[var(--wl-bad)]/80" />
            </div>
            {marker.node}
            <span className={`absolute -top-1 size-5 rounded-full border-[3px] border-[var(--wl-ink)] bg-white -translate-x-1/2 transition-[left] duration-300 ${marker.className}`} aria-hidden />
            <div className="flex justify-between text-[var(--wl-mut)] text-[length:var(--fs-12)] mt-1.5"><span>0,30</span><span>0,50</span><span>0,60</span><span>0,70</span></div>
          </div>
          <p className="m-0 rounded-xl bg-[var(--wl-bg)] px-3 py-2 text-[var(--wl-ink-2)] text-[length:var(--fs-13)]">Κάτω από 0,50 θεωρείται γενικά υγιές για ενήλικες — «η μέση κάτω από το μισό του ύψους».</p>
        </Card>
      </div>
      <p className="m-0 text-[var(--wl-mut)] text-[length:var(--fs-13)]">Οι τιμές είναι ενδεικτικές για ενήλικες και δεν αποτελούν ιατρική συμβουλή. Τίποτα δεν αποθηκεύεται — όλα υπολογίζονται στη συσκευή σου.</p>
    </div>
  );
}
