import "server-only";
import { s1, s1isite, getS1Config } from "@/lib/softone";
import { db } from "@/lib/db";
import { parseDescription } from "@/lib/softone/describe";
import { matchSpecTable } from "@/lib/softone/spec-table-core";
import { getTable, selectorRows } from "@/lib/softone/lookups";
import { getSetting } from "@/lib/settings/store";
import { EXTRA_FIELDS, pickExtraRow, extraDiff, expectError, WEB_FLAG_OFF, type ExtraRow } from "@/lib/softone/web-price-core";
import { invalidateEshopPresence } from "@/lib/softone/eshop-cache";
import { afterTimeout, isTimeoutError, ambiguousMessage, ABSENT_MESSAGE, RECHECK_DELAYS_MS } from "@/lib/softone/item-create-core";
import { toCp1253, unsupportedCp1253 } from "@/lib/softone/cp1253";

/**
 * Εγγραφή στοιχείων ενός είδους στο SoftOne από την καρτέλα προϊόντος — με την επίσημη υπηρεσία setData (ITEM, EditMaster:
 * ενημερώνει μόνο τα πεδία που στέλνουμε). Τρεις φραγμοί, γιατί το ERP είναι σε παραγωγή:
 * 1. **Σύγκρουση:** πριν γράψουμε διαβάζουμε το είδος· αν κάποιο πεδίο δεν είναι πια αυτό που είδε ο διαχειριστής (το άλλαξε
 *    κάποιος στο ERP), δεν γράφεται τίποτα.
 * 2. **Μόνο ό,τι άλλαξε** — κανένα άλλο πεδίο δεν στέλνεται.
 * 3. **Επαλήθευση:** νέα ανάγνωση μετά την εγγραφή. Το «success» του SoftOne δεν σημαίνει πάντα ότι η τιμή γράφτηκε.
 */
export type ItemField = "name" | "barcode" | "factoryCode" | "active" | "shortDesc" | "longDesc" | "availText" | "extWarranty" | "guaranteeMonths" | "weightKg" | "lengthCm" | "widthCm" | "heightCm" | "webGroup" | "webCat1" | "webCat2" | "webName" | "mass" | "grossWeightKg" | "dim1" | "dim2" | "dim3";
/** Εκτός καρτέλας προϊόντος: η web ομάδα / κατηγορίες αλλάζουν μόνο από την εισαγωγή (με έγκριση στο σχέδιο). Το `webName` είναι ο τίτλος στο site και αλλάζει και από την καρτέλα. */
export const WEB_FIELDS = ["webGroup", "webCat1", "webCat2"] as const;
/** Τα τυπικά πεδία του είδους (MTRL) για βάρος και διαστάσεις: γεμίζουν μαζί με τα CCC από τη μαζική συμπλήρωση. */
export const STD_DIM_FIELDS = ["mass", "grossWeightKg", "dim1", "dim2", "dim3"] as const;
export type EditorField = Exclude<ItemField, (typeof WEB_FIELDS)[number] | (typeof STD_DIM_FIELDS)[number]>;
type Kind = "text" | "memo" | "bool" | "int" | "num";
export const ITEM_FIELDS: Record<ItemField, { s1: string; label: string; kind: Kind; max?: number }> = {
  name: { s1: "NAME", label: "Όνομα", kind: "text", max: 128 },
  barcode: { s1: "CODE1", label: "Barcode", kind: "text", max: 50 },
  factoryCode: { s1: "CODE2", label: "Κωδικός κατασκευαστή", kind: "text", max: 50 },
  active: { s1: "ISACTIVE", label: "Ενεργό", kind: "bool" },
  shortDesc: { s1: "CCCWREMARKS1", label: "Σύντομη περιγραφή", kind: "text", max: 4000 },
  longDesc: { s1: "CCCWREMARKS", label: "Αναλυτική περιγραφή & χαρακτηριστικά", kind: "memo" },
  availText: { s1: "CCCAVAIL", label: "Κείμενο διαθεσιμότητας", kind: "text", max: 1000 },
  extWarranty: { s1: "CCCWARRANTY", label: "Επέκταση εγγύησης", kind: "bool" },
  guaranteeMonths: { s1: "GUARTIME", label: "Εγγύηση (μήνες)", kind: "int" },
  weightKg: { s1: "CCCWEIGHT", label: "Βάρος (kg)", kind: "num" },
  lengthCm: { s1: "CCCLENGTH", label: "Μήκος / βάθος (εκ.)", kind: "num" },
  widthCm: { s1: "CCCWIDTH", label: "Πλάτος (εκ.)", kind: "num" },
  heightCm: { s1: "CCCHEIGHT", label: "Ύψος (εκ.)", kind: "num" },
  // web ομάδα χαρακτηριστικών και web κατηγορίες: με αυτά το είδος περνά στο web (WEB_FILTER του καταλόγου)
  webGroup: { s1: "CCCWEBGRSPECS", label: "Web ομάδα χαρακτηριστικών", kind: "int" },
  webCat1: { s1: "CCCWEBCATEGORY1", label: "Web κατηγορία 1", kind: "int" },
  webCat2: { s1: "CCCWEBCATEGORY2", label: "Web κατηγορία 2", kind: "int" },
  // «Περιγραφή για Web» (MTRL.WEBNAME, 64 χαρ.): τη συμπληρώνουν σχεδόν όλα τα είδη web του ERP και τη δείχνει το παλιό site
  webName: { s1: "WEBNAME", label: "Περιγραφή για Web", kind: "text", max: 64 },
  // σύμβαση 17/11/2026 (ήταν 0 σε όλα τα είδη): Διάσταση 1 = μήκος/βάθος, 2 = πλάτος, 3 = ύψος, σε εκατοστά όπως τα CCC
  mass: { s1: "WEIGHT", label: "Μάζα (kg)", kind: "num" },
  // μικτό βάρος = βάρος συσκευασίας (GWEIGHT): αυτό παίρνουν οι courier· γεμίζει μόνο όταν είναι κενό (δεν ακολουθεί τα CCC)
  grossWeightKg: { s1: "GWEIGHT", label: "Βάρος συσκευασίας (μικτό, kg)", kind: "num" },
  dim1: { s1: "DIM1", label: "Διάσταση 1 · μήκος (εκ.)", kind: "num" },
  dim2: { s1: "DIM2", label: "Διάσταση 2 · πλάτος (εκ.)", kind: "num" },
  dim3: { s1: "DIM3", label: "Διάσταση 3 · ύψος (εκ.)", kind: "num" },
};
export type ItemValue = string | number | boolean | null;
export type ItemChanges = Partial<Record<ItemField, { from: ItemValue; to: ItemValue }>>;

