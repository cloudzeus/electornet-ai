/**
 * «Ίδια παραγγελία»: ο πελάτης γύρισε από τη σελίδα πληρωμής στο ταμείο και ξαναπάτησε «Ολοκλήρωση» (συχνά με άλλο τρόπο
 * πληρωμής). Ίδια προϊόντα και ποσότητες (χωρίς τα δώρα, που τα βάζει η προσφορά) = ίδια παραγγελία, όχι νέος αριθμός.
 */
export type TwinLine = { variantId: string; qty: number };

const counts = (ls: TwinLine[]) => {
  const m = new Map<string, number>();
  for (const l of ls) m.set(l.variantId, (m.get(l.variantId) ?? 0) + l.qty);
  return m;
};

export function sameLines(a: TwinLine[], b: TwinLine[]): boolean {
  const x = counts(a), y = counts(b);
  return x.size > 0 && x.size === y.size && [...x].every(([k, n]) => y.get(k) === n);
}

/** Τι γίνεται με την προηγούμενη απλήρωτη: online → online = ίδια παραγγελία με νέο τρόπο· ίδιος offline τρόπος = η ίδια
 * παραγγελία ξανά· online → offline = νέα παραγγελία και η online ακυρώνεται· οτιδήποτε άλλο = νέα, η παλιά μένει. */
export function twinAction(prev: { online: boolean; method: string | null; ageMin: number }, next: { online: boolean; method: string }): "reuse" | "same" | "supersede" | "new" {
  if (prev.online && next.online && prev.ageMin <= 24 * 60) return "reuse";
  if (!prev.online && !next.online && prev.method === next.method && prev.ageMin <= 120) return "same";
  if (prev.online && !next.online && prev.ageMin <= 24 * 60) return "supersede";
  return "new";
}
