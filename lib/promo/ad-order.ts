/**
 * Ποιο banner δείχνει μια ζώνη. Καθαρό αρχείο (χωρίς βάση): το ίδιο τρέχει στο site (pickAd) και στην οθόνη «Ζώνες»,
 * ώστε αυτό που γράφει η διαχείριση ως «Φαίνεται τώρα» να είναι αυτό που βλέπει ο πελάτης.
 */
export type AdTier = "campaign" | "permanent";
export interface TierInput { campaignId: string | null; promotionId: string | null; endsAt: Date | string | null }

/** Διαρκές = χωρίς καμπάνια, χωρίς προσφορά και χωρίς λήξη. Ό,τι έχει έστω ένα από τα τρία είναι banner «με διάρκεια». */
export const adTier = (a: TierInput): AdTier => (a.campaignId || a.promotionId || a.endsAt ? "campaign" : "permanent");

/** Όσο υπάρχει banner με διάρκεια, το διαρκές υποχωρεί — όποια προτεραιότητα κι αν έχει. Μέσα στη βαθμίδα: μικρότερος αριθμός πρώτα. */
export function topTier<T extends TierInput & { priority: number }>(rows: T[]): T[] {
  const camp = rows.filter((r) => adTier(r) === "campaign");
  return (camp.length ? camp : rows).slice().sort((a, b) => a.priority - b.priority);
}

/** Όσα μοιράζονται την πρώτη προτεραιότητα της βαθμίδας: μόνο αυτά βλέπει ο πελάτης (ένα = «τώρα», περισσότερα = εναλλάσσονται). */
export const sharedTop = <T extends TierInput & { priority: number }>(rows: T[]): T[] => { const t = topTier(rows); return t.filter((r) => r.priority === t[0].priority); };

export const ROTATE_MS = 20_000;
/** Εναλλαγή των ισότιμων banners: ο πρώτος αλλάζει κάθε ROTATE_MS. shortcut: αλλάζει στο επόμενο φόρτωμα σελίδας, όχι με κίνηση μπροστά στον πελάτη· για carousel θέλει client component στο AdSlot. */
export function rotate<T>(rows: T[], now: number): T[] {
  if (rows.length < 2) return rows;
  const i = Math.floor(now / ROTATE_MS) % rows.length;
  return [...rows.slice(i), ...rows.slice(0, i)];
}
/** Η σειρά που σερβίρει το site: τα ισότιμα της κορυφής εναλλάσσονται, τα υπόλοιπα της βαθμίδας ακολουθούν (για δεύτερη ζώνη της ίδιας θέσης). */
export function serveOrder<T extends TierInput & { priority: number }>(rows: T[], now: number): T[] {
  const t = topTier(rows), head = sharedTop(rows);
  return [...rotate(head, now), ...t.slice(head.length)];
}
