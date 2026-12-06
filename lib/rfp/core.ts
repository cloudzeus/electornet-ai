import { totalUnits, type RfpSpaceDoc } from "./types";

/**
 * Καθαροί κανόνες του αιτήματος προσφοράς: καταστάσεις, μεταβάσεις, αριθμοδότηση. Χωρίς βάση και χωρίς
 * `server-only`, ώστε να δοκιμάζονται και να τρέχουν και στον browser (η οθόνη δείχνει τις ίδιες ετικέτες).
 */

export const RFP_STATUS = ["draft", "submitted", "needs-info", "pricing", "waiting-suppliers", "quoted", "won", "lost", "cancelled"] as const;
export type RfpStatus = (typeof RFP_STATUS)[number];

export const STATUS_LABEL: Record<string, string> = {
  draft: "Πρόχειρο",
  submitted: "Νέο",
  "needs-info": "Περιμένει στοιχεία από τον πελάτη",
  pricing: "Σε τιμολόγηση",
  "waiting-suppliers": "Περιμένει προμηθευτή",
  quoted: "Προσφορά στάλθηκε",
  won: "Κλείστηκε",
  lost: "Χάθηκε",
  cancelled: "Ακυρώθηκε",
};

/**
 * Ό,τι βλέπει ο πελάτης: τι συμβαίνει τώρα με το αίτημά του, όχι η εσωτερική μας κατάσταση — αν περιμένουμε
 * προμηθευτή είναι δική μας δουλειά, για εκείνον «ετοιμάζουμε την προσφορά».
 */
export const CUSTOMER_STATUS_LABEL: Record<string, string> = {
  draft: "Πρόχειρο — δεν στάλθηκε",
  submitted: "Το λάβαμε",
  "needs-info": "Περιμένουμε στοιχεία από εσάς",
  pricing: "Ετοιμάζουμε την προσφορά σας",
  "waiting-suppliers": "Ετοιμάζουμε την προσφορά σας",
  quoted: "Η προσφορά σας είναι έτοιμη",
  won: "Προχωρήσαμε σε παραγγελία",
  lost: "Έκλεισε",
  cancelled: "Ακυρώθηκε",
};

/** Για το χρώμα της ένδειξης — δύο τόνοι μόνο, ό,τι θέλει προσοχή και ό,τι τελείωσε καλά. */
export const STATUS_TONE: Record<string, "warn" | "ok" | "mute"> = {
  draft: "mute", submitted: "warn", "needs-info": "warn", pricing: "mute",
  "waiting-suppliers": "mute", quoted: "ok", won: "ok", lost: "mute", cancelled: "mute",
};

/** Ανοιχτό = θέλει δουλειά από εμάς. Το πρόχειρο δεν είναι δικό μας, είναι του πελάτη. */
export const isOpenRfp = (s: string) => ["submitted", "needs-info", "pricing", "waiting-suppliers", "quoted"].includes(s);

const NEXT: Record<string, string[]> = {
  draft: ["submitted", "cancelled"],
  submitted: ["pricing", "needs-info", "cancelled"],
  "needs-info": ["pricing", "submitted", "cancelled"],
  pricing: ["waiting-suppliers", "needs-info", "quoted", "cancelled"],
  "waiting-suppliers": ["pricing", "quoted", "cancelled"],
  quoted: ["won", "lost", "pricing", "cancelled"],
  won: [], lost: [], cancelled: [],
};

export const canMoveRfp = (from: string, to: string) => (NEXT[from] ?? []).includes(to);

/** Οι νόμιμες επόμενες καταστάσεις — η καρτέλα δείχνει κουμπί μόνο για αυτές. */
export const nextRfpStatuses = (from: string): string[] => NEXT[from] ?? [];

/** ΠΡ-YYYY-NNN, ανά έτος· ο μεγαλύτερος του έτους + 1 (όχι το πλήθος — τα κενά δεν ξαναγεμίζουν). */
export function nextRfpNumber(existing: (string | null | undefined)[], year = new Date().getFullYear()): string {
  const pre = `ΠΡ-${year}-`;
  const max = existing.reduce((m, n) => {
    if (!n?.startsWith(pre)) return m;
    const v = Number(n.slice(pre.length));
    return Number.isInteger(v) && v > m ? v : m;
  }, 0);
  return `${pre}${String(max + 1).padStart(3, "0")}`;
}

/** Γιατί δεν μπορεί να υποβληθεί — μήνυμα για τον πελάτη, ή null αν μπορεί. */
export function guardSubmit(spaces: RfpSpaceDoc[], status: string): string | null {
  if (status !== "draft" && status !== "needs-info") return "Το αίτημα έχει ήδη σταλεί.";
  if (totalUnits(spaces) < 1) return "Προσθέστε τουλάχιστον ένα είδος πριν το στείλετε.";
  return null;
}

/** Δύο καρτέλες του ίδιου πελάτη: γράφει μόνο όποια ξεκίνησε από την τρέχουσα έκδοση. */
export const isStale = (dbUpdatedAt: Date, clientUpdatedAt: Date | null) =>
  clientUpdatedAt ? dbUpdatedAt.getTime() > clientUpdatedAt.getTime() : false;
