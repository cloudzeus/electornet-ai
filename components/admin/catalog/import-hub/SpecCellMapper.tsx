"use client";
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { TargetGroup, type CellGroup, type CellLabel, type TargetView, type RestPill } from "@/components/data-import/TargetGroup";
import { SpecOverview, type OverviewGroup } from "@/components/data-import/SpecOverview";
import { ValuesPanel, type ValueConversion, type FreshValue } from "@/components/data-import/ValuesPanel";
import { CompositeDecoder } from "@/components/data-import/CompositeDecoder";
import { Notice } from "@/components/data-import/ColumnQuestions";
import { LABELS_EL, fmt } from "@/components/data-import/labels.el";
import type { Choice, Tone } from "@/components/data-import/ChoiceSelect";
import { SPEC_VALUE_IGNORE } from "@/lib/data-import/value-uniform";
import type { SpecCellGroup, EnrichFound } from "@/lib/catalog/foreign-import/server";
import { withDoubts, type SpecAiPick } from "@/lib/catalog/import-hub/spec-ai-core";
import type { SpecValueMap } from "@/lib/catalog/foreign-import/core";
import { COMPOSITE_UNITS, labelExample, nameLabelTarget } from "@/lib/catalog/foreign-import/core";
import { labelNorm } from "@/lib/data-import/label-match";
import { prefillGroup, targetRows, groupCounts, counted, restOf, restDest, pickLabel, setRestDest, withSources, icecatMapOf, type GroupSources, type MovedNote, type RestDest, type SourcePicks, type TargetRow } from "@/lib/data-import/target-view";
import { specWrite, valueChanges } from "@/lib/data-import/value-uniform";
import { valueNorm } from "@/lib/data-import/value-match";
import { detectComposite, splitComposite, decodeComposite, suggestDecode, type CompositeDecode, type CompositeGuess } from "@/lib/data-import/composite";
import { askCategories } from "./PathCategories";

const L = LABELS_EL.cells;
const n = (x: number) => x.toLocaleString("el-GR");

// ---- σύνθετες τιμές (κοινά με τις σύνθετες στήλες του βήματος 2) ----
const LEN_UNITS = [{ key: "mm", label: "mm" }, { key: "cm", label: "εκ." }, { key: "m", label: "m" }], MASS_UNITS = [{ key: "g", label: "g" }, { key: "kg", label: "kg" }];
/** Μονάδες που διαλέγει ο χρήστης για έναν στόχο ([] = ο στόχος δεν έχει μονάδα, π.χ. χαρακτηριστικό). */
export const unitsFor = (t: string) => (COMPOSITE_UNITS[t] === "cm" ? LEN_UNITS : COMPOSITE_UNITS[t] === "kg" ? MASS_UNITS : []);
export const AXES = { w: "field:widthCm", h: "field:heightCm", d: "field:lengthCm" } as const;
/** Ζωντανή προεπισκόπηση μιας αποκωδικοποίησης: κελί → «Πλάτος: 10,6 · …» με τα ονόματα των στόχων. */
export const decodePreview = (samples: string[], d: CompositeDecode, targets: Choice[]) => samples.map((c) => {
  const r = decodeComposite(c, d, COMPOSITE_UNITS);
  return { cell: c, result: [...Object.entries(r.values).map(([k, v]) => `${targets.find((t) => t.key === k)?.label ?? k}: ${v.replace(".", ",")}`), ...r.warnings].join(" · ") };
});
/** Τα δείγματα σε κουτάκια και η μονάδα κάθε κομματιού όπως τη γράφει το κελί — για τον CompositeDecoder. */
export const decoderSamples = (g: CompositeGuess, d: CompositeDecode) => ({
  samples: g.samples.map((c) => ({ cell: c, pieces: (splitComposite(c, d.separator) ?? []).map((p) => p.text) })),
  cellUnits: (splitComposite(g.samples[0] ?? "", d.separator) ?? []).map((p) => p.unit),
});

/** Ετικέτες που πάνε σε διαστάσεις / βάρος: εκεί μια σύνθετη τιμή («10 x 20 x 30») θέλει ρητή αποκωδικοποίηση. */
const DECODE_TARGETS = new Set(["field:dims", "field:weightKg"]);
export type LabelToDecode = { key: string; label: string; guess: CompositeGuess };
/** Ετικέτες του κελιού με σύνθετη τιμή που αντιστοιχίστηκαν σε διαστάσεις/βάρος (μία φορά ανά ετικέτα, σε όλες τις ομάδες). */
export function labelsToDecode(groups: CellGroup[], map: Record<string, Record<string, string>>): LabelToDecode[] {
  const out = new Map<string, LabelToDecode>();
  for (const g of groups) for (const l of g.labels) {
    if (out.has(l.key) || !DECODE_TARGETS.has(map[g.key]?.[l.key] ?? "")) continue;
    const guess = detectComposite(l.samples);
    if (guess) out.set(l.key, { key: l.key, label: l.label, guess });
  }
  return [...out.values()];
}

/** Ετικέτες του server (του κελιού ή του Icecat) → ετικέτες της προβολής, με την πρόταση και το τεκμήριο τιμών. */
export const toCellLabels = (labels: SpecCellGroup["labels"]): CellLabel[] => labels.map((l) => ({
  key: labelNorm(l.label), label: l.label, count: l.count, samples: l.samples, ...(nameLabelTarget(l.label) ? { only: nameLabelTarget(l.label) } : {}),
  // «αγνόηση» από τη μνήμη: βέβαιη, μένει στο υπόλοιπο ως «αγνόηση»
  ...(l.how === "none" ? {} : l.key ? { suggestion: { key: l.key, how: l.how, sure: l.sure, ...(l.evidence ? { evidence: l.evidence } : {}) } } : l.how === "memory" ? { suggestion: { key: "ignore", how: "memory", sure: true } } : {}),
}));
/** Ομάδα του server → ομάδα της προβολής: στόχοι (χαρακτηριστικά με τις δικές μας τιμές, πεδία είδους, αυτόματα) και ετικέτες με πρόταση. */
export const toCellGroup = (g: SpecCellGroup): CellGroup => ({
  key: String(g.groupS1Id), title: g.group, items: g.items,
  targets: g.defs.filter((d) => d.key !== "ignore").map((d) => ({ key: d.key, label: d.name, ...(d.kind === "field" ? { kind: "field" as const } : {}), ...(d.auto ? { auto: d.auto } : {}), ...(d.existing ? { existing: d.existing, distinct: d.distinct } : {}), ...(d.options ? { options: d.options } : {}), ...(d.memory ? { memory: d.memory } : {}), ...(d.hints ? { hints: d.hints } : {}) })),
  labels: toCellLabels(g.labels),
});

/** Αποτέλεσμα του «Ψάξε τώρα» → πηγές ανά ομάδα (μόνο όσα βρέθηκαν· η κλάση του EPREL μόνο όταν βρέθηκε κάπου). */
export const sourcesOf = (f: EnrichFound | null | undefined): Record<string, GroupSources> =>
  Object.fromEntries((f?.groups ?? []).map((g) => [String(g.groupS1Id), {
    ...(f?.icecat ? { icecat: { labels: toCellLabels(g.labels), searched: g.searched } } : {}), ...(g.eprel ? { eprel: g.eprel } : {}),
  }]));