/** Σύγκριση «ίδιας τιμής»: CRLF ↔ LF, κενά στις άκρες, 0 ↔ κενό για αριθμούς, 1/0 ↔ ναι/όχι, και το κείμενο όπως το
 *  αποθηκεύει το SoftOne (Windows-1253: «USB‑C» με U+2011 = «USB-C»). */
export function norm(kind: Kind, v: unknown): string {
  if (v == null || v === "") return kind === "bool" ? "0" : "";
  if (kind === "bool") return v === true || v === 1 || v === "1" || /^true$/i.test(String(v)) ? "1" : "0";
  if (kind === "int" || kind === "num") { const n = Number(String(v).replace(",", ".")); return Number.isFinite(n) && n !== 0 ? String(Math.round(n * 1000) / 1000) : ""; }
  return toCp1253(String(v)).replace(/\r\n?/g, "\n").replace(/[ \t]+$/gm, "").trim();
}

/** Η τιμή όπως τη θέλει το SoftOne: οι γραμμές του memo με CRLF, όπως είναι γραμμένα τα υπόλοιπα είδη. */
function toS1(kind: Kind, v: ItemValue): string | number {
  if (kind === "bool") return norm("bool", v) === "1" ? 1 : 0;
  if (kind === "int" || kind === "num") { const s = norm(kind, v); return s ? Number(s) : 0; }
  const s = norm(kind, v);
  return kind === "memo" ? s.replace(/\n/g, "\r\n") : s;
}

/**
 * Ένα είδος με τον αριθμό του, **και όταν είναι ανενεργό**: πρώτα GetTable (γρήγορο, αλλά τυφλό στα ανενεργά), μετά
 * `selectorFields`. Χωρίς το δεύτερο, κάθε ανάγνωση μετά από «ανενεργό» (νέο είδος, απενεργοποίηση) έβγαινε «δεν βρέθηκε».
 */
async function itemRow(mtrl: number, fields: string[]): Promise<Record<string, string> | null> {
  const rows = await getTable("MTRL", ["MTRL", ...fields], `MTRL=${mtrl}`);
  const row = rows.find((r) => Number(r[0]) === mtrl);
  if (row) return Object.fromEntries(fields.map((f, i) => [f, row[i + 1] ?? ""]));
  const alt = (await selectorRows("MTRL", "MTRL", mtrl, ["MTRL", ...fields])).find((r) => Number(r.MTRL) === mtrl);
  return alt ?? null;
}

/** Ζωντανή ανάγνωση πεδίων του είδους από το SoftOne (όχι από τον καθρέφτη). */
export async function readFields(mtrl: number, keys: ItemField[]) {
  const row = await itemRow(mtrl, keys.map((k) => ITEM_FIELDS[k].s1));
  if (!row) return null;
  return Object.fromEntries(keys.map((k) => [k, row[ITEM_FIELDS[k].s1] ?? ""])) as Record<ItemField, string>;
}

export async function itemWriteEnabled() {
  const s = await getSetting("softone").catch(() => null);
  const d = (s?.data ?? {}) as Record<string, unknown>;
  // Μόνο ο δικός του διακόπτης: το «Ενεργός συγχρονισμός» δεν ελέγχεται πουθενά (ούτε στις αναγνώσεις ούτε στο cron)
  return String(d.itemsWrite ?? "off") === "on";
}

export interface WriteResult {
  ok: boolean;
  written: ItemField[];
  /** άλλαξαν στο SoftOne από τότε που άνοιξε η καρτέλα — δεν γράφτηκε τίποτα */
  conflicts: { field: ItemField; saw: string; now: string }[];
  /** το SoftOne είπε «success» αλλά η τιμή που διαβάστηκε μετά δεν είναι αυτή που στείλαμε */
  mismatches: { field: ItemField; sent: string; got: string }[];
  /** το setData πέρασε: κάτι άλλαξε στο SoftOne, ακόμη κι αν η επαλήθευση βρήκε διαφορά */
  stored?: boolean;
  error?: string;
  /** αποτέλεσμα της εγγραφής στον πίνακα χαρακτηριστικών (όταν άλλαξε η περιγραφή) — σημείωση, όχι αποτυχία */
  specTable?: string;
  /** πόσες γραμμές έγραψε στον πίνακα χαρακτηριστικών (νέα περιγραφή ή ομάδα) — για το ιστορικό της εισαγωγής */
  specRows?: number;
  /** τιμή web / «Εξαίρεση Web»: η ζωντανή τιμή πριν, μόνο όταν έγινε όντως εγγραφή (`stored`) — για το ιστορικό της εισαγωγής */
  before?: string | null;
}

