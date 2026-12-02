import type { FileKind } from "@/lib/data-import/detect";
import type { RowStatus } from "@/lib/data-import/diff";

/**
 * Ψεύτικα δεδομένα που αναπαράγουν το εγκεκριμένο mockup του Κέντρου εισαγωγής (οθόνες 1–2). Για σελίδα οπτικού ελέγχου
 * και για το skill data-import — ποτέ σε παραγωγή.
 */
export const DEMO_STEPS = ["Αρχείο", "Τι θα γίνει", "Χαρακτηριστικά", "Προεπισκόπηση", "Εκτέλεση"];

type Check = { tone: "ok" | "info" | "warn"; text: string };
export const DEMO_DETECTED: { file: string; kind: FileKind["kind"]; title: string; meta: string; memory?: string; checks: Check[]; next: string; reject: string }[] = [
  {
    file: "hoover-template-28-11.xlsx", kind: "template", title: "Δικό μας template", meta: "Hoover · 2 ομάδες · 48 είδη · βγήκε 28/11",
    checks: [
      { tone: "ok", text: "Έχει το κρυφό φύλλο που βάζουμε εμείς στα templates" },
      { tone: "ok", text: "Και τα 48 είδη έχουν MTRL και υπάρχουν στο SoftOne" },
      { tone: "info", text: "Θα γραφτεί ό,τι άλλαξες στο αρχείο. Αν κάτι άλλαξε στο SoftOne μετά τις 28/11, θα το δεις στην προεπισκόπηση." },
    ],
    next: "Επόμενο: τι θα γίνει, μετά προεπισκόπηση. Δεν χρειάζεται αντιστοίχιση στηλών.", reject: "Δεν είναι αυτό",
  },
  {
    file: "estia-timokatalogos-dek.xlsx", kind: "foreign", title: "Excel προμηθευτή", meta: "312 γραμμές · φύλλο «Τιμοκατάλογος» · 19 στήλες",
    memory: "Το έχω ξαναδεί: εφαρμόζω την αντιστοίχιση «Estia τιμοκατάλογος». 18 από 19 στήλες είναι ίδιες με την εισαγωγή της 14/11.",
    checks: [
      { tone: "ok", text: "Κωδικός, EAN, Μάρκα, Μοντέλο, Περιγραφή, Βάρος" },
      { tone: "warn", text: "Νέα στήλη «Χαρακτηριστικά» με πολλά σε ένα κελί: θα τη σπάσω σε ετικέτες στο βήμα 3" },
    ],
    next: "Επόμενο: τι θα γίνει, χαρακτηριστικά, προεπισκόπηση.", reject: "Δες τις στήλες",
  },
  {
    file: "telos-kyklou-dek.csv", kind: "keys", title: "Λίστα κωδικών", meta: "40 είδη → προτείνεται απενεργοποίηση",
    checks: [
      { tone: "ok", text: "Μία στήλη μόνο, με EAN. Καμία περιγραφή ή τιμή" },
      { tone: "ok", text: "38 βρέθηκαν στο SoftOne" },
      { tone: "warn", text: "2 δεν βρέθηκαν πουθενά: θα τα δεις στην προεπισκόπηση" },
    ],
    next: "Αν ήθελες κάτι άλλο από απενεργοποίηση, το αλλάζεις στο επόμενο βήμα.", reject: "Δεν είναι αυτό",
  },
];

export type DemoIntent = "upsert" | "fill" | "deactivate";
export const DEMO_WHY = "Προτείνω «Νέα και συμπλήρωση», γιατί 34 από τις 312 γραμμές δεν βρέθηκαν στο SoftOne ούτε με κωδικό, ούτε με EAN, ούτε με μάρκα και μοντέλο.";
export const DEMO_INTENTS: { value: DemoIntent; title: string; text: string; nums: { status: RowStatus; value: number; text: string }[]; warn?: string }[] = [
  { value: "upsert", title: "Νέα και συμπλήρωση", text: "Δημιουργεί στο SoftOne και στο eshop όσα δεν υπάρχουν πουθενά. Στα υπάρχοντα συμπληρώνει μόνο τα κενά.",
    nums: [{ status: "create", value: 34, text: "νέα είδη" }, { status: "fill", value: 120, text: "συμπληρώσεις, από τις οποίες 12 μπαίνουν τώρα στο eshop" }] },
  { value: "fill", title: "Μόνο συμπλήρωση υπαρχόντων", text: "Δεν δημιουργεί κανένα είδος. Συμπληρώνει όσα υπάρχουν ήδη στο SoftOne, μαζί με όσα λείπουν για να φανούν στο eshop.",
    nums: [{ status: "fill", value: 120, text: "συμπληρώσεις" }, { status: "unchanged", value: 34, text: "μένουν εκτός, ως «δεν βρέθηκε»" }] },
  { value: "deactivate", title: "Απενεργοποίηση", text: "Βγάζει από το eshop τα είδη του αρχείου. Δεν διαγράφει τίποτα και επαναφέρεται από το Ιστορικό.",
    nums: [{ status: "problem", value: 278, text: "είδη θα έβγαιναν από το eshop" }], warn: "Συνήθως γίνεται με λίστα κωδικών, όχι με τιμοκατάλογο" },
];

export const DEMO_ENRICH = {
  title: "Συμπλήρωση κενών από Icecat και EPREL",
  hint: "Βρίσκει χαρακτηριστικά, φωτογραφίες και ενεργειακή κλάση από τις επίσημες βάσεις. Συμπληρώνει μόνο ό,τι λείπει· το αρχείο σου έχει προτεραιότητα.",
  sources: [{ key: "icecat", label: "Icecat", hint: "Χαρακτηριστικά και φωτογραφίες" }, { key: "eprel", label: "EPREL", hint: "Ενεργειακή κλάση, για συσκευές με ενεργειακή σήμανση" }],
};