/** Για την εγγραφή: ομάδα → ετικέτα Icecat → χαρακτηριστικό | "ignore" — από ΤΙΣ ΙΔΙΕΣ γραμμές με την οθόνη (`withSources`). */
export const icecatMapFor = (f: EnrichFound | null | undefined, groups: CellGroup[], map: Record<string, Record<string, string>>, dismissed: Record<string, Set<string>>, picks: Record<string, SourcePicks>, aiPicks: Record<string, SpecAiPick[]>) =>
  Object.fromEntries(Object.entries(sourcesOf(f)).flatMap(([k, s]) => {
    const g = groups.find((x) => x.key === k);
    return s.icecat && g ? [[k, icecatMapOf(s.icecat.labels, screenRows(g, map[k] ?? {}, dismissed[k], s, picks[k] ?? {}, aiPicks[k]).rows)]] : [];
  }));
/** Η αναζήτηση στο βήμα: αποτέλεσμα για τις τωρινές ομάδες (`key` = reloadKey) και οι ρητές επιλογές πηγής ανά ομάδα/στόχο. */
export type FoundState = { key: string; data: EnrichFound } | null;

/** Οι προτάσεις του AI μέσα στις ετικέτες της ομάδας: ως «πρόταση AI» (ποτέ βέβαιη), μόνο σε ετικέτες χωρίς θέση. */
const withAi = (g: CellGroup, picks: SpecAiPick[] | undefined, map: Record<string, string>): CellGroup => !picks?.length ? g : {
  ...g, labels: g.labels.map((l) => {
    const p = picks.find((x) => x.label === l.key);
    return p && !g.targets.some((t) => t.key === map[l.key]) ? { ...l, suggestion: { key: p.target, how: "ai", sure: false, evidence: { score: p.confidence, reason: p.reason } } } : l;
  }),
};

/**
 * Οι γραμμές μιας ομάδας ΟΠΩΣ στην οθόνη (προτάσεις AI, «Κανένα», Icecat/EPREL): η οθόνη και το `icecatMapFor` της εγγραφής.
 * Πρόταση AI δεν κρύβει ρητή αποδοχή του Icecat στον ίδιο στόχο.
 */
export function screenRows(g0: CellGroup, map: Record<string, string>, dismissed: Set<string> | undefined, src: GroupSources, picks: SourcePicks, ai: SpecAiPick[] | undefined) {
  const open = ai?.filter((p) => !p.doubt && (!picks[p.target] || picks[p.target] === "none")) ?? [];
  const g = withAi(g0, open.filter((p) => !p.label.startsWith(ICE_AI)), map);
  // πρόταση AI σε ετικέτα του Icecat: «θέλει ματιά» με πηγή Icecat (μόνο όπου το αρχείο είναι κενό), ποτέ πάνω σε βέβαιη
  const ice = open.filter((p) => p.label.startsWith(ICE_AI)), s = !ice.length || !src.icecat ? src : { ...src, icecat: { ...src.icecat, labels: src.icecat.labels.map((l) => {
    const p = ice.find((x) => x.label === ICE_AI + l.key);
    return p && !l.suggestion?.sure && !["memory", "exact", "alias"].includes(l.suggestion?.how ?? "") ? { ...l, suggestion: { key: p.target, how: "ai", sure: false, evidence: { score: p.confidence, reason: `κατά το AI: ${p.reason}` } } } : l;
  }) } };
  return { g, rows: withSources(targetRows(g, map, dismissed), s, picks) };
}
/** Κλειδί ετικέτας Icecat προς το AI (χωριστό από τις ετικέτες του αρχείου). */
const ICE_AI = "icecat:";
/** Πόσες ομάδες ρωτά μόνο του το AI όταν ανοίγει το βήμα (μία κλήση η καθεμία). */
const AUTO_AI = 12;

/** Ομάδα → ετικέτες που ο χρήστης άγγιξε ρητά (επιλογή, «Κανένα», αλλαγή): η προσυμπλήρωση δεν τις ξαναμετακινεί ποτέ. */
export type Touched = Record<string, Set<string>>;
/** Βέβαιες προτάσεις μέσα, ένα ανά στόχο, όλα τα υπόλοιπα «μόνο στο site». Δεν πειράζει επιλογές ούτε ό,τι άγγιξε ο χρήστης. */
export function prefillCells(groups: CellGroup[], value: Record<string, Record<string, string>>, touched: Touched = {}): Record<string, Record<string, string>> {
  return { ...value, ...Object.fromEntries(groups.map((g) => [g.key, prefillGroup(g, value[g.key] ?? {}, touched[g.key]).map])) };
}

const HOW_TAG: Record<string, { tone: Tone; text: string }> = { memory: { tone: "memory", text: L.group.how.memory }, exact: { tone: "sure", text: L.group.how.exact }, alias: { tone: "sure", text: L.group.how.alias } };
const DEST_NAME: Record<RestDest, string> = { site: L.group.site, desc: L.group.desc, ignore: L.group.ignore };
const isDest = (v: string): v is RestDest => v === "site" || v === "desc" || v === "ignore";

/** Γραμμή στόχου → εμφάνιση: πηγή, ετικέτα, «τιμή αρχείου → τι θα γραφτεί» (ίδια συνάρτηση με την εγγραφή), τεκμήρια. */
/** Πρώτο δείγμα που διαβάζεται για πεδίο του είδους (ίδια μετατροπή με την εγγραφή) — αλλιώς null: δεν γράφεται τίποτα. */
const fieldExample = (key: string, l: { label: string; samples: string[] }) => l.samples.map((v) => labelExample(key, l.label, v)).find(Boolean) ?? null;
const unreadable = (sample: string) => `«${sample.trim()}» → ${L.group.unreadable}`;
/** «…» → 0,67 κιλά → «0,67 κιλά»: το «τι θα γραφτεί» για τη μεγάλη γραμμή. */
const afterArrow = (x: string | null) => (x ? x.split(" → ").pop()! : undefined);
/** Τεκμήριο τιμών κάτω από 0,7 (π.χ. «1 από 15»): δείχνεται ουδέτερα, όχι σαν πράσινο ✓. */
const weakOf = (e?: { score: number; reason: string }) => (e && e.score < 0.7 ? [e.reason] : []);

