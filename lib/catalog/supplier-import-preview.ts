import type { DiffGroup, FieldDiff, PreviewRow, RowStatus, Source } from "@/lib/data-import";
import type { Change, PlanRow } from "@/lib/catalog/supplier-import";
import { WEB_FLAG_OFF } from "@/lib/softone/web-price-core";

/**
 * Euronics → γενικές γραμμές «πριν → μετά» (`lib/data-import/diff`). Καθαρό (χωρίς βάση/SoftOne): το καλούν οι μηχανές
 * εισαγωγής (template εδώ, ξένο Excel στο foreign-import/plan-core) και δοκιμάζεται χωρίς βάση. Οι ετικέτες των πεδίων
 * του είδους έρχονται από τον καλούντα (`fieldLabels`)· ό,τι άλλο δεν αναγνωρίζεται είναι χαρακτηριστικό της ομάδας.
 */
export const PRICE_LABEL = "Τιμή web";
export const FLAG_LABEL = "Εξαίρεση Web";
export const PHOTO_LABEL = "Φωτογραφίες (Icecat)";
export const TABLE_LABEL = "Πίνακας χαρακτηριστικών eshop";
export const NEW_HIDDEN_NOTE = "Νέο είδος: μπαίνει με «Εξαίρεση Web» (κρυφό στο eshop) μέχρι να το εμφανίσεις.";
/** Ίδιο, με κλειστή εγγραφή «Εξαίρεσης Web»: το νέο είδος μένει ανενεργό στο SoftOne. */
export const NEW_INACTIVE_NOTE = "Νέο είδος: δημιουργείται ανενεργό στο SoftOne μέχρι να το ελέγξεις και να το ενεργοποιήσεις.";
export const newItemNote = (flagOn: boolean) => (flagOn ? NEW_HIDDEN_NOTE : NEW_INACTIVE_NOTE);
export const ENTERS_ESHOP = "Θα μπει στο eshop";
export const SOFTONE = "SoftOne", ESHOP = "eshop";

const GROUPS = { fields: "Πεδία eshop", webPrice: "Τιμή web", specTable: "Χαρακτηριστικά", webFlag: "Εξαίρεση Web", photos: "Φωτογραφίες", eshop: "Μόνο στο eshop" } as const;
export type GroupKey = keyof typeof GROUPS;
const SOURCE: Record<Source, string> = { file: "αρχείο", icecat: "Icecat", eprel: "EPREL" };
export const MATCHED = { mtrl: "MTRL", code: "κωδικό", ean: "EAN", factory: "κωδικό κατασκευαστή" } as const;
const REPLACE = " (αντικατάσταση)";

/** «Πού γράφεται» ανά ομάδα: χωρίς SoftOne τα πεδία/χαρακτηριστικά γράφονται μόνο στο κατάστημα. */
export const targetsOf = (toSoftone: boolean): Record<GroupKey, string[]> => {
  const both = toSoftone ? [SOFTONE, ESHOP] : [ESHOP];
  return { fields: both, specTable: both, webPrice: [SOFTONE], webFlag: [SOFTONE], photos: [ESHOP], eshop: [ESHOP] };
};

/** Ομάδες με σταθερή σειρά· εμφανίζονται μόνο όσες απέκτησαν αλλαγή ή κατάσταση. */
export function previewGroups() {
  const m = new Map<GroupKey, DiffGroup>();
  const get = (k: GroupKey) => { let g = m.get(k); if (!g) m.set(k, (g = { key: k, title: GROUPS[k], diffs: [] })); return g; };
  const list = () => (Object.keys(GROUPS) as GroupKey[]).flatMap((k) => (m.has(k) ? [m.get(k)!] : []));
  return { get, list };
}

export const diffOf = (c: { label: string; from: string; to: string; source?: Source }, targets: string[], isNew: boolean): FieldDiff => {
  const replaced = c.label.endsWith(REPLACE), label = replaced ? c.label.slice(0, -REPLACE.length) : c.label;
  const before = c.from === "—" ? "" : c.from;
  return { field: label, label, before, after: c.to === "—" ? "" : c.to, targets, reason: isNew ? "new" : before ? "changed" : "blank", ...(c.source ? { source: SOURCE[c.source] } : {}), ...(replaced ? { note: "αντικατάσταση" } : {}) };
};

/** Οι αλλαγές της μηχανής (επίπεδη λίστα με ετικέτες) → στις ομάδες τους. */
export function addChanges(g: ReturnType<typeof previewGroups>, changes: Change[], fieldLabels: Set<string>, targets: Record<GroupKey, string[]>, isNew: boolean) {
  for (const c of changes) {
    const d = diffOf(c, [], isNew);
    const k: GroupKey = d.label === PRICE_LABEL ? "webPrice" : d.label === FLAG_LABEL ? "webFlag" : d.label === PHOTO_LABEL ? "eshop" : fieldLabels.has(d.label) ? "fields" : "specTable";
    g.get(k).diffs.push({ ...d, targets: targets[k] });
  }
}

export const STATUS: Record<PlanRow["action"], RowStatus> = { create: "create", update: "update", fill: "fill", unchanged: "unchanged", error: "problem" };

/** Μία γραμμή του template (`planImport`) → γραμμή προεπισκόπησης. `flagOn`: διακόπτης εγγραφής «Εξαίρεσης Web» (κλειστός = σε αναμονή). */
export function planRowPreview(r: PlanRow, fieldLabels: Set<string>, toSoftone: boolean, flagOn = true): PreviewRow {
  const isNew = r.action === "create", status = STATUS[r.action], g = previewGroups();
  addChanges(g, r.changes, fieldLabels, targetsOf(toSoftone), isNew);
  for (const t of r.eshopFill ?? []) { const x = g.get(t.level); x.state = t.pending ? "pending" : "fill"; if (t.note) x.stateNote = t.note; }
  if (!flagOn) { const x = g.list().find((y) => y.key === "webFlag"); if (x) { x.state = "pending"; x.stateNote = WEB_FLAG_OFF; } }
  return {
    key: r.key, rowNo: r.rowNo, title: r.title, ...(r.code ? { subtitle: `Κωδικός ${r.code}` } : {}), status,
    ...(r.mtrl != null ? { ref: { label: `MTRL ${r.mtrl}`, ...(r.productId ? { href: `/admin/catalog/${r.productId}` } : {}) } } : {}),
    ...(r.matchedBy ? { matchedBy: MATCHED[r.matchedBy] } : {}),
    ...(r.group ? { category: { label: r.group, source: "φύλλο του αρχείου" } } : {}),
    ...(r.entersEshop && (status === "fill" || status === "update") ? { highlight: ENTERS_ESHOP } : {}),
    groups: g.list(), notes: [...(r.notes ?? []), ...(isNew ? [newItemNote(flagOn)] : [])], warnings: r.warnings, errors: r.errors,
  };
}
