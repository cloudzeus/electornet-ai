/** Καθαροί έλεγχοι ΑΦΜ — χωρίς `server-only`, ώστε να τους χρησιμοποιούν και τα tests και ο client. */

export const cleanAfm = (v: string) => v.replace(/\D+/g, "");

/** Έλεγχος ψηφίου ΑΦΜ (modulo 11) — κόβει λάθος πληκτρολογήσεις πριν φύγει κλήση. */
export function isValidAfm(afm: string): boolean {
  const v = cleanAfm(afm);
  if (v.length !== 9 || /^0+$/.test(v)) return false;
  let sum = 0;
  for (let i = 0; i < 8; i++) sum += Number(v[i]) * 2 ** (8 - i);
  return ((sum % 11) % 10) === Number(v[8]);
}
