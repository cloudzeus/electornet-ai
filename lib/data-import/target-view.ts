// Χαρακτηριστικά από τη ΔΙΚΗ ΜΑΣ λίστα: μία γραμμή ανά στόχο της ομάδας (όχι ανά ετικέτα του προμηθευτή), ένα «υπόλοιπο» για ό,τι
// περισσεύει. Το μοντέλο δεδομένων μένει ίδιο (ετικέτα → στόχος | ignore | desc | site)· εδώ μόνο η προβολή και οι κινήσεις. Καθαρή TS.
import type { Evidence } from "./value-evidence";

export interface TVLabel { key: string; label: string; count: number; samples: string[]; suggestion?: { key: string; how: string; sure?: boolean; evidence?: Evidence } }
/** `auto`: τον γεμίζει το σύστημα χωρίς ετικέτα (π.χ. «από τη στήλη μάρκας») · `kind: "field"`: πεδίο του είδους, όχι χαρακτηριστικό. */
export interface TVTarget { key: string; label: string; kind?: "spec" | "field"; auto?: string }
export interface TVGroup { key: string; title: string; labels: TVLabel[]; targets: TVTarget[] }
/** ετικέτα → στόχος | ignore | desc | site, για ΜΙΑ ομάδα */
export type GroupMap = Record<string, string>;
export type RestDest = "site" | "desc" | "ignore";
export type TargetStatus = "look" | "ready" | "auto" | "empty";
export interface TargetRow {
  target: TVTarget; status: TargetStatus; /** η ετικέτα που γράφει σε αυτόν */ label?: TVLabel; /** πρόταση που θέλει «Δέξου» */ proposal?: TVLabel;
  /** επιλογές: πρώτα όσες προτείνονται γι' αυτόν, μετά κατά πλήθος· `used` = γράφει ήδη σε άλλον στόχο */ options: { key: string; label: string; count: number; used?: string }[];
}

const isSure = (l: TVLabel) => !!l.suggestion && (l.suggestion.sure ?? ["memory", "exact", "alias"].includes(l.suggestion.how));
const byCount = (a: TVLabel, b: TVLabel) => b.count - a.count || a.label.localeCompare(b.label, "el");
const targetOf = (g: TVGroup, v: string | undefined) => (v ? g.targets.find((t) => t.key === v) : undefined);

/** Ετικέτες που δεν γράφουν σε κανέναν στόχο της ομάδας (μόνο στο site / περιγραφή / αγνόηση / τίποτα), τα περισσότερα είδη πρώτα. */
export const restOf = (g: TVGroup, map: GroupMap): TVLabel[] => g.labels.filter((l) => !targetOf(g, map[l.key])).sort(byCount);
/** Η μάρκα και οι «αγνόηση» της μνήμης μένουν όπως είναι — δεν τις παίρνει ο κοινός προορισμός. */
const keepsOwn = (l: TVLabel) => l.suggestion?.key === "ignore";

/** Ο κοινός προορισμός του υπολοίπου: ό,τι έχουν οι περισσότερες ετικέτες του (προεπιλογή «Μόνο στο site»). */
export function restDest(g: TVGroup, map: GroupMap): RestDest {
  const t = new Map<RestDest, number>();
  for (const l of restOf(g, map)) { const v = map[l.key]; if (!keepsOwn(l) && (v === "site" || v === "desc" || v === "ignore")) t.set(v, (t.get(v) ?? 0) + 1); }
  return [...t].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "site";
}

/** Όλο το υπόλοιπο σε έναν προορισμό (εκτός από μάρκα / «αγνόηση» μνήμης). */
export function setRestDest(g: TVGroup, map: GroupMap, dest: RestDest): GroupMap {
  return { ...map, ...Object.fromEntries(restOf(g, map).filter((l) => !keepsOwn(l)).map((l) => [l.key, dest])) };
}

/** Μία ετικέτα ανά στόχο: η `label` γράφει στον `target` και όποια έγραφε εκεί πάει στο υπόλοιπο · `label` null = «Κανένα». */
export function pickLabel(g: TVGroup, map: GroupMap, target: string, label: string | null): GroupMap {
  const dest = restDest(g, map), out = { ...map };
  for (const l of g.labels) if (out[l.key] === target && l.key !== label) out[l.key] = dest;
  if (label) out[label] = target;
  return out;
}

