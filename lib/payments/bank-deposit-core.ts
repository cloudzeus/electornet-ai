/**
 * Κατάθεση σε τράπεζα στο IBAN της Viva → παραγγελία. Η Viva στέλνει το webhook «Account Transaction Created» (2054) σε
 * κάθε κίνηση του λογαριασμού· εδώ μόνο καθαροί κανόνες: ποια κίνηση είναι εισερχόμενη κατάθεση, ποιος αριθμός
 * παραγγελίας γράφτηκε στην αιτιολογία, αν η αίτηση ήρθε από διεύθυνση της Viva.
 * Τεκμηρίωση: developer.viva.com → Webhooks for payments → Account Transaction Created / Whitelist the Viva addresses.
 */
export interface VivaAccountTx {
  WalletTransactionId?: string | null; Amount?: number | null; StatusId?: string | null; SubTypeId?: number | null; Tag?: string | null;
  Description?: string | null; InternalDescription?: string | null; Created?: string | null;
}

/** Εισερχόμενη, ολοκληρωμένη πίστωση από τραπεζική μεταφορά (PayInIban = 25) ή IRIS — όχι επιστροφές, χρεώσεις, εκκαθαρίσεις. */
export const isIncomingDeposit = (t: VivaAccountTx) =>
  t.StatusId === "F" && Number(t.Amount) > 0 && !!t.WalletTransactionId && (t.SubTypeId === 25 || /^payin(iban|iris)$/i.test(t.Tag ?? ""));

/**
 * Αριθμοί παραγγελίας μέσα στην αιτιολογία, όπως τους γράφουν οι πελάτες: «EUR-20261202-0009», «EUR 20261202 0009»,
 * «20261202-0009», «202612020009». Επιστρέφονται στη μορφή μας, χωρίς διπλούς.
 */
export function orderNumbersIn(...texts: (string | null | undefined)[]): string[] {
  const out = new Set<string>();
  for (const m of texts.filter(Boolean).join(" ").matchAll(/(?:EUR[\s\-_.]*)?(20\d{6})[\s\-_.]*(\d{4})(?!\d)/gi)) out.add(`EUR-${m[1]}-${m[2]}`);
  return [...out];
}

const ipNum = (ip: string) => ip.split(".").reduce((n, p) => n * 256 + Number(p), 0);
/** Οι διευθύνσεις από τις οποίες στέλνει webhooks η Viva (production / demo). */
export const VIVA_WEBHOOK_IPS = {
  live: ["51.138.37.238", "40.127.253.112/28", "51.105.129.192/28", "20.54.89.16", "4.223.76.50", "51.12.157.0/28"],
  test: ["20.50.240.57", "40.74.20.78", "195.167.87.181", "195.167.87.180", "20.13.195.185", "135.225.16.50"],
} as const;

export function inRanges(ip: string | null, ranges: readonly string[]): boolean {
  if (!ip || !/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return false;
  return ranges.some((r) => {
    const [base, bits = "32"] = r.split("/");
    const size = 2 ** (32 - Number(bits));
    return Math.floor(ipNum(ip) / size) === Math.floor(ipNum(base) / size);
  });
}
