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
export type RowStatus = "create" | "fill" | "update" | "unchanged" | "problem";
export interface PreviewRow {
  key: string; rowNo: number; title: string; subtitle?: string; status: RowStatus;
  /** σύνδεσμος στην εγγραφή που βρέθηκε */
  ref?: { label: string; href?: string };
  matchedBy?: string; category?: { label: string; source?: string };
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
