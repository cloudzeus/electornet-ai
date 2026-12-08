/**
 * BOX NOW: μετάφραση των καταστάσεων του δέματος στις δικές μας. Καθαρό — τρέχει και σε tests.
 * Οι τιμές `state` είναι του Partner API (BoxNow API Manual v7.2, §6 «Note … definitions of each parcel type event»).
 */

/** Οι καταστάσεις του Shipment μας, όπως και στους άλλους couriers. */
export type ShipState = "created" | "in-transit" | "out-for-delivery" | "delivered" | "returning" | "returned" | "cancelled" | "on-hold";

/** Ελληνικά για τη γραμμή πορείας του πελάτη και της διαχείρισης. */
export const BOXNOW_STATE_TEXT: Record<string, string> = {
  new: "Το voucher εκδόθηκε",
  "in-transit": "Σε μεταφορά",
  "in-depot": "Στην αποθήκη του BOX NOW",
  "wait-for-load": "Αναμονή φόρτωσης",
  "in-final-destination": "Στη θυρίδα — περιμένει παραλαβή",
  delivered: "Παραλήφθηκε από τη θυρίδα",
  "expired-return": "Έληξε ο χρόνος παραλαβής — επιστρέφεται",
  returned: "Επιστράφηκε",
  cancelled: "Ακυρώθηκε",
  lost: "Δεν βρίσκεται",
  missing: "Δεν βρίσκεται",
};

/**
 * BOX NOW → δική μας κατάσταση. Η θυρίδα δεν έχει «παράδοση στην πόρτα»: όταν το δέμα φτάσει στη θυρίδα
 * («in-final-destination») μπαίνει «out-for-delivery», γιατί εκείνη τη στιγμή ο πελάτης πρέπει να ειδοποιηθεί
 * να πάει να το παραλάβει. «delivered» σημαίνει ότι το άνοιξε και το πήρε.
 */
export function boxnowState(state: string | null | undefined): ShipState | null {
  switch ((state ?? "").trim().toLowerCase()) {
    case "new": return "created";
    case "in-transit": case "intransit": case "in-depot": case "wait-for-load": return "in-transit";
    case "in-final-destination": return "out-for-delivery";
    case "delivered": return "delivered";
    case "expired-return": return "returning";
    case "returned": return "returned";
    case "cancelled": case "canceled": return "cancelled";
    case "lost": case "missing": return "on-hold";
    default: return null;
  }
}

export interface BoxNowEvent { type?: string; locationDisplayName?: string; postalCode?: string; createTime?: string }
/** Τα γεγονότα ενός δέματος σε «checkpoints» σαν των άλλων couriers (νεότερο τελευταίο). */
export function boxnowCheckpoints(events: BoxNowEvent[] | undefined) {
  return (events ?? [])
    .map((e) => ({ code: String(e.type ?? ""), text: BOXNOW_STATE_TEXT[String(e.type ?? "").toLowerCase()] ?? String(e.type ?? ""), at: e.createTime ?? null, shop: e.locationDisplayName ?? null }))
    .sort((a, b) => (a.at ?? "").localeCompare(b.at ?? ""));
}
