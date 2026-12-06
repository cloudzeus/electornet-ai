/**
 * Καθαρή λογική της αίτησης επαγγελματικού λογαριασμού — χωρίς βάση, δίκτυο ή ΑΑΔΕ.
 * Ό,τι κρίνει αν μια αίτηση περνά ζει εδώ, ώστε να δοκιμάζεται χωρίς I/O.
 */
import { cleanAfm } from "@/lib/aade/afm-core";
import type { AadeCompany, AadeResult } from "@/lib/aade/vat";

export interface B2bApplication {
  afm: string;
  company: string;
  doy: string | null;
  activity: string | null;
  street: string | null;
  zip: string | null;
  city: string | null;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  /** Προειδοποίηση για το προσωπικό (ΑΦΜ μέλους, διπλό ΑΦΜ)· ο αιτών δεν τη βλέπει ποτέ. */
  flag?: string | null;
}

const trim = (v: string | null | undefined, max = 160) => (v ?? "").trim().slice(0, max) || null;

/** Τα στοιχεία της εταιρείας έρχονται ΜΟΝΟ από το μητρώο· ο αιτών δίνει μόνο τα δικά του στοιχεία επικοινωνίας. */
export function applicationFromAade(
  c: AadeCompany,
  contact: { firstName: string; lastName: string; email: string; phone: string },
): B2bApplication {
  return {
    afm: cleanAfm(c.afm),
    company: (c.name || "").trim().slice(0, 200),
    doy: trim(c.doyDescr),
    activity: trim(c.profession ?? c.activities.find((a) => a.kind === "PRIMARY")?.descr),
    street: trim(c.address),
    zip: trim(c.zip, 10),
    city: trim(c.city, 80),
    firstName: contact.firstName.trim().slice(0, 80),
    lastName: contact.lastName.trim().slice(0, 80),
    email: contact.email.trim().toLowerCase(),
    phone: contact.phone.replace(/\D+/g, "").slice(0, 20),
  };
}

/** Ενεργή επιχείρηση: το μητρώο τη λέει ενεργή ΚΑΙ δεν έχει ημερομηνία διακοπής. */
export function aadeIsActive(c: AadeCompany): boolean {
  return c.isActive && !c.stopDate;
}

/** Το μήνυμα που βλέπει ο χρήστης όταν το μητρώο δεν απάντησε — `null` όταν απάντησε κανονικά. */
export function aadeLookupError(r: AadeResult): string | null {
  if (r.ok) return null;
  if (r.code === "NOT_FOUND") return "Το ΑΦΜ δεν βρέθηκε στο μητρώο της ΑΑΔΕ.";
  if (r.code === "INVALID_AFM") return "Ο ΑΦΜ δεν είναι έγκυρος.";
  return "Δεν μπορέσαμε να ελέγξουμε το ΑΦΜ στο μητρώο της ΑΑΔΕ. Δοκίμασε ξανά σε λίγο.";
}

/** ΑΦΜ που ανήκει σε μέλος/συνεργαζόμενο κατάστημα: η αίτηση σταματά και την βλέπει το προσωπικό. */
export function isMemberAfm(afm: string, partnerAfms: Set<string>): boolean {
  return partnerAfms.has(cleanAfm(afm));
}

/**
 * Δεύτερη αίτηση για ΑΦΜ που κρατά ήδη άλλος επαγγελματικός λογαριασμός (εκκρεμής ή εγκεκριμένος).
 * Πελάτης λιανικής με το ίδιο ΑΦΜ δεν εμποδίζει· απορριφθείσα αίτηση επιτρέπει νέα προσπάθεια.
 */
export function duplicateAfmBlocks(afm: string, others: { vatNumber: string | null; b2bStatus: string | null }[]): boolean {
  const a = cleanAfm(afm);
  return others.some((o) => cleanAfm(o.vatNumber ?? "") === a && (o.b2bStatus === "pending" || o.b2bStatus === "approved"));
}

/**
 * Προειδοποίηση που συνοδεύει την αίτηση ως το προσωπικό. Η αίτηση ΔΕΝ κόβεται: ο επαγγελματίας
 * παίρνει τον σύνδεσμο κανονικά και την απόφαση τη δίνει άνθρωπος βλέποντας την καρτέλα.
 */
export function applyFlag(x: { isMember: boolean; duplicate: boolean }): string | null {
  if (x.isMember) return "Το ΑΦΜ ανήκει σε μέλος / συνεργαζόμενο κατάστημα.";
  if (x.duplicate) return "Υπάρχει ήδη άλλος επαγγελματικός λογαριασμός με το ίδιο ΑΦΜ.";
  return null;
}

/**
 * Τι κάνει το κλικ του συνδέσμου επιβεβαίωσης: νέος πελάτης, σήμανση υπάρχοντος, ή τίποτα (ξαναπατήθηκε).
 * Απορριφθείσα αίτηση ξαναμπαίνει σε εκκρεμότητα — αλλιώς η δεύτερη προσπάθεια θα χανόταν σιωπηλά.
 */
export function confirmOutcome(found: { customerId: string; b2bStatus: string | null } | null): "create" | "flag" | "already" {
  if (!found) return "create";
  if (found.b2bStatus === "rejected") return "flag";
  return found.b2bStatus ? "already" : "flag";
}
