/**
 * Όλα τα κείμενα των γενικών components εισαγωγής (ελληνικά, προεπιλογή). Κάθε component δέχεται `labels` για αλλαγή ή άλλη
 * γλώσσα. Μόνο κείμενα (σειριοποιήσιμα): οι τιμές μπαίνουν στα `{όνομα}` με το `fmt`, ώστε να περνούν και από server component.
 */
export const LABELS_EL = {
  status: {
    idle: "Τίποτα δεν έχει γραφτεί ακόμη",
    running: "Γράφει τώρα · παρτίδα {batch} από {of}",
    done: "Γράφτηκαν {n}",
  },
  steps: { label: "Βήματα", of: "Βήμα {i} από {n}" },
  drop: {
    title: "Σύρε εδώ το αρχείο ή διάλεξέ το",
    hint: "{accept}, έως {mb} MB. Δεν χρειάζεται να ξέρεις τι αρχείο είναι: θα σου πω τι αναγνώρισα πριν κάνουμε οτιδήποτε.",
    button: "Διάλεξε αρχείο",
    busy: "Διαβάζω το αρχείο…",
    tooBig: "Το αρχείο ξεπερνά τα {mb} MB.",
    wrongType: "Δεκτά μόνο {accept}.",
  },
  detected: { kicker: "Αναγνώρισα", continue: "Συνέχεια", notThis: "Δεν είναι αυτό" },
  intent: { legend: "Τι θέλεις να κάνεις", recommended: "Προτείνεται" },
  enrich: {
    title: "Συμπλήρωση κενών από επίσημες βάσεις",
    hint: "Συμπληρώνει μόνο ό,τι λείπει· το αρχείο σου έχει προτεραιότητα.",
  },
  nav: { back: "Πίσω", continue: "Συνέχεια" },
};
export type ImportLabels = typeof LABELS_EL;

/** «Βήμα {i} από {n}» → «Βήμα 2 από 5». */
export const fmt = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));
