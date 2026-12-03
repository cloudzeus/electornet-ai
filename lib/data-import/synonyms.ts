// Στατικό λεξικό συνωνύμων EL/EN για ονόματα κατηγοριών και ετικέτες χαρακτηριστικών. Δεν μαθαίνει: ό,τι μαθαίνει είναι η μνήμη
// διαδρομών / ετικετών (ρητές επιλογές του χρήστη). Ταίριασμα από εδώ = πρόταση, ποτέ μόνο του βέβαιο. Καθαρή TS.
import { labelKey } from "./values";

// ίδιο με το labelNorm του label-match (αντίγραφο: το label-match εισάγει αυτό το αρχείο)
const labelNorm = (s: string): string => labelKey(s).replace(/\s*:\s*$/, "").replace(/\s*\([^)]*\)\s*$/, "").replace(/\s*:\s*$/, "").trim();

/** Κάθε ομάδα: ονόματα που σημαίνουν το ίδιο (κατηγορία). */
export const CATEGORY_SYNONYMS: string[][] = [
  ["Κινητά", "Κινητά τηλέφωνα", "Smartphones", "Smartphone", "Mobiles", "Mobile phones", "Mobile"],
  ["Power Bank", "Power Banks", "Powerbanks", "Powerbank"],
  ["Ψείρες", "Ακουστικά ψείρες", "True Wireless", "TWS", "Earbuds"],
  ["Ακουστικά", "Headset", "Headsets", "Headphones"],
  ["Κλιματιστικά", "Air Condition", "Air Conditioners", "Air Conditioning", "Κλιματιστικό"],
  ["Προτζέκτορες", "Projectors", "Projector", "Βιντεοπροβολείς"],
  ["USB Sticks", "USB Stick", "USB Flash", "Flash Drives"],
  ["Κάρτες μνήμης", "microSD", "Memory Cards", "SD Cards"],
  ["Ηλεκτρικά πατίνια", "e-Scooters", "eScooters", "Electric Scooters", "Πατίνια"],
  ["Smartwatches", "Smartwatch", "Έξυπνα ρολόγια"],
  ["Τηλεοράσεις", "TV", "TVs", "Televisions"],
  ["Tablets", "Tablet", "Ταμπλέτες"],
  ["Φορητοί υπολογιστές", "Laptops", "Laptop", "Notebooks"],
  ["Ηχεία", "Speakers", "Speaker"],
  ["Θήκες", "Cases", "Covers"],
];

/** Κάθε ομάδα: ετικέτες χαρακτηριστικών που σημαίνουν το ίδιο (πέρα από το LABEL_ALIASES, που είναι βέβαιο). */
export const LABEL_SYNONYMS: string[][] = [
  ["Ισχύς", "Μέγιστη ισχύς", "Ονομαστική ισχύς", "Watt", "Wattage"],
  ["Χωρητικότητα", "Χωρητικότητα μπαταρίας", "Battery capacity"],
  ["Οθόνη", "Μέγεθος οθόνης", "Display", "Screen size"],
  ["Συνδεσιμότητα", "Connectivity", "Σύνδεση"],
  ["Τάση", "Voltage", "Τάση λειτουργίας"],
];

/** Κλειδί σύγκρισης φράσης: labelNorm, λέξεις με ένα κενό, χωρίς «σε <μονάδα>» στο τέλος («Μέγιστη ισχύς σε WATT» → «μεγιστη ισχυς»). */
export const synKey = (s: string): string =>
  labelNorm(s).replace(/\s+σε\s+[\p{L}%]+$/u, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(" ");

const index = (groups: string[][]) => {
  const m = new Map<string, number[]>();
  groups.forEach((g, i) => { for (const x of g) { const k = synKey(x); m.set(k, [...(m.get(k) ?? []), i]); } });
  return m;
};
const CAT = index(CATEGORY_SYNONYMS), LAB = index(LABEL_SYNONYMS);
const same = (m: Map<string, number[]>, a: string, b: string) => {
  const ka = synKey(a), kb = synKey(b);
  if (!ka || !kb || ka === kb) return false; // ίδιο όνομα δεν είναι «συνώνυμο»
  const ga = m.get(ka);
  return !!ga && (m.get(kb) ?? []).some((g) => ga.includes(g));
};

/** Δύο ονόματα κατηγορίας είναι συνώνυμα στο λεξικό (όχι ίδιο όνομα). */
export const categorySynonym = (a: string, b: string): boolean => same(CAT, a, b);
/** Δύο ετικέτες χαρακτηριστικού είναι συνώνυμα στο λεξικό (όχι ίδιο όνομα). */
export const labelSynonym = (a: string, b: string): boolean => same(LAB, a, b);
