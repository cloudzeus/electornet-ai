/**
 * «Διαστάσεις και βάρος που λείπουν» — η καθαρή λογική (χωρίς βάση και δίκτυο): η κατάσταση μιας πρότασης και ποια πεδία
 * του είδους γράφονται στο SoftOne. Κανόνες εγγραφής ίδιοι με το `dim-fill-core`: μόνο κενά πεδία, οι τρεις διαστάσεις
 * μόνο ΜΑΖΙ και μόνο όταν και οι τρεις είναι κενές — χωριστά για τα CCC και για τα τυπικά (Διάσταση 1-3).
 */
import type { ContentProposal } from "./dims-from-content-core";

export interface RowProposal {
  id: string;
  /** τι λείπει τώρα (ζωντανά, μετά την αναζήτηση) */
  missDims: boolean;
  missWeight: boolean;
  dims: { w: number; h: number; d: number; label: string; raw: string; agree: number } | null;
  weight: { kg: number; label: string; raw: string; agree: number } | null;
  /** ready: βρέθηκε ό,τι λείπει και τίποτα δεν θέλει έλεγχο · review: βρέθηκε κάτι αλλά θέλει μάτι · none: τίποτα */
  status: "ready" | "review" | "none";
  notes: string[];
}

export function toRowProposal(id: string, miss: { dims: boolean; weight: boolean }, p: ContentProposal): RowProposal {
  const d = miss.dims ? p.dims.find((x) => x.sourceId === p.bestDims) ?? null : null;
  const k = miss.weight ? p.weights.find((x) => x.sourceId === p.bestWeight) ?? null : null;
  const notes: string[] = [];
  // «εκτός τυπικών ορίων για τον τύπο» δεν κρατά την πρόταση πίσω (απόφαση 17/11/2026: διαστάσεις συσκευασίας είναι δεκτές,
  // για την αποστολή αυτές μετράνε)· οι υπόλοιποι έλεγχοι (όρια, αναλογίες, απίθανο βάρος) μένουν
  const warn = (p.warning ?? "").split(" · ").filter((x) => x && !x.startsWith("εκτός τυπικών ορίων για")).join(" · ");
  if (warn && (d || k)) notes.push(warn);
  const axDiffer = d && p.axes ? [p.axes.w, p.axes.h, p.axes.d].flatMap((a) => a.differ) : [];
  if (axDiffer.length) notes.push(`άλλη πηγή δίνει άλλες διαστάσεις (${axDiffer[0].label})`);
  const kgDiffer = k ? p.weightAgree?.differ ?? [] : [];
  if (kgDiffer.length) notes.push(`άλλη πηγή δίνει άλλο βάρος (${kgDiffer[0].label}: ${kgDiffer[0].value.toLocaleString("el-GR")} κιλά)`);
  if (miss.dims && !d && k) notes.push("δεν βρέθηκαν διαστάσεις");
  if (miss.weight && !k && d) notes.push("δεν βρέθηκε βάρος");
  const found = !!d || !!k;
  return {
    id, missDims: miss.dims, missWeight: miss.weight,
    dims: d ? { w: d.w, h: d.h, d: d.d, label: d.label, raw: d.raw, agree: p.axes ? Math.min(p.axes.w.agree, p.axes.h.agree, p.axes.d.agree) : 1 } : null,
    weight: k ? { kg: k.kg, label: k.label, raw: k.raw, agree: p.weightAgree?.agree ?? 1 } : null,
    status: !found ? "none" : notes.length ? "review" : "ready",
    notes,
  };
}

export type S1DimField = "weightKg" | "lengthCm" | "widthCm" | "heightCm" | "mass" | "dim1" | "dim2" | "dim3";
export const S1_DIM_FIELDS: S1DimField[] = ["weightKg", "lengthCm", "widthCm", "heightCm", "mass", "dim1", "dim2", "dim3"];
const blank = (v: unknown) => !(Number(String(v ?? "").replace(",", ".")) > 0);

