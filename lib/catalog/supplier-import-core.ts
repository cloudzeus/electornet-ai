import { barcodeKey, normEan } from "@/lib/data-import";
import type { FoundItem } from "@/lib/catalog/import-hub/resolve-core";

/** Καθαρή λογική του upsert στο template: ένα είδος που υπάρχει ήδη δεν είναι ποτέ σφάλμα (εκτός από διπλή γραμμή στο ίδιο αρχείο). */
export type RowKind = "existing" | "new"; // από το SheetMeta.kind
/** `changed`: γράφονται οι αλλαγές· `blanks`: μόνο ό,τι είναι κενό ή 0 στο SoftOne */
export type WritePolicy = "changed" | "blanks";
export interface RowDecision { action: "create" | "update" | "fill" | "error"; mtrl?: number; policy: WritePolicy; entersEshop: boolean; note?: string; error?: string }

export function classifyRow(kind: RowKind, _mtrlCell: string | undefined, match: FoundItem | null, dupOf: number | null): RowDecision {
  const entersEshop = match != null && match.source !== "inactive" && !match.onWeb;
  if (dupOf != null) return { action: "error", policy: "changed", entersEshop, error: `Το ίδιο είδος υπάρχει και στη γραμμή ${dupOf}` };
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
export function dupOfRows(rows: { rowNo: number; mtrl: number | null; code?: string; barcode?: string; skip?: boolean }[]): (number | null)[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    if (r.skip) return null;
    const code = r.code?.trim().toLowerCase();
    const ean = barcodeKey(r.barcode);
    const keys = r.mtrl != null ? [`m${r.mtrl}`] : [code && `c${code}`, ean && `e${ean}`].filter((k): k is string => !!k);
    const prev = keys.map((k) => seen.get(k)).find((n) => n != null);
    for (const k of keys) if (!seen.has(k)) seen.set(k, r.rowNo);
    return prev ?? null;
  });
}

/** Το κελί EAN είναι σε επιστημονική μορφή που το Excel έκοψε (δεν βγαίνει έγκυρο EAN) — μήνυμα προς τον χρήστη, αλλιώς null. */
export function lostEanWarning(cell: string | undefined): string | null {
  const s = (cell ?? "").trim();
  return /^\d+(?:[.,]\d+)?[eE][+-]?\d+$/.test(s) && normEan(s) == null ? "Το EAN χάλασε από το Excel (επιστημονική μορφή): άλλαξε τη στήλη σε Κείμενο" : null;
}
