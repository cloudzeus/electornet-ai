"use client";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { CellMapper, type CellGroup } from "@/components/data-import/CellMapper";
import { Notice } from "@/components/data-import/ColumnQuestions";
import type { Choice } from "@/components/data-import/ChoiceSelect";
import type { SpecCellGroup } from "@/lib/catalog/foreign-import/server";
import { labelNorm } from "@/lib/data-import/label-match";
import { askCategories } from "./PathCategories";

const EXTRA: Choice[] = [{ key: "ignore", label: "Αγνόηση", group: "Άλλο" }, { key: "desc", label: "Στην περιγραφή («Ετικέτα: τιμή»)", group: "Άλλο" }];

/** Ομάδα του server → ομάδα του γενικού CellMapper: χαρακτηριστικά της ομάδας + πεδία είδους (η «Μάρκα»=ignore είναι ήδη στα EXTRA). */
export const toCellGroup = (g: SpecCellGroup): CellGroup => ({
  key: String(g.groupS1Id), title: g.group,
  targets: g.defs.filter((d) => d.key !== "ignore").map((d) => ({ key: d.key, label: d.kind === "field" ? `${d.name} (πεδίο είδους)` : d.name, group: d.kind === "field" ? "Πεδία είδους" : "Χαρακτηριστικά της ομάδας" })),
  labels: g.labels.map((l) => ({ key: labelNorm(l.label), label: l.label, count: l.count, samples: l.samples, ...(l.key && l.how !== "none" ? { suggestion: { key: l.key, how: l.how } } : {}) })),
});

/** Οι βέβαιες προτάσεις (μνήμη, ίδιο όνομα) μπαίνουν μόνες τους· η «παρόμοια» θέλει «Δέξου». Δεν πειράζει ό,τι έχει ήδη επιλογή. */
export function prefillCells(groups: CellGroup[], value: Record<string, Record<string, string>>): Record<string, Record<string, string>> {
  const out = { ...value };
  for (const g of groups) {
    const m = { ...(out[g.key] ?? {}) };
    for (const l of g.labels) if (!m[l.key] && l.suggestion && l.suggestion.how !== "similar") m[l.key] = l.suggestion.key;
    out[g.key] = m;
  }
  return out;
}

/**
 * Euronics: «Χαρακτηριστικά σε ένα κελί» ανά ομάδα. Οι ετικέτες έρχονται από όλο το φύλλο (μόνο ανάγνωση), μέσω της κατηγορίας κάθε
 * γραμμής — γι' αυτό ξαναφορτώνονται όταν αλλάξουν οι κατηγορίες (`reloadKey`). Η αντιστοίχιση ζει στον γονέα (specCellMap).
 */
export function SpecCellMapper({ file, sheet, headerRow, config, reloadKey, value, onChange, onGroups }: {
  file: File | null; sheet: string; headerRow: number; config: () => unknown; reloadKey: string;
  value: Record<string, Record<string, string>>; onChange: (group: string, label: string, target: string) => void; /** για την προεπιλογή των βέβαιων */ onGroups: (g: CellGroup[]) => void;
}) {
  const [res, setRes] = useState<{ key: string; groups?: CellGroup[]; error?: string } | null>(null);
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
  const now = res?.key === reloadKey ? res : null; // αποτέλεσμα για τις τωρινές κατηγορίες· αλλιώς φορτώνει
  if (now?.error) return <Notice tone="bad">{now.error}</Notice>;
  if (!now?.groups) return <p role="status" className="m-0 flex items-center gap-2 text-eu-ink-3 text-[length:var(--fs-14)]"><Loader2 className="size-4 animate-spin" aria-hidden />Μαζεύω τις ετικέτες του κελιού ανά ομάδα χαρακτηριστικών…</p>;
  if (!now.groups.length) return <Notice tone="info">Οι ετικέτες του κελιού αντιστοιχίζονται ανά ομάδα χαρακτηριστικών: δώσε πρώτα κατηγορία στις διαδρομές (ή μία για όλο το φύλλο).</Notice>;
  return <CellMapper groups={now.groups} extraChoices={EXTRA} value={value} onChange={onChange} />;
}
