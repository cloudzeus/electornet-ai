// Τεκμήριο από τις ΤΙΜΕΣ για την αντιστοίχιση ετικέτας → χαρακτηριστικό: μοιάζουν οι τιμές του αρχείου με όσες γράφουμε ήδη;
// Τοπικά, χωρίς AI και χωρίς δίκτυο. Το όνομα (label-match) μένει η βάση· οι τιμές ανεβάζουν ή ρίχνουν τη βεβαιότητα. Καθαρή TS.
import { fold } from "./fold";
import { canonValue, variantKey } from "./value-canon";
import { nameNear, type MatchHow } from "./label-match";

/** Οι δικές μας τιμές ενός χαρακτηριστικού, με πόσα προϊόντα τις έχουν. */
export type Existing = { value: string; count: number }[];
/** `generic`: ταιριάζει μόνο το είδος Ναι/Όχι — ισχύει για δεκάδες χαρακτηριστικά, δεν αρκεί μόνο του. */
export interface Evidence { score: number; reason: string; transform?: string; generic?: boolean; /** πόσες ΔΙΑΦΟΡΕΤΙΚΕΣ τιμές του αρχείου υπάρχουν και σε εμάς */ hits?: number }

const FAMILY: [RegExp, string][] = [
  [/^(hz|khz|mhz|ghz)$/, "Hz"], [/^(w|kw|watt)$/, "W"], [/^(mb|gb|tb)$/, "GB"], [/^(g|gr|kg|κιλα)$/, "kg"],
  [/^("|″|”|''|inch|inches|ιντσ\p{L}*)$/u, "″"], [/^(mm|cm|m|εκ)$/, "cm"], [/^mah$/, "mAh"], [/^v$/, "V"], [/^(lt|l|λιτρα)$/, "lt"],
  [/^(db|dba)$/, "dB"], [/^btu$/, "BTU"],
];
const NUM = /^(\d+(?:[.,]\d+)?)\s*(["″”]|''|\p{L}+)?\.?$/u;
const PAIR = /^\d+(?:[.,]\d+)?\s*(?:["″”]|''|\p{L}+)?\s*\/\s*\d+(?:[.,]\d+)?\s*\p{L}*$/u;

/** Το είδος μιας τιμής: «yesno», «num:GB» (αριθμός + οικογένεια μονάδας), «num:» (σκέτος), «pair», «word». */
function kindOf(key: string, v: string): string {
  const c = canonValue(key, v).value;
  if (c === "Ναι" || c === "Όχι") return "yesno";
  const t = v.trim();
  if (PAIR.test(t)) return "pair";
  const m = NUM.exec(t);
  if (!m) return "word";
  const u = fold(m[2] ?? "");
  return `num:${u ? FAMILY.find(([re]) => re.test(u))?.[1] ?? `?${u}` : ""}`;
}

/** Τιμή-λέξη («Bluetooth», «Ασύρματη») — όχι αριθμός, ζεύγος, Ναι/Όχι ή κενό (N/A, «-»): μόνο τέτοιες κουβαλούν νόημα για τον έλεγχο νοήματος. */
export const isWordValue = (v: string) => kindOf("", v) === "word" && /\p{L}{2}/u.test(v) && !/^(n\/?a|none|κανεν\p{L}*|δεν υπαρχει)$/u.test(fold(v.trim()));

/** Το συχνότερο είδος (με βάρος) και το μερίδιό του. */
function dominant(items: { kind: string; w: number }[]): { kind: string; share: number } {
  const t = new Map<string, number>();
  let all = 0;
  for (const i of items) { t.set(i.kind, (t.get(i.kind) ?? 0) + i.w); all += i.w; }
  const [kind, w] = [...t].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  return { kind, share: all ? w / all : 0 };
}

const norm = (key: string, v: string) => variantKey(canonValue(key, v).value);
/** Σκέτος μικρός ακέραιος («2», «6», «8»): μετρά πράγματα (ηχεία, θύρες) — ποτέ τεκμήριο από μόνος του. */
const bareInt = (s: string) => /^\d{1,3}$/.test(s.trim());
// κλίμακα ανά μονάδα: 1,1 GHz ≠ 50 Hz, 1 TB = 1024 GB — η σύγκριση γίνεται στη βασική μονάδα της οικογένειας
const SCALE: Record<string, number> = { khz: 1e3, mhz: 1e6, ghz: 1e9, kw: 1e3, tb: 1024, mb: 1 / 1024, g: 1e-3, gr: 1e-3, mm: 0.1, m: 100 };
/** «1 TB» → «GB:1024», «1,1 GHz» → «Hz:1100000000»· όχι αριθμός με γνωστή μονάδα → null. */
function baseOf(v: string): string | null {
  const m = NUM.exec(v.trim()), u = fold(m?.[2] ?? ""), fam = u ? FAMILY.find(([re]) => re.test(u))?.[1] : undefined;
  return m && fam ? `${fam}:${Math.round(num(m[1]) * (SCALE[u] ?? 1) * 1e6) / 1e6}` : null;
}
const num = (x: string) => Number(x.replace(",", "."));
const PAIR_NUMS = /^(\d+(?:[.,]\d+)?)\s*(["″”]|''|\p{L}+)?\s*\/\s*(\d+(?:[.,]\d+)?)/u;
/** Ετικέτα ή τιμές με μονάδα μάζας («Βάρος», «Weight», kg, gr): ποτέ σε ίντσες ή μήκος. */
const MASS = /(^|[^\p{L}])(kg|kgr|gr|κιλα|βαρο\p{L}*|weight)([^\p{L}]|$)/u;
// σκέτο «g» μόνο πεζό και ως λέξη («250 g», «σε g») — όχι «5G» / «4G LTE»
const GRAM = /(^|[\s\d(])g([^\p{L}]|$)/u;
const massText = (t: string) => MASS.test(fold(t)) || GRAM.test(t);
const isMass = (label: string, S: string[]) => massText(label) || S.filter(massText).length * 2 > S.length;
/** «115 / 292»: το δεύτερο ≈ 2,54 × το πρώτο (±3 %) στα περισσότερα δείγματα = ίντσες / εκατοστά. */
export const isInchCm = (s: string) => { const m = PAIR_NUMS.exec(s.trim()); return !!m && num(m[1]) > 0 && Math.abs(num(m[3]) / num(m[1]) / 2.54 - 1) <= 0.03; };
const inchCmShare = (S: string[]) => S.filter(isInchCm).length / S.length;
/** Το κυρίαρχο είδος των δικών μας τιμών («yesno», «num:″», …) — για στόχους Ναι/Όχι και για τη μετατροπή σε ίντσες. */
export const existingKind = (existing: Existing, key: string) => dominant(existing.map((e) => ({ kind: kindOf(key, e.value), w: e.count })));

/**
 * Πόσο μοιάζουν τα δείγματα μιας ετικέτας (έως 30 διαφορετικά) με τις τιμές ενός δικού μας χαρακτηριστικού (`key` = όνομά του):
 * κοινές τιμές μετά την κανονικοποίηση (E/Ε, Ναι/ΝΑΙ/Yes, Black/Μαύρο, «50Hz»/«50 Hz») → 0,5–1· αλλιώς ίδιο είδος τιμής (αριθμός
 * στην ίδια οικογένεια μονάδας) → 0,65· «115 / 292» προς ίντσες → μετατροπή (πρώτο μέρος) → 0,7. Τίποτα από αυτά → 0.
 */
export function valueEvidence(samples: string[], existing: Existing, key: string, label = ""): Evidence {
  const S = [...new Set(samples.map((s) => s.trim()).filter(Boolean))].slice(0, 30);
  if (!S.length || !existing.length) return { score: 0, reason: "" };
  const theirs = existingKind(existing, key);
  if ((theirs.kind === "num:″" || theirs.kind === "num:cm") && isMass(label, S)) return { score: 0, reason: "" };
  const ours = new Set(existing.map((e) => norm(key, e.value)));
  const same = S.filter((s) => !bareInt(s) && ours.has(norm(key, s))).length;
  const mine = dominant(S.map((s) => ({ kind: kindOf(key, s), w: 1 })));
  const yesno = mine.kind === "yesno" && theirs.kind === "yesno";
  if (same) {
    const score = 0.5 + 0.5 * (same / S.length);
    return yesno ? { score, reason: "ίδιο είδος τιμής: Ναι/Όχι", generic: true } : { score, reason: `οι τιμές μοιάζουν με τις δικές μας (${same} από ${S.length})`, hits: same };
  }
  if (mine.share < 0.6 || theirs.share < 0.6) return { score: 0, reason: "" };
  if (yesno) return { score: 0.7, reason: "ίδιο είδος τιμής: Ναι/Όχι", generic: true };
  const unit = theirs.kind.slice(4);
  // ίδια μονάδα ΚΑΙ πραγματική επικάλυψη στη βασική μονάδα (όχι μόνο «ίδια οικογένεια»: GHz ≠ Hz, kHz ≠ Hz)
  if (mine.kind === theirs.kind && mine.kind.startsWith("num:") && unit && !unit.startsWith("?")) {
    const base = new Set(existing.map((e) => baseOf(e.value)).filter(Boolean)), hits = S.filter((s) => { const b = baseOf(s); return b && base.has(b); }).length;
    if (hits) return { score: 0.65, reason: `ίδιο είδος τιμής: αριθμός σε ${unit}`, hits };
  }
  // ζεύγος → ίντσες μόνο αν είναι ίντσες / εκατοστά (λόγος 2,54)· αλλιώς (π.χ. βάρος καθαρό / μικτό) τίποτα
  if (mine.kind === "pair" && theirs.kind === "num:″" && inchCmShare(S) >= 0.6)
    return { score: 0.9, reason: "ίντσες / εκατοστά (το δεύτερο ≈ 2,54 × το πρώτο)", transform: "παίρνουμε το πρώτο μέρος (ίντσες)" };
  return { score: 0, reason: "" };
}

/**
 * Ίδια μονάδα ΣΤΗΝ ΙΔΙΑ ΚΛΙΜΑΚΑ (Hz με Hz — όχι GHz/kHz με Hz) στα δείγματα και στις δικές μας τιμές, χωρίς να χρειάζεται κοινή τιμή·
 * μόνο μαζί με όνομα που μοιάζει (decideMatches). Επιστρέφει τη μονάδα ή null.
 */
function sameUnit(samples: string[], existing: Existing, key: string): string | null {
  const S = [...new Set(samples.map((s) => s.trim()).filter(Boolean))].slice(0, 30);
  if (!S.length || !existing.length) return null;
  const mine = dominant(S.map((s) => ({ kind: kindOf(key, s), w: 1 }))), theirs = existingKind(existing, key), unit = theirs.kind.slice(4);
  if (mine.kind !== theirs.kind || !mine.kind.startsWith("num:") || !unit || unit.startsWith("?") || mine.share < 0.6 || theirs.share < 0.6) return null;
  const scale = (xs: { v: string; w: number }[]) => dominant(xs.filter((x) => kindOf(key, x.v) === mine.kind).map((x) => ({ kind: String(SCALE[fold(NUM.exec(x.v.trim())?.[2] ?? "")] ?? 1), w: x.w }))).kind;
  return scale(S.map((v) => ({ v, w: 1 }))) === scale(existing.map((e) => ({ v: e.value, w: e.count }))) ? unit : null;
}

/** Ετικέτα με την πρόταση του ονόματος (`matchLabels`). */
export interface EvidenceLabel { label: string; count: number; samples: string[]; key: string | null; how: MatchHow }
/** `value` = πρόταση μόνο από τις τιμές (χωρίς ταίριασμα ονόματος) · `rag` = παρόμοια προηγούμενη απόφαση του χρήστη (μνήμη RAG) · `meaning` = έλεγχος νοήματος (`meaningSuggestions`). */
export type DecidedHow = MatchHow | "value" | "rag" | "meaning";
export interface Decided { key: string | null; how: DecidedHow; sure: boolean; evidence?: Evidence }

const SURE = 0.7, VALUE_ONLY = 0.6, CLOSE = 0.15, MARGIN = 0.05, STRONG = 0.85;

/**
 * Όνομα + τιμές → τελική πρόταση ανά ετικέτα. Μνήμη / ίδιο όνομα / alias: βέβαια. Συνώνυμο / παρόμοιο: βέβαια ΜΟΝΟ με ισχυρό
 * τεκμήριο τιμών (≥ 0,7, όχι σκέτο Ναι/Όχι) και καμία άλλη ετικέτα για τον ίδιο στόχο σε απόσταση 0,15. Χωρίς όνομα: τεκμήριο
 * τιμών ≥ 0,6 (όχι Ναι/Όχι, με σαφή πρώτο στόχο) → πρόταση «value». Οι προτάσεις δεν εφαρμόζονται ποτέ χωρίς έγκριση.
 */
export function decideMatches(labels: EvidenceLabel[], targets: { key: string; name: string; existing: Existing }[]): Decided[] {
  const ev = labels.map((l) => new Map(targets.filter((t) => t.existing.length).map((t) => {
    const e = valueEvidence(l.samples, t.existing, t.name, l.label);
    // όνομα που μοιάζει + ίδια μονάδα στην ίδια κλίμακα, χωρίς κοινή τιμή («120 HZ» ↔ μόνο «50 Hz» δικά μας): πρόταση, όχι βέβαιο
    const u = e.score === 0 && nameNear(l.label, t.name) ? sameUnit(l.samples, t.existing, t.name) : null;
    return [t.key, u ? { score: VALUE_ONLY, reason: `όνομα που μοιάζει, ίδια μονάδα (${u})`, hits: 1 } : e];
  })));
  const yesno = new Set(targets.filter((t) => t.existing.length && existingKind(t.existing, t.name).kind === "yesno").map((t) => t.key));
  const nameOf = new Map(targets.map((t) => [t.key, t.name]));
  const valueOnly = (i: number): Decided => {
    // μόνο από τις τιμές: χρειάζονται ≥ 2 διαφορετικές κοινές τιμές — μία σταθερά («50 Hz» του ρεύματος) δεν αρκεί· ΕΚΤΟΣ αν μοιάζει
    // και το όνομα (όνομα + τιμή: «Ρυθμός ανανέωσης οθόνης» «120 HZ» → «Ρυθμός Ανανέωσης Εικόνας»)
    const best = [...ev[i]].filter(([k, e]) => !e.generic && e.score > 0 && ((e.hits ?? 2) >= 2 || nameNear(labels[i].label, nameOf.get(k) ?? ""))).sort((a, b) => b[1].score - a[1].score);
    return best[0] && best[0][1].score >= VALUE_ONLY && (!best[1] || best[0][1].score - best[1][1].score >= MARGIN - 1e-9)
      ? { key: best[0][0], how: "value", sure: false, evidence: best[0][1] } : { key: null, how: "none", sure: false };
  };
  const first: Decided[] = labels.map((l, i) => {
    if (l.how === "none") return valueOnly(i);
    if (!l.key) return { key: l.key, how: l.how, sure: true }; // μνήμη «αγνόηση»
    const e = ev[i].get(l.key), sure = l.how === "memory" || l.how === "exact" || l.how === "alias";
    if (!sure && (l.how === "similar" || l.how === "synonym")) {
      // στόχος Ναι/Όχι από ετικέτα με άλλου είδους τιμές («USB» «1x 3.0») · ή ισχυρό τεκμήριο τιμών για ΑΛΛΟΝ στόχο (ίντσες / εκατοστά)
      if (yesno.has(l.key) && !(e && e.score > 0)) return valueOnly(i);
      const v = valueOnly(i);
      if (v.key && v.key !== l.key && v.evidence!.score >= STRONG && (e?.score ?? 0) < VALUE_ONLY) return v;
    }
    return { key: l.key, how: l.how, sure, ...(e && e.score > 0 ? { evidence: e } : {}) };
  });
  return first.map((d, i) => {
    if (d.sure || (d.how !== "synonym" && d.how !== "similar") || !d.evidence || d.evidence.generic || d.evidence.score < SURE) return d;
    const rival = first.some((o, j) => j !== i && o.key === d.key && (ev[j].get(d.key!)?.score ?? 0) >= d.evidence!.score - CLOSE);
    return rival ? d : { ...d, sure: true };
  });
}