/** `warn`: σημειώσεις ΚΑΤΑ της πρότασης (π.χ. «το AI δεν το επιβεβαιώνει»): προειδοποίηση, όχι πράσινο ✓. */
function toView(g: CellGroup, r: TargetRow, choice: Record<string, string>, extra: string[] = [], warn: string[] = []): TargetView {
  const t = g.targets.find((x) => x.key === r.target.key)!;
  const options = r.options.map((o) => ({ key: o.key, label: `${o.label} · ${fmt(L.group.items, { n: n(o.count) })}${o.used ? ` · ${fmt(L.group.used, { t: o.used })}` : ""}` }));
  if (r.source) {
    // Icecat / EPREL: μόνο όπου το αρχείο είναι κενό · «σε M από K είδη» · ίδια μετατροπή τιμής (specWrite) με την εγγραφή
    const sl = r.sourceLabel, s = sl?.suggestion?.key === t.key ? sl.suggestion : undefined, v = sl?.samples[0];
    const fx = t.kind === "field" && sl ? fieldExample(t.key, sl) : null, bad = t.kind === "field" && !!v && !fx;
    const w = !v ? null : t.kind === "field" ? null : specWrite(t.key, v, t.existing ?? [], { ...t.memory, ...choice }, t.options);
    const src = r.source === "eprel" ? { key: "eprel", label: L.group.eprelOpt } : sl ? { key: `icecat:${sl.key}`, label: fmt(L.group.icecatOpt, { l: sl.label, n: n(sl.count) }) } : null;
    const inN = fmt(r.source === "eprel" ? L.group.eprelIn : L.group.srcIn, { m: n(r.sourceCount ?? 0), k: n(r.sourceOf ?? 0) });
    return {
      key: t.key, name: t.label, kind: t.kind === "field" ? "field" : "spec", status: bad && r.status === "ready" ? "look" : r.status, source: r.source,
      ...(sl ? { label: sl.label } : {}), ...(bad ? { tag: { tone: "maybe" as const, text: L.group.unreadableTag } } : r.status === "look" && s ? { tag: { tone: "maybe" as const, text: L.group.how[s.how as keyof typeof L.group.how] ?? L.group.how.similar } } : {}),
      example: [inN, ...(fx ? [fx] : bad ? [unreadable(v!)] : v && w ? [w.changed ? `«${v}» → ${w.value}` : `π.χ. «${v}»`] : r.sourceSamples?.length ? [`π.χ. ${r.sourceSamples.join(" · ")}`] : [])].join(" · "),
      ...(fx ? { write: afterArrow(fx) } : w && !bad ? { write: w.value } : {}),
      ...(bad ? { exampleWarn: true } : {}),
      why: [L.group.srcOnly, ...(s?.evidence && r.status === "look" ? [s.evidence.reason] : []), ...extra].filter(Boolean),
      weakWhy: weakOf(s?.evidence),
      value: r.status === "ready" && src ? src.key : "", ...(r.status === "look" && src ? { proposalKey: src.key } : {}),
      options: [...(src ? [src] : []), ...options],
    };
  }
  const l = r.label ?? r.proposal, s = l?.suggestion?.key === t.key ? l.suggestion : undefined;
  const sample = l?.samples[0];
  let example: string | undefined, write: string | undefined, bad = false;
  // λέξη του ονόματος: η τιμή αλλάζει ανά είδος — δείχνει όσες βρέθηκαν, όχι μία σαν να γράφεται σε όλα
  if (l?.only && sample) example = fmt(L.group.fromNameEx, { v: l.samples.slice(0, 4).join(" · ") });
  else if (l && sample) {
    // πεδίο: πρώτο δείγμα που διαβάζεται· κανένα → «δεν διαβάζεται — δεν γράφεται» (όχι σαν έτοιμο)
    if (t.kind === "field") { const fx = fieldExample(t.key, l); example = fx ?? unreadable(sample); bad = !fx; write = afterArrow(fx); }
    else {
      const u = specWrite(t.key, sample, t.existing ?? [], { ...t.memory, ...choice }, t.options), k = valueNorm(sample);
      // υπόδειξη του ελέγχου νοήματος («Bluetooth: 5.3» → «Bluetooth»), όσο δεν υπάρχει απόφαση τιμής
      const h = t.hints?.[k]?.why && !choice[k] && !t.memory?.[k] ? t.hints[k] : undefined;
      write = h ? h.to : u.value;
      // μία μόνο τιμή, ίδια με ό,τι γράφεται: το «π.χ.» θα ήταν επανάληψη
      example = u.changed ? `«${sample}» → ${u.value}` : l.samples.length === 1 && write === sample.trim() ? undefined : `π.χ. ${l.samples.slice(0, 3).join(" · ")}`;
    }
  }
  const tag = bad ? { tone: "maybe" as const, text: L.group.unreadableTag } : r.status === "look" && s ? { tone: "maybe" as const, text: L.group.how[s.how as keyof typeof L.group.how] ?? L.group.how.similar }
    : r.status === "ready" && s ? HOW_TAG[s.how] ?? (s.sure ? { tone: "sure" as const, text: "ίδιο νόημα και τιμές" } : undefined) : undefined;
  return {
    key: t.key, name: t.label, kind: t.kind === "field" ? "field" : "spec", status: bad && r.status === "ready" ? "look" : r.status,
    source: r.status === "ready" || r.status === "look" ? "file" : r.status === "auto" ? "auto" : "empty",
    ...(l ? { label: l.label } : {}), ...(r.status === "auto" ? { autoText: t.auto } : {}), ...(tag ? { tag } : {}), ...(example ? { example } : {}), ...(bad ? { exampleWarn: true } : {}),
    why: [...(s?.evidence ? [s.how === "ai" ? `κατά το AI: ${s.evidence.reason}` : s.evidence.reason, ...(s.evidence.transform ? [s.evidence.transform] : [])] : []), ...(r.alsoIcecat ? [fmt(L.group.alsoIcecat, { n: n(r.alsoIcecat) })] : []), ...(r.status === "auto" && r.label ? [fmt(L.group.colFirst, { l: r.label.label })] : []), ...(l?.only ? [L.group.fromNameOnly] : []), ...extra, ...warn].filter(Boolean),
    ...(write && (r.status === "ready" || r.status === "look") ? { write } : {}), weakWhy: s?.how === "ai" ? [] : weakOf(s?.evidence), ...(warn.length ? { warnWhy: warn } : {}), ...(s?.how === "meaning" ? { meaning: true } : {}), ...(l?.only ? { fromName: true } : {}),
    value: r.label?.key ?? (r.status === "auto" && r.alsoIcecatKey ? `icecat:${r.alsoIcecatKey}` : ""), ...(r.status === "look" && r.proposal ? { proposalKey: r.proposal.key } : {}),
    // «Κανένα» σε Icecat: η ετικέτα του μένει επιλογή, για να ξαναγυρίσει
    options: [...(r.sourceLabel ? [{ key: `icecat:${r.sourceLabel.key}`, label: fmt(L.group.icecatOpt, { l: r.sourceLabel.label, n: n(r.sourceLabel.count) }) }] : []), ...options],
  };
}

const AXES_F = ["field:widthCm", "field:heightCm", "field:lengthCm"];
/** Οι τρεις συνήθεις σειρές αξόνων για «Διαστάσεις» χωρίς ένδειξη: Π×Υ×Β, Π×Β×Υ, Υ×Π×Β. */
const ORDERS: { name: string; t: string[] }[] = [
  { name: "Π × Υ × Β", t: [AXES.w, AXES.h, AXES.d] }, { name: "Π × Β × Υ", t: [AXES.w, AXES.d, AXES.h] }, { name: "Υ × Π × Β", t: [AXES.h, AXES.w, AXES.d] },
];
const AX_SHORT: Record<string, string> = { [AXES.w]: "Π", [AXES.h]: "Υ", [AXES.d]: "Β" };
/** Πλάτος / Ύψος / Βάθος χωρίς δική τους ετικέτα: γεμίζουν από τις «Διαστάσεις» με τη σειρά που διάλεξες — όχι «κενό». */
function axesFromDims(views: TargetView[]): TargetView[] {
  const d = views.find((v) => v.key === "field:dims" && v.axes && v.status === "ready" && v.write);
  if (!d) return views;
  const part = (k: string) => d.write!.split(" · ").find((x) => x.startsWith(`${AX_SHORT[k]} `))?.slice(2).replace(" εκ.", "");
  return views.map((v) => (AXES_F.includes(v.key) && v.status === "empty" && part(v.key) ? { ...v, status: "auto", source: "auto", autoText: fmt(L.group.axesFrom, { o: d.tag?.text ?? "" }), write: `${part(v.key)} εκ.` } : v));
}
/**
 * «Διαστάσεις» του κελιού χωρίς σειρά αξόνων: στη ΓΡΑΜΜΗ μία επιλογή σειράς (και μονάδας για κελιά χωρίς μονάδα) για όλα τα είδη,
 * που ρυθμίζει την ίδια αποκωδικοποίηση με τον αναλυτικό πίνακα πιο κάτω (specCellDecode). Χωρίς επιλογή δεν γράφεται τίποτα.
 */