/**
 * Γραμμές «ετικέτα : τιμή» της περιγραφής → πίνακας χαρακτηριστικών του είδους (CCCITEMWEBSPECSLNS) μέσω του custom JS
 * iSite (εξαίρεση με έγκριση 11/11/2026: τα επίσημα services κρατούν μόνο την τελευταία γραμμή). Γράφει μόνο τα
 * χαρακτηριστικά της ομάδας του είδους που έχουν τιμή· τα υπόλοιπα δεν τα αγγίζει. Επιστρέφει σημείωση για τον χρήστη.
 */
export async function writeSpecTable(mtrl: number, memo?: string | null): Promise<{ ok: boolean; note: string; /** πόσες γραμμές γράφτηκαν */ written?: number }> {
  invalidateEshopPresence(mtrl);
  try {
    const row = await itemRow(mtrl, ["CCCWEBGRSPECS", ...(memo == null ? ["CCCWREMARKS"] : [])]);
    const group = Number(row?.CCCWEBGRSPECS);
    if (!row || !Number.isInteger(group) || group <= 0) return { ok: true, note: "" }; // χωρίς ομάδα χαρακτηριστικών: τίποτα να γραφτεί
    const defs = await db.s1SpecDef.findMany({ where: { groupS1Id: group, active: true, missing: false }, select: { code: true, name: true } });
    const { rows, unmatched, tooLong } = matchSpecTable(parseDescription(memo ?? row.CCCWREMARKS).specs, defs);
    const extra = [unmatched.length ? `δεν υπάρχουν στην ομάδα: ${unmatched.slice(0, 5).join(", ")}${unmatched.length > 5 ? "…" : ""}` : "", tooLong.length ? `πάνω από 128 χαρακτήρες: ${tooLong.join(", ")}` : ""].filter(Boolean).join("· ");
    if (!rows.length) return { ok: true, note: extra ? `Χαρακτηριστικά: κανένα δεν γράφτηκε (${extra}).` : "" };
    const r = await s1isite("setItemSpecs", { MTRL: mtrl, GROUPID: group, SPECS: rows });
    if (!Array.isArray(r)) return { ok: false, note: `Χαρακτηριστικά: το SoftOne αρνήθηκε (${r?.error ?? "χωρίς απάντηση"}).` };
    const got = new Map((r as { acode: string; strval: string | null }[]).map((x) => [Number(x.acode), (x.strval ?? "").trim()]));
    const bad = rows.filter((x) => got.get(x.ACODE) !== x.STRVAL).length;
    if (bad) return { ok: false, note: `Χαρακτηριστικά: ${bad} από ${rows.length} δεν επαληθεύτηκαν στο SoftOne.` };
    return { ok: true, written: rows.length, note: `Χαρακτηριστικά: ${rows.length} γράφτηκαν στον πίνακα του SoftOne${extra ? ` (${extra})` : ""}.` };
  } catch (e) {
    return { ok: false, note: `Χαρακτηριστικά: ${(e as Error).message}` };
  }
}

export async function writeItem(mtrl: number, changes: ItemChanges): Promise<WriteResult> {
  invalidateEshopPresence(mtrl);
  const keys = (Object.keys(changes) as ItemField[]).filter((k) => ITEM_FIELDS[k] && norm(ITEM_FIELDS[k].kind, changes[k]!.from) !== norm(ITEM_FIELDS[k].kind, changes[k]!.to));
  const empty: WriteResult = { ok: true, written: [], conflicts: [], mismatches: [] };
  if (!keys.length) return empty;
  for (const k of keys) {
    const f = ITEM_FIELDS[k], v = norm(f.kind, changes[k]!.to);
    if (f.max && v.length > f.max) return { ...empty, ok: false, error: `«${f.label}»: έως ${f.max} χαρακτήρες (τώρα ${v.length}).` };
    if ((f.kind === "int" || f.kind === "num") && v && !Number.isFinite(Number(v))) return { ...empty, ok: false, error: `«${f.label}»: δεν είναι αριθμός.` };
    if (k === "name" && !v) return { ...empty, ok: false, error: "Το όνομα δεν μπορεί να είναι κενό." };
    // emoji κ.λπ. δεν χωρούν στο Windows-1253 του SoftOne: θα γράφονταν αλλοιωμένα — σταματάμε πριν την εγγραφή
    const bad = f.kind === "text" || f.kind === "memo" ? unsupportedCp1253(v) : [];
    if (bad.length) return { ...empty, ok: false, error: `«${f.label}»: το SoftOne δεν αποθηκεύει τους χαρακτήρες ${bad.slice(0, 6).map((c) => `«${c}»`).join(" ")} — αφαίρεσέ τους και ξαναδοκίμασε.` };
  }

  // 1. σύγκρουση
  const now = await readFields(mtrl, keys);
  if (!now) return { ...empty, ok: false, error: "Το είδος δεν βρέθηκε στο SoftOne." };
  const conflicts = keys.filter((k) => norm(ITEM_FIELDS[k].kind, now[k]) !== norm(ITEM_FIELDS[k].kind, changes[k]!.from))
    .map((k) => ({ field: k, saw: norm(ITEM_FIELDS[k].kind, changes[k]!.from), now: norm(ITEM_FIELDS[k].kind, now[k]) }));
  if (conflicts.length) return { ...empty, ok: false, conflicts, error: "Κάποια πεδία άλλαξαν στο SoftOne από τότε που άνοιξες την καρτέλα. Δεν γράφτηκε τίποτα — ενημέρωσε από το SoftOne και ξαναδοκίμασε." };

  // 2. εγγραφή — μόνο τα πεδία που άλλαξαν
  const row = Object.fromEntries(keys.map((k) => [ITEM_FIELDS[k].s1, toS1(ITEM_FIELDS[k].kind, changes[k]!.to)]));
  const r = await s1("setData", { OBJECT: "ITEM", KEY: String(mtrl), data: { ITEM: [row] } }).catch((e: Error) => ({ success: false, error: e.message }));
  if (!r?.success) return { ...empty, ok: false, error: `Το SoftOne αρνήθηκε την εγγραφή: ${r?.error ?? "άγνωστο σφάλμα"}` };

  // 3. επαλήθευση
  const after = await readFields(mtrl, keys);
  const mismatches = keys.filter((k) => !after || norm(ITEM_FIELDS[k].kind, after[k]) !== norm(ITEM_FIELDS[k].kind, changes[k]!.to))
    .map((k) => ({ field: k, sent: norm(ITEM_FIELDS[k].kind, changes[k]!.to), got: after ? norm(ITEM_FIELDS[k].kind, after[k]) : "—" }));
  const written = keys.filter((k) => !mismatches.some((m) => m.field === k));
  // περιγραφή ή ομάδα άλλαξε → και ο πίνακας χαρακτηριστικών (με τη μνήμη όπως γράφτηκε)
  const spec = written.includes("longDesc") || written.includes("webGroup") ? await writeSpecTable(mtrl, written.includes("longDesc") ? String(changes.longDesc!.to ?? "") : null) : null;
  return { ok: !mismatches.length, stored: true, written, conflicts: [], mismatches, ...(spec?.note ? { specTable: spec.note } : {}), ...(spec?.written ? { specRows: spec.written } : {}), ...(mismatches.length ? { error: "Το SoftOne απάντησε «επιτυχία» αλλά κάποια πεδία δεν γράφτηκαν όπως στάλθηκαν." } : {}) };
}

