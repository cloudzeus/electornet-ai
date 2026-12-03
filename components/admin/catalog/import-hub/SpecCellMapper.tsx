"use client";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { CellMapper, type CellGroup } from "@/components/data-import/CellMapper";
import { CompositeDecoder } from "@/components/data-import/CompositeDecoder";
import { CommonLabels, type CommonItem } from "@/components/data-import/CommonLabels";
import { MissingLabels } from "@/components/data-import/MissingLabels";
import { commonLabels, applyCommon, assignUnplaced, missingLabels, missingText, unplacedOf } from "@/lib/data-import/common-labels";
import { Notice } from "@/components/data-import/ColumnQuestions";
import type { Choice } from "@/components/data-import/ChoiceSelect";
import type { SpecCellGroup } from "@/lib/catalog/foreign-import/server";
import { COMPOSITE_UNITS, labelExample } from "@/lib/catalog/foreign-import/core";
import { labelNorm } from "@/lib/data-import/label-match";
import { detectComposite, splitComposite, decodeComposite, suggestDecode, type CompositeDecode, type CompositeGuess } from "@/lib/data-import/composite";
import { askCategories } from "./PathCategories";

const EXTRA: Choice[] = [{ key: "ignore", label: "Αγνόηση", group: "Άλλο" }, { key: "desc", label: "Στην περιγραφή («Ετικέτα: τιμή»)", group: "Άλλο" }, { key: "site", label: "Μόνο στο site (όχι SoftOne)", group: "Άλλο" }];
const EXTRA_KEYS = EXTRA.map((c) => c.key);

/** Κοινές ετικέτες (σε πολλές ομάδες) → γραμμές του CommonLabels: στόχοι που υπάρχουν σε όλες, «Πριν: …», παράδειγμα ανάγνωσης. */
export function commonItems(groups: CellGroup[], value: Record<string, Record<string, string>>): CommonItem[] {
  const nameOf = (k: string) => [...groups.flatMap((g) => g.targets), ...EXTRA].find((c) => c.key === k)?.label.replace(/ \(πεδίο είδους\)$/, "") ?? k;
  return commonLabels(groups, value, EXTRA_KEYS).map((c) => {
    const ls = groups.flatMap((g) => g.labels.filter((l) => l.key === c.key));
    const choices = c.targets.map((k) => [...groups.flatMap((g) => g.targets), ...EXTRA].find((x) => x.key === k)!).filter(Boolean);
    const sample = ls.flatMap((l) => l.samples)[0] ?? "";
    return {
      key: c.key, label: c.label, items: c.items, groups: c.groups.length, choices, value: c.value ?? "",
      ...(c.before.length ? { before: c.before.map((b) => `${b.target ? `«${nameOf(b.target)}»` : "χωρίς επιλογή"} σε ${b.groups} ${b.groups === 1 ? "ομάδα" : "ομάδες"}`).join(", ") } : {}),
      example: c.value ? labelExample(c.value, c.label, sample) : null,
      ...(!c.value && ls.some((l) => l.suggestion?.how === "synonym") ? { tag: { tone: "maybe" as const, text: "Συνώνυμο: έλεγξέ το" } } : {}),
    };
  });
}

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

/** Ομάδα του server → ομάδα του γενικού CellMapper: χαρακτηριστικά της ομάδας + πεδία είδους (η «Μάρκα»=ignore είναι ήδη στα EXTRA). */
export const toCellGroup = (g: SpecCellGroup): CellGroup => ({
  key: String(g.groupS1Id), title: g.group,
  targets: g.defs.filter((d) => d.key !== "ignore").map((d) => ({ key: d.key, label: d.kind === "field" ? `${d.name} (πεδίο είδους)` : d.name, group: d.kind === "field" ? "Πεδία είδους" : "Χαρακτηριστικά της ομάδας" })),
  labels: g.labels.map((l) => ({ key: labelNorm(l.label), label: l.label, count: l.count, samples: l.samples, ...(l.key && l.how !== "none" ? { suggestion: { key: l.key, how: l.how } } : {}) })),
});

/** Οι βέβαιες προτάσεις (μνήμη, ίδιο όνομα) μπαίνουν μόνες τους· η «παρόμοια» και το «συνώνυμο» θέλουν «Δέξου». Δεν πειράζει ό,τι έχει ήδη επιλογή. */
export function prefillCells(groups: CellGroup[], value: Record<string, Record<string, string>>): Record<string, Record<string, string>> {
  const out = { ...value };
  for (const g of groups) {
    const m = { ...(out[g.key] ?? {}) };
    for (const l of g.labels) if (!m[l.key] && l.suggestion && l.suggestion.how !== "similar" && l.suggestion.how !== "synonym") m[l.key] = l.suggestion.key;
    out[g.key] = m;
  }
  return out;
}

