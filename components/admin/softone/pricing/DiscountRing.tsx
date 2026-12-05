"use client";
import { useMemo, useState } from "react";
import { CircleDot, Lightbulb } from "lucide-react";
import type { Ring } from "@/lib/softone/pricing-policy-core";

// μονόχρωμη κλίμακα eu-blue, ανοιχτό → σκούρο (ελέγχθηκε με το validate_palette του dataviz, --ordinal)
const RAMP = ["#98b6e4", "#7099d6", "#4e7cc4", "#3567b3", "#1d428a", "#122a58"];
const BINS: [number, string][] = [[5, "έως 5 %"], [9, "6–9 %"], [12.45, "10–12,45 %"], [13.5, "13–13,5 %"], [20, "14–20 %"], [Infinity, "πάνω από 20 %"]];
const binOf = (v: number) => BINS.findIndex(([max]) => v <= max);
const pct = (n: number) => `${n.toLocaleString("el-GR", { maximumFractionDigits: 2 })} %`;
const C = 360, R0 = 150, R1 = 196, L0 = 202, L1 = 276, E0 = 282, E1 = 294;
const P = (r: number, a: number) => [C + r * Math.sin(a), C - r * Math.cos(a)];
const arc = (r0: number, r1: number, a0: number, a1: number) => {
  const big = a1 - a0 > Math.PI ? 1 : 0, [x0, y0] = P(r1, a0), [x1, y1] = P(r1, a1), [x2, y2] = P(r0, a1), [x3, y3] = P(r0, a0);
  return `M${x0},${y0}A${r1},${r1} 0 ${big} 1 ${x1},${y1}L${x2},${y2}A${r0},${r0} 0 ${big} 0 ${x3},${y3}Z`;
};
const short = (s: string) => s.replace(/\s*\([^)]*\)$/, "");
type Hover = { g: number; l: number | null } | null;

/**
 * «Δαχτυλίδι εκπτώσεων» ενός κανόνα: μέσα οι ομάδες (π.χ. προμηθευτές, τόξο ∝ πλήθος), έξω κάθε εγγραφή χρωματισμένη με
 * την έκπτωση 1, λεπτό εξωτερικό τόξο για την έκπτωση 2 (διαδοχική). Λεπτομέρειες στο κέντρο στο πέρασμα.
 */