/** Ξεχωριστός διακόπτης για την τιμή web — ανοίγει μόνο με S1_WEB_PRICE_WRITE=1. Η εγγραφή ITEEXTRA δοκιμάστηκε σε πραγματικό είδος στις 10/11/2026 (MTRL 111750, με υπάρχουσα γραμμή MTREXTRA: γράφτηκε, διαβάστηκε πίσω, κανένα άλλο πεδίο δεν άλλαξε)· είδος ΧΩΡΙΣ γραμμή MTREXTRA δεν έχει δοκιμαστεί. */
export const webPriceWriteEnabled = () => process.env.S1_WEB_PRICE_WRITE === "1";
export const WEB_PRICE_OFF = "Η εγγραφή τιμής web στο SoftOne δεν έχει ενεργοποιηθεί ακόμη.";
export const WEB_PRICE_NO_EXTRA = "Το είδος δεν έχει ακόμη γραμμή επιπλέον στοιχείων (MTREXTRA) στο SoftOne — η τιμή web δεν γράφεται σε τέτοια είδη μέχρι να δοκιμαστεί σε ένα. Βάλε την τιμή από το SoftOne.";

/** Η γραμμή MTREXTRA του είδους με ΟΛΕΣ τις στήλες που διαβάζονται, για την εταιρεία της συνεδρίας (null = δεν έχει γραμμή). */
export async function readExtra(mtrl: number): Promise<{ row: ExtraRow | null; error?: string }> {
  const [rows, cfg] = await Promise.all([getTable("MTREXTRA", EXTRA_FIELDS, `MTRL=${mtrl}`), getS1Config()]);
  const r = pickExtraRow(rows, mtrl, cfg?.company ?? "");
  return r.error ? { row: null, error: r.error } : { row: r.row ?? null };
}
const num04 = (row: ExtraRow | null) => extraNum(row, "NUM04");
const extraNum = (row: ExtraRow | null, col: string) => { if (!row) return null; const n = Number(String(row[col] ?? "").replace(",", ".")); return Number.isFinite(n) ? n : null; };

/**
 * «Αρχική Τιμή Web» (MTREXTRA.NUM03): η διαγραμμένη τιμή δίπλα στην τιμή web. Ίδιοι φραγμοί και ίδιος διακόπτης με την τιμή
 * web (S1_WEB_PRICE_WRITE=1) — ίδιος πίνακας, ίδιος κίνδυνος. Δοκιμάστηκε σε πραγματικό είδος στις 23/12/2026 (MTRL 159091,
 * κρυφό από το site: γράφτηκε 69,9, διαβάστηκε πίσω, καμία άλλη στήλη του MTREXTRA δεν άλλαξε· καθαρίστηκε με NUM03: 0). `keepIfSet`: υπάρχουσα τιμή δεν αλλάζει (επιστρέφει ok χωρίς
 * `stored`, όχι σφάλμα — η εισαγωγή «μόνο κενά» δεν είναι αποτυχία γραμμής).
 */
