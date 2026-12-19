import { detectHeaderRow } from "./values";

/** Αναγνώριση ανεβασμένου αρχείου: δικό μας template, λίστα μόνο με κλειδιά, ή ξένο αρχείο προμηθευτή. Καθαρό — το workbook διαβάζεται αλλού. */
export type FileKind =
  | { kind: "template"; sub: "existing" | "new" | "media"; brand: string; groups: string[]; rows: number; generatedAt: string }
  | { kind: "keys"; rows: number; keyColumn: string }
  /** `vertical`: το (πρώτο) φύλλο ήταν κάθετος κατάλογος και γύρισε σε οριζόντιο πριν διαβαστεί. */
  | { kind: "foreign"; rows: number; headerRow: number; sheets: string[]; vertical?: { products: number; labels: number } };

const KEY_HEADER = /^(κωδικ|code|sku|ean|barcode|mtrl|γραμμωτ|αρ\.?\s*είδους)/i;
const SUBS = ["existing", "new", "media"] as const;
const RESERVED = new Set(["Οδηγίες", "_meta", "_lists"]);

/** `meta`: το περιεχόμενο του `_meta` (αντικείμενο, ή κείμενο JSON· ό,τι δεν διαβάζεται = null/χαλασμένο → ξένο αρχείο). `totalRows` προαιρετικό: γραμμές όλων των φύλλων ενός template. */
export function detectKind(input: { sheetNames: string[]; meta: unknown | null; firstSheet: string[][]; totalRows?: number; /** από το `readWorkbook`, όταν το φύλλο γύρισε από κάθετο σε οριζόντιο */ vertical?: { products: number; labels: number } }): FileKind {
  let m: unknown = input.meta;
  if (typeof m === "string") { try { m = JSON.parse(m); } catch { m = null; } }
  const mo = m && typeof m === "object" ? (m as { kind?: unknown; brand?: unknown; generatedAt?: unknown; sheets?: unknown }) : null;
  const filled = (r: string[]) => (r ?? []).some((c) => String(c ?? "").trim());
  const sheet = input.firstSheet;
  if (mo && SUBS.includes(mo.kind as never)) {
    const groups = Array.isArray(mo.sheets) ? mo.sheets.map((s: { group?: unknown }) => String(s?.group ?? "")).filter(Boolean) : [];
    return { kind: "template", sub: mo.kind as (typeof SUBS)[number], brand: String(mo.brand ?? ""), groups, rows: input.totalRows ?? Math.max(0, sheet.filter(filled).length - 1), generatedAt: String(mo.generatedAt ?? "") };
  }
  const headerRow = detectHeaderRow(sheet);
  const head = (sheet[headerRow] ?? []).map((c) => String(c ?? "").trim());
  const cols = head.filter(Boolean);
  const rows = sheet.slice(headerRow + 1).filter(filled).length;
  if (cols.length >= 1 && cols.length <= 3 && cols.every((c) => KEY_HEADER.test(c))) return { kind: "keys", rows, keyColumn: cols[0] };
  return { kind: "foreign", rows, headerRow, sheets: input.sheetNames.filter((n) => !RESERVED.has(n)), ...(input.vertical ? { vertical: input.vertical } : {}) };
}

/** Τι προτείνουμε: λίστα κλειδιών → απενεργοποίηση, αλλιώς ενημέρωση/δημιουργία («fill» το επιλέγει ο χρήστης). */
export function suggestIntent(k: FileKind): "upsert" | "fill" | "deactivate" {
  return k.kind === "keys" ? "deactivate" : "upsert";
}
