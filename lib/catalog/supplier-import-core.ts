import { barcodeKey, normEan } from "@/lib/data-import";
import type { FoundItem } from "@/lib/catalog/import-hub/resolve-core";

/** Καθαρή λογική του upsert στο template: ένα είδος που υπάρχει ήδη δεν είναι ποτέ σφάλμα (εκτός από διπλή γραμμή στο ίδιο αρχείο). */
export type RowKind = "existing" | "new"; // από το SheetMeta.kind
/** `changed`: γράφονται οι αλλαγές· `blanks`: μόνο ό,τι είναι κενό ή 0 στο SoftOne */
export type WritePolicy = "changed" | "blanks";
export interface RowDecision { action: "create" | "update" | "fill" | "error"; mtrl?: number; policy: WritePolicy; entersEshop: boolean; note?: string; error?: string }

/** `sheet` μόνο όταν το αρχείο έχει πολλά φύλλα (ο αριθμός γραμμής δεν αρκεί) */
export type DupRef = { rowNo: number; sheet?: string };
/** `createOnly`: έγκριση νέου είδους — ό,τι υπάρχει ήδη δεν συμπληρώνεται, είναι σφάλμα· `brandS1Id`: κατασκευαστής της μάρκας του αρχείου */
export interface ClassifyOpts { createOnly?: boolean; brandS1Id?: number | null }

export function classifyRow(kind: RowKind, _mtrlCell: string | undefined, match: FoundItem | null, dupOf: DupRef | number | null, o: ClassifyOpts = {}): RowDecision {
  const entersEshop = match != null && match.source !== "inactive" && !match.onWeb;
  if (dupOf != null) {
    const d = typeof dupOf === "number" ? { rowNo: dupOf } : dupOf;
    return { action: "error", policy: "changed", entersEshop, error: `Το ίδιο είδος υπάρχει και στη γραμμή ${d.rowNo}${d.sheet ? ` του φύλλου «${d.sheet}»` : ""}` };
  }
  if (match && kind === "new") {
    if (o.createOnly) return { action: "error", policy: "changed", entersEshop, error: `Υπάρχει ήδη στο SoftOne (MTRL ${match.mtrl})` };
    const m = match.manufacturerS1Id;
    if (m != null && o.brandS1Id != null && m !== o.brandS1Id) return { action: "error", policy: "changed", entersEshop, error: `Το είδος στο SoftOne (MTRL ${match.mtrl}) είναι άλλης μάρκας (κατασκευαστής ${m}) — έλεγξε κωδικό/EAN` };
  }
  if (!match) {
    return kind === "existing"
      ? { action: "error", policy: "changed", entersEshop, error: "Δεν βρέθηκε στο SoftOne ούτε με κωδικό/EAN" }
      : { action: "create", policy: "changed", entersEshop };
  }
  // Ανενεργό = ίδιος κανόνας με το ενεργό· απλώς μένει ανενεργό και δεν μπαίνει στο eshop
  const note = match.source === "inactive" ? `Ανενεργό στο SoftOne (MTRL ${match.mtrl}) — συμπληρώνεται αλλά μένει ανενεργό· ενεργοποίησέ το για να φανεί στο eshop` : undefined;
  return kind === "existing"
    ? { action: "update", mtrl: match.mtrl, policy: "changed", entersEshop, note }
    : { action: "fill", mtrl: match.mtrl, policy: "blanks", entersEshop, note: note ?? `Υπάρχει ήδη στο SoftOne (MTRL ${match.mtrl}): συμπληρώνονται μόνο τα κενά` };
}

/**
 * Για κάθε γραμμή, ο αριθμός της πρώτης προγενέστερης γραμμής που δείχνει στο ίδιο είδος: ίδιο MTRL όταν βρέθηκε είδος,
 * αλλιώς ίδιος κωδικός ή ίδιο EAN (νέα είδη που δεν υπάρχουν ακόμη). Γραμμή με πρόβλημα αντιστοίχισης δεν συμμετέχει.
 */
export function dupOfRows(rows: { rowNo: number; sheet?: string; mtrl: number | null; code?: string; barcode?: string; skip?: boolean }[]): (DupRef | null)[] {
  const seen = new Map<string, DupRef>();
  return rows.map((r) => {
    if (r.skip) return null;
    const code = r.code?.trim().toLowerCase();
    const ean = barcodeKey(r.barcode);
    const keys = r.mtrl != null ? [`m${r.mtrl}`] : [code && `c${code}`, ean && `e${ean}`].filter((k): k is string => !!k);
    const prev = keys.map((k) => seen.get(k)).find((n) => n != null);
    for (const k of keys) if (!seen.has(k)) seen.set(k, { rowNo: r.rowNo, sheet: r.sheet });
    return prev ?? null;
  });
}

/** Το κελί EAN είναι σε επιστημονική μορφή που το Excel έκοψε (δεν βγαίνει έγκυρο EAN) — μήνυμα προς τον χρήστη, αλλιώς null. */
export function lostEanWarning(cell: string | undefined): string | null {
  const s = (cell ?? "").trim();
  return /^\d+(?:[.,]\d+)?[eE][+-]?\d+$/.test(s) && normEan(s) == null ? "Το EAN χάλασε από το Excel (επιστημονική μορφή): άλλαξε τη στήλη σε Κείμενο" : null;
}

/** Τα πεδία της γραμμής χωρίς το barcode όταν αυτό χάλασε από το Excel — ούτε κλειδί αντιστοίχισης ούτε τιμή προς εγγραφή. */
export function withoutLostEan<T extends { barcode?: string }>(fields: T): T {
  if (!lostEanWarning(fields.barcode)) return fields;
  const { barcode: _b, ...rest } = fields;
  return rest as T;
}

/**
 * Ασφαλής επανάληψη δημιουργίας: αν το είδος βρεθεί ήδη (π.χ. φτιάχτηκε σε προηγούμενη προσπάθεια που έληξε) δεν ξαναδημιουργείται,
 * συμπληρώνεται το ίδιο MTRL. Η `source` δεν παίζει ρόλο: οποιοδήποτε είδος με τον ίδιο κωδικό/EAN είναι το ίδιο είδος.
 */
export function retryDecision(found: FoundItem | null): "create" | { fill: number } {
  return found ? { fill: found.mtrl } : "create";
}

/** Timeout/abort του fetch (AbortSignal.timeout → TimeoutError, «The operation was aborted due to timeout»). */
export function isTimeoutError(e: unknown): boolean {
  const x = e as { name?: string; message?: string } | null;
  return x?.name === "AbortError" || x?.name === "TimeoutError" || /aborted|timeout/i.test(x?.message ?? "");
}

/** Μετά από timeout του `setData ITEM`: βρέθηκε το είδος (ανάγνωση με selector, βλέπει και ανενεργά) → δημιουργήθηκε· αλλιώς όχι. */
export function afterTimeout(found: { MTRL: string }[]): { ok: true; mtrl: number } | { ok: false } {
  const mtrl = Number(found[0]?.MTRL);
  return found.length === 1 && Number.isInteger(mtrl) && mtrl > 0 ? { ok: true, mtrl } : { ok: false };
}