export async function writeInitialWebPrice(mtrl: number, price: number, opts?: { keepIfSet?: boolean }): Promise<WriteResult> {
  const fail = (error: string): WriteResult => ({ ok: false, written: [], conflicts: [], mismatches: [], error });
  if (!webPriceWriteEnabled()) return fail(WEB_PRICE_OFF);
  if (!(await itemWriteEnabled())) return fail("Η εγγραφή στο SoftOne είναι κλειστή (Ρυθμίσεις → SoftOne → Αλλαγές προϊόντων προς SoftOne).");
  if (!Number.isInteger(mtrl) || mtrl <= 0) return fail("Μη έγκυρο είδος.");
  if (!Number.isFinite(price) || price <= 0) return fail("Η αρχική τιμή web πρέπει να είναι αριθμός μεγαλύτερος από 0.");
  const value = Math.round(price * 100) / 100;
  const exists = await itemRow(mtrl, ["CODE"]).then((r) => (r ? 1 : 0)).catch(() => null);
  if (exists == null) return fail("Δεν ήταν δυνατή η ανάγνωση του είδους από το SoftOne.");
  if (!exists) return fail("Το είδος δεν βρέθηκε στο SoftOne.");
  let before: Awaited<ReturnType<typeof readExtra>>;
  try { before = await readExtra(mtrl); } catch { return fail("Δεν ήταν δυνατή η ανάγνωση της αρχικής τιμής web από το SoftOne."); }
  if (before.error) return fail(before.error);
  if (!before.row) return fail(WEB_PRICE_NO_EXTRA);
  const cur = extraNum(before.row, "NUM03");
  if (cur != null && cur > 0 && (opts?.keepIfSet || Math.abs(cur - value) < 0.005)) return { ok: true, written: [], conflicts: [], mismatches: [] };

  const r = await s1("setData", { OBJECT: "ITEM", KEY: String(mtrl), data: { ITEEXTRA: [{ NUM03: value }] } }).catch((e: Error) => ({ success: false, error: e.message }));
  if (!r?.success) return fail(`Το SoftOne αρνήθηκε την εγγραφή της αρχικής τιμής web: ${r?.error ?? "άγνωστο σφάλμα"}`);

  const after = await readExtra(mtrl).catch(() => null);
  if (!after || after.error || !after.row) return fail(`Το SoftOne απάντησε «επιτυχία» αλλά η γραμμή MTREXTRA δεν διαβάζεται μετά την εγγραφή (${after?.error ?? "καμία γραμμή"}) — έλεγξε στο ERP.`);
  const diff = extraDiff(before.row, after.row, "NUM03");
  if (diff.length) {
    console.error("[writeInitialWebPrice] άλλαξαν και άλλα πεδία του MTREXTRA", mtrl, diff);
    return fail(`ΠΡΟΣΟΧΗ: η εγγραφή της αρχικής τιμής web άλλαξε και άλλα πεδία του είδους στο SoftOne (MTREXTRA): ${diff.map((d) => `${d.col} «${d.from || "—"}» → «${d.to || "—"}»`).join(", ")}. Έλεγξε και διόρθωσε άμεσα στο ERP.`);
  }
  const got = extraNum(after.row, "NUM03");
  if (got == null || Math.abs(got - value) >= 0.005) return fail(`Το SoftOne απάντησε «επιτυχία» αλλά η αρχική τιμή web δεν γράφτηκε (στάλθηκε ${value}, διαβάστηκε ${got ?? "—"}).`);
  return { ok: true, written: [], conflicts: [], mismatches: [], stored: true, before: cur == null ? null : String(cur) };
}

/**
 * Τιμή web ενός είδους στο SoftOne: setData ITEM με τον πίνακα ITEEXTRA (έτσι εμφανίζεται ο MTREXTRA μέσα στο αντικείμενο
 * ITEM — επιβεβαιωμένο με getData) και μόνο το NUM04. Δύο διακόπτες: ο «Αλλαγές προϊόντων προς SoftOne» ΚΑΙ το
 * S1_WEB_PRICE_WRITE=1 (χωρίς αυτό: καμία κλήση δικτύου). Πριν και μετά διαβάζεται ΟΛΗ η γραμμή MTREXTRA (της εταιρείας της
 * συνεδρίας· πολλές γραμμές → άρνηση): αν μετά την εγγραφή άλλαξε οποιαδήποτε άλλη στήλη (τα EditList ξαναγράφουν όλη τη
 * γραμμή), αποτυχία με τη διαφορά. Με `onlyIfBlank` γράφει μόνο αν η τρέχουσα τιμή στο SoftOne (ζωντανή ανάγνωση) είναι κενή/0.
 * Το `written` μένει πάντα [] (το NUM04 δεν είναι ItemField) — το αποτέλεσμα το λένε τα `ok` / `error`.
 */
