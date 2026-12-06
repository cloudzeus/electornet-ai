/** Καθαρή λογική της ενεργοποίησης επαγγελματικού λογαριασμού — χωρίς βάση ή SoftOne. */

export type ErpOutcome = "linked" | "created" | "queued" | "conflict" | "member";

/** Ενεργοποιείται μόνο εγκεκριμένος λογαριασμός που δεν έχει ακόμη καρτέλα ERP: η δεύτερη φορά δεν κάνει τίποτα. */
export function needsActivation(c: { b2bStatus: string | null; erpTrdr: string | null }): boolean {
  return c.b2bStatus === "approved" && !c.erpTrdr;
}

/**
 * Καρτέλα μέλους / συνεργαζόμενου καταστήματος: τιμολογιακή κατηγορία 100 Αθήνα, 110 E-shop Αθήνα,
 * 200 Περιφέρεια, 210 E-shop Περιφέρεια — ή εμπορική κατηγορία 1–4 «ΜΕΛΟΣ Α–Δ ΚΑΤΗΓΟΡΙΑΣ».
 * Τέτοια καρτέλα ΔΕΝ δένεται σε λογαριασμό eshop: θα του έδινε τις τιμές χονδρικής του μέλους.
 */
const MEMBER_PRC = new Set(["100", "110", "200", "210"]);
export function isMemberCard(c: { prcCategory: string; trdBusiness: string }): boolean {
  if (MEMBER_PRC.has(c.prcCategory.trim())) return true;
  const b = Number(c.trdBusiness.trim());
  return Number.isInteger(b) && b >= 1 && b <= 4;
}

/**
 * Τι γίνεται με το ERP. Η καρτέλα μέλους υπερισχύει κάθε άλλου: δεν αγγίζεται ποτέ.
 * `cardUnknown`: βρήκαμε TRDR αλλά δεν διαβάσαμε τι καρτέλα είναι (ο GetTable κρύβει ανενεργές
 * γραμμές) — τότε ΔΕΝ δένεται τίποτα, το κρίνει άνθρωπος.
 */
export function erpOutcome(x: { found: string | null; isMember?: boolean; takenByOther?: boolean; canWrite?: boolean; cardUnknown?: boolean }): ErpOutcome {
  if (x.found) return x.isMember ? "member" : x.takenByOther || x.cardUnknown ? "conflict" : "linked";
  return x.canWrite ? "created" : "queued";
}
