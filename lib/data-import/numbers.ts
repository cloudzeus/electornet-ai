// Αριθμοί-κείμενο με μορφή ανά στήλη (ελληνική 1.234,50 ή αγγλική 1,234.50) και διαστάσεις «a x b x c». Καθαρή TS.

export type NumFormat = "el" | "en"; // el: 1.234,50 · en: 1,234.50

/** Μόνο ψηφία και διαχωριστές (νόμισμα, μονάδες, κενά φεύγουν). */
const digits = (s: string) => String(s ?? "").replace(/[^\d.,-]/g, "");
/** «1.234» / «12,500» / «1.234.567»: ένας διαχωριστής με ομάδες ακριβώς 3 ψηφίων — μπορεί να είναι χιλιάδες ή υποδιαστολή. */
const AMBIGUOUS = /^-?\d{1,3}([.,])\d{3}(\1\d{3})*$/;

/** Ποσό με ΕΝΑΝ διαχωριστή και ακριβώς 3 ψηφία μετά («1.299», «1,299»): χιλιάδες ή υποδιαστολή — δεν αποφασίζεται σιωπηλά. */
export const ambiguousAmount = (s: string): boolean => /^-?\d{1,3}[.,]\d{3}$/.test(digits(s));

/**
 * Μέγεθος με μονάδα (βάρος, διαστάσεις — όχι ποσά): ΕΝΑΣ διαχωριστής είναι πάντα υποδιαστολή («2,350 kg» = 2,35, «1.009 kg»
 * = 1,009· χιλιάδες κιλών δεν υπάρχουν)· με δύο, ο τελευταίος. Χωρίς αριθμό → null.
 */
export function parseMeasure(s: string): number | null {
  const d = digits(s);
  return /^\d+[.,]\d+$/.test(d) ? Number(d.replace(",", ".")) : parseNumber(s, "en");
}

/** Ψήφος ενός δείγματος: "el"/"en" όταν είναι σαφές, null όταν δεν λέει τίποτα («80», «1.234»). */
export function numVote(s: string): NumFormat | null {
  const d = digits(s), dot = d.lastIndexOf("."), comma = d.lastIndexOf(",");
  if (dot < 0 && comma < 0) return null;
  if (dot >= 0 && comma >= 0) return comma > dot ? "el" : "en";
  if (AMBIGUOUS.test(d)) return null;
  return comma >= 0 ? "el" : "en";
}

/** Η μορφή της στήλης από τις σαφείς ψήφους· ισοπαλία ή καμία ψήφος → "el" (ελληνικά αρχεία, ίδιο με τον κανόνα χιλιάδων του parseMoney). */
export function detectNumFormat(samples: string[]): NumFormat {
  let el = 0, en = 0;
  for (const s of samples) { const v = numVote(s); if (v === "el") el++; else if (v === "en") en++; }
  return en > el ? "en" : "el";
}

/**
 * Αριθμός από κείμενο. Με δύο διαχωριστές ο τελευταίος είναι η υποδιαστολή· με έναν, η μορφή αποφασίζει ΜΟΝΟ στα αμφίσημα
 * («1.250» = 1250 στο el, 1,25 στο en)· «3.10» ή «111,22» δεν μπορεί να είναι χιλιάδες σε καμία μορφή. Χωρίς αριθμό → null.
 */
export function parseNumber(s: string, f: NumFormat): number | null {
  let d = digits(s);
  if (!/\d/.test(d)) return null;
  const dot = d.lastIndexOf("."), comma = d.lastIndexOf(",");
  let dec: string | null;
  if (dot >= 0 && comma >= 0) dec = comma > dot ? "," : ".";
  else if (dot < 0 && comma < 0) dec = null;
  else if (AMBIGUOUS.test(d)) dec = f === "el" ? "," : "."; // f=el: η τελεία είναι χιλιάδες, f=en: το κόμμα
  else dec = comma >= 0 ? "," : ".";
  if (dec) { const thou = dec === "," ? "." : ","; d = d.split(thou).join(""); if (d.split(dec).length > 2) return null; d = d.replace(dec, "."); }
  const n = Number(d);
  return d && Number.isFinite(n) ? n : null;
}

/** Αυστηρό «a x b x c [μονάδα]» για όλο το κελί — για την αναγνώριση στήλης (guessFromValues). */
export const DIMS = /^\s*(\d+(?:[.,]\d+)?)\s*[x×X*]\s*(\d+(?:[.,]\d+)?)\s*[x×X*]\s*(\d+(?:[.,]\d+)?)\s*(?:cm|mm|m|εκ\.?|χιλ\.?)?\s*$/u;

export type Axis = "w" | "h" | "d";
const NUM = String.raw`\d+(?:[.,]\d+)?`, TAG = String.raw`\s*(?:\(\s*(\p{L})\s*\))?\s*`;
const TRIPLE = new RegExp(`(${NUM})${TAG}[x×X*]\\s*(${NUM})${TAG}[x×X*]\\s*(${NUM})${TAG}`, "gu");
// Π(λάτος)/W → w · Υ(ψος)/H → h · Β(άθος)/Μ(ήκος)/D/L → d
const AXIS: Record<string, Axis> = { w: "w", π: "w", h: "h", υ: "h", d: "d", l: "d", β: "d", μ: "d" };
const axes = (letters: string[]): Axis[] | null => {
  const a = letters.map((x) => AXIS[x.toLowerCase()]);
  return a.length === 3 && new Set(a).size === 3 && a.every(Boolean) ? a : null;
};

/**
 * Διαστάσεις από κείμενο: «10.6 x 9.4 x 15.8», «60×85×60 cm», «120 x 80 x 30mm (ΠxΥxΒ).», «35.2(W)x20.1(D)x40.5(H) mm».
 * `order`: η σειρά αξόνων όταν το κείμενο τη λέει (γράμματα δίπλα στους αριθμούς ή «(L x W x H)»), αλλιώς null.
 * Δύο τριάδες («με τη βάση, χωρίς τη βάση», «Earbuds … / Charging case …») → null: δεν διαλέγουμε μόνοι μας.
 */
export function parseDims(s: string, /** π.χ. η ετικέτα «Διαστάσεις (HxWxD, mm)»: μόνο για σειρά αξόνων και μονάδα */ context = ""): { dims: [number, number, number]; order: Axis[] | null; unit: "mm" | "cm" | null } | null {
  const v = String(s ?? ""), all = [...v.matchAll(TRIPLE)], t = `${v} ${context}`;
  if (all.length !== 1) return null;
  const m = all[0], dims = [m[1], m[3], m[5]].map((x) => Number(x.replace(",", "."))) as [number, number, number];
  const hint = /(?<!\p{L})(\p{L})\s*[x×X*]\s*(\p{L})\s*[x×X*]\s*(\p{L})(?!\p{L})/u.exec(t);
  const order = (m[2] && m[4] && m[6] ? axes([m[2], m[4], m[6]]) : null) ?? (hint ? axes([hint[1], hint[2], hint[3]]) : null);
  return { dims, order, unit: /mm|χιλ/i.test(t) ? "mm" : /cm|εκ/i.test(t) ? "cm" : null };
}