export async function writeWebPrice(mtrl: number, price: number, opts?: { onlyIfBlank?: boolean; /** `higher`: γράφει όταν δεν υπάρχει τιμή ή η νέα είναι μεγαλύτερη (ζωντανή ανάγνωση)· `any`: όποτε διαφέρει */ mode?: "higher" | "any"; /** η τιμή web που είδε η προεπισκόπηση: αν η ζωντανή διαφέρει (±0,005), αποτυχία χωρίς εγγραφή */ expect?: number }): Promise<WriteResult> {
  const fail = (error: string): WriteResult => ({ ok: false, written: [], conflicts: [], mismatches: [], error });
  invalidateEshopPresence(mtrl);
  if (!webPriceWriteEnabled()) return fail(WEB_PRICE_OFF);
  if (!(await itemWriteEnabled())) return fail("Η εγγραφή στο SoftOne είναι κλειστή (Ρυθμίσεις → SoftOne → Αλλαγές προϊόντων προς SoftOne).");
  if (!Number.isInteger(mtrl) || mtrl <= 0) return fail("Μη έγκυρο είδος.");
  if (!Number.isFinite(price) || price <= 0) return fail("Η τιμή web πρέπει να είναι αριθμός μεγαλύτερος από 0.");
  const value = Math.round(price * 100) / 100;
  const same = (n: number | null) => n != null && Math.abs(n - value) < 0.005;

  // (και ανενεργό: ένα νέο είδος παίρνει τιμή πριν ενεργοποιηθεί)
  const exists = await itemRow(mtrl, ["CODE"]).then((r) => (r ? 1 : 0)).catch(() => null);
  if (exists == null) return fail("Δεν ήταν δυνατή η ανάγνωση του είδους από το SoftOne.");
  if (!exists) return fail("Το είδος δεν βρέθηκε στο SoftOne.");
  let before: Awaited<ReturnType<typeof readExtra>>;
  try { before = await readExtra(mtrl); } catch { return fail("Δεν ήταν δυνατή η ανάγνωση της τιμής web από το SoftOne."); }
  if (before.error) return fail(before.error);
  // απόφαση χρήστη 2/12/2026: είδος χωρίς γραμμή MTREXTRA δεν έχει δοκιμαστεί → καμία εγγραφή μέχρι δοκιμή σε ένα είδος
  if (!before.row) return fail(WEB_PRICE_NO_EXTRA);
  const cur = num04(before.row);
  const changed = expectError(cur, opts?.expect);
  if (changed) return fail(changed);
  if (opts?.onlyIfBlank && cur != null && cur > 0) return fail(`Το είδος έχει ήδη τιμή web (${cur} €) — δεν αλλάζει.`);
  // Η προεπισκόπηση έκρινε με τον καθρέφτη· εδώ κρίνει η ζωντανή τιμή: αν στο μεταξύ έγινε ίση ή μεγαλύτερη, δεν τη ρίχνουμε
  if (opts?.mode === "higher" && cur != null && cur > 0 && value <= cur) return fail(`Το είδος έχει ήδη τιμή web ${cur} €, ίση ή μεγαλύτερη από τη νέα (${value} €) — δεν αλλάζει.`);
  if (same(cur)) return { ok: true, written: [], conflicts: [], mismatches: [] };

  const r = await s1("setData", { OBJECT: "ITEM", KEY: String(mtrl), data: { ITEEXTRA: [{ NUM04: value }] } }).catch((e: Error) => ({ success: false, error: e.message }));
  if (!r?.success) return fail(`Το SoftOne αρνήθηκε την εγγραφή της τιμής web: ${r?.error ?? "άγνωστο σφάλμα"}`);

  const after = await readExtra(mtrl).catch(() => null);
  if (!after || after.error || !after.row) return fail(`Το SoftOne απάντησε «επιτυχία» αλλά η γραμμή MTREXTRA δεν διαβάζεται μετά την εγγραφή (${after?.error ?? "καμία γραμμή"}) — έλεγξε στο ERP.`);
  const diff = extraDiff(before.row, after.row);
  if (diff.length) {
    console.error("[writeWebPrice] άλλαξαν και άλλα πεδία του MTREXTRA", mtrl, diff);
    return fail(`ΠΡΟΣΟΧΗ: η εγγραφή της τιμής web άλλαξε και άλλα πεδία του είδους στο SoftOne (MTREXTRA): ${diff.map((d) => `${d.col} «${d.from || "—"}» → «${d.to || "—"}»`).join(", ")}. Έλεγξε και διόρθωσε άμεσα στο ERP.`);
  }
  if (!same(num04(after.row))) return fail(`Το SoftOne απάντησε «επιτυχία» αλλά η τιμή web δεν γράφτηκε (στάλθηκε ${value}, διαβάστηκε ${num04(after.row) ?? "—"}).`);
  return { ok: true, written: [], conflicts: [], mismatches: [], stored: true, before: cur == null ? null : String(cur) };
}

/**
 * Ξεχωριστός διακόπτης για την «Εξαίρεση Web» (MTREXTRA.BOOL04) — ανοίγει μόνο με S1_WEB_FLAG_WRITE=1. Ίδια εγγραφή
 * ITEEXTRA με την τιμή web· δοκιμάστηκε μαζί της στις 10/11/2026 (MTRL 111750: 1 → 0 → 1, κανένα άλλο πεδίο δεν άλλαξε).
 */
export const webFlagWriteEnabled = () => process.env.S1_WEB_FLAG_WRITE === "1";
export { WEB_FLAG_OFF };

/**
 * «Εξαίρεση Web» ενός είδους (το πεδίο που ορίζει αν ανεβαίνει στο site): setData ITEM / ITEEXTRA με μόνο το BOOL04.
 * Ίδιοι φραγμοί με την τιμή web — δύο διακόπτες, ανάγνωση ΟΛΗΣ της γραμμής MTREXTRA πριν και μετά, αποτυχία αν άλλαξε
 * οποιοδήποτε άλλο πεδίο ή αν η τιμή δεν διαβάζεται πίσω όπως στάλθηκε.
 */
export async function writeWebExcluded(mtrl: number, excluded: boolean): Promise<WriteResult> {
  const fail = (error: string): WriteResult => ({ ok: false, written: [], conflicts: [], mismatches: [], error });
  invalidateEshopPresence(mtrl);
  if (!webFlagWriteEnabled()) return fail(WEB_FLAG_OFF);
  if (!(await itemWriteEnabled())) return fail("Η εγγραφή στο SoftOne είναι κλειστή (Ρυθμίσεις → SoftOne → Αλλαγές προϊόντων προς SoftOne).");
  if (!Number.isInteger(mtrl) || mtrl <= 0) return fail("Μη έγκυρο είδος.");
  const on = (row: ExtraRow | null) => /^(1|true)$/i.test(String(row?.BOOL04 ?? "").trim());
  let before: Awaited<ReturnType<typeof readExtra>>;
  try { before = await readExtra(mtrl); } catch { return fail("Δεν ήταν δυνατή η ανάγνωση της «Εξαίρεσης Web» από το SoftOne."); }
  if (before.error) return fail(before.error);
  if (on(before.row) === excluded) return { ok: true, written: [], conflicts: [], mismatches: [] };

  const r = await s1("setData", { OBJECT: "ITEM", KEY: String(mtrl), data: { ITEEXTRA: [{ BOOL04: excluded ? 1 : 0 }] } }).catch((e: Error) => ({ success: false, error: e.message }));
  if (!r?.success) return fail(`Το SoftOne αρνήθηκε την εγγραφή της «Εξαίρεσης Web»: ${r?.error ?? "άγνωστο σφάλμα"}`);

  const after = await readExtra(mtrl).catch(() => null);
  if (!after || after.error || !after.row) return fail(`Το SoftOne απάντησε «επιτυχία» αλλά η γραμμή MTREXTRA δεν διαβάζεται μετά την εγγραφή (${after?.error ?? "καμία γραμμή"}) — έλεγξε το είδος στο SoftOne.`);
  // το extraDiff αγνοεί το NUM04 (τιμή web)· εδώ το πεδίο που αλλάζουμε εμείς είναι το BOOL04, άρα το NUM04 ελέγχεται ρητά
  const diff = [...extraDiff(before.row, after.row).filter((d) => d.col !== "BOOL04"), ...((before.row?.NUM04 ?? "") !== (after.row.NUM04 ?? "") && Number(before.row?.NUM04 ?? 0) !== Number(after.row.NUM04 ?? 0) ? [{ col: "NUM04", from: before.row?.NUM04 ?? "", to: after.row.NUM04 ?? "" }] : [])];
  if (diff.length) {
    console.error("[writeWebExcluded] άλλαξαν και άλλα πεδία του MTREXTRA", mtrl, diff);
    return fail(`ΠΡΟΣΟΧΗ: η εγγραφή της «Εξαίρεσης Web» άλλαξε και άλλα πεδία του είδους στο SoftOne (MTREXTRA): ${diff.map((d) => `${d.col} «${d.from || "—"}» → «${d.to || "—"}»`).join(", ")}. Έλεγξε το είδος στο SoftOne.`);
  }
  if (on(after.row) !== excluded) return fail("Το SoftOne απάντησε «επιτυχία» αλλά η «Εξαίρεση Web» δεν γράφτηκε.");
  return { ok: true, written: [], conflicts: [], mismatches: [], stored: true, before: excluded ? "0" : "1" };
}

