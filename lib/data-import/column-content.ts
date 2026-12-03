// Τι λέει το περιεχόμενο μιας στήλης (όχι η επικεφαλίδα): επανάληψη άλλης στήλης, μήκος και γλώσσα κειμένου, ποικιλία τιμών. Καθαρή TS.
import { fold } from "./fold";

/** Σύνοψη στήλης: γεμάτα κελιά, διαφορετικές τιμές, μέσο μήκος (χαρακτήρες), μερίδιο ελληνικών στα γράμματα (0–1). */
export interface ColProfile { filled: number; distinct: number; meanLen: number; greek: number }

export function columnProfile(values: string[]): ColProfile {
  const v = values.map((x) => String(x ?? "").trim()).filter(Boolean);
  let len = 0, gr = 0, letters = 0;
  for (const s of v) { len += s.length; for (const ch of s) if (/\p{L}/u.test(ch)) { letters++; if (/\p{Script=Greek}/u.test(ch)) gr++; } }
  return { filled: v.length, distinct: new Set(v).size, meanLen: v.length ? Math.round(len / v.length) : 0, greek: letters ? gr / letters : 0 };
}

const key = (s: string) => fold(String(s ?? "")).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Σε πόσες από τις γραμμές όπου η `a` έχει τιμή, η `b` έχει την ίδια (χωρίς πεζά/τόνους/σημεία στίξης). */
export function sameShare(a: string[], b: string[]): number {
  let n = 0, same = 0;
  a.forEach((x, i) => { const k = key(x); if (!k) return; n++; if (k === key(b[i] ?? "")) same++; });
  return n ? same / n : 0;
}

export type ContentRule = "same-name" | "greek-text" | "english-copy" | "codes";
/** Εύρημα: στόχος, μία πρόταση στα ελληνικά, «μετρητής» 0–1 για τη μπάρα, βέβαιη ή πρόταση. */
export interface ContentFinding { target: "ignore" | "field:descText"; why: string; meter: number; sure: boolean; rule: ContentRule }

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
