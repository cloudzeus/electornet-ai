// Χαρακτηριστικά από τη ΔΙΚΗ ΜΑΣ λίστα: μία γραμμή ανά στόχο της ομάδας (όχι ανά ετικέτα του προμηθευτή), ένα «υπόλοιπο» για ό,τι
// περισσεύει. Το μοντέλο δεδομένων μένει ίδιο (ετικέτα → στόχος | ignore | desc | site)· εδώ μόνο η προβολή και οι κινήσεις. Καθαρή TS.
import type { Evidence } from "./value-evidence";

/** `only`: ψευδο-ετικέτα ΕΝΟΣ στόχου (π.χ. «Λέξη του ονόματος: Χρώμα») — δεν μπαίνει στο υπόλοιπο ούτε σε άλλον στόχο· όταν φεύγει, σβήνεται. */
export interface TVLabel { key: string; label: string; count: number; samples: string[]; suggestion?: { key: string; how: string; sure?: boolean; evidence?: Evidence }; only?: string }
/** `auto`: τον γεμίζει το σύστημα χωρίς ετικέτα (π.χ. «από τη στήλη μάρκας») · `kind: "field"`: πεδίο του είδους, όχι χαρακτηριστικό. */
export interface TVTarget { key: string; label: string; kind?: "spec" | "field"; auto?: string }
export interface TVGroup { key: string; title: string; labels: TVLabel[]; targets: TVTarget[] }
/** ετικέτα → στόχος | ignore | desc | site, για ΜΙΑ ομάδα */
export type GroupMap = Record<string, string>;
export type RestDest = "site" | "desc" | "ignore";
export type TargetStatus = "look" | "ready" | "auto" | "empty";
export interface TargetRow {
  target: TVTarget; status: TargetStatus; /** η ετικέτα που γράφει σε αυτόν */ label?: TVLabel; /** πρόταση που θέλει «Δέξου» */ proposal?: TVLabel;
  /** τον γεμίζει άλλη πηγή (μόνο όπου το αρχείο είναι κενό) · `sourceLabel`: η ετικέτα του Icecat · `sourceCount` από `sourceOf` είδη που ψάχτηκαν */
  source?: "icecat" | "eprel"; sourceLabel?: TVLabel; sourceCount?: number; sourceOf?: number; /** δείγματα κλάσης του EPREL */ sourceSamples?: string[]; /** το αρχείο τον γεμίζει, αλλά τον έχει και το Icecat (σε τόσα είδη· `alsoIcecatKey` η ετικέτα — γεμίζει μόνο είδη χωρίς τιμή αρχείου) */ alsoIcecat?: number; alsoIcecatKey?: string;
  /** επιλογές: πρώτα όσες προτείνονται γι' αυτόν, μετά κατά πλήθος· `used` = γράφει ήδη σε άλλον στόχο */ options: { key: string; label: string; count: number; used?: string }[];
}

const isSure = (l: TVLabel) => !!l.suggestion && (l.suggestion.sure ?? ["memory", "exact", "alias"].includes(l.suggestion.how));
const byCount = (a: TVLabel, b: TVLabel) => b.count - a.count || a.label.localeCompare(b.label, "el");
const targetOf = (g: TVGroup, v: string | undefined) => (v ? g.targets.find((t) => t.key === v) : undefined);
/** Πεδίο του είδους που γεμίζει στήλη του αρχείου: «αυτόματα»· ετικέτα μόνο με ρητή επιλογή (γεμίζει τα είδη χωρίς τιμή στη στήλη). */
const colFed = (t: TVTarget | undefined) => !!t && t.kind === "field" && !!t.auto;

