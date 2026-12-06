import "server-only";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings/store";
import { findErpCustomerByAfm, linkCustomerToErp, pushCustomerToErp } from "@/lib/softone/customers";
import { erpOutcome, isMemberCard, needsActivation, type ErpOutcome } from "./activate-core";

/** Η λογιστική κατηγορία των επαγγελματιών στο SoftOne. Ρητή: η ρύθμιση `customerTrdCategory` είναι κενή. */
const B2B_TRDCATEGORY = "8";

/**
 * Ενεργοποίηση εγκεκριμένου επαγγελματικού λογαριασμού: μόλις αποκτήσει τρόπο σύνδεσης (κωδικό ή
 * Microsoft/Google) τον δένουμε με καρτέλα πελάτη στο SoftOne. Τρέχει μία φορά — `needsActivation`.
 *
 * ΚΑΜΙΑ εγγραφή στο SoftOne χωρίς τη ρύθμιση «Αποστολή επαγγελματιών στο SoftOne» (κλειστή από
 * προεπιλογή): αλλιώς η καρτέλα μπαίνει σε ουρά (`erpSyncStatus: "queued"`) και την στέλνει άνθρωπος.
 */
export async function activateB2b(customerId: string): Promise<{ ok: true; erp: ErpOutcome | "skipped" } | { ok: false; error: string }> {
  const c = await db.customer.findUnique({ where: { id: customerId }, select: { id: true, b2bStatus: true, erpTrdr: true, vatNumber: true } });
  if (!c) return { ok: false, error: "Ο πελάτης δεν βρέθηκε." };
  if (!needsActivation(c)) return { ok: true, erp: "skipped" };
  if (!c.vatNumber) return { ok: false, error: "Ο πελάτης δεν έχει ΑΦΜ — δεν γίνεται σύνδεση με το SoftOne." };

  const canWrite = (await getSetting("softone")).data.b2bErpWrite === true;
  let found: string | null = null, isMember = false, takenByOther = false, cardUnknown = false;
  try {
    found = await findErpCustomerByAfm(c.vatNumber);
    if (found) {
      const { getTable } = await import("@/lib/softone/lookups");
      const rows = await getTable("TRDR", ["TRDR", "PRCCATEGORY", "TRDBUSINESS"], `SODTYPE=13 AND TRDR=${Number(found)}`);
      // κενή απάντηση = δεν ξέρουμε (ο GetTable δεν βλέπει ανενεργές καρτέλες): ποτέ «καθαρή καρτέλα»
      cardUnknown = !rows.length;
      const r = rows[0] ?? [];
      isMember = isMemberCard({ prcCategory: String(r[1] ?? ""), trdBusiness: String(r[2] ?? "") });
      takenByOther = !!(await db.customer.findFirst({ where: { erpTrdr: found, NOT: { id: customerId } }, select: { id: true } }));
    }
  } catch (e) {
    await db.customerEvent.create({ data: { customerId, kind: "b2b-activated", meta: { erp: "error", error: (e as Error).message } } }).catch(() => null);
    return { ok: false, error: "Το SoftOne δεν απάντησε. Ο λογαριασμός λειτουργεί· η καρτέλα θα συνδεθεί από τη διαχείριση." };
  }

  const outcome = erpOutcome({ found, isMember, takenByOther, canWrite, cardUnknown });
  if (outcome === "member" || outcome === "conflict") {
    await db.customer.update({ where: { id: customerId }, data: { erpSyncStatus: "conflict" } });
  } else if (outcome === "linked") {
    // χωρίς pull: τα στοιχεία τα έχουμε από το μητρώο ΑΑΔΕ και δεν τα θέλουμε γραμμένα από πάνω
    const r = await linkCustomerToErp(customerId, found!, null, { pull: false });
    if (!r.ok) return { ok: false, error: r.error };
  } else if (outcome === "created") {
    const r = await pushCustomerToErp(customerId, null, { trdCategory: B2B_TRDCATEGORY });
    if (!r.ok) { await db.customer.update({ where: { id: customerId }, data: { erpSyncStatus: "failed" } }); return { ok: false, error: r.error }; }
  } else {
    await db.customer.update({ where: { id: customerId }, data: { erpSyncStatus: "queued" } });
  }
  await db.customerEvent.create({ data: { customerId, kind: "b2b-activated", meta: { erp: outcome, trdr: found, isMember, takenByOther, cardUnknown } } }).catch(() => null);
  return { ok: true, erp: outcome };
}
