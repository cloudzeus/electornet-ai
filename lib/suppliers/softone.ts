import "server-only";
import { db } from "@/lib/db";
import { getTable } from "@/lib/softone/lookups";
import { parseEmails } from "./core";

/**
 * Από το SoftOne, μόνο ανάγνωση: ποιος προμηθευτής δίνει κάθε ενεργό προϊόν (MTRL.MTRSUP) και τα στοιχεία επικοινωνίας
 * του (TRDR, SODTYPE = 12). Ό,τι έγραψε ή έκλεισε χρήστης μας δεν το πατάμε.
 */
const BATCH = 250; // όλα τα είδη μαζί λήγουν από χρόνο

export async function syncSupplierLinks(): Promise<{ suppliers: number; newContacts: number; stale: number; items: number; linked: number }> {
  const rows = await getTable("TRDR", ["TRDR", "CODE", "NAME", "AFM", "EMAIL", "PHONE01"], "SODTYPE=12");
  if (!rows.length) throw new Error("Το SoftOne δεν επέστρεψε προμηθευτές.");
  const s1 = rows.map(([trdr, code, name, afm, email, phone]) => ({ trdr: Number(trdr), code, name: name.trim(), afm: afm.trim() || null, emails: parseEmails(email), phone: phone.trim() || null })).filter((r) => Number.isInteger(r.trdr) && r.name);

  await db.supplier.createMany({ data: s1.map((r) => ({ s1Trdr: r.trdr, code: r.code, name: r.name, afm: r.afm, lastSyncedAt: new Date() })), skipDuplicates: true });
  const mine = await db.supplier.findMany({ where: { s1Trdr: { in: s1.map((r) => r.trdr) } }, select: { id: true, s1Trdr: true, email: true, phone: true, contacts: { where: { source: "softone", active: true }, select: { id: true, email: true } } } });
  const byTrdr = new Map(mine.map((m) => [m.s1Trdr, m]));

  const contacts: { supplierId: string; email: string; phone: string | null; source: string }[] = [], stale: string[] = [];
  for (const r of s1) {
    const m = byTrdr.get(r.trdr);
    if (!m) continue;
    contacts.push(...r.emails.map((email) => ({ supplierId: m.id, email, phone: r.phone, source: "softone" })));
    stale.push(...m.contacts.filter((c) => !r.emails.includes(c.email)).map((c) => c.id));
    const patch = { ...(!m.email && r.emails[0] ? { email: r.emails[0] } : {}), ...(r.phone && r.phone !== m.phone ? { phone: r.phone } : {}) };
    if (Object.keys(patch).length) await db.supplier.update({ where: { id: m.id }, data: patch });
  }
  // skipDuplicates: επαφή που υπάρχει (και κλειστή) μένει όπως την άφησε ο χρήστης
  const created = await db.supplierContact.createMany({ data: contacts, skipDuplicates: true });
  if (stale.length) await db.supplierContact.updateMany({ where: { id: { in: stale } }, data: { active: false } });

  const items = await db.s1Item.findMany({ where: { active: true, missing: false }, select: { mtrl: true, supplierTrdr: true }, orderBy: { mtrl: "asc" } });
  const was = new Map(items.map((i) => [i.mtrl, i.supplierTrdr]));
  const changed = new Map<number | null, number[]>();
  let linked = 0;
  for (let i = 0; i < items.length; i += BATCH) {
    for (const [m, sup] of await getTable("MTRL", ["MTRL", "MTRSUP"], `MTRL IN (${items.slice(i, i + BATCH).map((x) => x.mtrl).join(",")})`)) {
      const mtrl = Number(m), trdr = Number(sup) || null;
      if (trdr) linked++;
      if (was.has(mtrl) && was.get(mtrl) !== trdr) changed.set(trdr, [...(changed.get(trdr) ?? []), mtrl]);
    }
  }
  for (const [supplierTrdr, mtrls] of changed) await db.s1Item.updateMany({ where: { mtrl: { in: mtrls } }, data: { supplierTrdr } });
  return { suppliers: s1.length, newContacts: created.count, stale: stale.length, items: items.length, linked };
}