/** Ετικέτες που δεν γράφουν σε κανέναν στόχο της ομάδας (μόνο στο site / περιγραφή / αγνόηση / τίποτα), τα περισσότερα είδη πρώτα. */
export const restOf = (g: TVGroup, map: GroupMap): TVLabel[] => g.labels.filter((l) => !l.only && !targetOf(g, map[l.key])).sort(byCount);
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
  for (const l of g.labels) if (out[l.key] === target && l.key !== label) { if (l.only) delete out[l.key]; else out[l.key] = dest; }
  // «Κανένα» / «Όχι»: η ψευδο-ετικέτα του στόχου γίνεται ρητή «αγνόηση» (τη θυμάται η μνήμη ετικετών)
  if (!label) for (const l of g.labels) if (l.only === target) out[l.key] = "ignore";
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
  for (const l of g.labels) if ((!map[l.key] || (map[l.key] === "site" && !touched.has(l.key) && targetOf(g, l.suggestion?.key))) && isSure(l) && !colFed(targetOf(g, l.suggestion?.key))) map[l.key] = l.suggestion!.key;
  const notes: MovedNote[] = [];
  for (const t of g.targets) {
    const on = g.labels.filter((l) => map[l.key] === t.key).sort(byCount);
    if (on.length < 2) continue;
    for (const l of on.slice(1)) { if (l.only) delete map[l.key]; else map[l.key] = "site"; }
    const moved = on.slice(1).filter((l) => !l.only).map((l) => l.label);
    if (moved.length) notes.push({ target: t.key, kept: on[0].label, moved });
  }
  for (const l of g.labels) if (!map[l.key] && !l.only) map[l.key] = "site";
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
    const options = g.labels.filter((l) => !l.only || l.only === t.key).sort((a, b) => Number(sug(b)) - Number(sug(a)) || (sug(a) && sug(b) ? Number(isSure(b)) - Number(isSure(a)) || (b.suggestion?.evidence?.score ?? 0) - (a.suggestion?.evidence?.score ?? 0) : 0) || byCount(a, b))
      .map((l) => { const u = targetOf(g, map[l.key]); return { key: l.key, label: l.label, count: l.count, ...(u && u.key !== t.key ? { used: u.label } : {}) }; });
    if (label) return { i, target: t, status: colFed(t) ? "auto" : "ready", label, options };
    // «Κανένα» κρύβει τις προτάσεις του αρχείου· μια ΝΕΑ πρόταση AI περνά από πάνω (δεν σβήνει το «Κανένα»)· πεδίο από στήλη: μόνο επιλογές
    const proposal = colFed(t) ? undefined : g.labels.filter((l) => sug(l) && !targetOf(g, map[l.key]) && (!dismissed.has(t.key) || l.suggestion?.how === "ai")).sort((a, b) => Number(isSure(b)) - Number(isSure(a)) || (b.suggestion?.evidence?.score ?? 0) - (a.suggestion?.evidence?.score ?? 0) || byCount(a, b))[0];
    if (proposal) return { i, target: t, status: "look", proposal, options };
    return { i, target: t, status: t.auto ? "auto" : "empty", options };
  });
  return rows.sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.i - b.i).map(({ i: _, ...r }) => r);
}

/**
 * Μετρητές με ΙΔΙΟ εύρος παντού (επισκόπηση και κεφαλίδα ομάδας): τα χαρακτηριστικά της λίστας και, από τα πεδία του είδους, όσα
 * γεμίζει στήλη («αυτόματα») ή έχουν ετικέτα / πρόταση — τα κενά πεδία δεν μετρούν. `ready` = από το αρχείο.
 */
export const groupCounts = (all: TargetRow[], rows = counted(all)) => ({
  ready: rows.filter((r) => r.status === "ready" && !r.source).length,
  icecat: rows.filter((r) => r.status === "ready" && r.source === "icecat").length, eprel: rows.filter((r) => r.status === "ready" && r.source === "eprel").length,
  look: rows.filter((r) => r.status === "look").length, auto: rows.filter((r) => r.status === "auto").length, empty: rows.filter((r) => r.status === "empty").length,
});
/** Οι γραμμές που μετρούν: χαρακτηριστικά + πεδία από στήλη + πεδία με ετικέτα ή πρόταση (ό,τι φαίνεται με «Δέξου» μετρά και στην κεφαλίδα). */
export const counted = (rows: TargetRow[]) => rows.filter((r) => r.target.kind !== "field" || colFed(r.target) || r.status !== "empty");

/** Ό,τι βρήκε η αναζήτηση για ΜΙΑ ομάδα: οι ετικέτες του Icecat (με πρόταση, όπως του κελιού) και η κλάση του EPREL. */
export interface GroupSources { icecat?: { labels: TVLabel[]; searched: number }; eprel?: { target: string; matched: number; searched: number; samples: string[] } }
/** Ρητές επιλογές του χρήστη για τις πηγές ανά στόχο: labelKey του Icecat (δεκτή πρόταση) | "none" («Κανένα»: καμία πηγή). */
export type SourcePicks = Record<string, string>;

