// Κανονική μορφή τιμών χαρακτηριστικών: ένα «Μαύρο» αντί για Black / ΜΑΥΡΟ / μαύρο, «E» (λατινικό) αντί για «Ε», «50 Hz» αντί
// για «50Hz». Το χρησιμοποιούν τα φίλτρα του eshop (lib/softone/facet-values.ts) όταν υπολογίζουν τις τιμές τους, και η εισαγωγή
// (value-uniform.ts) ΜΟΝΟ για ΝΕΕΣ εγγραφές τιμών (SoftOne και «μόνο στο site»). Τα υπάρχοντα Spec δεν αλλάζουν ποτέ από εδώ — ο
// καθαρισμός τους γίνεται μόνο με ρητή έγκριση.
// Έκθεση: docs/elegxos-timon-xaraktiristikon/. Καθαρή TS, χωρίς βάση/δίκτυο.
import { fold } from "./fold";
import { valueNorm } from "./value-match";

/** Ομάδα συνωνύμων ολόκληρης τιμής. `sure: false` = πρόταση που θέλει απόφαση ανθρώπου, δεν εφαρμόζεται αυτόματα. */
export interface ValueSynonym { canon: string; aliases: string[]; keys?: RegExp; sure: boolean; note?: string }

const COLOUR_KEY = /χρωμ|colou?r/; // σε fold(key)
const COOLING_KEY = /ψυξ/;

export const VALUE_SYNONYMS: ValueSynonym[] = [
  { canon: "Ναι", aliases: ["Yes", "Y", "True", "Υπάρχει"], sure: true },
  { canon: "Όχι", aliases: ["No", "N", "False", "Δεν υπάρχει"], sure: true },
  ...([
    ["Μαύρο", "Black"], ["Λευκό", "White", "Άσπρο"], ["Ασημί", "Silver"], ["Γκρι", "Grey", "Gray"], ["Μπλε", "Blue"],
    ["Κόκκινο", "Red"], ["Πράσινο", "Green"], ["Ροζ", "Pink"], ["Μωβ", "Purple"], ["Χρυσό", "Gold"], ["Κίτρινο", "Yellow"],
    ["Πορτοκαλί", "Orange"], ["Μπεζ", "Beige"], ["Καφέ", "Brown"], ["Inox"],
  ] as string[][]).map(([canon, ...aliases]): ValueSynonym => ({ canon, aliases, keys: COLOUR_KEY, sure: true })),
  // «Συμβατικός» = στατική ψύξη και «Ανοξείδωτο» = Inox: απόφαση χρήστη 4/12/2026
  { canon: "Στατικός", aliases: ["Static", "Στατική", "Στατικής λειτουργίας", "Συμβατικός", "Συμβατική"], keys: COOLING_KEY, sure: true },
  { canon: "Inox", aliases: ["Ανοξείδωτο", "Stainless steel"], keys: COLOUR_KEY, sure: true },
];

// Μονάδες που διορθώνονται με ασφάλεια (κενό + γραφή). Όχι m/M, mb/MB: εκεί η γραφή αλλάζει νόημα (mW ≠ MW).
const UNITS: Record<string, string> = { a: "A", ma: "mA", w: "W", kw: "kW", kwh: "kWh", v: "V", hz: "Hz", khz: "kHz", db: "dB", dba: "dBA", kg: "kg", gr: "gr", cm: "cm", mm: "mm", gb: "GB", tb: "TB", mah: "mAh", btu: "BTU", lt: "lt", bar: "bar", km: "km", μ: "m" };
const UNIT_RE = new RegExp(`(?<![\\p{L}\\d.,])(\\d+(?:[.,]\\d+)?)\\s?(${Object.keys(UNITS).sort((a, b) => b.length - a.length).join("|")})(?![\\p{L}\\d])`, "giu");