/** Οι αλλαγές για το `writeItem`, από τις ζωντανές τιμές του SoftOne: Π×Υ×Β → Πλάτος/Ύψος/Μήκος (CCC) και Διάσταση 2/3/1. */
export function s1Changes(live: Record<S1DimField, unknown>, pick: { dims?: { w: number; h: number; d: number } | null; kg?: number | null }) {
  const out: Partial<Record<S1DimField, { from: number | null; to: number }>> = {};
  const set = (k: S1DimField, to: number) => { out[k] = { from: Number(String(live[k] ?? "").replace(",", ".")) || null, to }; };
  if (pick.dims) {
    const { w, h, d } = pick.dims;
    if (blank(live.lengthCm) && blank(live.widthCm) && blank(live.heightCm)) { set("lengthCm", d); set("widthCm", w); set("heightCm", h); }
    if (blank(live.dim1) && blank(live.dim2) && blank(live.dim3)) { set("dim1", d); set("dim2", w); set("dim3", h); }
  }
  if (pick.kg != null) { if (blank(live.weightKg)) set("weightKg", pick.kg); if (blank(live.mass)) set("mass", pick.kg); }
  return out;
}

/**
 * Συγχρονισμός και προς τις δύο κατευθύνσεις για ένα είδος: τα CCC και τα τυπικά πεδία του SoftOne συμπληρώνουν το ένα το
 * άλλο, και ό,τι λείπει και από τα δύο έρχεται από το eshop (`resolveDims` = η τιμή που ισχύει, με αυτή τη σειρά). Πάντα μόνο σε κενά πεδία· όπου έχουν και τα δύο τιμή (ακόμη
 * και διαφορετική, π.χ. καθαρό / μικτό βάρος) δεν αλλάζει τίποτα.
 */
export function resolveDims(live: Record<S1DimField, unknown>, eshop: { dims?: { w: number; h: number; d: number } | null; kg?: number | null }) {
  const v = (k: S1DimField) => { const n = Number(String(live[k] ?? "").replace(",", ".")); return n > 0 ? n : null; };
  const triple = (d: number | null, w: number | null, h: number | null) => (d && w && h ? { d, w, h } : null);
  return { dims: triple(v("lengthCm"), v("widthCm"), v("heightCm")) ?? triple(v("dim1"), v("dim2"), v("dim3")) ?? eshop.dims ?? null, kg: v("weightKg") ?? v("mass") ?? eshop.kg ?? null };
}
export const s1SyncChanges = (live: Record<S1DimField, unknown>, eshop: Parameters<typeof resolveDims>[1]) => s1Changes(live, resolveDims(live, eshop));

type Ccc = Partial<Record<"weightKg" | "lengthCm" | "widthCm" | "heightCm", unknown>>;
/**
 * Εισαγωγή Excel: τα τυπικά πεδία (Μάζα, Διάσταση 1-3) ακολουθούν τα CCC που γράφει η εισαγωγή — μόνο όπου είναι κενά ή ίσα με
 * την ΠΑΛΙΑ τιμή CCC (δηλαδή σε συγχρονισμό)· άλλη τιμή (π.χ. μικτό βάρος) μένει. Οι τρεις διαστάσεις μόνο μαζί και μόνο πλήρεις.
 * Νέο είδος: `live` και `before` κενά.
 */
export function stdFollowCcc(live: Partial<Record<"mass" | "dim1" | "dim2" | "dim3", unknown>>, before: Ccc, after: Ccc) {
  const n = (v: unknown) => { const x = Number(String(v ?? "").replace(",", ".")); return x > 0 ? Math.round(x * 1000) / 1000 : null; };
  const out: Partial<Record<"mass" | "dim1" | "dim2" | "dim3", { from: number | null; to: number }>> = {};
  const kg = n(after.weightKg) ?? n(before.weightKg);
  if (kg != null && kg !== n(before.weightKg) && (n(live.mass) == null || n(live.mass) === n(before.weightKg)) && n(live.mass) !== kg) out.mass = { from: n(live.mass), to: kg };
  const was = [n(before.lengthCm), n(before.widthCm), n(before.heightCm)];
  const now = [n(after.lengthCm) ?? was[0], n(after.widthCm) ?? was[1], n(after.heightCm) ?? was[2]];
  const std = [n(live.dim1), n(live.dim2), n(live.dim3)];
  const same = (a: (number | null)[], b: (number | null)[]) => a.every((x, i) => x === b[i]);
  if (now.every((x) => x != null) && !same(now, was) && (std.every((x) => x == null) || same(std, was)) && !same(std, now))
    (["dim1", "dim2", "dim3"] as const).forEach((k, i) => { out[k] = { from: std[i], to: now[i]! }; });
  return out;
}
