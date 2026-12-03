/**
 * Κέντρο εισαγωγής → οδηγός, χωρίς δεύτερο ανέβασμα και χωρίς να αποθηκευτεί το αρχείο πουθενά: το File μένει στη μνήμη του
 * browser (μία θέση) κατά τη μετάβαση `router.push`, και ο οδηγός το παίρνει με το token του `?hub=…`.
 * shortcut: σε ανανέωση ή νέα καρτέλα η θέση είναι άδεια και ο χρήστης ανεβάζει ξανά — αν γίνει συχνό, IndexedDB.
 */
export type HubHandoff = { token: string; noCreate: boolean; /** JSON `{icecat, eprel}` όπως το δέχονται τα routes */ enrich?: string };

export const HUB_GONE = "Το αρχείο του Κέντρου εισαγωγής δεν είναι πια εδώ (ανανεώθηκε ή άνοιξε σε νέα καρτέλα η σελίδα) — ανέβασέ το ξανά στο Κέντρο εισαγωγής.";

let slot: { token: string; file: File } | null = null;

/** Κρατά το αρχείο για τον επόμενο οδηγό (αντικαθιστά ό,τι υπήρχε) και δίνει το token του URL. */
export function handOff(file: File): string {
  const token = crypto.randomUUID().replace(/-/g, "");
  slot = { token, file };
  return token;
}

/** Το αρχείο του token, μία φορά (η θέση αδειάζει)· null όταν δεν υπάρχει. */
export function take(token: string): File | null {
  if (slot?.token !== token) return null;
  const { file } = slot;
  slot = null;
  return file;
}

/** Οι παράμετροι της σελίδας → handoff, ή null όταν η σελίδα άνοιξε κανονικά. */
export function hubFromParams(sp: Record<string, string | string[] | undefined>): HubHandoff | null {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) as string | undefined;
  const token = one("hub");
  if (!token || !/^[a-z0-9]{10,40}$/i.test(token)) return null;
  const enrich = one("enrich");
  return { token, noCreate: one("intent") === "fill", ...(enrich ? { enrich } : {}) };
}