function withAxes(v: TargetView, r: TargetRow, decode: CompositeDecode | undefined, setDecode: (d: CompositeDecode | null) => void, skip: () => void): TargetView {
  const l = r.label;
  if (r.target.key !== "field:dims" || r.source || !l || (r.status !== "ready" && r.status !== "look")) return v;
  const g = detectComposite(l.samples);
  if (!g || g.parts !== 3) return v;
  const base = decode ?? suggestDecode(g, l.label, AXES), first = g.samples[0];
  const make = (t: string[]): CompositeDecode => ({ ...base, parts: base.parts.map((p, i) => ({ ...p, target: t[i] })) });
  const show = (d: CompositeDecode, cell = first) => { const x = decodeComposite(cell, d, COMPOSITE_UNITS).values; return Object.keys(x).length === 3 ? `${d.parts.map((p) => `${AX_SHORT[p.target]} ${x[p.target].replace(".", ",")}`).join(" · ")} εκ.` : null; };
  const on = decode ? ORDERS.findIndex((o) => o.t.every((t, i) => decode.parts[i]?.target === t)) : -1;
  const all = l.samples.filter((c) => (splitComposite(c, g.separator) ?? []).length === 3), bare = all.filter((c) => (splitComposite(c, g.separator) ?? []).some((p) => !p.unit));
  const unitPick = (u?: string) => (decode ? setDecode({ ...decode, ...(u ? { defaultUnit: u } : { defaultUnit: undefined }) }) : undefined);
  return {
    ...v, status: decode && on >= 0 ? "ready" : "look", exampleWarn: !decode, example: `«${first}»`, ...(decode && on >= 0 && show(decode) ? { write: show(decode)! } : {}),
    tag: decode && on >= 0 ? { tone: "sure", text: fmt(L.group.axesOn, { o: ORDERS[on].name }) } : { tone: "maybe", text: L.group.axesTag },
    axes: {
      ask: fmt(L.group.axesAsk, { n: n(l.count) }),
      options: [...ORDERS.map((o, i) => ({ key: o.name, label: `${o.name}${show(make(o.t)) ? ` → ${show(make(o.t))}` : ""}`, on: i === on, pick: () => setDecode(make(o.t)) })),
        { key: "none", label: L.group.axesNone, on: false, pick: skip }],
      // κελιά χωρίς μονάδα («17.1 x 15 x 26»): δεν γράφονται, εκτός αν πεις σε τι είναι
      ...(decode && on >= 0 && bare.length ? { unit: { ask: fmt(L.group.axesUnit, { m: n(bare.length), k: n(all.length), c: bare[0] }), options: [
        { key: "cm", label: "εκ.", on: decode.defaultUnit === "cm", pick: () => unitPick("cm") }, { key: "mm", label: "mm", on: decode.defaultUnit === "mm", pick: () => unitPick("mm") },
        { key: "none", label: L.group.axesUnitNone, on: !decode.defaultUnit, pick: () => unitPick() }] } } : {}),
    },
  };
}
/**
 * «Διαστάσεις» και άξονες στην οθόνη, όπως στην εγγραφή (applySpecCells / icecatFieldsInto): ο άξονας με δική του ετικέτα του αρχείου
 * μετρά πρώτος, οι «Διαστάσεις» του αρχείου γεμίζουν τους υπόλοιπους, το Icecat μόνο όπου το αρχείο δεν έχει τιμή.
 */
export function dimsNotes(rows: TargetRow[], r: TargetRow): string[] {
  const file = (x?: TargetRow) => (x && x.status === "ready" && !x.source ? x.label : undefined);
  const d = file(rows.find((x) => x.target.key === "field:dims"));
  if (!d || !fieldExample("field:dims", d)) return [];
  const own = rows.filter((x) => AXES_F.includes(x.target.key) && file(x) && fieldExample(x.target.key, file(x)!));
  if (r.target.key === "field:dims") return own.length ? [fmt(L.group.dimsAxes, { a: own.map((x) => x.target.label).join(", ") })] : [];
  if (!AXES_F.includes(r.target.key)) return [];
  if (own.includes(r)) return [fmt(L.group.dimsOwnFirst, { d: d.label })];
  if (r.source === "icecat") return [fmt(L.group.dimsFirst, { d: d.label })];
  // κενός άξονας, ή ετικέτα άξονα που δεν διαβάζεται (π.χ. χωρίς μονάδα): τον γεμίζουν οι «Διαστάσεις»
  return r.status === "empty" || file(r) ? [fmt(L.group.dimsFill, { d: d.label })] : [];
}
/** Πεδίο «έτοιμο» που όμως δεν διαβάζεται (καμία τιμή του δεν γράφεται): στους μετρητές πάει στα «θέλουν ματιά», όχι στα έτοιμα. */
const unreadableRow = (r: TargetRow) => {
  const l = r.target.kind !== "field" || r.status !== "ready" ? undefined : r.source === "icecat" ? r.sourceLabel : r.source ? undefined : r.label;
  return !!l?.samples.length && !fieldExample(r.target.key, l);
};
/** Μετρητές ομάδας (groupCounts) με τα πεδία που δεν διαβάζονται στα «θέλουν ματιά». */
export function viewCounts(rows: TargetRow[]) {
  const c = groupCounts(rows), bad = counted(rows).filter(unreadableRow);
  const file = bad.filter((r) => !r.source).length, ice = bad.length - file;
  return { ...c, ready: c.ready - file, icecat: c.icecat - ice, look: c.look + bad.length };
}