// Αριθμός με δεκαδικά ακριβώς πριν από μονάδα («19,0 bar», «6.5 bar», «3,00 kW»).
const UNIT_OUT = [...new Set(Object.values(UNITS))].sort((a, b) => b.length - a.length).join("|");
const DEC_RE = new RegExp(`(?<![\\p{L}\\d.,])(\\d+)[.,](\\d+)(?=\\s(?:${UNIT_OUT})(?![\\p{L}\\d]))`, "gu");
const dec = (m: string, i: string, f: string) => (m.includes(".") && f.length === 3 && i !== "0" ? m : f.replace(/0+$/, "") ? `${i},${f.replace(/0+$/, "")}` : i);
/**
 * Δεκαδικός με κόμμα και χωρίς μηδενικά στο τέλος, μόνο όπου είναι σίγουρα αριθμός: πριν από μονάδα ή σκέτος αριθμός
 * («19,0 bar» → «19 bar», «6.5 bar» → «6,5 bar», «8.5» → «8,5»). Οι χιλιάδες («1.200 W») και οι εκδόσεις («USB 3.0») μένουν.
 * Για τα φίλτρα του eshop, που γράφουν ήδη ελληνικά (κόμμα).
 */
export const decimalComma = (v: string): string => (/^\d+[.,]\d+$/.test(v) ? v.replace(/^(\d+)[.,](\d+)$/, dec) : v.replace(DEC_RE, dec));

/** Χαρακτηριστικό με κλάση ετικέτας ΕΕ (ενεργειακή, κλιματική): τα γράμματα της κλάσης γράφονται λατινικά. */
export const isClassKey = (key: string) => /ενεργειακ|κλιματικη κλαση|energy|^ψυξη$|^θερμανση$/.test(fold(key));
// ομόγλυφα + η ελληνική σειρά της ετικέτας ΕΕ (Α Β Γ Δ Ε ΣΤ Ζ = A–G): «Α έως Ζ» = «A έως G», απόφαση χρήστη 4/12/2026
const GR_LAT: Record<string, string> = { Α: "A", Β: "B", Γ: "C", Δ: "D", Ε: "E", ΣΤ: "F", Ζ: "G", Τ: "T", Ν: "N", Κ: "K" };
const grLat = (t: string) => GR_LAT[t] ?? [...t].map((c) => GR_LAT[c] ?? c).join("");
/** «Ε» → «E», «Α++» → «A++», «Πλύσης Β / Στύψιμο Β» → «… B», «Τ» (κλιματική) → «T»: μόνο αυτόνομα γράμματα 1–2, όχι μέσα σε λέξη.
 * Αν υπάρχει αυτόνομο ελληνικό γράμμα χωρίς λατινικό δίδυμο («Α έως Ζ» του Icecat), η τιμή μένει ως έχει — θέλει απόφαση ανθρώπου. */
const CLASS_TOKEN = /(?<!\p{L})(\p{Lu}{1,2})(?=\+*(?!\p{L}))/gu;
const classLatin = (v: string) =>
  [...v.matchAll(CLASS_TOKEN)].some((m) => /[Α-Ω]/.test(m[1]) && /[Α-Ω]/.test(grLat(m[1]))) ? v : v.replace(CLASS_TOKEN, grLat);

/** Κλειδί ομάδας: ίδιο για παραλλαγές γραφής (τόνοι, κεφαλαία, ελλ./λατ. ομόγλυφα, κενά, «9,0»/«9», «1.200»/«1200», Wi-Fi/WiFi). */
export function variantKey(v: string): string {
  let k = valueNorm(v).replace(/(?<=\p{L})-(?=\p{L})/gu, "").replace(/\s+/g, "");
  if (/\d[.,]\d+[.,]\d/.test(v)) k += `#${v.replace(/[^\d.,]/g, "")}`; // «2.0.2» ≠ «2.2»: το valueNorm τα ενώνει
  const guard = [...v.matchAll(/\d\s?(\p{L}+)/gu)].map((m) => m[1]).filter((u) => /^[mM]|[bB]/.test(u) && !(fold(u) in UNITS));
  return guard.length ? `${k}|${guard.join(",")}` : k; // mW ≠ MW, Mb ≠ MB
}

