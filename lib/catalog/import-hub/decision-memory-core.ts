/**
 * Μνήμη αποφάσεων (RAG) του οδηγού εισαγωγής: κάθε ρητή απόφαση ανά διαδρομή του προμηθευτή (κατηγορία, εξαίρεση,
 * «χωρίς κατηγορία») γράφεται στο VectorDoc (kind "import-decision") με embedding από τη διαδρομή + παραδείγματα ονομάτων.
 * Σε νέο αρχείο, από ΟΠΟΙΟΝΔΗΠΟΤΕ προμηθευτή, η πιο κοντινή απόφαση φαίνεται ως πρόταση με τεκμήριο — ποτέ δεν εφαρμόζεται
 * μόνη της. Η ίδια ακριβώς διαδρομή έρχεται ήδη από τη μνήμη κατηγοριών (CategoryAlias)· εδώ είναι για τις «παρόμοιες».
 * Καθαρές συναρτήσεις — χωρίς βάση, για tests.
 */
export const DECISION_KIND = "import-decision";
/**
 * Ομοιότητα συνημιτόνου (text-embedding-3-small) από την οποία μια απόφαση θεωρείται «παρόμοια». Μετρημένο 4/12/2026:
 * ίδια έννοια σε άλλη γλώσσα/διατύπωση («Θήκες για Smartphone» ↔ «Cases for Smartphones») 0,70–0,72· κοντινή αλλά άλλη
 * («Προστασία Οθόνης») 0,61· «Θήκες Tablet» 0,47· «Φορτιστές» 0,39· άσχετη 0,23.
 */
export const DECISION_MIN_SCORE = 0.66;

export type DecisionKind = "category" | "exclude" | "none";
export type Decision = { path: string; names: string[]; decision: DecisionKind; categoryId?: string | null };
export type DecisionMeta = { decision: DecisionKind; categoryId: string | null; label: string | null; path: string; file: string | null; at: string };
/** Η πρόταση που φτάνει στην κάρτα της διαδρομής. */
export type DecisionHint = DecisionMeta & { score: number; /** πόσες ακόμη παρόμοιες συμφωνούν */ more: number };

/** Το κείμενο που γίνεται embedding — ίδιο στην εγγραφή και στην αναζήτηση. */
export const decisionText = (path: string, names: string[]) => [path.trim(), ...names.map((n) => n.trim()).filter(Boolean).slice(0, 3)].join(" · ").slice(0, 600);

/** Έλεγχος εισόδου από τον browser: έως 500 αποφάσεις, κείμενα με όριο, γνωστά είδη απόφασης. */
export function parseDecisions(raw: unknown): Decision[] {
  if (!Array.isArray(raw)) return [];
  const out: Decision[] = [];
  for (const x of raw.slice(0, 500)) {
    if (!x || typeof x !== "object") continue;
    const d = x as Record<string, unknown>;
    const path = typeof d.path === "string" ? d.path.trim().slice(0, 500) : "";
    const decision = d.decision === "category" || d.decision === "exclude" || d.decision === "none" ? d.decision : null;
    const categoryId = typeof d.categoryId === "string" && d.categoryId.length < 64 ? d.categoryId : null;
    if (!path || !decision || (decision === "category" && !categoryId)) continue;
    const names = Array.isArray(d.names) ? d.names.filter((n): n is string => typeof n === "string").slice(0, 3).map((n) => n.slice(0, 160)) : [];
    out.push({ path, names, decision, ...(decision === "category" ? { categoryId } : {}) });
  }
  return out;
}

type Hit = { refId: string; score: number; meta: Record<string, unknown> | null };
/** Η καλύτερη απόφαση πάνω από το όριο (όχι η ίδια: `ownRef`), όσες περνούν το `ok`, και πόσες ακόμη συμφωνούν (`same`). */
function pickBest<M>(hits: Hit[], ownRef: string, min: number, ok: (m: M) => boolean, same: (a: M, b: M) => boolean): { meta: M; score: number; more: number } | null {
  const good = hits.filter((h) => h.refId !== ownRef && h.score >= min && h.meta && ok(h.meta as M)).sort((a, b) => b.score - a.score);
  if (!good[0]) return null;
  const m = good[0].meta as M;
  return { meta: m, score: Math.round(good[0].score * 100) / 100, more: good.slice(1).filter((h) => same(h.meta as M, m)).length };
}

