/**
 * BOX NOW: μέγεθος θυρίδας και χρέωση ανά δέμα. Καθαρές συναρτήσεις — ίδιες σε server, ταμείο και tests.
 *
 * Το API του BOX NOW δεν δίνει τιμή: κάθε στοιχείο του `items` είναι ΞΕΧΩΡΙΣΤΟ δέμα σε δική του θυρίδα
 * («Every register in the array items corresponds to a different parcel», BoxNow API Manual v7.2 §3.4), με
 * `compartmentSize` 1=μικρή, 2=μεσαία, 3=μεγάλη. Άρα η χρέωση είναι το άθροισμα των θυρίδων που πιάνει το
 * καλάθι, όχι μια σταθερή τιμή: δύο τεμάχια = δύο θυρίδες = δύο χρεώσεις.
 *
 * Οι τιμές ανά μέγεθος ορίζονται στις Ρυθμίσεις → Αποστολές & courier (συμφωνία με το BOX NOW). Ποσά σε λεπτά.
 */

/** Τα τρία μεγέθη θυρίδας του BOX NOW. Το άνοιγμα (45 × 62 εκ.) είναι κοινό· αλλάζει το βάθος. */
export const COMPARTMENTS = [
  { size: 1 as const, key: "S" as const, name: "Μικρή", box: [8, 45, 62] as [number, number, number] },
  { size: 2 as const, key: "M" as const, name: "Μεσαία", box: [17, 45, 62] as [number, number, number] },
  { size: 3 as const, key: "L" as const, name: "Μεγάλη", box: [36, 45, 62] as [number, number, number] },
];
export type CompartmentSize = 1 | 2 | 3;
/** Προεπιλεγμένες τιμές ανά μέγεθος, σε λεπτά — ώσπου η Euronics περάσει τη συμφωνία του BOX NOW. */
export const DEFAULT_COMPARTMENT_FEES: Record<CompartmentSize, number> = { 1: 290, 2: 350, 3: 420 };

/** Χωράει το δέμα σε αυτό το ντουλάπι; Συγκρίνονται οι ταξινομημένες πλευρές (το δέμα γυρίζει όπως θέλει). */
const fitsIn = (dims: [number, number, number], box: [number, number, number]) => {
  const d = [...dims].sort((a, b) => a - b), b = [...box].sort((a, b) => a - b);
  return d.every((x, i) => x <= b[i]);
};

/**
 * Το μικρότερο μέγεθος θυρίδας που δέχεται ένα δέμα. null = δεν χωράει πουθενά (ή είναι πάνω από τα κιλά).
 * Χωρίς γνωστές διαστάσεις δεν μαντεύουμε: η θυρίδα δεν προσφέρεται (το ίδιο κάνει και το `decideShipping`).
 */
export function compartmentFor(parcel: { dimsCm: [number, number, number] | null; weightKg: number | null }, maxKg: number): CompartmentSize | null {
  if (parcel.weightKg != null && parcel.weightKg > maxKg) return null;
  if (!parcel.dimsCm) return null;
  return COMPARTMENTS.find((c) => fitsIn(parcel.dimsCm!, c.box))?.size ?? null;
}

export interface BoxNowQuote {
  /** τι πληρώνει ο πελάτης για όλο το καλάθι, σε λεπτά */
  fee: number;
  /** πόσες θυρίδες πιάνει, ανά μέγεθος — για την εξήγηση και για τα `items` του voucher */
  parcels: { size: CompartmentSize; fee: number }[];
}

/**
 * Η χρέωση του καλαθιού: ένα δέμα για κάθε τεμάχιο (qty), καθένα στη μικρότερη θυρίδα που το δέχεται.
 * null = κάποιο τεμάχιο δεν χωράει σε θυρίδα → το BOX NOW δεν προσφέρεται.
 */
export function boxnowQuote(
  items: { qty: number; dimsCm: [number, number, number] | null; weightKg: number | null }[],
  fees: Record<CompartmentSize, number>,
  maxKg: number,
): BoxNowQuote | null {
  const parcels: { size: CompartmentSize; fee: number }[] = [];
  for (const it of items) {
    const size = compartmentFor(it, maxKg);
    if (size == null) return null;
    for (let i = 0; i < Math.max(1, it.qty); i++) parcels.push({ size, fee: fees[size] });
  }
  if (!parcels.length) return null;
  return { fee: parcels.reduce((s, p) => s + p.fee, 0), parcels };
}

/** Οι τιμές ανά μέγεθος από τις ρυθμίσεις (ευρώ στη φόρμα → λεπτά), με τις προεπιλογές όπου λείπουν. */
export function compartmentFees(data: Record<string, unknown>): Record<CompartmentSize, number> {
  const one = (key: string, d: number) => {
    const n = Number(data[key]);
    return data[key] === "" || data[key] == null || !Number.isFinite(n) || n < 0 ? d : Math.round(n * 100);
  };
  return { 1: one("boxnowFeeS", DEFAULT_COMPARTMENT_FEES[1]), 2: one("boxnowFeeM", DEFAULT_COMPARTMENT_FEES[2]), 3: one("boxnowFeeL", DEFAULT_COMPARTMENT_FEES[3]) };
}

/** Εξήγηση για το ταμείο και το email προσωπικού: «2 θυρίδες (1 μεσαία, 1 μεγάλη)». */
export function boxnowWhy(q: BoxNowQuote): string {
  const byName = COMPARTMENTS.map((c) => ({ name: c.name.toLowerCase(), n: q.parcels.filter((p) => p.size === c.size).length })).filter((x) => x.n > 0);
  const parts = byName.map((x) => `${x.n} ${x.name}`).join(", ");
  return `${q.parcels.length} ${q.parcels.length === 1 ? "θυρίδα" : "θυρίδες"} (${parts})`;
}
