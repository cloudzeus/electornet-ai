// Γενικοί βοηθοί τιμών (κείμενο, CSV, EAN, αριθμοί) — καθαρή TS, χωρίς βάση/δίκτυο/Next, ώστε να ξαναχρησιμοποιείται σε κάθε project.

/** Κανονικοποίηση για σύγκριση κειμένου: κενά στις άκρες, πεζά, χωρίς τόνους, ένα κενό ανάμεσα. */
export const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
export const txt = (v: unknown) => (v == null ? "" : String(v)).trim();

// ---------- Επικεφαλίδες ----------

/** «Ετικέτα» = κείμενο επικεφαλίδας: ≥ 2 γράμματα, γράμματα ≥ 50% των μη κενών χαρακτήρων, όχι URL (οι αριθμοί, EAN, τιμές και σύνδεσμοι είναι δεδομένα). */
const isLabel = (c: string) => {
  const t = txt(c).replace(/\s+/g, "");
  if (!t || /^(https?:\/\/|www\.)/i.test(t)) return false;
  const letters = (t.match(/\p{L}/gu) ?? []).length;
  return letters >= 2 && letters * 2 >= t.length;
};

/** Επικεφαλίδα: στις πρώτες 30 γραμμές που έχουν μη κενή γραμμή από κάτω, score = πλήθος κελιών-ετικετών (συγχωνευμένος τίτλος με ίδιο κείμενο παντού → 1).
 * Επιλέγεται η ΠΡΩΤΗ γραμμή με score ≥ 0,8 × το καλύτερο· αν κανένα κελί δεν μοιάζει με ετικέτα → 0. */
export function detectHeaderRow(matrix: string[][]): number {
  const filled = (r: string[]) => r.some((c) => txt(c));
  const scores: number[] = [];
  for (let i = 0; i < Math.min(matrix.length, 30); i++) {
    const cells = matrix[i].map(txt).filter(Boolean);
    scores.push(cells.length && matrix.slice(i + 1).some(filled) ? (new Set(cells).size === 1 ? Number(isLabel(cells[0])) : cells.filter(isLabel).length) : 0);
  }
  const best = Math.max(0, ...scores);
  return best > 0 ? scores.findIndex((n) => n >= 0.8 * best) : 0;
}

/** Η προεπισκόπηση στέλνει στον browser κελιά έως τόσους χαρακτήρες (τα μεγαλύτερα κόβονται με «…»). */
export const PREVIEW_CELL = 160;
/**
 * Κλειδί επικεφαλίδας: κανονικοποιημένο και ΜΟΝΟ από τους πρώτους PREVIEW_CELL−1 χαρακτήρες (χωρίς τελικό «…»), ώστε η
 * κομμένη επικεφαλίδα της προεπισκόπησης και η πλήρης του αρχείου να δίνουν το ίδιο κλειδί/υπογραφή.
 */
export const headKey = (h: string) => norm(txt(h).replace(/…$/, "").slice(0, PREVIEW_CELL - 1)).replace(/ /g, "");

/** Υπογραφή συνόλου επικεφαλίδων — ίδια για διαφορετική σειρά, πεζά/κεφαλαία, τόνους και κενά (για να θυμόμαστε αντιστοιχίσεις). */
export function headerSignature(headers: string[]): string {
  return headers.map(headKey).filter(Boolean).sort().join("|");
}

// ---------- CSV ----------

/** Διαχωριστής CSV: το συχνότερο από ; , tab στις πρώτες 10 μη κενές γραμμές (εκτός εισαγωγικών — ένας τίτλος με κόμμα στην αρχή δεν μετρά)· ισοπαλία/τίποτα → κόμμα. */
export function detectDelimiter(text: string): string {
  const t = text.replace(/^\uFEFF/, "");
  const n: Record<string, number> = { ";": 0, ",": 0, "\t": 0 };
  let q = false, lines = 0, filled = false;
  for (const ch of t) {
    if (ch === '"') { q = !q; filled = true; }
    else if (!q && (ch === "\n" || ch === "\r")) { if (filled && ++lines >= 10) break; filled = false; }
    else { if (!q && ch in n) n[ch]++; if (ch.trim()) filled = true; }
  }
  return n[";"] > n[","] && n[";"] >= n["\t"] ? ";" : n["\t"] > n[","] ? "\t" : ",";
}

