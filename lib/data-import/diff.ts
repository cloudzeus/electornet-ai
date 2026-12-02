/**
 * Γραμμές προεπισκόπησης «πριν → μετά» — κοινές για κάθε μηχανή εισαγωγής και κάθε project. Τα ονόματα συστημάτων
 * («Πού γράφεται»), πηγών και ομάδων είναι δεδομένα (ετικέτες) που δίνει ο προσαρμογέας του project, όχι τύποι.
 */
export interface FieldDiff {
  field: string; label: string; before: string; after: string;
  /** ετικέτες «Πού γράφεται», π.χ. ["ERP", "κατάστημα"] */
  targets: string[];
  /** blank: ήταν κενό· changed: είχε άλλη τιμή· new: νέα εγγραφή */
  reason: "blank" | "changed" | "new";
  /** από πού ήρθε η τιμή, π.χ. «αρχείο», «μνήμη» */
  source?: string; note?: string;
}
export interface DiffGroup {
  key: string; title: string; hint?: string;
  /** fill: γράφεται· skip: δεν γράφεται· pending: αναμένει (π.χ. κλειστός διακόπτης)· info: μόνο ενημέρωση */
  state?: "fill" | "skip" | "pending" | "info";
  stateNote?: string; diffs: FieldDiff[];
}
export interface CategoryCandidate { id: string; label: string; /** είδη τεκμηρίων, π.χ. «μνήμη», «χαρακτηριστικά» */ evidence: string[] }
export type RowStatus = "create" | "fill" | "update" | "unchanged" | "problem";
export interface PreviewRow {
  key: string; rowNo: number; title: string; subtitle?: string; status: RowStatus;
  /** σύνδεσμος στην εγγραφή που βρέθηκε */
  ref?: { label: string; href?: string };
  matchedBy?: string;
  /** `pending`: αβέβαιη πρόταση που ΔΕΝ εφαρμόζεται χωρίς ρητή επιλογή· `candidates`: υποψήφιες με τα τεκμήριά τους, καλύτερη πρώτη */
  category?: { label: string; source?: string; pending?: boolean; candidates?: CategoryCandidate[] };
  /** κάτι που αξίζει να ξεχωρίσει σε γραμμή συμπλήρωσης/ενημέρωσης */
  highlight?: string;
  groups: DiffGroup[]; notes: string[]; warnings: string[]; errors: string[];
}

export function summarize(rows: PreviewRow[]): Record<RowStatus, number> & { highlighted: number } {
  const out = { create: 0, fill: 0, update: 0, unchanged: 0, problem: 0, highlighted: 0 };
  for (const r of rows) {
    out[r.status]++;
    if (r.highlight && (r.status === "fill" || r.status === "update")) out.highlighted++;
  }
  return out;
}

/** Η γραμμή που είδε ο χρήστης: κατάσταση + εγγραφή που βρέθηκε. Ο server ξαναϋπολογίζει και συγκρίνει πριν γράψει. */
export const seenSig = (r: Pick<PreviewRow, "status" | "ref">): string => `${r.status}|${r.ref?.label ?? ""}`;
export const SEEN_CHANGED = "Άλλαξε από την προεπισκόπηση — ξαναδές την προεπισκόπηση";
/** Εκτέλεση χωρίς `seen` από HTTP/server action (παλιά σελίδα ή απευθείας κλήση): άρνηση. */
export const SEEN_REQUIRED = "Ξαναφόρτωσε τη σελίδα και ξαναδές την προεπισκόπηση";
/** `seen` απών = ο καλών δεν φρουρεί (εσωτερική κλήση)· παρών = άρνηση σε κάθε γραμμή που διαφέρει ή δεν την είδε. */
export function seenChanged(seen: Record<string, string> | undefined, key: string, fresh: Pick<PreviewRow, "status" | "ref">): boolean {
  return !!seen && seen[key] !== seenSig(fresh);
}

/** Το `seen` από το δίκτυο (JSON ή αντικείμενο): μόνο τιμές-κείμενα, έως 20.000 γραμμές. Άκυρο → undefined. */
export function parseSeen(raw: unknown): Record<string, string> | undefined {
  let v = raw;
  if (typeof v === "string") { try { v = JSON.parse(v); } catch { return undefined; } }
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  return Object.fromEntries(Object.entries(v).slice(0, 20_000).filter(([, x]) => typeof x === "string" && x.length <= 300)) as Record<string, string>;
}

/** Αποτέλεσμα εκτέλεσης γραμμής. `stale`: αρνήθηκε γιατί άλλαξε από την προεπισκόπηση — θέλει νέα προεπισκόπηση, όχι επανάληψη. */
export interface RunOutcome { ok: boolean; stale?: boolean; message?: string }
/** «Ξανατρέξε τις αποτυχημένες»: μόνο όσες απέτυχαν, χωρίς όσες άλλαξαν από την προεπισκόπηση. */
export const retryKeys = (results: Record<string, RunOutcome>): string[] => Object.entries(results).filter(([, r]) => !r.ok && !r.stale).map(([k]) => k);