const tidy = (v: string) => v.replace(/\s+/g, " ").trim();
/** «-», «–», «-/-», «N/A», «NA», «n.a.»: καμία τιμή (απόφαση χρήστη 4/12/2026) — ούτε «Όχι» ούτε «Ναι», το χαρακτηριστικό μένει κενό. */
export const isPlaceholder = (v: string) => /^\s*(?:[-–—]+(?:\s*\/\s*[-–—]+)?|n\s*\/\s*a|n\.?\s*a\.?)\s*$/i.test(v);

export type CanonWhy = "placeholder" | "class-latin" | "class-note" | "synonym" | "unit" | "spacing" | "phrase";
export interface Canon { value: string; why: CanonWhy[]; proposal?: ValueSynonym }

/** Ντετερμινιστική κανονική μορφή μιας τιμής (χωρίς συχνότητες). Τα `sure: false` συνώνυμα δεν εφαρμόζονται, επιστρέφονται ως `proposal`. */
export function canonValue(key: string, value: string): Canon {
  const why: CanonWhy[] = [];
  if (isPlaceholder(value)) return { value: "", why: ["placeholder"] };
  let v = tidy(value);
  if (v !== value) why.push("spacing");
  const fk = fold(key), cls = isClassKey(key);
  if (cls) { const l = classLatin(v); if (l !== v) { v = l; why.push("class-latin"); } }
  // «A-10%», «A+++ (-20%)»: η κλάση της ετικέτας ΕΕ + σημείωση «τόσο % κάτω από το όριο» — μένει η κλάση, όπως στο EPREL
  const note = cls ? v.match(/^([A-G]\+{0,3})\s*\(?\s*[-–]\s*\d{1,2}\s*%\s*\)?$/) : null;
  if (note) { v = note[1]; why.push("class-note"); }
  const vk = variantKey(v);
  let proposal: ValueSynonym | undefined;
  for (const s of cls ? [] : VALUE_SYNONYMS) { // κλιματική κλάση «N» δεν είναι «Όχι»
    if (s.keys && !s.keys.test(fk)) continue;
    if (![s.canon, ...s.aliases].some((a) => variantKey(a) === vk)) continue;
    if (!s.sure) { proposal ??= s; continue; }
    if (s.canon !== v) { v = s.canon; why.push("synonym"); }
    return { value: v, why };
  }
  const ph = v.replace(/(?<![\p{L}])(no|low)\s*-?\s*frost(?![\p{L}])/giu, (_, w: string) => `${w[0].toUpperCase()}${w.slice(1).toLowerCase()} Frost`); // «NoFrost» = «No Frost»
  if (ph !== v) { v = ph; why.push("phrase"); }
  const u = v.replace(UNIT_RE, (_, d: string, unit: string) => `${d} ${UNITS[unit.toLowerCase()]}`);
  if (u !== v) { v = u; why.push("unit"); }
  return proposal ? { value: v, why, proposal } : { value: v, why };
}

const upper = (s: string) => (s.match(/[A-Z]/g) ?? []).length;
const allCapsGreek = (s: string) => (s.match(/[Α-ΩΆ-Ώ]/g) ?? []).length >= 3 && s === s.toUpperCase() && /[Α-Ω]/.test(s);
const hasTones = (s: string) => /[ά-ώΆ-Ώ]/.test(s);

/**
 * Κανονική μορφή για ΜΙΑ ομάδα παραλλαγών (ίδιο `variantKey` μετά το `canonValue`): η συχνότερη μορφή, όχι ελληνικά κεφαλαία
 * («ΑΝΤΛΙΑ» χάνει από «Αντλία»), ισοπαλία → με τόνους. Οι κανόνες (κλάση λατινικά, συνώνυμα, μονάδες) έχουν ήδη εφαρμοστεί.
 */
export function pickCanon(key: string, forms: { value: string; count: number }[]): string {
  const tally = new Map<string, number>();
  for (const f of forms) { const c = canonValue(key, f.value).value; tally.set(c, (tally.get(c) ?? 0) + f.count); }
  return [...tally].sort((a, b) => Number(allCapsGreek(a[0])) - Number(allCapsGreek(b[0])) || b[1] - a[1] || Number(hasTones(b[0])) - Number(hasTones(a[0])) || upper(b[0]) - upper(a[0]) || a[0].localeCompare(b[0], "el"))[0][0];
}

