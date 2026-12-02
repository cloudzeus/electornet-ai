// Τι περιέχει μια στήλη, από τις τιμές της (όχι από την επικεφαλίδα): barcode, φωτογραφίες, κελί χαρακτηριστικών… Καθαρή TS.
import { parseSpecCell } from "./spec-cell";
import { DIMS, numVote } from "./numbers";
import { normEan, norm } from "./values";

export type ValueGuess = "barcode" | "url-image" | "spec-cell" | "dims" | "number" | "price" | "flag01" | "status" | "text";

const ACTIVE = new Set(["active", "ενεργο", "ενεργη", "ενεργα"]);
const OBSOLETE = new Set(["obsolete", "discontinued", "eol", "καταργημενο", "καταργημενη", "καταργημενα"]);
/** Κατάσταση προμηθευτή από μία τιμή («Active», «Obsolete», «EOL», «Καταργημένο»…)· άγνωστη → null. */
export function guessStatus(v: string): "active" | "obsolete" | null {
  const t = norm(v);
  return ACTIVE.has(t) ? "active" : OBSOLETE.has(t) ? "obsolete" : null;
}

/**
 * Οι τιμές μιας στήλης κατάστασης προμηθευτή για την ερώτηση «τι σημαίνει κάθε τιμή»: συχνότερες πρώτες, επιλογή από την
 * αποθηκευμένη αντιστοίχιση, αλλιώς από τη λέξη (`guessStatus`)· άγνωστη → null (= αγνόηση) με `known: false`.
 */
export function statusValues(values: { value: string; count: number }[], saved: Record<string, "active" | "obsolete" | null> = {}): { value: string; count: number; choice: "active" | "obsolete" | null; known: boolean }[] {
  return [...values].sort((a, b) => b.count - a.count).map(({ value, count }) => {
    const choice = Object.hasOwn(saved, value) ? saved[value] : guessStatus(value);
    return { value, count, choice, known: Object.hasOwn(saved, value) || choice != null };
  });
}

const IMAGE_URL = /^https?:\/\/\S+(\.(jpe?g|png|webp|gif|avif|bmp)(\?\S*)?$|\/(images?|img|photos?|media)\/)/i;
const NUMBER = /^-?[\d.,]*\d\s*(€|eur)?$/i;

/**
 * Τι μοιάζει να περιέχει η στήλη. `share` = ποσοστό των ΜΗ ΚΕΝΩΝ δειγμάτων που ταιριάζουν με την εικασία.
 * Κανόνες (με σειρά): ≥ 80% GS1-έγκυρα → barcode· ≥ 80% {0,1} → flag01· ≥ 80% URL εικόνας → url-image· ≥ 80% «a x b x c» →
 * dims· ≥ 80% λέξεις κατάστασης → status· ≥ 60% με ≥ 2 ζεύγη → spec-cell· ≥ 80% αριθμοί → price (μισοί με 2 δεκαδικά ή €) / number.
 */
export function guessFromValues(samples: string[]): { guess: ValueGuess; share: number } {
  const v = samples.map((s) => String(s ?? "").trim()).filter(Boolean);
  if (!v.length) return { guess: "text", share: 0 };
  const share = (f: (s: string) => boolean) => v.filter(f).length / v.length;
  const rules: [ValueGuess, number, (s: string) => boolean][] = [
    ["barcode", 0.8, (s) => normEan(s) != null],
    ["flag01", 0.8, (s) => s === "0" || s === "1"],
    ["url-image", 0.8, (s) => IMAGE_URL.test(s)],
    ["dims", 0.8, (s) => DIMS.test(s)],
    ["status", 0.8, (s) => guessStatus(s) != null],
    ["spec-cell", 0.6, (s) => parseSpecCell(s).pairs.length >= 2],
  ];
  for (const [guess, min, f] of rules) { const x = share(f); if (x >= min) return { guess, share: x }; }
  const nums = v.filter((s) => NUMBER.test(s));
  if (nums.length / v.length >= 0.8) {
    const money = nums.filter((s) => /€|eur/i.test(s) || (numVote(s) != null && /[.,]\d{2}\s*(€|eur)?$/i.test(s))).length;
    return { guess: money * 2 >= nums.length ? "price" : "number", share: nums.length / v.length };
  }
  return { guess: "text", share: 1 };
}
