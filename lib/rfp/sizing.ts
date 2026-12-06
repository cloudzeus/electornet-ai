/**
 * Διαστασιολόγηση: ό,τι μπορούμε να υπολογίσουμε εμείς αντί να το ρωτήσουμε. Ο πίνακας είναι ο ίδιος που ήδη
 * ξέρει ο Ερμής (lib/advisor/engine.ts) — ~350 BTU/τ.μ. σε κανονικό χώρο. Το αποτέλεσμα φαίνεται στον πελάτη
 * ΜΑΖΙ με την αιτία του και αλλάζει με το χέρι: κρυφός υπολογισμός σε επαγγελματία = χαμένη εμπιστοσύνη.
 */

/** Νότιος προσανατολισμός, ρετιρέ, μεγάλα τζάμια, κακή μόνωση, οροφή πάνω από 3 μ.: +25 % στα τετραγωνικά. */
export interface SizingOpts { hot?: boolean }

const STEPS: [max: number, btu: number][] = [[15, 9000], [25, 12000], [35, 18000], [50, 24000]];

export function btuFor(sqm: number, opts: SizingOpts = {}): number {
  const m = Number.isFinite(sqm) && sqm > 0 ? sqm * (opts.hot ? 1.25 : 1) : 0;
  return STEPS.find(([max]) => m <= max)?.[1] ?? 24000;
}

export const needsSecondUnit = (sqm: number, opts: SizingOpts = {}) => (Number.isFinite(sqm) ? sqm : 0) * (opts.hot ? 1.25 : 1) > 50;

/** «18 τ.μ. → 12.000 BTU» — μία πρόταση που εξηγεί τον αριθμό. */
export function sizingNote(sqm: number, opts: SizingOpts = {}): string {
  const btu = btuFor(sqm, opts).toLocaleString("el-GR");
  const m = Number.isFinite(sqm) && sqm > 0 ? sqm : 0;
  const why = opts.hot ? ` (με προσαύξηση για ζεστό χώρο)` : "";
  const more = needsSecondUnit(sqm, opts) ? " — τόσος χώρος συνήθως θέλει δεύτερη μονάδα" : "";
  return `${m} τ.μ.${why} → ${btu} BTU${more}`;
}

/**
 * Τετραγωνικά από την απάντηση του πελάτη. Τα κουμπιά δίνουν εύρος («15–25»), το ελεύθερο πεδίο αριθμό
 * («18,5 τ.μ.»). Παίρνουμε το ΑΝΩ άκρο του εύρους — σε κλιματιστικό η μικρότερη μονάδα καίγεται, η μεγαλύτερη όχι.
 * null = δεν μας είπε τίποτα χρήσιμο («Δεν ξέρω»), άρα δεν υπολογίζουμε.
 */
export function sqmFrom(v: unknown): number | null {
  const s = typeof v === "number" ? String(v) : typeof v === "string" ? v : "";
  const nums = s.match(/\d+(?:[.,]\d+)?/g);
  if (!nums?.length) return null;
  return Math.max(...nums.map((n) => Number(n.replace(",", "."))));
}