// Σκέτος αριθμός με προαιρετική μονάδα («8,5», «1,59 kg»): εκεί η υποδιαστολή ακολουθεί την πλειοψηφία του χαρακτηριστικού.
// Όχι σε εκδόσεις/σύνθετα («Android 11.0», «f/2.2», «12.000 (3.800-14.200)»).
const PLAIN_NUM = /^\d+([.,])\d{1,2}(?!\d)(\s?[\p{L}]+(\/[\p{L}]+)?)?$/u;
/** Η υποδιαστολή που γράφει η πλειοψηφία των τιμών του χαρακτηριστικού, ή null αν δεν υπάρχουν δεκαδικοί. */
export function decimalMark(forms: { value: string; count: number }[]): "," | "." | null {
  let comma = 0, dot = 0;
  for (const f of forms) { const m = PLAIN_NUM.exec(f.value.trim()); if (m) m[1] === "," ? (comma += f.count) : (dot += f.count); }
  return comma + dot ? (comma >= dot ? "," : ".") : null;
}

/** Ομάδες παραλλαγών ενός χαρακτηριστικού: κάθε τιμή → κανονική μορφή. Μόνο ομάδες με ≥ 2 μορφές ή με τιμή που αλλάζει. */
export function canonGroups(key: string, forms: { value: string; count: number }[]): { canon: string; forms: { value: string; count: number }[] }[] {
  const mark = decimalMark(forms);
  // «10,00 kg» → «10 kg», «6,10» → «6,1»: σκέτος αριθμός χωρίς μηδενικά στο τέλος, με την υποδιαστολή της πλειοψηφίας
  const withMark = (c: string) => (mark && PLAIN_NUM.test(c) ? c.replace(/^(\d+)[.,](\d{1,2})/, (_, i: string, f: string) => (f.replace(/0+$/, "") ? `${i}${mark}${f.replace(/0+$/, "")}` : i)) : c);
  const groups = new Map<string, { value: string; count: number }[]>();
  for (const f of forms) { const k = variantKey(canonValue(key, f.value).value); groups.set(k, [...(groups.get(k) ?? []), f]); }
  return [...groups.values()]
    .map((fs) => ({ canon: withMark(pickCanon(key, fs)), forms: fs.sort((a, b) => b.count - a.count) }))
    .filter((g) => g.forms.length > 1 || g.forms[0].value !== g.canon);
}