/**
 * Euronics: «Χαρακτηριστικά σε ένα κελί» ανά ομάδα. Οι ετικέτες έρχονται από όλο το φύλλο (μόνο ανάγνωση), μέσω της κατηγορίας κάθε
 * γραμμής — γι' αυτό ξαναφορτώνονται όταν αλλάξουν οι ομάδες (`reloadKey`). Η αντιστοίχιση ζει στον γονέα (specCellMap). Ετικέτα με
 * σύνθετη τιμή σε διαστάσεις/βάρος δείχνει «Πες μου πώς διαβάζεται»· γράφει μόνο με επιβεβαιωμένη αποκωδικοποίηση (`decodes`).
 */
export function SpecCellMapper({ file, sheet, headerRow, config, reloadKey, value, onChange, onSet, onGroups, decodes, onDecode, decodeTargets }: {
  file: File | null; sheet: string; headerRow: number; config: () => unknown; reloadKey: string;
  value: Record<string, Record<string, string>>; onChange: (group: string, label: string, target: string) => void;
  /** όλη η αντιστοίχιση μαζί (κοινές ετικέτες, «χωρίς θέση →») */ onSet: (map: Record<string, Record<string, string>>) => void; /** για την προεπιλογή των βέβαιων */ onGroups: (g: CellGroup[]) => void;
  /** ετικέτα → επιβεβαιωμένη αποκωδικοποίηση · null = καταργείται */ decodes: Record<string, CompositeDecode>; onDecode: (label: string, d: CompositeDecode | null) => void; decodeTargets: Choice[];
}) {
  const [res, setRes] = useState<{ key: string; groups?: CellGroup[]; error?: string } | null>(null);
  /** πρόχειρες αποκωδικοποιήσεις (πριν το «Αυτή είναι η σειρά») */
  const [drafts, setDrafts] = useState<Record<string, CompositeDecode>>({});
  useEffect(() => {
    if (!file || !reloadKey) return;
    let off = false;
    // μικρή αναμονή: οι επιλογές κατηγορίας αλλάζουν η μία μετά την άλλη
    const t = setTimeout(() => {
      askCategories<{ groups: SpecCellGroup[] }>("cells", file, sheet, headerRow, config()).then((r) => {
        if (off) return;
        if ("error" in r) { setRes({ key: reloadKey, error: r.error }); return; }
        const groups = r.groups.map(toCellGroup);
        setRes({ key: reloadKey, groups }); onGroups(groups);
      });
    }, 500);
    return () => { off = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, sheet, headerRow, reloadKey]);
  if (!file) return <Notice tone="warn">Χρειάζεται το αρχείο στον browser για τις ετικέτες του κελιού — ανέβασέ το ξανά στο βήμα 1.</Notice>;
  const now = res?.key === reloadKey ? res : null; // αποτέλεσμα για τις τωρινές ομάδες· αλλιώς φορτώνει
  if (now?.error) return <Notice tone="bad">{now.error}</Notice>;
  if (!now?.groups) return <p role="status" className="m-0 flex items-center gap-2 text-eu-ink-3 text-[length:var(--fs-14)]"><Loader2 className="size-4 animate-spin" aria-hidden />Μαζεύω τις ετικέτες του κελιού ανά ομάδα χαρακτηριστικών…</p>;
  const groups = now.groups;
  if (!groups.length) return <Notice tone="info">Οι ετικέτες του κελιού αντιστοιχίζονται ανά ομάδα χαρακτηριστικών: δώσε πρώτα κατηγορία στις διαδρομές (ή μία για όλο το φύλλο).</Notice>;
  return (
    <div className="grid gap-4 min-w-0">
      <CommonLabels help="foreign.speccell.common" items={commonItems(groups, value)} groups={groups.length}
        onChange={(key, target) => onSet(applyCommon(groups, value, key, target, EXTRA_KEYS))} />
      <CellMapper help="foreign.speccell" groups={groups} extraChoices={EXTRA} value={value} onChange={onChange}
        unplaced={Object.fromEntries(groups.map((g) => [g.key, unplacedOf(g, value)]))}
        onBulk={(gk, target) => { const g = groups.find((x) => x.key === gk); if (g) onSet(assignUnplaced(g, value, target)); }} />
      <MissingLabels help="foreign.speccell.unplaced" items={missingLabels(groups, value).map((m) => ({ id: `${m.group}\u0001${m.key}`, label: m.label, groupTitle: m.groupTitle, count: m.count, site: value[m.group]?.[m.key] === "site" }))}
        text={(ids) => missingText(missingLabels(groups, value).filter((m) => ids.includes(`${m.group}\u0001${m.key}`)))}
        onSite={(ids) => { for (const id of ids) { const [g, k] = id.split("\u0001"); onChange(g, k, "site"); } }} />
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