export function DiscountRing({ ring, name, sliceLabel, groupLabel, leafLabel }: {
  ring: Ring; name: (dimId: number, v: number) => string; sliceLabel: string | null; groupLabel: string; leafLabel: string;
}) {
  const [si, setSi] = useState(0);
  const [hover, setHover] = useState<Hover>(null);
  const slice = ring.slices[si] ?? ring.slices[0];
  const total = slice.groups.reduce((t, g) => t + g.leaves.length, 0);

  const geo = useMemo(() => {
    const GAP = slice.groups.length > 1 ? 0.012 : 0, unit = (2 * Math.PI - GAP * slice.groups.length) / total;
    const starts = slice.groups.map((_, gi) => slice.groups.slice(0, gi).reduce((t, g) => t + g.leaves.length * unit + GAP, 0));
    return slice.groups.map((g, gi) => {
      const a0 = starts[gi], span = g.leaves.length * unit;
      return { a0, span, leaves: g.leaves.map((_, i) => [a0 + i * unit, a0 + (i + 1) * unit] as const) };
    });
  }, [slice, total]);

  const counts = RAMP.map(() => 0);
  for (const g of slice.groups) for (const l of g.leaves) counts[binOf(l.v[0])]++;
  const maxCount = Math.max(...counts, 1);

  const h = hover && slice.groups[hover.g];
  const leaf = h && hover.l != null ? h.leaves[hover.l] : null;
  const cascade = leaf ? 100 * (1 - leaf.v.reduce((t, v) => t * (1 - v / 100), 1)) : 0;
  const center = leaf && h
    ? { a: `${short(name(ring.groupDim, h.id))}`, b: leaf.v.filter((v) => v).map(pct).join(" + "), c: name(ring.leafDim, leaf.id).slice(0, 46), d: leaf.v.filter((v) => v).length > 1 ? `συνολικά ${pct(cascade)} διαδοχικά` : "μία έκπτωση" }
    : h
      ? { a: short(name(ring.groupDim, h.id)), b: `${h.leaves.length.toLocaleString("el-GR")} εγγραφές`, c: `μέση έκπτωση ${pct(h.leaves.reduce((t, l) => t + l.v[0], 0) / h.leaves.length)}`, d: `μέγιστη ${pct(Math.max(...h.leaves.map((l) => l.v[0])))}` }
      : { a: sliceLabel ? `${sliceLabel}: ${name(ring.sliceDim!, slice.id)}` : groupLabel, b: `${total.toLocaleString("el-GR")} εγγραφές`, c: `${slice.groups.length} διαφορετικές τιμές «${groupLabel}»`, d: "πέρνα από ένα τόξο" };
  const lit = (g: number, l: number | null) => !hover || (hover.g === g && (hover.l == null || hover.l === l));

  return (
    <div className="grid grid-cols-1 @4xl:grid-cols-[minmax(0,1fr)_22rem] gap-6 rounded-2xl bg-white border border-eu-line p-5 min-w-0" data-help="pricing.ring">
      <div className="grid gap-3 min-w-0">
        {ring.slices.length > 1 && (
          <div className="flex flex-wrap gap-2" role="tablist" aria-label={sliceLabel ?? ""}>
            {ring.slices.map((s, i) => (
              <button key={s.id} role="tab" aria-selected={i === si} onClick={() => { setSi(i); setHover(null); }}
                className={`rounded-full px-3 min-h-9 text-[length:var(--fs-13)] font-bold transition-colors ${i === si ? "bg-eu-navy text-white" : "bg-white border border-eu-line text-eu-ink hover:border-eu-blue"}`}>{name(ring.sliceDim!, s.id)}</button>
            ))}
          </div>
        )}
        <svg viewBox="-120 -100 960 920" className="w-full max-w-[760px] h-auto mx-auto" role="img" aria-label={`Εκπτώσεις ανά «${groupLabel}» και «${leafLabel}»`} onMouseLeave={() => setHover(null)}>
          {slice.groups.map((g, gi) => {
            const { a0, span, leaves } = geo[gi], mid = a0 + span / 2, deg = (mid * 180) / Math.PI, flip = deg > 180, [lx, ly] = P(306, mid);
            return (
              <g key={g.id}>
                <path d={arc(R0, R1, a0, a0 + span)} fill={gi % 2 ? "#c9d0db" : "#dde2ea"} stroke="#fff" strokeWidth={1.5} opacity={lit(gi, null) || hover?.g === gi ? 1 : 0.2}
                  className="cursor-pointer transition-opacity" onMouseEnter={() => setHover({ g: gi, l: null })} />
                {g.leaves.map((l, li) => {
                  const [b0, b1] = leaves[li], on = lit(gi, li), focus = hover?.l === li && hover.g === gi;
                  return (
                    <g key={l.id} opacity={on ? 1 : 0.18} onMouseEnter={() => setHover({ g: gi, l: li })} className="transition-opacity">
                      <path d={arc(L0, L1, b0, b1)} fill={RAMP[binOf(l.v[0])]} stroke={focus ? "#14213d" : "#fff"} strokeWidth={focus ? 1.5 : 0.6} />
                      {l.v[1] ? <path d={arc(E0, E1, b0, b1)} fill={RAMP[binOf(l.v[1])]} stroke={focus ? "#14213d" : "#fff"} strokeWidth={focus ? 1.5 : 0.6} /> : null}
                    </g>
                  );
                })}
                {g.leaves.length >= Math.max(3, total * 0.014) && (
                  <text x={lx} y={ly} fontSize={12.5} fill="#14213d" dominantBaseline="middle" textAnchor={flip ? "end" : "start"} transform={`rotate(${flip ? deg + 90 : deg - 90} ${lx} ${ly})`} className="pointer-events-none">
                    {`${short(name(ring.groupDim, g.id)).slice(0, 20)} · ${g.leaves.length}`}
                  </text>
                )}
              </g>
            );
          })}
          <g textAnchor="middle" className="pointer-events-none tabular-nums">
            <text x={C} y={C - 20} fontSize={15} fill="#4a5570">{center.a.slice(0, 40)}</text>
            <text x={C} y={C + 14} fontSize={30} fontWeight={700} fill="#14213d">{center.b}</text>
            <text x={C} y={C + 40} fontSize={13} fill="#4a5570">{center.c}</text>
            <text x={C} y={C + 60} fontSize={13} fill="#7a849b">{center.d}</text>
          </g>
        </svg>
      </div>

      <div className="grid gap-4 content-start text-[length:var(--fs-13)]">
        <div className="grid gap-1.5">
          <b className="text-eu-ink text-[length:var(--fs-15)]">{ring.fields[0]}</b>
          {BINS.map(([, label], i) => (
            <div key={label} className="grid grid-cols-[1rem_7rem_1fr_2.5rem] gap-2 items-center">
              <span className="size-4 rounded" style={{ background: RAMP[i] }} aria-hidden />
              <span className="text-eu-ink">{label}</span>
              <span className="h-2.5 rounded-r bg-eu-muted/40" style={{ width: `${(100 * counts[i]) / maxCount}%` }} aria-hidden />
              <span className="tabular-nums font-bold text-right">{counts[i].toLocaleString("el-GR")}</span>
            </div>
          ))}
          <span className="text-eu-muted text-[length:var(--fs-12)]">Μήκος μπάρας = πόσες εγγραφές έχουν αυτή την έκπτωση</span>
        </div>
        <div className="grid gap-1 text-eu-ink-3 leading-snug">
          <span className="inline-flex items-center gap-1.5"><CircleDot className="size-3.5 text-eu-muted" aria-hidden /> Μέσα: «{groupLabel}», τόξο ανάλογο με το πλήθος</span>
          <span className="inline-flex items-center gap-1.5"><CircleDot className="size-3.5 text-eu-blue" aria-hidden /> Έξω: κάθε «{leafLabel}» με το χρώμα της «{ring.fields[0]}»</span>
          {ring.fields[1] && <span className="inline-flex items-center gap-1.5"><CircleDot className="size-3.5 text-eu-navy" aria-hidden /> Λεπτό εξωτερικό τόξο: «{ring.fields[1]}», υπολογίζεται μετά την πρώτη</span>}
        </div>
        {ring.slices.length > 1 && (
          <div className={`rounded-xl border p-3 leading-relaxed ${ring.same / ring.leaves >= 0.8 ? "bg-eu-amber/10 border-eu-amber/40" : "bg-eu-surface border-eu-line"}`}>
            <span className="inline-flex items-center gap-1.5 font-bold text-eu-ink"><Lightbulb className="size-4 text-eu-amber" aria-hidden /> Εύρημα</span>
            <p className="m-0 mt-1 text-eu-ink">
              Και οι {ring.slices.length} τιμές της συνθήκης «{sliceLabel}» δίνουν ίδιες εκπτώσεις σε <b className="tabular-nums">{ring.same.toLocaleString("el-GR")}</b> από τις {ring.leaves.toLocaleString("el-GR")} γραμμές.
              {ring.same / ring.leaves >= 0.8 ? ` Ουσιαστικά είναι ο ίδιος πίνακας γραμμένος ${ring.slices.length} φορές: μια αλλαγή έκπτωσης πρέπει σήμερα να γίνει σε ${ring.slices.length} σημεία.` : ""}
            </p>
          </div>
        )}
        <details>
          <summary className="cursor-pointer text-eu-blue font-bold min-h-11 inline-flex items-center">Δες ως πίνακα</summary>
          <table className="w-full border-collapse tabular-nums">
            <thead className="text-eu-muted text-[length:var(--fs-12)]"><tr><th className="text-left p-1.5 border-b border-eu-line">{groupLabel}</th><th className="text-right p-1.5 border-b border-eu-line">Εγγρ.</th><th className="text-right p-1.5 border-b border-eu-line">Μέση</th><th className="text-right p-1.5 border-b border-eu-line">Μέγ.</th></tr></thead>
            <tbody>{slice.groups.map((g) => (
              <tr key={g.id}><td className="p-1.5 border-b border-eu-line">{short(name(ring.groupDim, g.id))}</td><td className="p-1.5 border-b border-eu-line text-right">{g.leaves.length}</td>
                <td className="p-1.5 border-b border-eu-line text-right">{pct(g.leaves.reduce((t, l) => t + l.v[0], 0) / g.leaves.length)}</td><td className="p-1.5 border-b border-eu-line text-right">{pct(Math.max(...g.leaves.map((l) => l.v[0])))}</td></tr>
            ))}</tbody>
          </table>
        </details>
      </div>
    </div>
  );
}
