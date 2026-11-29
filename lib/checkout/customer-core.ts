import { phoneDigits } from "@/lib/orders/contact";

/**
 * Καρτέλα πελάτη για αγορά επισκέπτη: το email και τα στοιχεία της παραγγελίας, χωρίς κωδικό (κανείς δεν συνδέεται
 * με αυτήν μέχρι να ορίσει κωδικό με «Ξέχασα τον κωδικό», δηλαδή με επιβεβαίωση του email) και χωρίς newsletter.
 */
export function guestCustomerData(contact: { firstName: string; lastName: string; phone: string }, email: string) {
  const pk = phoneDigits(contact.phone).slice(-10);
  const isMobile = pk.startsWith("69");
  return {
    email: email.trim().toLowerCase(), firstName: contact.firstName.trim().slice(0, 80), lastName: contact.lastName.trim().slice(0, 120),
    mobile: isMobile ? pk : null, phone: isMobile ? null : pk || null, phoneKey: pk || null, source: "web", tags: ["αγορά-επισκέπτη"],
  };
}

/** Newsletter από το ταμείο μόνο με ρητό τικ: ό,τι δεν είναι ακριβώς `true` (κενό, "false", 1) δεν είναι συγκατάθεση. */
export const newsletterConsent = (v: unknown): boolean => v === true;
