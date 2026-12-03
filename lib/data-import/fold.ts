/** Πεζά χωρίς τόνους. */
export const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Απόσταση του q από το κοντινότερο πρόθεμα του t (αντιμετάθεση γειτονικών = 1 λάθος), ώστε να πιάνει και μισογραμμένες λέξεις. */
export function prefixDistance(q: string, t: string): number {
  let prev2: number[] = [], prev = Array.from({ length: t.length + 1 }, (_, j) => j);
  for (let i = 1; i <= q.length; i++) {
    const cur = [i];
    for (let j = 1; j <= t.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (q[i - 1] === t[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && q[i - 1] === t[j - 2] && q[i - 2] === t[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
    }
    prev2 = prev; prev = cur;
  }
  return Math.min(...prev);
}