/** Υπάρχει ήδη είδος με αυτόν τον κωδικό στο SoftOne; (ο κωδικός είναι μοναδικός ανά εταιρεία — η συνεδρία είναι ήδη σε αυτήν) */
export async function itemCodeTaken(code: string): Promise<number | null> {
  const same = (c: string | undefined) => c?.trim().toLowerCase() === code.trim().toLowerCase();
  const rows = await getTable("MTRL", ["MTRL", "CODE"], `SODTYPE=51 AND CODE='${code.replace(/'/g, "''")}'`);
  const r = rows.find((x) => same(x[1]));
  if (r) return Number(r[0]);
  // Ανενεργό είδος με αυτόν τον κωδικό: το GetTable δεν το βλέπει — χωρίς αυτόν τον έλεγχο θα δημιουργούσαμε ΔΕΥΤΕΡΟ είδος
  const hidden = (await selectorCodeRows(code))[0];
  return hidden ? Number(hidden.MTRL) : null;
}

/** Είδη (και ανενεργά) με ακριβώς αυτόν τον κωδικό, μέσω selector: ίδια φίλτρα για τον έλεγχο διπλού και την επαλήθευση μετά από timeout. */
async function selectorCodeRows(code: string) {
  const same = (c: string | undefined) => c?.trim().toLowerCase() === code.trim().toLowerCase();
  return (await selectorRows("MTRL", "CODE", code.trim(), ["MTRL", "CODE", "SODTYPE"])).filter((x) => same(x.CODE) && (!x.SODTYPE || Number(x.SODTYPE) === 51));
}

export interface NewItem {
  code: string;
  fields: Partial<Record<ItemField, ItemValue>>;
  /** MTRMANFCTR, CCCWEBGRSPECS, CCCWEBCATEGORY1/2 και ό,τι αντιγράφεται από ένα είδος της ίδιας ομάδας (ΦΠΑ, μονάδα, ομάδα, κατηγορία, μάρκα) */
  refs: { manufacturer: number; specGroup: number; webCat1: number | null; webCat2: number | null; vat: number | null; unit: number | null; itemGroup: number | null; commCategory: number | null; mark: number | null;
    /** Συνήθης προμηθευτής, business unit, λογιστική κατηγορία (+ λογαριασμοί) και φόρος ανακύκλωσης (Έξοδο 1 + ποσό) */
    erp?: ItemErpRefs };
}
/** Πεδία του ERP που έχουν σχεδόν όλα τα είδη (μέτρηση 11/11/2026: MTRSUP/BUSUNITS/MTRACN 100%, EXPVAL1 81%). */
export interface ItemErpRefs { supplier?: number | null; busUnit?: number | null; acn?: number | null; acnMsk?: string | null; acnMsk1?: string | null; expn1?: number | null; expval1?: number | null; snUse?: number | null; uniqSub?: number | null }
const ERP_COLS = { supplier: "MTRSUP", busUnit: "BUSUNITS", acn: "MTRACN", acnMsk: "ACNMSK", acnMsk1: "ACNMSK1", expn1: "EXPN1", expval1: "EXPVAL1", snUse: "MTRSNUSE", uniqSub: "UNIQSUB" } as const;
const ERP_LABEL: Record<keyof ItemErpRefs, string> = { supplier: "συνήθης προμηθευτής", busUnit: "business unit", acn: "λογιστική κατηγορία", acnMsk: "λογαριασμός αγορών", acnMsk1: "λογαριασμός πωλήσεων", expn1: "είδος εξόδου 1", expval1: "φόρος ανακύκλωσης", snUse: "SN (σειριακοί αριθμοί)", uniqSub: "μοναδικότητα εναλλακτικού κωδικού" };

/**
 * Νέο είδος στο SoftOne με setData ITEM χωρίς KEY (εισαγωγή). Ο κωδικός ελέγχεται πρώτα ότι είναι ελεύθερος· μετά την
 * εγγραφή το είδος ξαναδιαβάζεται και επαληθεύονται κωδικός και όνομα. Το ERP είναι σε παραγωγή: τίποτα «έξυπνο» εδώ —
 * μόνο τα πεδία που ξέρουμε, με τιμές αντιγραμμένες από υπάρχον είδος της ίδιας ομάδας.
 */
