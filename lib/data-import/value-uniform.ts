// Ενιαίες τιμές για ΝΕΕΣ εγγραφές της εισαγωγής: η τιμή του αρχείου γράφεται με τη μορφή που ήδη χρησιμοποιούμε («BLACK» →
// «Μαύρο», «Ε» → «E»). Ίδια συνάρτηση στην προεπισκόπηση και στην εγγραφή. Τα υπάρχοντα Spec δεν αλλάζουν ποτέ. Καθαρή TS.
import { canonValue, isPlaceholder, pickCanon, presenceExact, presenceName, presenceValue, resolutionOf, variantKey } from "./value-canon";
import { matchValue, valueNorm } from "./value-match";
import { existingKind, isInchCm, type Existing } from "./value-evidence";

/** Χαρακτηριστικό με έως τόσες διαφορετικές δικές μας τιμές = απαριθμητό (ρωτάμε για νέες τιμές)· πάνω από αυτό = ελεύθερο κείμενο. */
export const ENUM_MAX = 40;

/** Απόφαση «Αγνόηση» στον πίνακα «Τιμές»: η τιμή του αρχείου δεν γράφεται (μόνο γι' αυτό το αρχείο — δεν μπαίνει στη μνήμη). */
export const SPEC_VALUE_IGNORE = "∅ αγνόηση";

/** `ours`: σε πόσα δικά μας προϊόντα υπάρχει η τιμή · `chosen`: απόφαση του χρήστη (μνήμη ή αυτό το αρχείο) · `proposal`: αβέβαιο συνώνυμο. */
export interface Uniform { value: string; changed: boolean; isNew: boolean; ours?: number; chosen?: boolean; proposal?: string }

/**
 * Η τιμή που θα γραφτεί: (1) απόφαση του χρήστη (`choice`: valueNorm → τιμή), αλλιώς (2) κανονική μορφή του `value-canon` (μόνο
 * βέβαια συνώνυμα· τα αβέβαια επιστρέφονται ως `proposal`) και (3) η συχνότερη δική μας μορφή της ίδιας τιμής (`pickCanon` πάνω στις
 * υπάρχουσες με ίδιο `variantKey`). Ζεύγος «115 / 292» σε χαρακτηριστικό με ίντσες → «115″». Χωρίς δική μας αντίστοιχη: `isNew`.
 */
