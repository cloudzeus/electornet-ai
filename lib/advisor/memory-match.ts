/** Ταίριασμα ερωτήσεων για τη μνήμη του Ερμή (καθαρές συναρτήσεις — δοκιμάζονται χωρίς βάση). */
export const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/ς/g, "σ").replace(/\s+/g, " ").trim();

// λέξεις που δεν αλλάζουν τι ζητά ο πελάτης
const STOP = new Set("θελω ηθελα θα ψαχνω χρειαζομαι εχετε υπαρχει δωσε δειξε προτεινε ενα μια εναν ενασ καποιο καποια ποιο ποια ποιοσ για με και να σε στο στα στη στην στον το τα τη την του τησ των τον απο εωσ μεχρι κατω πανω ευρω eur που μου μασ σασ ειναι καλο καλη αν".split(" "));
const UNITS: [RegExp, string][] = [[/κιλ[α-ω]*/g, "kg"], [/ιντσ[α-ω]*/g, "in"], [/λιτρ[α-ω]*/g, "lt"], [/€/g, " "]];

/** Το «τι ζητά»: λέξεις περιεχομένου με ρίζα 4 γραμμάτων (πλυντήριο/πλυντήρια, ρούχα/ρούχων) και οι αριθμοί. */
export function askKey(s: string): string {
  let n = norm(s);
  for (const [re, to] of UNITS) n = n.replace(re, ` ${to} `);
  const toks = n.split(/[^a-z0-9α-ω.,]+/).filter(Boolean);
  const stems = new Set(toks.filter((w) => !/^\d/.test(w) && w.length >= 3 && !STOP.has(w)).map((w) => w.slice(0, 4)));
  const nums = toks.filter((w) => /^\d/.test(w)).map((w) => w.replace(",", "."));
  return [[...stems].sort().join(" "), nums.sort().join(" ")].join(" | ");
}

/** Δύο ερωτήσεις είναι «η ίδια» για τη μνήμη μόνο αν ζητούν ακριβώς τα ίδια: ούτε μία επιπλέον απαίτηση ή άλλος αριθμός. */
export const sameAsk = (a: string, b: string) => askKey(a) === askKey(b);
