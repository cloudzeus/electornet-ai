// Ετικέτες κελιού χαρακτηριστικών σε πολλές ομάδες: κοινές (μία αντιστοίχιση για όλες), όσες μένουν χωρίς θέση και όσες λείπουν
// από τις ομάδες μας. Καθαρή TS — τα γενικά components παίρνουν μόνο το αποτέλεσμα.

/** Ίδιο σχήμα με το CellGroup του components/data-import (δομικά). */
export interface LabelGroup {
  key: string; title: string; targets: { key: string; label: string }[];
  labels: { key: string; label: string; count: number; samples?: string[]; suggestion?: { key: string; how: string } }[];
}
/** ομάδα → κλειδί ετικέτας → στόχος */
export type LabelMap = Record<string, Record<string, string>>;

export interface CommonLabel {
  key: string; label: string; /** είδη σε όλες τις ομάδες */ items: number; /** οι ομάδες που την έχουν */ groups: string[];
  /** στόχοι που υπάρχουν σε ΟΛΕΣ αυτές τις ομάδες + οι ειδικοί */ targets: string[];
  /** ίδια επιλογή σε όλες τις ομάδες, αλλιώς null */ value: string | null;
  /** οι διαφορετικές επιλογές ως τώρα ("" = καμία), μόνο όταν διαφέρουν */ before: { target: string; groups: number }[];
}

/** Ετικέτες σε ≥ 3 ομάδες ή (σε ≥ 2) σε ≥ 50% των ομάδων· όσες αφορούν περισσότερα είδη πρώτα. `extras`: ignore / desc / site. */
export function commonLabels(groups: LabelGroup[], map: LabelMap, extras: string[]): CommonLabel[] {
  const by = new Map<string, { label: string; items: number; groups: LabelGroup[] }>();
  for (const g of groups) for (const l of g.labels) {
    const x = by.get(l.key) ?? { label: l.label, items: 0, groups: [] };
    x.items += l.count; x.groups.push(g);
    by.set(l.key, x);
  }
  const out: CommonLabel[] = [];
  for (const [key, x] of by) {
    const n = x.groups.length;
    if (!(n >= 3 || (n >= 2 && n / groups.length >= 0.5))) continue;
    const [first, ...rest] = x.groups;
    const targets = [...first.targets.map((t) => t.key).filter((t) => rest.every((g) => g.targets.some((u) => u.key === t))), ...extras];
    const tally = new Map<string, number>();
    for (const g of x.groups) { const v = map[g.key]?.[key] ?? ""; tally.set(v, (tally.get(v) ?? 0) + 1); }
    const before = tally.size > 1 ? [...tally].map(([target, c]) => ({ target, groups: c })).sort((a, b) => b.groups - a.groups || (a.target ? 0 : 1) - (b.target ? 0 : 1)) : [];
    const only = tally.size === 1 ? [...tally.keys()][0] : "";
    out.push({ key, label: x.label, items: x.items, groups: x.groups.map((g) => g.key), targets, value: only || null, before });
  }
  return out.sort((a, b) => b.items - a.items);
}

/** Μία επιλογή για κοινή ετικέτα → σε κάθε ομάδα που την έχει, όπου ο στόχος υπάρχει (ή είναι ειδικός). Νέο αντίγραφο. */
export function applyCommon(groups: LabelGroup[], map: LabelMap, key: string, target: string, extras: string[]): LabelMap {
  const out: LabelMap = { ...map };
  for (const g of groups) {
    if (!g.labels.some((l) => l.key === key) || !(extras.includes(target) || g.targets.some((t) => t.key === target))) continue;
    out[g.key] = { ...out[g.key], [key]: target };
  }
  return out;
}

/** Ετικέτες της ομάδας χωρίς καμία επιλογή, τα περισσότερα είδη πρώτα. */
export const unplacedOf = <L extends LabelGroup["labels"][number]>(g: { key: string; labels: L[] }, map: LabelMap): L[] => g.labels.filter((l) => !map[g.key]?.[l.key]).sort((a, b) => b.count - a.count);

/** «Οι N χωρίς θέση → …»: κάθε ετικέτα της ομάδας χωρίς επιλογή παίρνει τον `target` (π.χ. desc ή site). */
export function assignUnplaced(g: LabelGroup, map: LabelMap, target: string): LabelMap {
  return { ...map, [g.key]: { ...map[g.key], ...Object.fromEntries(unplacedOf(g, map).map((l) => [l.key, target])) } };
}

export interface MissingLabel { group: string; groupTitle: string; key: string; label: string; count: number }
/**
 * «Χαρακτηριστικά που λείπουν από τις ομάδες μας»: ετικέτες χωρίς πρόταση στην ομάδα τους και χωρίς αντιστοίχιση σε στόχο της (κενό,
 * περιγραφή ή μόνο στο site μετρούν ως «λείπει»· η ρητή αγνόηση όχι — δεν τη θέλουμε), τα περισσότερα είδη πρώτα.
 */
export function missingLabels(groups: LabelGroup[], map: LabelMap): MissingLabel[] {
  const out: MissingLabel[] = [];
  for (const g of groups) for (const l of g.labels) {
    const v = map[g.key]?.[l.key];
    if (l.suggestion || v === "ignore" || (v && g.targets.some((t) => t.key === v))) continue;
    out.push({ group: g.key, groupTitle: g.title, key: l.key, label: l.label, count: l.count });
  }
  return out.sort((a, b) => b.count - a.count);
}

/** Απλό κείμενο για αντιγραφή: «ετικέτα · ομάδα · N είδη» ανά γραμμή. */
export const missingText = (list: MissingLabel[]) => list.map((m) => `${m.label} · ${m.groupTitle} · ${m.count.toLocaleString("el-GR")} ${m.count === 1 ? "είδος" : "είδη"}`).join("\n");