export async function createItem(item: NewItem): Promise<{ ok: boolean; mtrl?: number; error?: string; warnings?: string[] }> {
  const code = item.code.trim();
  if (!code || code.length > 25) return { ok: false, error: "Ο κωδικός είδους χρειάζεται 1–25 χαρακτήρες." };
  const name = norm("text", item.fields.name);
  if (!name) return { ok: false, error: "Το όνομα δεν μπορεί να είναι κενό." };
  for (const [k, v] of Object.entries(item.fields) as [ItemField, ItemValue][]) {
    const f = ITEM_FIELDS[k], s = norm(f.kind, v);
    if (f.max && s.length > f.max) return { ok: false, error: `«${f.label}»: έως ${f.max} χαρακτήρες (τώρα ${s.length}).` };
  }
  const taken = await itemCodeTaken(code);
  if (taken) return { ok: false, error: `Ο κωδικός «${code}» υπάρχει ήδη στο SoftOne (MTRL ${taken}).` };

  const row: Record<string, string | number> = { CODE: code, MTRMANFCTR: item.refs.manufacturer, CCCWEBGRSPECS: item.refs.specGroup };
  const refs: [string, number | null][] = [["CCCWEBCATEGORY1", item.refs.webCat1], ["CCCWEBCATEGORY2", item.refs.webCat2], ["VAT", item.refs.vat], ["MTRUNIT1", item.refs.unit], ["MTRGROUP", item.refs.itemGroup], ["MTRCATEGORY", item.refs.commCategory], ["MTRMARK", item.refs.mark]];
  for (const [k, v] of refs) if (v != null) row[k] = v;
  const erp = Object.entries(item.refs.erp ?? {}).filter(([, v]) => v != null && v !== "") as [keyof ItemErpRefs, string | number][];
  for (const [k, v] of erp) row[ERP_COLS[k]] = v;
  for (const [k, v] of Object.entries(item.fields) as [ItemField, ItemValue][]) { const f = ITEM_FIELDS[k]; if (norm(f.kind, v) !== "" || f.kind === "bool") row[f.s1] = toS1(f.kind, v); }

  // 90 s: το setData ITEM μπορεί να αργήσει (περιστατικό 2/12: έληξε στα 20 s)
  let thrown: Error | null = null;
  const r = await s1("setData", { OBJECT: "ITEM", data: { ITEM: [row] } }, { timeoutMs: 90_000 }).catch((e: Error) => { thrown = e; return null; });
  let mtrl: number;
  const warnings: string[] = [];
  if (thrown) {
    // Οποιοδήποτε σφάλμα (timeout, ECONNRESET, 502/504 με HTML…) δεν αποδεικνύει ότι το SoftOne δεν έγραψε: ψάχνουμε το είδος
    // (selector, βλέπει και ανενεργά), 3 φορές σε ~25 s, γιατί η εγγραφή μπορεί να ολοκληρώνεται ακόμη.
    const why = isTimeoutError(thrown) ? "Το SoftOne άργησε να απαντήσει" : `Η επικοινωνία με το SoftOne διακόπηκε (${(thrown as Error).message})`;
    let v: ReturnType<typeof afterTimeout> = { state: "absent" };
    for (const d of RECHECK_DELAYS_MS) {
      if (d) await new Promise((res) => setTimeout(res, d));
      const rows = await selectorCodeRows(code).catch(() => null);
      if (!rows) return { ok: false, error: `${why} και ο έλεγχος αν δημιουργήθηκε το είδος απέτυχε — έλεγξε στο ERP πριν ξαναδοκιμάσεις.` };
      v = afterTimeout(rows as { MTRL: string }[]);
      if (v.state !== "absent") break;
    }
    if (v.state === "ambiguous") return { ok: false, error: ambiguousMessage(v.count) };
    if (v.state === "absent") return { ok: false, error: ABSENT_MESSAGE };
    mtrl = v.mtrl;
    warnings.push(`${why}· το είδος δημιουργήθηκε (επαληθεύτηκε)`);
  } else {
    if (!r?.success) return { ok: false, error: `Το SoftOne αρνήθηκε τη δημιουργία: ${r?.error ?? "άγνωστο σφάλμα"}` };
    mtrl = Number(r.id);
    if (!Number.isInteger(mtrl) || mtrl <= 0) return { ok: false, error: "Το SoftOne απάντησε «επιτυχία» χωρίς αριθμό είδους — έλεγξε στο ERP." };
  }
  // το είδος δημιουργείται συνήθως ΑΝΕΝΕΡΓΟ, άρα η ανάγνωση πρέπει να βλέπει και ανενεργά (`itemRow`)
  const b = await itemRow(mtrl, ["CODE", "NAME", ...erp.map(([k]) => ERP_COLS[k])]);
  if (!b || b.CODE?.trim() !== code || norm("text", b.NAME) !== name) return { ok: false, mtrl, error: `Το είδος MTRL ${mtrl} δημιουργήθηκε αλλά η ανάγνωση δεν ταιριάζει (${b ? `${b.CODE} · ${b.NAME}` : "δεν βρέθηκε"}) — έλεγξε στο ERP.` };
  // Το είδος υπάρχει· ό,τι από τα πεδία ERP δεν κράτησε το SoftOne γίνεται σημείωση (συμπληρώνεται στο ERP), όχι αποτυχία
  const lost = erp.filter(([k, v]) => Number(b[ERP_COLS[k]] || 0) !== Number(v) && String(b[ERP_COLS[k]] ?? "").trim() !== String(v)).map(([k]) => ERP_LABEL[k]);
  if (lost.length) warnings.push(`Το SoftOne δεν κράτησε: ${lost.join(", ")} — συμπλήρωσέ τα στο είδος MTRL ${mtrl} στο ERP.`);
  const lp = item.fields.longDesc != null ? norm("memo", item.fields.longDesc) : "";
  if (lp) { const sp = await writeSpecTable(mtrl, lp); if (!sp.ok && sp.note) warnings.push(sp.note); }
  return { ok: true, mtrl, ...(warnings.length ? { warnings } : {}) };
}