// ---- Ναι/Όχι: ΙΔΙΟΣ κανόνας με τα φίλτρα του eshop (lib/softone/facet-values.ts τα παίρνει από εδώ) ----
/** Κανονικοποίηση για τους κανόνες Ναι/Όχι: χωρίς τόνους, πεζά, ς → σ, μόνο γράμματα / ψηφία / «+». */
export const plainText = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/ς/g, "σ").replace(/[^a-z0-9α-ω+]+/g, " ").trim();
// το \b της JavaScript ξέρει μόνο λατινικά: «δεν ακολουθεί γράμμα/ψηφίο». «no» μόνο σκέτο («No Frost» δεν είναι «Όχι»), «Μη διαθέσιμο» = Όχι
const YN_E = "(?![a-zα-ω0-9])";
// μετά το plainText οι κάθετοι γίνονται κενά: «δ/υ» → «δ υ», «N/A» → «n a»
const YES = new RegExp(`^(ναι|yes|υπαρχει|διαθετει|περιλαμβανεται|υποστηριζεται|true)${YN_E}`), NO = new RegExp(`^(οχι|no(?=\\s*(?:$|[,.;(]))|not|none|without|δεν|χωρισ|false|δ ?υ|μη)${YN_E}`);
/** «Ναι» / «Όχι» μόνο όταν το λέει ρητά η τιμή («ΝΑΙ», «Yes», «Δεν υποστηρίζεται», «✓»)· αλλιώς null. */
export const yesNoValue = (v: string): "Ναι" | "Όχι" | null => { if (isPlaceholder(v)) return null; const t = plainText(v); return YES.test(t) || /^[✓✔]/.test(v.trim()) ? "Ναι" : NO.test(t) || /^[✗✘x]$/i.test(v.trim()) ? "Όχι" : null; };
/** Δυνατότητα (WiFi, Smart TV, Bluetooth): «Όχι» μόνο ρητά· κάθε άλλη περιγραφή («BT 5.4», «Google TV») σημαίνει ότι υπάρχει. */
export const presenceValue = (v: string): "Ναι" | "Όχι" | null => isPlaceholder(v) ? null : yesNoValue(v) ?? (/^0+$/.test(v.trim()) ? "Όχι" : /[a-zα-ω0-9]/i.test(v) ? "Ναι" : null);
/** Χαρακτηριστικά «υπάρχει / δεν υπάρχει» από το όνομα — ίδιος κανόνας στα φίλτρα του eshop (facet-values) και στην εισαγωγή. */
export const SMART_NAME = /^smart( tv)?$/, PRESENCE_NAME = /^(wi ?fi|bluetooth|nfc|airplay|chromecast|ασυρματη)/;
export const presenceName = (name: string) => { const t = plainText(name); return SMART_NAME.test(t) || PRESENCE_NAME.test(t); };
/** Χωρίς καμία δική μας τιμή για τεκμήριο: μόνο το ακριβές όνομα («Wi-Fi», όχι «Wi-Fi standard» / «Bluetooth έκδοση»). */
/** Το χαρακτηριστικό «υπάρχει» που ονομάζει ένα όνομα, όπου κι αν είναι μέσα του («Wi-Fi πρότυπα» → «wifi», «Έκδοση bluetooth» → «bluetooth»). */
export const presenceFeature = (name: string): string | null => /(?<![a-zα-ω])(wi ?fi|bluetooth|nfc|airplay|chromecast)(?![a-zα-ω])/.exec(plainText(name))?.[1].replace(" ", "") ?? null;
export const presenceExact = (name: string) => /^(wi ?fi|bluetooth|nfc|airplay|chromecast|smart( tv)?)$/.test(plainText(name));

// ---- Ανάλυση οθόνης: «4K 3840x2160», «3 840 x 2 160 pixels», «FHD (1920 X 1080)» = ίδια pixels, άλλη γραφή ----
const RES_KEY = /αναλυση|resolution/;
const RES_NUM = String.raw`(\d{1,2}[ .,]\d{3}|\d{2,4})`;
const RES_PX = new RegExp(`${RES_NUM}\\s*(?:x|×|\\*|\\?)\\s*${RES_NUM}`, "i");
const RES_WORD: [RegExp, string][] = [
  [/(?<![\p{L}\d])8k(?![\p{L}\d+])/iu, "7680x4320"], [/(?<![\p{L}\d])(4k|uhd|ultra\s?hd)(?![\p{L}\d+])/iu, "3840x2160"],
  [/(?<![\p{L}\d])w?qhd(?![\p{L}\d+])/iu, "2560x1440"], [/(?<![\p{L}\d])(fhd|full\s?hd)(?![\p{L}\d+])/iu, "1920x1080"],
];
/**
 * Τα pixels μιας ανάλυσης οθόνης (μόνο σε χαρακτηριστικό «Ανάλυση…»), μεγάλο × μικρό: με αριθμούς στην τιμή → `sure` (ίδια pixels =
 * μόνο γραφή)· σκέτο «4K» / «Full HD» → `sure: false` (είναι νόημα, όχι γραφή — μόνο πρόταση). «FHD+» δεν είναι «FHD».
 */
/** `px`: μεγάλο × μικρό (για σύγκριση) · `written`: με τη σειρά του κειμένου (για εμφάνιση: ρολόι «240x296» μένει όρθιο). */
export function resolutionOf(key: string, v: string): { px: string; sure: boolean; written?: string } | null {
  if (!RES_KEY.test(fold(key))) return null;
  const m = RES_PX.exec(v);
  if (m) { const n = [m[1], m[2]].map((x) => Number(x.replace(/[ .,]/g, ""))), [a, b] = [...n].sort((x, y) => y - x); return { px: `${a}x${b}`, sure: true, written: `${n[0]}x${n[1]}` }; }
  const w = RES_WORD.find(([re]) => re.test(v));
  return w ? { px: w[1], sure: false } : null;
}
