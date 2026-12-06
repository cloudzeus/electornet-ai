/** Καθαρή λογική της απόφασης του διαχειριστή — χωρίς βάση ή email. */

/** Σύνδεσμος κωδικού στέλνεται μόνο σε λογαριασμό που δεν έχει ακόμη κωδικό. */
export function needsInvite(c: { passwordHash: string | null }): boolean {
  return !c.passwordHash;
}

/**
 * Εγκρίνεται μόνο ενεργός λογαριασμός με αίτηση που εκκρεμεί (ή που είχε απορριφθεί και το προσωπικό
 * το ξανασκέφτηκε). Μπλοκαρισμένος ή ανωνυμοποιημένος πελάτης ΔΕΝ εγκρίνεται: θα του στέλναμε
 * σύνδεσμο κωδικού σε λογαριασμό που κλείσαμε επίτηδες.
 */
export function canApprove(c: { status: string; b2bStatus: string | null }): boolean {
  return c.status === "active" && (c.b2bStatus === "pending" || c.b2bStatus === "rejected");
}