type Props = {
  value: Record<string, Record<string, string>>; onChange: (group: string, label: string, target: string) => void;
  /** όλη η αντιστοίχιση μαζί (υπόλοιπο, ένα ανά στόχο) */ onSet: (map: Record<string, Record<string, string>>) => void;
  /** ετικέτα → επιβεβαιωμένη αποκωδικοποίηση · null = καταργείται */ decodes: Record<string, CompositeDecode>; onDecode: (label: string, d: CompositeDecode | null) => void; decodeTargets: Choice[];
  /** αποφάσεις τιμών («Σε υπάρχουσα…»): ομάδα → χαρακτηριστικό → valueNorm → τιμή · null = ως νέα */ valueMap: SpecValueMap; onValueMap: (group: string, target: string, norm: string, value: string | null) => void;
  /** διακόπτες του Κέντρου (Icecat / EPREL) · null = χωρίς Κέντρο: ψάχνονται και τα δύο, όπως στην προεπισκόπηση */ enrich: { icecat: boolean; eprel: boolean } | null; barcodeBroken: boolean;
  /** «Ψάξε τώρα»: το αποτέλεσμα ζει στον γονέα (να αντέχει βήμα 3 → 2) */ found: FoundState; onFound: (f: FoundState) => void;
  /** ρητές επιλογές πηγής: ομάδα → στόχος → ετικέτα Icecat | "none" · null = καμία ρητή */ sourcePicks: Record<string, SourcePicks>; onSourcePick: (group: string, target: string, v: string | null) => void;
  /** «Κανένα» σε πρόταση του αρχείου (ομάδα → στόχοι)· στον γονέα, για να βγαίνει ο ίδιος `icecatMap` με την οθόνη */
  dismissed: Record<string, Set<string>>; onDismissed: (f: (d: Record<string, Set<string>>) => Record<string, Set<string>>) => void;
  /** προτάσεις AI ανά ομάδα (πρόταση, ποτέ απόφαση)· στον γονέα για τον ίδιο λόγο */ aiPicks: Record<string, SpecAiPick[]>; onAiPicks: (group: string, picks: SpecAiPick[]) => void;
};
type ViewExtra = {
  /** «Ψάξε τώρα» (λείπει = χωρίς αναζήτηση) · `key` = για ποιες ομάδες */ search?: { key: string; cap: number; run: () => Promise<EnrichFound | { error: string }> };
  /** γιατί δεν γίνεται «Πρόταση AI» (null = γίνεται) · `askAi`: η κλήση (η σελίδα με ψεύτικα δεδομένα δίνει δική της) */ aiOff?: string | null; askAi?: (ask: unknown) => Promise<SpecAiPick[] | { error: string }>;
};