/** Μικρός parser RFC-4180: εισαγωγικά, "" ως ", αλλαγή γραμμής μέσα σε εισαγωγικά, BOM, CRLF. Κελιά trimmed, ουρά κενών κομμένη, κενή γραμμή → [] (ώστε index = γραμμή Excel − 1). */
export function parseCsv(text: string, delimiter?: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const d = delimiter ?? detectDelimiter(src);
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false, any = false;
  const endCell = () => { row.push(cell.trim()); cell = ""; };
  const endRow = () => { endCell(); while (row.length && !row[row.length - 1]) row.pop(); rows.push(row); row = []; any = false; };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"' && !cell.trim()) { q = true; cell = ""; any = true; }
    else if (ch === d) { endCell(); any = true; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && src[i + 1] === "\n") i++; endRow(); }
    else { cell += ch; any = true; }
  }
  if (any || cell || row.length) endRow(); // τελευταία γραμμή χωρίς newline
  return rows;
}

// ---------- EAN ----------

/** Ψηφίο ελέγχου GS1 (EAN-8/UPC-A/EAN-13/GTIN-14): ίδιος υπολογισμός για κάθε μήκος — τα αριστερά μηδενικά δεν τον αλλάζουν. */
export function gs1Valid(d: string): boolean {
  if (!/^\d{2,}$/.test(d)) return false;
  let sum = 0;
  for (let i = d.length - 2, w = 3; i >= 0; i--, w = 4 - w) sum += Number(d[i]) * w;
  return (10 - (sum % 10)) % 10 === Number(d[d.length - 1]);
}

