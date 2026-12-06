/**
 * Καθαρή λογική της κατάστασης επαγγελματικού (B2B) λογαριασμού — χωρίς βάση ή δίκτυο.
 * Αφορά τους επαγγελματίες πελάτες του /epaggelmaties, ΟΧΙ τα μέλη/συνεργάτες του lib/b2b.
 */

export type B2bStatus = "pending" | "approved" | "rejected";

export const B2B_BLOCKED_MESSAGE =
  "Η αίτησή σας για επαγγελματικό λογαριασμό εξετάζεται. Θα λάβετε email μόλις εγκριθεί.";

/**
 * Μπλοκάρει τη σύνδεση μόνο όταν η αίτηση εκκρεμεί ΚΑΙ ο λογαριασμός δεν είχε ποτέ κωδικό:
 * ο λογαριασμός φτιάχτηκε από την αίτηση. Πελάτης που είχε ήδη κωδικό (λιανική) συνεχίζει
 * να μπαίνει κανονικά, ώστε μια αίτηση τρίτου με το email του να μην τον κλειδώνει έξω.
 */
export function b2bBlocksSignIn(c: { b2bStatus: string | null; passwordHash: string | null }): boolean {
  return c.b2bStatus === "pending" && !c.passwordHash;
}

export function b2bBadge(status: string | null): { label: string; tone: "b2b" | "pending" | "rejected" } | null {
  if (status === "approved") return { label: "B2B", tone: "b2b" };
  if (status === "pending") return { label: "B2B · εκκρεμεί", tone: "pending" };
  if (status === "rejected") return { label: "B2B · απορρίφθηκε", tone: "rejected" };
  return null;
}
