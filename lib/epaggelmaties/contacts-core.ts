/**
 * Καθαρή λογική για επαφές και υποκαταστήματα επαγγελματία — χωρίς βάση ή SoftOne.
 * Στο SoftOne η επαφή είναι «Επαφή» (object PRSNOUT, TPRSN = Out) και δένεται με τον
 * συναλλασσόμενο μέσω του πίνακα TRDPRSNOUT. ΔΕΝ γράφεται τίποτα στο μητρώο προσωπικού (PRSNIN).
 */

export interface ContactInput {
  firstName: string; lastName: string; role: string | null;
  email: string | null; phone: string | null; mobile: string | null; isPrimary: boolean;
}

export const CONTACT_ROLES = ["Υπεύθυνος προμηθειών", "Λογιστήριο", "Τεχνικός", "Διεύθυνση", "Άλλο"] as const;

const clean = (v: string | null | undefined, max = 128) => (v ?? "").trim().slice(0, max) || null;
const digits = (v: string | null | undefined) => (v ?? "").replace(/[^\d+ ]/g, "").trim().slice(0, 20) || null;

/** Έλεγχος της φόρμας. Επιστρέφει το μήνυμα του πρώτου λάθους, ή null όταν όλα καλά. */
export function contactError(i: ContactInput): string | null {
  if (!i.firstName.trim() || !i.lastName.trim()) return "Συμπλήρωσε όνομα και επώνυμο.";
  if (i.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email.trim())) return "Το email δεν φαίνεται σωστό.";
  if (!clean(i.email) && !digits(i.phone) && !digits(i.mobile)) return "Θέλει τουλάχιστον ένα τρόπο επικοινωνίας: email ή τηλέφωνο.";
  return null;
}

/** Τα πεδία όπως μπαίνουν στη βάση μας (κομμένα στα όρια του SoftOne, για να μη χαθεί τίποτα στην αποστολή). */
export function contactFields(i: ContactInput) {
  return {
    firstName: i.firstName.trim().slice(0, 64), lastName: i.lastName.trim().slice(0, 64),
    role: clean(i.role, 64), email: clean(i.email)?.toLowerCase() ?? null,
    phone: digits(i.phone), mobile: digits(i.mobile), isPrimary: i.isPrimary,
  };
}

export interface ErpContact { PRSN?: number; NAME: string; NAME2: string; ISACTIVE: string; TPRSN: string; ISPROSP: string; [k: string]: unknown }

/**
 * Γραμμή PRSNOUT για το SoftOne. `TPRSN: "0"` = Out (επαφή, όχι εργαζόμενος).
 * Κενά πεδία δεν στέλνονται: σε ενημέρωση δεν σβήνουν ό,τι έχει ήδη η καρτέλα.
 */
export function toErpContact(c: { firstName: string; lastName: string; role: string | null; email: string | null; phone: string | null; mobile: string | null; s1Prsn: number | null }): ErpContact {
  const row: ErpContact = { NAME: c.firstName.slice(0, 64), NAME2: c.lastName.slice(0, 64), ISACTIVE: "1", TPRSN: "0", ISPROSP: "0" };
  if (c.s1Prsn) row.PRSN = c.s1Prsn;
  if (c.role) row.SPECIALTY = c.role.slice(0, 64);
  if (c.email) row.EMAIL = c.email.slice(0, 128);
  if (c.phone) row.PHONE1 = c.phone.slice(0, 20);
  if (c.mobile) row.MOBILEPHONE = c.mobile.slice(0, 20);
  return row;
}

/** Η σύνδεση της επαφής με τον πελάτη: μία γραμμή TRDPRSNOUT ανά συναλλασσόμενο. */
export function toErpContactLink(trdr: string, comments: string | null = null) {
  return [{ LINENUM: 9000001, TRDR: Number(trdr), ISACTIVE: "1", ...(comments ? { COMMENTS: comments.slice(0, 2000) } : {}) }];
}

/** Συντεταγμένες για το SoftOne: 6 δεκαδικά, κενό όταν δεν ξέρουμε (δεν στέλνουμε μηδενικά). */
export function toErpCoords(lat: number | null | undefined, lng: number | null | undefined): { LATITUDE: string; LONGITUDE: string } | Record<string, never> {
  if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) return {};
  return { LATITUDE: lat.toFixed(6), LONGITUDE: lng.toFixed(6) };
}