/**
 * Από τα κοντινότερα αποτελέσματα μιας διαδρομής → μία πρόταση: η καλύτερη πάνω από το όριο, με πόσες ακόμη συμφωνούν
 * (ίδια απόφαση + ίδια κατηγορία). Η ίδια ακριβώς διαδρομή (ίδιο κλειδί) αγνοείται — αυτή την καλύπτει η κανονική μνήμη.
 */
export function pickHint(hits: Hit[], ownRef: string, min = DECISION_MIN_SCORE): DecisionHint | null {
  const b = pickBest<DecisionMeta>(hits, ownRef, min, (m) => typeof m.decision === "string", (x, m) => x.decision === m.decision && (x.categoryId ?? null) === (m.categoryId ?? null));
  if (!b) return null;
  const m = b.meta;
  return { decision: m.decision, categoryId: m.categoryId ?? null, label: m.label ?? null, path: String(m.path ?? ""), file: m.file ?? null, at: String(m.at ?? ""), score: b.score, more: b.more };
}

// ---------- ετικέτες κελιού χαρακτηριστικών ----------

/**
 * Ρητή απόφαση για ετικέτα του αρχείου (στόχος ή «Αγνόηση»), γραμμένη στο VectorDoc kind "import-label". Μετρημένο 4/12/2026:
 * ίδια ετικέτα σε άλλη γλώσσα με δείγματα («Χρώμα · Μαύρο» ↔ «Colour · Black») 0,67–0,77· άσχετες (Βάρος ↔ Ύψος, Χρώμα ↔ Υλικό) < 0,45.
 * Οι ΤΙΜΕΣ δεν μπαίνουν εδώ: «black ↔ white» 0,75 σχεδόν όσο «black ↔ μαύρο» 0,79 — η ομοιότητα δεν τις ξεχωρίζει.
 */
export const LABEL_KIND = "import-label";
export const LABEL_MIN_SCORE = 0.66;
/** `target`: κλειδί στόχου (όνομα χαρακτηριστικού ή «field:…») ή "ignore" */
export type LabelDecision = { label: string; samples: string[]; target: string; targetName: string; groupId: number; group: string };
export type LabelMeta = { label: string; target: string; targetName: string; groupId: number; group: string; file: string | null; at: string };
export type LabelHint = LabelMeta & { score: number; more: number };

export const labelText = (label: string, samples: string[]) => [label.trim(), ...samples.map((x) => x.trim()).filter(Boolean).slice(0, 3)].join(" · ").slice(0, 300);

export function parseLabelDecisions(raw: unknown): LabelDecision[] {
  if (!Array.isArray(raw)) return [];
  const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  return raw.slice(0, 1000).flatMap((x): LabelDecision[] => {
    if (!x || typeof x !== "object") return [];
    const d = x as Record<string, unknown>, groupId = Number(d.groupId);
    const label = str(d.label, 200), target = str(d.target, 200), targetName = str(d.targetName, 200);
    if (!label || !target || !targetName || !Number.isInteger(groupId)) return [];
    const samples = Array.isArray(d.samples) ? d.samples.filter((v): v is string => typeof v === "string").slice(0, 3).map((v) => v.slice(0, 120)) : [];
    return [{ label, samples, target, targetName, groupId, group: str(d.group, 200) }];
  });
}

/**
 * Για ετικέτα χωρίς πρόταση: η πιο κοντινή απόφαση ΜΟΝΟ αν ο στόχος της υπάρχει στην τωρινή ομάδα (`localKey` → κλειδί εδώ) ή είναι
 * «Αγνόηση». Η ίδια ετικέτα της ίδιας ομάδας (`ownRef`) αγνοείται — την καλύπτει η μνήμη ετικετών.
 */
export function pickLabelHint(hits: Hit[], ownRef: string, localKey: (m: LabelMeta) => string | null, min = LABEL_MIN_SCORE): (LabelHint & { key: string }) | null {
  const b = pickBest<LabelMeta>(hits, ownRef, min, (m) => typeof m.target === "string" && !!localKey(m), (x, m) => localKey(x) === localKey(m));
  return b ? { ...b.meta, score: b.score, more: b.more, key: localKey(b.meta)! } : null;
}