export interface MovedNote { target: string; kept: string; moved: string[] }
/**
 * Αρχική κατάσταση ομάδας: ό,τι υπάρχει ήδη στο `saved` μένει· οι βέβαιες προτάσεις μπαίνουν· δύο ετικέτες στον ίδιο στόχο → μένει η
 * με τα περισσότερα είδη, η άλλη πάει «μόνο στο site» (με σημείωση)· όλες οι υπόλοιπες «μόνο στο site» — τίποτα δεν χάνεται σιωπηλά.
 * Οι προτάσεις (συνώνυμο, παρόμοιο, τιμές) ΔΕΝ μπαίνουν χωρίς «Δέξου».
 */
export function prefillGroup(g: TVGroup, saved: GroupMap, touched: ReadonlySet<string> = new Set()): { map: GroupMap; notes: MovedNote[] } {
  const map: GroupMap = { ...saved };
  // «μόνο στο site» είναι η προεπιλογή του υπολοίπου, όχι απόφαση: βέβαιη πρόταση (μνήμη, ίδιο όνομα, ισχυρές τιμές) την αντικαθιστά —
  // ΕΚΤΟΣ αν ο χρήστης άγγιξε ρητά την ετικέτα (`touched`: «Κανένα», αλλαγή ετικέτας): η απόφασή του δεν αναιρείται ποτέ
  for (const l of g.labels) if ((!map[l.key] || (map[l.key] === "site" && !touched.has(l.key) && targetOf(g, l.suggestion?.key))) && isSure(l)) map[l.key] = l.suggestion!.key;
  const notes: MovedNote[] = [];
  for (const t of g.targets) {
    const on = g.labels.filter((l) => map[l.key] === t.key).sort(byCount);
    if (on.length < 2) continue;
    for (const l of on.slice(1)) map[l.key] = "site";
    notes.push({ target: t.key, kept: on[0].label, moved: on.slice(1).map((l) => l.label) });
  }
  for (const l of g.labels) if (!map[l.key]) map[l.key] = "site";
  return { map, notes };
}

const ORDER: Record<TargetStatus, number> = { look: 0, ready: 1, auto: 2, empty: 3 };
/**
 * Μία γραμμή ανά στόχο: «ready» (γράφει ετικέτα), «look» (υπάρχει πρόταση χωρίς έγκριση), «auto» (το γεμίζει το σύστημα), «empty».
 * `dismissed`: στόχοι όπου ο χρήστης είπε «Κανένα» — η πρόταση δεν ξαναρωτιέται. Σειρά: ματιά, έτοιμα, αυτόματα, κενά.
 */
export function targetRows(g: TVGroup, map: GroupMap, dismissed: Set<string> = new Set()): TargetRow[] {
  const rows = g.targets.map((t, i): TargetRow & { i: number } => {
    const label = g.labels.filter((l) => map[l.key] === t.key).sort(byCount)[0];
    const sug = (l: TVLabel) => l.suggestion?.key === t.key;
    const options = [...g.labels].sort((a, b) => Number(sug(b)) - Number(sug(a)) || (sug(a) && sug(b) ? Number(isSure(b)) - Number(isSure(a)) || (b.suggestion?.evidence?.score ?? 0) - (a.suggestion?.evidence?.score ?? 0) : 0) || byCount(a, b))
      .map((l) => { const u = targetOf(g, map[l.key]); return { key: l.key, label: l.label, count: l.count, ...(u && u.key !== t.key ? { used: u.label } : {}) }; });
    if (label) return { i, target: t, status: "ready", label, options };
    const proposal = dismissed.has(t.key) ? undefined : g.labels.filter((l) => sug(l) && !targetOf(g, map[l.key])).sort((a, b) => Number(isSure(b)) - Number(isSure(a)) || (b.suggestion?.evidence?.score ?? 0) - (a.suggestion?.evidence?.score ?? 0) || byCount(a, b))[0];
    if (proposal) return { i, target: t, status: "look", proposal, options };
    return { i, target: t, status: t.auto ? "auto" : "empty", options };
  });
  return rows.sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.i - b.i).map(({ i: _, ...r }) => r);
}

/** Μετρητές με ΙΔΙΟ εύρος παντού (επισκόπηση και κεφαλίδα ομάδας): μόνο τα χαρακτηριστικά της λίστας, όχι τα πεδία του είδους. */
export const groupCounts = (all: TargetRow[], rows = all.filter((r) => r.target.kind !== "field")) => ({
  ready: rows.filter((r) => r.status === "ready").length, look: rows.filter((r) => r.status === "look").length,
  auto: rows.filter((r) => r.status === "auto").length, empty: rows.filter((r) => r.status === "empty").length,
});
