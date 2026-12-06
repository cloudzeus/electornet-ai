import "server-only";
import { db } from "@/lib/db";
import { s1, getS1Config } from "@/lib/softone";
import { toErpContact, toErpContactLink } from "@/lib/epaggelmaties/contacts-core";

/**
 * Επαφή πελάτη → SoftOne. Object «Επαφές» (PRSNOUT, TPRSN = Out) και σύνδεση με τον
 * συναλλασσόμενο μέσω TRDPRSNOUT. Το μητρώο προσωπικού (PRSNIN) δεν αγγίζεται ποτέ.
 *
 * `success: true` δεν σημαίνει αποθηκεύτηκε: διαβάζουμε πάντα πίσω την εγγραφή.
 * Σε ενημέρωση ΔΕΝ ξαναστέλνουμε τη σύνδεση — θα έφτιαχνε δεύτερη γραμμή στον πελάτη.
 */
export async function pushContactToErp(contactId: string, staffId?: string | null): Promise<{ ok: true; prsn: number } | { ok: false; error: string }> {
  if (!(await getS1Config())) return { ok: false, error: "Το SoftOne δεν έχει ρυθμιστεί." };
  const c = await db.customerContact.findUnique({ where: { id: contactId }, include: { customer: { select: { id: true, erpTrdr: true } } } });
  if (!c) return { ok: false, error: "Η επαφή δεν βρέθηκε." };
  if (!c.customer.erpTrdr) return { ok: false, error: "Ο πελάτης δεν έχει ακόμη καρτέλα στο SoftOne." };

  const isNew = !c.s1Prsn;
  const data: Record<string, unknown> = { PRSNOUT: [toErpContact(c)] };
  if (isNew) data.TRDPRSNOUT = toErpContactLink(c.customer.erpTrdr, c.role);
  try {
    const res = await s1("setData", { OBJECT: "PRSNOUT", KEY: c.s1Prsn ?? "", data });
    if (!res.success) throw new Error(res.error ?? `setData errorcode ${res.errorcode}`);
    const prsn = Number(res.id ?? c.s1Prsn);
    if (!prsn) throw new Error("Το SoftOne δεν επέστρεψε κωδικό επαφής.");
    const back = await s1("getData", { object: "PRSNOUT", key: prsn, locateinfo: "PRSNOUT:PRSN,NAME,NAME2" });
    const saved = (back.data?.PRSNOUT?.[0] ?? {}) as Record<string, string>;
    if (!saved.PRSN) throw new Error("Η επαφή δεν βρέθηκε μετά την αποθήκευση.");
    await db.customerContact.update({ where: { id: c.id }, data: { s1Prsn: prsn, s1SyncedAt: new Date(), s1Error: null } });
    await db.customerEvent.create({ data: { customerId: c.customer.id, kind: "b2b-contact", staffId: staffId ?? null, meta: { prsn, name: `${saved.NAME ?? ""} ${saved.NAME2 ?? ""}`.trim(), created: isNew } } }).catch(() => null);
    return { ok: true, prsn };
  } catch (e) {
    const error = e instanceof Error ? e.message : "Αποτυχία";
    await db.customerContact.update({ where: { id: c.id }, data: { s1Error: error } }).catch(() => null);
    await db.customerEvent.create({ data: { customerId: c.customer.id, kind: "b2b-contact", staffId: staffId ?? null, meta: { error } } }).catch(() => null);
    return { ok: false, error };
  }
}