// «115 / 292» (ίντσες / εκατοστά) σε χαρακτηριστικό που γράφουμε σε ίντσες («75″»): το πρώτο μέρος με τη δική μας κατάληξη
const PAIR = /^(\d+(?:[.,]\d+)?)\s*(?:["″”]|'')?\s*\/\s*\d+(?:[.,]\d+)?\s*\p{L}*$/u;
const INCH = /^\d+(?:[.,]\d+)?(\s*(?:["″”]|''|ιντσ\p{L}*|ίντσ\p{L}*))$/iu;
// μόνο αν οι δικές μας είναι κυρίως ίντσες και το ζεύγος είναι ίντσες / εκατοστά (λόγος 2,54) — ίδιος κανόνας με το valueEvidence
function firstPart(key: string, v: string, existing: Existing): string {
  const m = PAIR.exec(v), suffix = m && isInchCm(v) && existingKind(existing, key).kind === "num:″" && [...existing].sort((a, b) => b.count - a.count).map((e) => INCH.exec(e.value)?.[1]).find(Boolean);
  return m && suffix ? `${m[1]}${suffix}` : v;
}

export function uniformValue(key: string, raw: string, existing: Existing, choice: Record<string, string> = {}): Uniform {
  const v = raw.trim(), c = canonValue(key, firstPart(key, v, existing));
  const pick = choice[valueNorm(v)] ?? choice[valueNorm(c.value)];
  if (pick !== undefined) return { value: pick, changed: pick !== v, isNew: false, chosen: true };
  const ours = (xs: Existing) => xs.reduce((n, e) => n + e.count, 0);
  const snap = (xs: Existing): Uniform => { const value = pickCanon(key, xs); return { value, changed: value !== v, isNew: false, ours: ours(xs) }; };
  // χαρακτηριστικό Ναι/Όχι (≥ 80 % των δικών μας, ή όνομα «Smart TV», «Bluetooth»… όπως στα φίλτρα του eshop): περιγραφή
  // («Google TV») = υπάρχει → «Ναι», αρνητικό → «Όχι». Με όνομα μόνο: χρειάζεται το μισό των δικών μας να είναι Ναι/Όχι, ή καμία δική μας τιμή και ακριβές όνομα («Wi-Fi», όχι «Wi-Fi standard»),
  // αλλιώς ένα «Bluetooth» με εκδόσεις («5.3») θα γινόταν «Ναι».
  if (c.value !== "Ναι" && c.value !== "Όχι" && isYesNoTarget(key, existing)) {
    const yn = presenceValue(v), xs = yn ? existing.filter((e) => canonValue(key, e.value).value === yn) : [];
    if (yn) return xs.length ? snap(xs) : { value: yn, changed: true, isNew: false, ours: 0 };
  }
  // ανάλυση οθόνης με pixels: ίδια pixels σε όποια γραφή → η συχνότερη δική μας γραφή (μόνο γραφή, άρα βέβαιο)
  const res = resolutionOf(key, v), pxAny = res ? existing.filter((e) => resolutionOf(key, e.value)?.px === res.px) : [];
  const samePx = pxAny.filter((e) => resolutionOf(key, e.value)!.sure);
  if (res?.sure && samePx.length) return snap(samePx);
  const vk = variantKey(c.value);
  const same = existing.filter((e) => variantKey(canonValue(key, e.value).value) === vk);
  if (same.length) return snap(same);
  // σκέτο «4K» / «Full HD», ή pixels απέναντι σε δική μας λέξη («4K UHD»): νόημα, όχι γραφή — μόνο πρόταση
  const proposal = c.proposal?.canon ?? (pxAny.length ? pickCanon(key, pxAny) : undefined);
  // νέα ανάλυση με pixels: όλες οι γραφές του αρχείου («FHD (1920 X 1080)», «1920*1080») → μία τιμή «1920x1080» (σειρά του κειμένου)
  const value = res?.written ?? c.value;
  return { value, changed: value !== v, isNew: true, ...(proposal ? { proposal } : {}) };
}

/** Χαρακτηριστικό «υπάρχει / δεν υπάρχει» (ίδιος κανόνας στην εγγραφή και στις προτάσεις «υπάρχει τιμή → Ναι»). */
export const isYesNoTarget = (key: string, existing: Existing) => {
  const share = yesNoShare(key, existing);
  return share >= YESNO_MIN || (presenceName(key) && share >= NAME_MIN) || (!existing.length && presenceExact(key));
};
/** Από τόσο μερίδιο Ναι/Όχι στις δικές μας τιμές και πάνω, το χαρακτηριστικό είναι «υπάρχει / δεν υπάρχει». */
const YESNO_MIN = 0.8;
/** Με όνομα «υπάρχει» («Smart TV», «Bluetooth»): αρκεί το μισό των δικών μας να είναι Ναι/Όχι — «Bluetooth» με κυρίως εκδόσεις μένει τιμή. */
const NAME_MIN = 0.5;
const yesNoShare = (key: string, existing: Existing) => {
  let yn = 0, all = 0;
  for (const e of existing) { all += e.count; const c = canonValue(key, e.value).value; if (c === "Ναι" || c === "Όχι") yn += e.count; }
  return all ? yn / all : 0;
};

/**
 * Η τιμή που γράφεται σε χαρακτηριστικό του SoftOne: `uniformValue` και μετά, αν έχει επιλογές, το ακριβές κείμενο της επιλογής
 * (`unmatched`: καμία επιλογή δεν ταιριάζει — γράφεται όπως είναι). ΙΔΙΑ συνάρτηση στην εγγραφή, στο «τι θα γραφτεί» και στις «Τιμές».
 */
export function specWrite(key: string, raw: string, existing: Existing, choice: Record<string, string> = {}, options: string[] = []): Uniform & { unmatched?: boolean; ignored?: boolean } {
  const u = uniformValue(key, raw, existing, choice);
  if (u.value === SPEC_VALUE_IGNORE || isPlaceholder(raw)) return { value: "", changed: true, isNew: false, chosen: true, ignored: true };
  if (!options.length) return u;
  const m = matchValue(u.value, options, choice);
  return m.option == null ? { ...u, unmatched: true } : { ...u, value: m.option, changed: m.option !== raw.trim(), isNew: false };
}

export interface ValueChanges {
  /** τιμές του αρχείου που γράφονται αλλιώς, ομαδοποιημένες ανά τελική μορφή (`ours` = 0: νέα μορφή) */
  conversions: { to: string; from: string[]; ours: number }[];
  /** νέες τιμές σε απαριθμητό χαρακτηριστικό χωρίς απόφαση: «Δέξου ως νέα» / «Σε υπάρχουσα…» (`norm` = κλειδί της απόφασης) */
  fresh: { value: string; norm: string; proposal?: string; ignored?: boolean }[];
}
/** Για τον πίνακα «Τιμές»: τι αλλάζει στα δείγματα ενός χαρακτηριστικού. `distinct` = πόσες διαφορετικές δικές μας τιμές έχει (0 = καμία: δεν ρωτάμε). */
export function valueChanges(key: string, samples: string[], existing: Existing, choice: Record<string, string>, distinct: number, options: string[] = []): ValueChanges {
  const conv = new Map<string, { to: string; from: string[]; ours: number }>(), fresh = new Map<string, ValueChanges["fresh"][number]>();
  for (const s of new Set(samples.map((x) => x.trim()).filter(Boolean))) {
    const u = specWrite(key, s, existing, choice, options);
    // αγνοημένη: μένει στις «νέες τιμές» (με το κλειδί χωρίς την απόφαση) ώστε να αλλάζει γνώμη ο χρήστης
    if (u.ignored) { const b = specWrite(key, s, existing, {}, options); if (!fresh.has(b.value)) fresh.set(b.value, { value: b.value, norm: valueNorm(b.value), ignored: true }); continue; }
    if (u.changed) { const x = conv.get(u.value) ?? { to: u.value, from: [], ours: u.ours ?? 0 }; x.from.push(s); conv.set(u.value, x); }
    if (u.isNew && distinct > 0 && distinct <= ENUM_MAX && !fresh.has(u.value)) fresh.set(u.value, { value: u.value, norm: valueNorm(u.value), ...(u.proposal ? { proposal: u.proposal } : {}) });
  }
  return { conversions: [...conv.values()].sort((a, b) => b.ours - a.ours), fresh: [...fresh.values()] };
}
