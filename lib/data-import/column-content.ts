// Τι λέει το περιεχόμενο μιας στήλης (όχι η επικεφαλίδα): επανάληψη άλλης στήλης, μήκος και γλώσσα κειμένου, ποικιλία τιμών. Καθαρή TS.
import { fold } from "./fold";

/** Σύνοψη στήλης: γεμάτα κελιά, διαφορετικές τιμές, μέσο μήκος (χαρακτήρες), μερίδιο ελληνικών στα γράμματα (0–1). */
export interface ColProfile { filled: number; distinct: number; meanLen: number; greek: number }

// Ελληνικά (βασικά + πολυτονικά) με κωδικό χαρακτήρα, όχι Unicode regex ανά χαρακτήρα (10.000 γραμμές × 90 στήλες)
const isGreek = (c: number) => (c >= 0x370 && c <= 0x3ff) || (c >= 0x1f00 && c <= 0x1fff);
const isLatin = (c: number) => ((c | 32) >= 97 && (c | 32) <= 122) || (c >= 0xc0 && c <= 0x24f);
export function columnProfile(values: string[]): ColProfile {
  const v = values.map((x) => String(x ?? "").trim()).filter(Boolean);
  let len = 0, gr = 0, letters = 0;
  for (const s of v) len += s.length;
  // γλώσσα από έως 2.000 κελιά σε ίσα διαστήματα: αρκεί για μερίδιο, κρατά το φύλλο των 10.000 γραμμών γρήγορο
  const step = Math.max(1, Math.ceil(v.length / 2000));
  for (let j = 0; j < v.length; j += step) {
    const s = v[j];
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (isGreek(c)) { gr++; letters++; } else if (isLatin(c)) letters++; }
  }
  return { filled: v.length, distinct: new Set(v).size, meanLen: v.length ? Math.round(len / v.length) : 0, greek: letters ? gr / letters : 0 };
}

/** Κλειδί σύγκρισης κελιού (χωρίς πεζά/τόνους/σημεία στίξης) — υπολόγισέ το μία φορά ανά στήλη και δώσ' το στο `sameShareKeys`. */
export const sameKey = (s: string) => fold(String(s ?? "")).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Όπως το `sameShare`, με έτοιμα κλειδιά (`sameKey`). */
export function sameShareKeys(a: string[], b: string[]): number {
  let n = 0, same = 0;
  for (let i = 0; i < a.length; i++) { if (!a[i]) continue; n++; if (a[i] === b[i]) same++; }
  return n ? same / n : 0;
}
/** Σε πόσες από τις γραμμές όπου η `a` έχει τιμή, η `b` έχει την ίδια (χωρίς πεζά/τόνους/σημεία στίξης). */
export const sameShare = (a: string[], b: string[]): number => sameShareKeys(a.map(sameKey), a.map((_, i) => sameKey(b[i] ?? "")));

export type ContentRule = "same-name" | "greek-text" | "english-copy" | "codes" | "brands" | "short-desc";
/** Εύρημα: στόχος, μία πρόταση στα ελληνικά, «μετρητής» 0–1 για τη μπάρα, βέβαιη ή πρόταση. */
export interface ContentFinding { target: "ignore" | "field:descText" | "brand" | "name"; why: string; meter: number; sure: boolean; rule: ContentRule }

const LONG = 200, TEXT_FULL = 1000, MANY = 300;
export const isLongGreek = (p: ColProfile) => p.meanLen >= LONG && p.greek >= 0.5;

/**
 * Πρόταση από το περιεχόμενο. Ισχύει μόνο πάνω από αδύναμη πρόταση επικεφαλίδας (`weak`: αγνόηση, όνομα, περιγραφή — π.χ.
 * «Description») και, για τους κωδικούς, μόνο όταν η επικεφαλίδα δεν αναγνωρίστηκε (`unknown`). `sameAsName`: μερίδιο ίδιων
 * τιμών με τη στήλη «Όνομα» (όχι για την ίδια τη στήλη ονόματος). `longGreekElsewhere`: υπάρχει άλλη στήλη με μακρύ ελληνικό κείμενο.
 */
export function contentFinding(p: ColProfile, o: { sameAsName?: number; weak: boolean; unknown: boolean; longGreekElsewhere?: boolean }): ContentFinding | null {
  if (!o.weak || !p.filled) return null;
  if ((o.sameAsName ?? 0) >= 0.8) return { target: "ignore", sure: true, rule: "same-name", meter: o.sameAsName!, why: `Ίδια με το Όνομα σε ${Math.round(o.sameAsName! * 100)}% των ειδών` };
  const text = Math.min(1, p.meanLen / TEXT_FULL);
  if (isLongGreek(p)) return { target: "field:descText", sure: true, rule: "greek-text", meter: text, why: `Ελληνικό κείμενο, μέσο μήκος ${p.meanLen.toLocaleString("el-GR")} χαρακτήρες` };
  if (p.meanLen >= LONG && o.longGreekElsewhere) return { target: "ignore", sure: false, rule: "english-copy", meter: text, why: "Το ίδιο κείμενο στα αγγλικά (υπάρχει και ελληνικό)" };
  if (o.unknown && p.distinct <= 20 && p.meanLen <= 6) return { target: "ignore", sure: false, rule: "codes", meter: Math.min(1, p.distinct / MANY), why: `Μόνο ${p.distinct} διαφορετικές σύντομες τιμές, μάλλον κωδικοί του προμηθευτή` };
  return null;
}