/** Ένα κελί ως ψηφία, χωρίς τα σκουπίδια του Excel/CSV: «'…», «="…"», κενά/NBSP, παύλες, «,00», χιλιάδες, επιστημονική χωρίς χαμένα ψηφία. */
function eanDigits(v: string): string | null {
  const s = v.trim().replace(/^="(.*)"$/, "$1").replace(/^'/, "").replace(/[\s\u00A0\u202F]/g, "").replace(/(\d)-(?=\d)/g, "$1");
  let m: RegExpExecArray | null;
  if ((m = /^(\d+)(?:[.,]0*)?$/.exec(s))) return m[1];
  // χιλιάδες «5.213.020.000.005» / «5,213,020,000,005» (ίδιο διαχωριστικό, 2+ ομάδες) και προαιρετικά «,00» με το άλλο
  if ((m = /^(\d{1,3}(?:([.,])\d{3}){2,})(?:(?!\2)[.,]0+)?$/.exec(s))) return m[1].replace(/\D/g, "");
  if ((m = /^(\d+)(?:[.,](\d+))?[eE]\+?(\d+)$/.exec(s))) {
    const frac = m[2] ?? "";
    return frac.length === Number(m[3]) ? m[1] + frac : null; // θα χρειαζόταν συμπλήρωση με μηδενικά = χαμένα ψηφία
  }
  return null;
}

/**
 * Έγκυρο EAN/UPC/GTIN ως ψηφία ή null (λάθος ψηφίο ελέγχου = άκυρο). Δέχεται τις μορφές που αφήνει το Excel όταν ΔΕΝ έχουν
 * χαθεί ψηφία (`eanDigits`)· δύο κωδικοί στο ίδιο κελί («… / …», «;», «|», «,» πριν από 8+ ψηφία, 2+ κενά) → ο πρώτος έγκυρος. 9–11 ψηφία =
 * EAN-13/UPC-A που το Excel έχασε τα αριστερά μηδενικά → συμπληρώνεται σε 13. Ποτέ μαντεψιά ψηφίων.
 * Η μορφή που επιστρέφεται είναι αυτή που γράφεται· για σύγκριση/αναζήτηση χρησιμοποίησε το `gtin14`.
 */
export function normEan(v: string): string | null {
  const s = txt(v);
  for (const part of [s, ...s.split(/\s*[/;|]\s*|\s*,\s*(?=\d{8})|\s{2,}|\s+-\s+/)]) {
    const d = eanDigits(part);
    if (d && d.length >= 8 && d.length <= 14 && !/^0+$/.test(d) && gs1Valid(d)) return d.length >= 9 && d.length <= 11 ? d.padStart(13, "0") : d;
  }
  return null;
}

/** Barcode σε επιστημονική μορφή που έχασε ψηφία («5,21302E+12»): τα σημαντικά ψηφία που έμειναν και το πραγματικό μήκος (χωρίς αριστερά μηδενικά). */
export function sciHint(v: string): { digits: string; length: number } | null {
  const m = /^(\d+)(?:[.,](\d+))?[eE]\+?(\d+)$/.exec(txt(v));
  if (!m || normEan(v)) return null;
  const digits = (m[1] + (m[2] ?? "")).replace(/^0+/, ""), length = m[1].replace(/^0+/, "").length + Number(m[3]);
  return digits && digits.length < length ? { digits, length } : null;
}

/** Το έγκυρο EAN `ean` ταιριάζει με τα ψηφία που έμειναν στο χαλασμένο κελί: ίδιο μήκος και, στρογγυλεμένο όπως το Excel στα ίδια σημαντικά ψηφία, ίδιο. */
export function sciCompatible(broken: string, ean: string): boolean {
  const h = sciHint(broken), e = normEan(ean)?.replace(/^0+/, "");
  if (!h || !e || e.length !== h.length) return false;
  // στρογγύλευση μισό-προς-τα-πάνω: το πρώτο ψηφίο που κόπηκε ≥ 5 → +1 (έως 14 ψηφία: ακέραιοι ακριβείς στο Number)
  return Number(e.slice(0, h.digits.length)) + (e[h.digits.length] >= "5" ? 1 : 0) === Number(h.digits);
}

/** Τα EAN της λίστας που ταιριάζουν με το χαλασμένο κελί, ένα ανά GTIN — μόνο όταν βγαίνει ακριβώς ένα είναι ασφαλές να μπει. */
export function sciMatches(broken: string, eans: string[]): string[] {
  const out = new Map<string | null, string>();
  for (const e of eans) if (sciCompatible(broken, e) && !out.has(gtin14(e))) out.set(gtin14(e), normEan(e)!);
  return [...out.values()];
}

/** Κλειδί σύγκρισης EAN: GTIN-14 (αριστερά μηδενικά ως τα 14) — «012345678905», «0012345678905» και «12345678905» είναι το ίδιο. */
export const gtin14 = (v: string | null | undefined): string | null => (v ? normEan(v)?.padStart(14, "0") ?? null : null);

/** Οι μορφές με τις οποίες μπορεί να είναι γραμμένο το ίδιο EAN στο SoftOne (8/12/13/14 ψηφία) — για αναζήτηση με `in`. */
export function eanVariants(v: string | null | undefined): string[] {
  const g = gtin14(v);
  if (!g) return [];
  const s = g.replace(/^0+/, "");
  return [8, 12, 13, 14].filter((n) => n >= s.length).map((n) => s.padStart(n, "0"));
}

/** Ίδιο barcode: ίδιο GTIN-14 όταν και τα δύο είναι έγκυρα EAN, αλλιώς ίδιο κείμενο (trim). */
/** Κλειδί σύγκρισης barcode: GTIN-14 όταν είναι έγκυρο EAN, αλλιώς το ίδιο το κείμενο (προμηθευτές με δικούς τους κωδικούς στη στήλη barcode). */
export const barcodeKey = (v: string | null | undefined): string | null => gtin14(v) ?? (txt(v) || null);

export const sameEan = (a: string | null | undefined, b: string | null | undefined) => {
  const ga = gtin14(a), gb = gtin14(b);
  return ga && gb ? ga === gb : !!a && (a ?? "").trim() === (b ?? "").trim();
};

/**
 * Κελί xlsx που είναι αριθμός (ή τύπος με αριθμητικό αποτέλεσμα) → κείμενο που δεν διαβάζεται λάθος από το parseMoney:
 * ο αριθμός 1.234 (ένα κόμμα διακόσια…) θα έβγαινε «1.234» = χίλια διακόσια τριάντα τέσσερα στον κανόνα χιλιάδων. Γι' αυτό
 * μόνο όταν το String() μοιάζει με «χιλιάδες» (1–3 ψηφία, τελεία, ακριβώς 3 ψηφία) προστίθεται ένα «0» — ίδια αριθμητική τιμή.
 * Ακέραιοι (π.χ. EAN) μένουν ως έχουν. Κείμενο → null (το χειρίζεται το cellText).
 */
export function numCell(v: unknown): string | null {
  const n = typeof v === "number" ? v : v && typeof v === "object" && "result" in v && typeof (v as { result: unknown }).result === "number" ? (v as { result: number }).result : null;
  if (n == null || !Number.isFinite(n)) return null;
  const s = String(n);
  return /^-?\d{1,3}\.\d{3}$/.test(s) ? `${s}0` : s;
}

/** ΠΡΕΠΕΙ να μένει ίδια με το `plain` του supplier-sheet.ts (εκεί είναι server-only): ς→σ, χωρίς τελικό «*», ένα κενό. Αλλιώς το newSpecs θα θεωρεί «νέα» μια ετικέτα που το composeMemo θα αντικαταστήσει. */
export const labelKey = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/ς/g, "σ").replace(/\s*\*\s*$/, "").replace(/\s+/g, " ").trim();

