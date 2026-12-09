/**
 * Καθάρισμα συνδέσμου που γράφτηκε με το χέρι ή επικολλήθηκε σε πεδίο της διαχείρισης.
 *
 *  «/https://www.euronics.gr/proion/x» → «/proion/x»   (το «/» μπροστά έβγαζε 404: euronics.gr/https://…)
 *  «https://euronics.gr/prosfores»     → «/prosfores»   (δική μας σελίδα = εσωτερικός σύνδεσμος)
 *  «www.promithefs.gr/x»               → «https://www.promithefs.gr/x»
 *
 * Ό,τι δεν αναγνωρίζεται (/διαδρομή, https://ξένο, mailto:, κενό) μένει όπως είναι.
 */
export function cleanHref(raw: string): string {
  const v = raw.trim();
  if (!v || /^mailto:/i.test(v)) return v;
  const abs = v
    .replace(/^\/+(?=(?:https?:\/\/|www\.))/i, "") // «/» κολλημένο μπροστά σε ολόκληρη διεύθυνση
    .replace(/^www\./i, "https://www.")
    .replace(/^http:\/\//i, "https://");
  const mine = /^https:\/\/(?:www\.)?euronics\.gr(\/[^\s]*)?$/i.exec(abs);
  return mine ? mine[1] || "/" : abs;
}