/** Η ετικέτα του Icecat για έναν στόχο: η δεκτή, αλλιώς βέβαιη πριν από πρόταση, μετά τεκμήριο και πλήθος. */
function icecatFor(labels: TVLabel[], target: string, picks: SourcePicks): TVLabel | undefined {
  const picked = labels.find((l) => l.key === picks[target]);
  if (picked) return picked;
  return labels.filter((l) => l.suggestion?.key === target && picks[target] !== "none")
    .sort((a, b) => Number(isSure(b)) - Number(isSure(a)) || (b.suggestion?.evidence?.score ?? 0) - (a.suggestion?.evidence?.score ?? 0) || byCount(a, b))[0];
}

/**
 * Icecat / EPREL στις γραμμές: ΜΟΝΟ όπου το αρχείο αφήνει κενό (το αρχείο κερδίζει πάντα — τότε μόνο σημείωση `alsoIcecat`). EPREL
 * (κλάση) πριν από το Icecat. Βέβαιη ετικέτα Icecat ή δεκτή = «έτοιμο από Icecat»· πρόταση = «θέλει ματιά» (ποτέ χωρίς «Δέξου»).
 */
export function withSources(rows: TargetRow[], src: GroupSources, picks: SourcePicks): TargetRow[] {
  if (!src.icecat && !src.eprel) return rows;
  const labels = src.icecat?.labels ?? [];
  const out = rows.map((r): TargetRow => {
    const t = r.target.key;
    // «Κανένα»: καμία πηγή — η ετικέτα του Icecat μένει μόνο ως επιλογή, για να ξαναγυρίσει με ρητή επιλογή
    if (picks[t] === "none") { const off = r.status === "empty" ? labels.filter((l) => l.suggestion?.key === t).sort(byCount)[0] : undefined; return off ? { ...r, sourceLabel: off } : r; }
    const ice = icecatFor(labels, t, picks);
    // πεδίο από στήλη: το Icecat μόνο ως επιλογή· με ρητή επιλογή γεμίζει τα είδη χωρίς τιμή στη στήλη
    if (colFed(r.target)) return !ice ? r : picks[t] === ice.key ? { ...r, alsoIcecat: ice.count, alsoIcecatKey: ice.key } : { ...r, sourceLabel: ice };
    if (r.status === "ready") return ice && (isSure(ice) || picks[t] === ice.key) ? { ...r, alsoIcecat: ice.count, alsoIcecatKey: ice.key } : r;
    if (r.status !== "empty") return r;
    if (src.eprel && src.eprel.target === t && src.eprel.matched > 0) return { ...r, status: "ready", source: "eprel", sourceCount: src.eprel.matched, sourceOf: src.eprel.searched, sourceSamples: src.eprel.samples };
    if (!ice) return r;
    return { ...r, status: isSure(ice) || picks[t] === ice.key ? "ready" : "look", source: "icecat", sourceLabel: ice, sourceCount: ice.count, sourceOf: src.icecat!.searched };
  });
  return out.map((r, i) => ({ r, i })).sort((a, b) => ORDER[a.r.status] - ORDER[b.r.status] || a.i - b.i).map((x) => x.r);
}

/**
 * Για την εγγραφή (`icecatMap` της ομάδας), από τις γραμμές της οθόνης (`withSources`): ετικέτα του Icecat → στόχος ΜΟΝΟ όπου η
 * γραμμή είναι «έτοιμο από Icecat» με αυτή την ετικέτα, ή «από το αρχείο» με βέβαιη/δεκτή του Icecat (`alsoIcecatKey`: μόνο στα είδη
 * χωρίς τιμή αρχείου)· κάθε άλλη που βρέθηκε → "ignore" (πρόταση χωρίς «Δέξου», «Κανένα», στόχος του EPREL). Ετικέτες που δεν βρέθηκαν στο δείγμα κρίνονται στην εγγραφή μόνο με όνομα.
 */
export function icecatMapOf(labels: TVLabel[], rows: TargetRow[]): GroupMap {
  const out: GroupMap = Object.fromEntries(labels.map((l) => [l.key, "ignore"]));
  for (const r of rows) {
    if (r.status === "ready" && r.source === "icecat" && r.sourceLabel) out[r.sourceLabel.key] = r.target.key;
    // το αρχείο μετρά ανά είδος (mergeSources)· το Icecat γεμίζει μόνο τα είδη όπου το αρχείο δεν έχει τιμή
    else if ((r.status === "ready" || r.status === "auto") && !r.source && r.alsoIcecatKey) out[r.alsoIcecatKey] = r.target.key;
  }
  return out;
}