/** «Πρόταση AI» για μία ομάδα (route του βήματος· μόνο ανάγνωση πέρα από το κόστος του AI). */
async function askSpecAi(ask: unknown): Promise<SpecAiPick[] | { error: string }> {
  try {
    const r = await fetch("/api/admin/catalog/foreign-import/spec-ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(ask) });
    const j = await r.json().catch(() => null);
    return r.ok && Array.isArray(j?.picks) ? (j.picks as SpecAiPick[]) : { error: String(j?.error ?? "Το AI δεν απάντησε — δοκίμασε ξανά.") };
  } catch { return { error: "Η σύνδεση διακόπηκε — δοκίμασε ξανά." }; }
}

/**
 * Euronics: «Χαρακτηριστικά σε ένα κελί». Φορτώνει τις ετικέτες ανά ομάδα (μόνο ανάγνωση, μέσω της κατηγορίας κάθε γραμμής) και
 * δείχνει την προβολή από τη ΔΙΚΗ ΜΑΣ λίστα (`SpecCellView`). Η αντιστοίχιση ζει στον γονέα (specCellMap).
 */
export function SpecCellMapper({ file, sheet, headerRow, config, reloadKey, onGroups, touched: touchedIn, ...rest }: Props & {
  file: File | null; sheet: string; headerRow: number; config: () => unknown; reloadKey: string; /** για την προεπιλογή */ onGroups: (g: CellGroup[]) => void;
  /** ρητές αποφάσεις του χρήστη, από τον γονέα (να αντέχουν όταν η οθόνη ξαναστήνεται, π.χ. βήμα 3 → 2) */ touched?: Touched;
}) {
  const own = useRef<Touched>({}), touched = touchedIn ?? own.current;
  const [res, setRes] = useState<{ key: string; groups?: CellGroup[]; memoryOn?: boolean; labelMemoryOn?: boolean; notes?: Record<string, MovedNote[]>; aiOff?: string | null; cap?: number; error?: string } | null>(null);
  useEffect(() => {
    if (!file || !reloadKey) return;
    let off = false;
    // μικρή αναμονή: οι επιλογές κατηγορίας αλλάζουν η μία μετά την άλλη
    const t = setTimeout(() => {
      askCategories<{ groups: SpecCellGroup[]; valueMemoryOn: boolean; labelMemoryOn: boolean; aiOff: string | null; enrichCap: number }>("cells", file, sheet, headerRow, config()).then((r) => {
        if (off) return;
        if ("error" in r) { setRes({ key: reloadKey, error: r.error }); return; }
        const groups = r.groups.map(toCellGroup);
        // σημειώσεις «δύο ετικέτες στον ίδιο στόχο» από την αποθηκευμένη αντιστοίχιση (ίδιος υπολογισμός με την προσυμπλήρωση του γονέα)
        const notes = Object.fromEntries(groups.map((g) => [g.key, prefillGroup(g, rest.value[g.key] ?? {}).notes]));
        setRes({ key: reloadKey, groups, memoryOn: r.valueMemoryOn, labelMemoryOn: r.labelMemoryOn, notes, aiOff: r.aiOff, cap: r.enrichCap }); onGroups(groups);
      });
    }, 500);
    return () => { off = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, sheet, headerRow, reloadKey]);
  if (!file) return <Notice tone="warn">Χρειάζεται το αρχείο στον browser για τις ετικέτες του κελιού — ανέβασέ το ξανά στο βήμα 1.</Notice>;
  const now = res?.key === reloadKey ? res : null; // αποτέλεσμα για τις τωρινές ομάδες· αλλιώς φορτώνει
  if (now?.error) return <Notice tone="bad">{now.error}</Notice>;
  if (!now?.groups) return <p role="status" className="m-0 flex items-center gap-2 text-eu-ink-3 text-[length:var(--fs-14)]"><Loader2 className="size-4 animate-spin" aria-hidden />Μαζεύω τις ετικέτες του κελιού ανά ομάδα χαρακτηριστικών…</p>;
  if (!now.groups.length) return <Notice tone="info">Οι ετικέτες του κελιού αντιστοιχίζονται ανά ομάδα χαρακτηριστικών: δώσε πρώτα κατηγορία στις διαδρομές (ή μία για όλο το φύλλο).</Notice>;
  // χωρίς Κέντρο: και οι δύο πηγές, όπως η προεπισκόπηση (parseEnrich(null))
  const enrich = JSON.stringify(rest.enrich ?? { icecat: true, eprel: true });
  return <SpecCellView groups={now.groups} memoryOn={!!now.memoryOn} labelMemoryOn={!!now.labelMemoryOn} notes={now.notes ?? {}} touched={touched} aiOff={now.aiOff ?? null} askAi={askSpecAi}
    search={{ key: reloadKey, cap: now.cap ?? 300, run: () => askCategories<EnrichFound>("enrich", file, sheet, headerRow, config(), { enrich }) }} {...rest} />;
}

/** Η προβολή χωρίς φόρτωση (και για προσωρινή σελίδα με ψεύτικα δεδομένα): επισκόπηση, ανοιχτή ομάδα, τιμές, αποκωδικοποιήσεις. */
export function SpecCellView({ groups, memoryOn, labelMemoryOn, notes, touched: touchedIn, value, onChange, onSet, decodes, onDecode, decodeTargets, valueMap, onValueMap, enrich, barcodeBroken, found, onFound, sourcePicks, onSourcePick, dismissed, onDismissed: setDismissed, aiPicks, onAiPicks, search, aiOff, askAi }: Props & ViewExtra & {
  groups: CellGroup[]; /** μνήμη τιμών */ memoryOn: boolean; /** μνήμη ετικετών */ labelMemoryOn: boolean; notes: Record<string, MovedNote[]>; touched?: Touched;
}) {
  const own = useRef<Touched>({}), touched = touchedIn ?? own.current;
  const touch = (g: string, ...labels: string[]) => { const s = (touched[g] ??= new Set()); for (const l of labels) s.add(l); };
  // προσυμπλήρωση (φόρτωση, νέες ομάδες, αντιστοίχιση που μηδενίστηκε): βέβαιες μέσα, τα υπόλοιπα «μόνο στο site» — ποτέ πάνω σε ρητή απόφαση
  useEffect(() => {
    const next = prefillCells(groups, value, touched);
    if (groups.some((g) => JSON.stringify(next[g.key]) !== JSON.stringify(value[g.key] ?? {}))) onSet(next);
  }, [groups, value, onSet, touched]);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  /** πρόχειρες αποκωδικοποιήσεις (πριν το «Αυτή είναι η σειρά») */
  const [drafts, setDrafts] = useState<Record<string, CompositeDecode>>({});
  /** τελευταία επιλογή ετικέτας: για το «Ίδια επιλογή και στις άλλες ομάδες» (ρητό, ποτέ σιωπηλά) */
  const [lastPick, setLastPick] = useState<{ group: string; label: string; target: string } | null>(null);
  /** «Ψάξε τώρα» σε εξέλιξη / σφάλμα · προτάσεις AI ανά ομάδα (τοπικά: πρόταση, ποτέ απόφαση) */
  const [searching, setSearching] = useState(false), [searchErr, setSearchErr] = useState<string | undefined>();
  const [ai, setAi] = useState<Record<string, { busy?: boolean; note?: string }>>({});
  /** ομάδες που περιμένουν ακόμη την αυτόματη πρόταση AI (0 = δεν τρέχει) */
  const [autoLeft, setAutoLeft] = useState(0);
  const fnd = search && found?.key === search.key ? found.data : null, src = sourcesOf(fnd);
  // αποτέλεσμα για άλλες κατηγορίες (άλλαξαν όσο έψαχνε ή μετά): δεν εφαρμόζεται — «Άλλαξαν οι κατηγορίες· ψάξε ξανά»
  const stale = !!(search && found && found.key !== search.key);
  const all = groups.map((g0) => screenRows(g0, value[g0.key] ?? {}, dismissed[g0.key], src[g0.key] ?? {}, sourcePicks[g0.key] ?? {}, aiPicks[g0.key]));
  const [open, setOpen] = useState<string | null>(() => (all.find((x) => x.rows.some((r) => r.status === "look")) ?? all[0])?.g.key ?? null);
  const setGroup = (gk: string, m: Record<string, string>) => onSet({ ...value, [gk]: m });

  // ---- επισκόπηση ----
  const ov: OverviewGroup[] = all.map(({ g, rows }) => {
    const c = viewCounts(rows);
    return { key: g.key, title: g.title, meta: fmt(L.overview.groupMeta, { items: n(g.items ?? 0), n: c.ready + c.icecat + c.eprel + c.auto + c.look + c.empty }), file: c.ready, icecat: c.icecat, eprel: c.eprel, auto: c.auto, empty: c.empty, look: c.look, checked: checked.has(g.key) };
  });
  const sum = ov.reduce((a, g) => ({ file: a.file + g.file, icecat: a.icecat + g.icecat, eprel: a.eprel + g.eprel, auto: a.auto + g.auto, empty: a.empty + g.empty, look: a.look + g.look }), { file: 0, icecat: 0, eprel: 0, auto: 0, empty: 0, look: 0 });
  const items = groups.reduce((a, g) => a + (g.items ?? 0), 0);
  const restAll = all.flatMap(({ g }) => restOf(g, value[g.key] ?? {}).map((l) => value[g.key]?.[l.key] ?? "site"));
  const restParts = ([["site", L.overview.restSite], ["desc", L.overview.restDesc], ["ignore", L.overview.restIgnore]] as const)
    .map(([d, t]) => ({ k: restAll.filter((v) => v === d).length, t })).filter((x) => x.k).map((x) => fmt(x.t, { n: n(x.k) }));
  const summary = fmt(L.overview.summary, { groups: groups.length === 1 ? "1 ομάδα" : `${n(groups.length)} ομάδες`, items: items === 1 ? "1 είδος" : `${n(items)} είδη`, all: n(sum.file + sum.icecat + sum.eprel + sum.auto + sum.look + sum.empty), file: n(sum.file), auto: n(sum.auto), empty: n(sum.empty),
    src: [...(sum.icecat ? [fmt(L.overview.srcIcecat, { n: n(sum.icecat) })] : []), ...(sum.eprel ? [fmt(L.overview.srcEprel, { n: n(sum.eprel) })] : [])].map((x) => `, ${x}`).join("") });
  const runSearch = search && (async () => {
    setSearching(true); setSearchErr(undefined);
    const r = await search.run();
    setSearching(false);
    if ("error" in r) setSearchErr(r.error); else onFound({ key: search.key, data: r });
  });
  const lines = [...(autoLeft ? [fmt(L.overview.aiAuto, { n: autoLeft })] : []), ...(sum.look ? [fmt(L.overview.look, { n: n(sum.look) })] : []), ...(restAll.length ? [fmt(L.overview.rest, { n: n(restAll.length), parts: restParts.join(", ") })] : [])];

  // ---- πρόταση AI ----
  /** Τι ρωτιέται το AI για μια ομάδα: τα κενά / «θέλει ματιά» δικά μας, με τις ετικέτες που δεν έχουν θέση (αρχείου· Icecat μετά το «Ψάξε τώρα»). */
  const aiPlan = ({ g, rows }: (typeof all)[number]) => {
    const map = value[g.key] ?? {};
    const open4ai = rows.filter((r) => r.target.kind !== "field" && (r.status === "empty" || r.status === "look"));
    const free = restOf(g, map).filter((l) => l.suggestion?.key !== "ignore");
    const usedIce = new Set(rows.flatMap((r) => (r.source === "icecat" && r.status === "ready" && r.sourceLabel ? [r.sourceLabel.key] : r.alsoIcecatKey ? [r.alsoIcecatKey] : [])));
    const iceFree = [...(src[g.key]?.icecat?.labels ?? [])].filter((l) => !usedIce.has(l.key)).sort((a, b) => b.count - a.count);
    return { open4ai, free, iceFree, ask: {
      group: g.title,
      targets: open4ai.map((r) => { const t = g.targets.find((x) => x.key === r.target.key)!; return { key: t.key, values: (t.existing ?? []).slice(0, 8).map((e) => e.value) }; }),
      // έως 60 ανά πηγή, κατά πλήθος ειδών· του Icecat μόνο αφού έτρεξε το «Ψάξε τώρα» και μόνο όσες δεν γεμίζουν ήδη βέβαια
      labels: [...[...free].sort((a, b) => b.count - a.count).slice(0, 60).map((l) => ({ key: l.key, label: l.label, samples: l.samples.slice(0, 5) })),
        ...iceFree.slice(0, 60).map((l) => ({ key: ICE_AI + l.key, label: l.label, samples: l.samples.slice(0, 5), source: "icecat" as const }))],
    } };
  };
  const runAi = async (x: (typeof all)[number]) => {
    if (!askAi) return;
    const { g } = x, map = value[g.key] ?? {}, { open4ai, ask } = aiPlan(x);
    setAi((m) => ({ ...m, [g.key]: { ...m[g.key], busy: true, note: undefined } }));
    const r = await askAi(ask);
    // μετρά μόνο όσες φαίνονται: πρόταση AI πάνω σε ετικέτα Icecat δεν περνά πάνω από πρόταση του αρχείου στον ίδιο στόχο
    const g0 = groups.find((o) => o.key === g.key)!;
    const shown = "error" in r ? 0 : screenRows(g0, map, dismissed[g.key], src[g.key] ?? {}, sourcePicks[g.key] ?? {}, r).rows
      .filter((o) => o.status === "look" && (o.source === "icecat" ? o.sourceLabel : o.proposal)?.suggestion?.how === "ai").length;
    // δεύτερη γνώμη: οι δικές μας αβέβαιες προτάσεις (όχι λέξεις του ονόματος) που είχε μπροστά του το AI
    const sent = new Set(ask.labels.map((l) => l.key));
    const checks = open4ai.flatMap((o) => (o.status === "look" && !o.source && o.proposal && !o.proposal.only && o.proposal.suggestion?.how !== "ai" && sent.has(o.proposal.key) ? [{ target: o.target.key, label: o.proposal.key }] : []));
    const picks = "error" in r ? [] : withDoubts(r, checks), doubts = picks.filter((p) => p.doubt).length;
    const note = "error" in r ? r.error : [shown ? fmt(L.group.aiDone, { n: shown }) : L.group.aiNone, ...(doubts ? [fmt(L.group.aiDoubts, { n: doubts })] : [])].join(" ");
    setAi((m) => ({ ...m, [g.key]: { note } }));
    // οι προτάσεις AI περνούν πάνω από παλιό «Κανένα» (targetRows), χωρίς να το σβήνουν
    if (!("error" in r)) onAiPicks(g.key, picks);
  };
  // Μόνη της, μία φορά ανά ομάδα: μόλις περάσει η προσυμπλήρωση, όπου μένουν κενά και ετικέτες χωρίς θέση. Πάντα πρόταση που θέλει «Δέξου».
  // Οι ομάδες με τα περισσότερα είδη πρώτες, έως AUTO_AI· οι υπόλοιπες έχουν το κουμπί.
  const autoSeen = useRef(new Set<string>());
  useEffect(() => {
    if (!askAi || aiOff) return;
    const next = prefillCells(groups, value, touched);
    if (groups.some((g) => JSON.stringify(next[g.key]) !== JSON.stringify(value[g.key] ?? {}))) return;
    const fresh = all.filter((x) => !autoSeen.current.has(x.g.key));
    if (!fresh.length) return;
    for (const x of fresh) autoSeen.current.add(x.g.key);
    const todo = fresh.filter((x) => { if (aiPicks[x.g.key] !== undefined) return false; const { ask } = aiPlan(x); return ask.targets.length > 0 && ask.labels.length > 0; })
      .sort((a, b) => (b.g.items ?? 0) - (a.g.items ?? 0)).slice(0, AUTO_AI);
    void (async () => { for (let i = 0; i < todo.length; i++) { setAutoLeft(todo.length - i); await runAi(todo[i]); } setAutoLeft(0); })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, value, aiOff, askAi]);

  // ---- ανοιχτή ομάδα ----
  const cur = all.find((x) => x.g.key === open);
  const groupView = cur && (() => {
    const { g, rows } = cur, map = value[g.key] ?? {}, dest = restDest(g, map);
    const rest: RestPill[] = restOf(g, map).map((l) => { const v = map[l.key] ?? "site"; return { key: l.key, label: l.label, count: l.count, ...(isDest(v) && v !== dest ? { own: DEST_NAME[v] } : {}) }; });
    const restChoices: Choice[] = [...(["site", "desc", "ignore"] as const).map((d) => ({ key: d, label: DEST_NAME[d] })), ...g.targets.map((t) => ({ key: t.key, label: `→ ${t.label}`, group: "Σε δικό μας χαρακτηριστικό" }))];
    // ίδια ετικέτα σε άλλες ομάδες που έχουν τον ίδιο στόχο και δεν τη γράφουν ήδη εκεί
    const others = lastPick?.group === g.key ? groups.filter((o) => o.key !== g.key && o.labels.some((l) => l.key === lastPick.label) && o.targets.some((t) => t.key === lastPick.target) && value[o.key]?.[lastPick.label] !== lastPick.target) : [];
    const crossView = lastPick && others.length ? {
      text: fmt(others.length === 1 ? L.group.crossOne : L.group.cross, { l: g.labels.find((l) => l.key === lastPick.label)?.label ?? lastPick.label, n: others.length, t: g.targets.find((t) => t.key === lastPick.target)?.label ?? lastPick.target }),
      apply: others.length === 1 ? L.group.crossApplyOne : fmt(L.group.crossApply, { n: others.length }),
      onApply: () => {
        for (const o of others) touch(o.key, lastPick.label, ...o.labels.filter((l) => value[o.key]?.[l.key] === lastPick.target).map((l) => l.key));
        onSet({ ...value, ...Object.fromEntries(others.map((o) => [o.key, pickLabel(o, value[o.key] ?? {}, lastPick.target, lastPick.label)])) }); setLastPick(null);
      },
      onDismiss: () => setLastPick(null),
    } : undefined;
    const accept = () => {
      // μόνο επιβεβαίωση: οι βέβαιες είναι ήδη μέσα από την προσυμπλήρωση· τίποτα δεν αλλάζει στις επιλογές του χρήστη
      const nextChecked = new Set(checked).add(g.key);
      setChecked(nextChecked);
      const next = all.find((x) => !nextChecked.has(x.g.key) && x.rows.some((r) => r.status === "look")) ?? all.find((x) => !nextChecked.has(x.g.key));
      if (next) setOpen(next.g.key);
    };
    const { open4ai, free, iceFree } = aiPlan(cur), aiState = ai[g.key] ?? {};
    // δεύτερη γνώμη: δική μας αβέβαιη πρόταση που το AI είδε και δεν έδωσε
    const doubts = (aiPicks[g.key] ?? []).filter((p) => p.doubt);
    const doubted = (r: TargetRow) => r.status === "look" && !r.source && r.proposal?.suggestion?.how !== "ai" && doubts.some((d) => d.target === r.target.key && d.label === r.proposal?.key);
    const c = viewCounts(rows);
    return (
      <TargetGroup help="foreign.specs.group" restHelp="foreign.specs.rest" title={g.title} meta={fmt(L.overview.groupMeta, { items: n(g.items ?? 0), n: counted(rows).length })}
        rows={axesFromDims(rows.map((r) => withAxes(toView(g, r, valueMap[g.key]?.[r.target.key] ?? {}, dimsNotes(rows, r), doubted(r) ? [L.group.aiDoubt] : []), r, r.label ? decodes[r.label.key] : undefined,
          (d) => r.label && onDecode(r.label.key, d),
          // «Δεν γράφεται»: όπως το «Αγνόησέ τη» του αναλυτικού πίνακα
          () => { if (!r.label) return; onDecode(r.label.key, null); for (const x of groups) if (value[x.key]?.[r.label.key]) onChange(x.key, r.label.key, "ignore"); })))} counts={{ ...c, ready: c.ready + c.icecat + c.eprel }} checked={checked.has(g.key)} onAccept={accept}
        aiHelp="foreign.specs.ai" ai={askAi ? { asks: open4ai.length, busy: !!aiState.busy, off: aiOff ?? (open4ai.length && !free.length && !iceFree.length ? L.group.aiFree : null), note: aiState.note, onAsk: () => void runAi(cur) } : undefined}
        onPick={(t, l) => {
          // πηγές: «Δέξου» / επιλογή Icecat = ρητή αποδοχή · EPREL δεν αλλάζει από εδώ · «Κανένα» σε γραμμή Icecat = καμία πηγή
          if (l === "eprel") return;
          if (l?.startsWith("icecat:")) { onSourcePick(g.key, t, l.slice(7)); return; }
          if (!l && rows.find((r) => r.target.key === t)?.source === "icecat") { onSourcePick(g.key, t, "none"); return; }
          // πεδίο από στήλη με ρητό Icecat: «Κανένα» βγάζει και αυτό
          if (!l && rows.find((r) => r.target.key === t)?.status === "auto" && sourcePicks[g.key]?.[t]) onSourcePick(g.key, t, null);
          touch(g.key, ...(l ? [l] : []), ...g.labels.filter((x) => map[x.key] === t).map((x) => x.key));
          setDismissed((d) => { const s = new Set(d[g.key]); if (l) s.delete(t); else s.add(t); return { ...d, [g.key]: s }; });
          // «Κανένα» σε πρόταση AI: φεύγει η πρόταση (το «Κανένα» δεν την κρύβει)
          if (!l && aiPicks[g.key]?.some((p) => p.target === t)) onAiPicks(g.key, aiPicks[g.key].filter((p) => p.target !== t));
          setGroup(g.key, pickLabel(g, map, t, l));
          setLastPick(l ? { group: g.key, label: l, target: t } : null);
        }}
        cross={crossView} onRestAll={groups.length > 1 ? () => onSet({ ...value, ...Object.fromEntries(groups.map((o) => [o.key, setRestDest(o, value[o.key] ?? {}, dest)])) }) : undefined}
        rest={rest} restDest={dest} onRestDest={(d) => setGroup(g.key, setRestDest(g, map, d))} restChoices={restChoices}
        onRestLabel={(l, to) => { touch(g.key, l, ...(isDest(to) ? [] : g.labels.filter((x) => map[x.key] === to).map((x) => x.key))); if (isDest(to)) onChange(g.key, l, to); else { setGroup(g.key, pickLabel(g, map, to, l)); setLastPick({ group: g.key, label: l, target: to }); } }}
        notes={(notes[g.key] ?? []).filter((x) => map[g.labels.find((l) => l.label === x.kept)?.key ?? ""] === x.target)
          .map((x) => fmt(L.group.moved, { t: g.targets.find((t) => t.key === x.target)?.label ?? x.target, kept: x.kept, moved: x.moved.map((m) => `«${m}»`).join(", ") }))}
        copyText={rest.map((p) => `${p.label} · ${g.title} · ${n(p.count)} ${p.count === 1 ? "είδος" : "είδη"}`).join("\n")} labelMemoryOn={labelMemoryOn} />
    );
  })();

  // ---- τιμές: ίδια συνάρτηση (specWrite) με την εγγραφή· η μνήμη τιμών μετρά, οι επιλογές αυτού του αρχείου φαίνονται ως «chosen» ----
  const conversions: ValueConversion[] = [], fresh: FreshValue[] = [];
  const multi = groups.length > 1;
  for (const { g, rows } of all) for (const r of rows) {
    const t = g.targets.find((x) => x.key === r.target.key)!;
    // Icecat: οι τιμές του περνούν από την ίδια μετατροπή (specWrite) — φαίνονται εδώ με «· Icecat»
    const lab = r.status !== "ready" || t.kind === "field" ? undefined : r.source === "icecat" ? r.sourceLabel : r.source ? undefined : r.label;
    if (!lab) continue;
    const ex = t.existing ?? [], choice = valueMap[g.key]?.[t.key] ?? {}, name = `${multi ? `${t.label} (${g.title})` : t.label}${r.source === "icecat" ? " · Icecat" : ""}`;
    const vc = valueChanges(t.key, lab.samples, ex, t.memory ?? {}, t.distinct ?? ex.length, t.options);
    for (const c of vc.conversions) conversions.push({ id: `${g.key}|${t.key}|${c.to}`, target: name, from: c.from, to: c.to, ours: c.ours });
    for (const f of vc.fresh) fresh.push({ id: `${g.key}\u0001${t.key}\u0001${f.norm}`, target: name, value: f.value, chosen: choice[f.norm] ?? "", ...(f.proposal ? { proposal: f.proposal } : {}), ...(t.hints?.[f.norm] ? { similar: t.hints[f.norm] } : {}), options: ex.map((e) => ({ key: e.value, label: `${e.value} · ${fmt(L.values.ours, { n: n(e.count) })}` })) });
  }

  return (
    <div data-help="foreign.speccell" className="grid gap-4 min-w-0">
      <SpecOverview help="foreign.specs.overview" sourcesHelp="foreign.specs.sources" summary={summary} lines={lines} fileCount={sum.file} enrich={enrich} barcodeBroken={barcodeBroken} groups={ov} open={open} onOpen={setOpen}
        search={search && runSearch ? { items: Math.min(items, search.cap), busy: searching, result: fnd, error: searchErr, stale, onSearch: () => void runSearch() } : undefined} />
      {groupView}
      <ValuesPanel help="foreign.specs.values" conversions={conversions} fresh={fresh} memoryOn={memoryOn} ignoreValue={SPEC_VALUE_IGNORE}
        onChoose={(id, v) => { const [g, t, norm] = id.split("\u0001"); onValueMap(g, t, norm, v); }} />
      {labelsToDecode(groups, value).map((l) => {
        const d = drafts[l.key] ?? decodes[l.key] ?? suggestDecode(l.guess, l.label, AXES), s = decoderSamples(l.guess, d);
        return (
          <CompositeDecoder key={l.key} help="foreign.composite" column={`${l.label} (κελί χαρακτηριστικών)`} samples={s.samples} cellUnits={s.cellUnits}
            coverage={`${l.guess.matching.toLocaleString("el-GR")} από ${l.guess.total.toLocaleString("el-GR")} δείγματα της ετικέτας έχουν ${l.guess.parts} τιμές· όσα διαφέρουν δεν γράφονται.`}
            targets={decodeTargets} unitsFor={unitsFor} value={d} confirmed={!!decodes[l.key]}
            onChange={(x) => { setDrafts((m) => ({ ...m, [l.key]: x })); if (decodes[l.key]) onDecode(l.key, null); }}
            onConfirm={() => onDecode(l.key, d)}
            // «Αγνόησέ τη»: η ετικέτα δεν γράφεται πουθενά (σε όλες τις ομάδες που την έχουν)
            onIgnore={() => { onDecode(l.key, null); for (const g of groups) if (value[g.key]?.[l.key]) onChange(g.key, l.key, "ignore"); }}
            preview={(x) => decodePreview(l.guess.samples, x, decodeTargets)} />
        );
      })}
    </div>
  );
}
