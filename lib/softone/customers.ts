import "server-only";
import type { Address, Customer } from "@prisma/client";
import { db } from "@/lib/db";
import { s1, getS1Config } from "@/lib/softone";
import { getSetting } from "@/lib/settings/store";
import { erpCodes, mapCustomer, resolveDoy } from "./customer-map";
import type { NewErpCustomer } from "./order-doc-core";
import { toErpCoords } from "@/lib/epaggelmaties/contacts-core";

/**
 * SoftOne CUSTOMER (table TRDR) ⇄ shop Customer.
 * Official services only (getData / setData / getBrowserInfo+getBrowserData).
 * Rules: read-before-write on update (echo every field we don't own), never
 * overwrite ERP fiscal identity from the shop once linked, log every sync as
 * a CustomerEvent and keep erpSyncStatus / erpLastError on the customer.
 *
 * Field map (shop → ERP): see docs/customers.md.
 */
export interface ErpCustomerRow { TRDR: string; CODE: string; NAME: string; AFM?: string; IRSDATA?: string; ADDRESS?: string; ZIP?: string; CITY?: string; DISTRICT?: string; PHONE01?: string; PHONE02?: string; EMAIL?: string; ISACTIVE?: string; REMARKS?: string; INSDATE?: string; UPDDATE?: string }

async function defaults() {
  const { data } = await getSetting("softone");
  return {
    prefix: String(data.customerCodePrefix || "WEB"),
    // κενό = από τους πίνακες του SoftOne (Ελλάδα / EUR) — βλ. customer-map.ts
    country: String(data.customerCountry || ""),
    currency: String(data.customerCurrency || ""),
    vatSts: String(data.customerVatSts || "1"),
    trdCategory: String(data.customerTrdCategory || ""),
    payment: String(data.customerPayment || ""),
    autoPush: data.customersAutoPush === true,
  };
}

export const erpCodeFor = (prefix: string, number: number) => `${prefix}${String(number).padStart(6, "0")}`;
export const displayName = (c: Pick<Customer, "type" | "company" | "firstName" | "lastName">) => (c.type === "business" && c.company ? c.company : `${c.lastName} ${c.firstName}`.trim());

/**
 * Shop customer + default address → CUSTOMER master row (fields we own). Οι κωδικοί πινάκων (IRSDATA, DISTRICT) και τα
 * εμπορικά πεδία (COUNTRY, SOCURRENCY, VATSTS, TRDCATEGORY, PAYMENT) προστίθενται στο push από το customer-map.
 */
export function toErpCustomer(c: Customer, addr: Address | null, d: Awaited<ReturnType<typeof defaults>>) {
  const row: Record<string, string> = {
    CODE: c.erpCode || erpCodeFor(d.prefix, c.number),
    NAME: displayName(c).slice(0, 128),
    ISACTIVE: c.status === "active" ? "1" : "0",
    ISPROSP: "0",
  };
  // κενά πεδία δεν στέλνονται: δεν σβήνουμε ό,τι έχει ήδη η καρτέλα του SoftOne
  if (c.email) row.EMAIL = c.email.slice(0, 128);
  if (c.vatNumber) row.AFM = c.vatNumber;
  if (c.phone) row.PHONE01 = c.phone.slice(0, 20);
  if (c.mobile) row.PHONE02 = c.mobile.slice(0, 20);
  if (c.profession) row.JOBTYPETRD = c.profession.slice(0, 128);
  if (addr) {
    if (addr.street.trim()) row.ADDRESS = `${addr.street}${addr.number ? ` ${addr.number}` : ""}`.slice(0, 100);
    if (addr.zip.replace(/\D/g, "")) row.ZIP = addr.zip.replace(/\D/g, "");
    if (addr.city.trim()) row.CITY = addr.city.slice(0, 30);
    Object.assign(row, toErpCoords(addr.lat, addr.lng)); // σημείο στον χάρτη, ίδιο με το e-shop
  }
  row.REMARKS = `e-shop πελάτης #${c.number}${c.type === "business" ? " (εταιρεία)" : ""}`;
  return row;
}

/** Extra addresses → CUSBRANCH lines (LINENUM kept for existing, ≥ 9000001 for new). */
export function toErpBranches(addrs: Address[], districtOf: (a: Address) => string | null = () => null) {
  let next = 9000001;
  return addrs.map((a) => ({
    LINENUM: a.erpBranch ?? next++,
    CODE: (a.label || a.city).slice(0, 25),
    NAME: (a.recipient || a.label || a.city).slice(0, 64),
    ISACTIVE: "1",
    VATSTS: "1",
    ADDRESS: `${a.street}${a.number ? ` ${a.number}` : ""}`.slice(0, 100),
    ZIP: a.zip,
    CITY: a.city.slice(0, 30),
    ...(districtOf(a) ? { DISTRICT: districtOf(a)! } : {}),
    ...toErpCoords(a.lat, a.lng),
    ...(a.phone ? { PHONE01: a.phone.slice(0, 20) } : {}),
    ...(a.notes ? { REMARKS: a.notes.slice(0, 2000) } : {}),
  }));
}

async function event(customerId: string, kind: string, meta: unknown, staffId?: string | null) {
  await db.customerEvent.create({ data: { customerId, kind, meta: meta as object, staffId: staffId ?? null } }).catch(() => null);
}

/** Create or update the ERP customer. Returns TRDR + CODE. */
export async function pushCustomerToErp(customerId: string, staffId?: string | null, opts: { trdCategory?: string } = {}) {
  if (!(await getS1Config())) return { ok: false as const, error: "Το SoftOne δεν έχει ρυθμιστεί." };
  const c = await db.customer.findUniqueOrThrow({ where: { id: customerId }, include: { addresses: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] } } });
  // ο καλών μπορεί να επιβάλει λογιστική κατηγορία (οι επαγγελματίες θέλουν ρητά την 8, η ρύθμιση είναι κενή)
  const d = { ...(await defaults()), ...(opts.trdCategory ? { trdCategory: opts.trdCategory } : {}) };
  const main = c.addresses.find((a) => a.isDefault) ?? c.addresses[0] ?? null;
  const extras = c.addresses.filter((a) => a.id !== main?.id);
  try {
    let existing: Record<string, string> = {};
    if (c.erpTrdr) {
      const cur = await s1("getData", { object: "CUSTOMER", key: c.erpTrdr, locateinfo: "CUSTOMER:CODE,NAME,AFM,IRSDATA,ADDRESS,ZIP,CITY,DISTRICT,PHONE01,PHONE02,EMAIL,ISACTIVE,REMARKS,COUNTRY,SOCURRENCY,VATSTS,TRDCATEGORY,PAYMENT" });
      if (!cur.success) throw new Error(cur.error ?? "getData failed");
      existing = (cur.data?.CUSTOMER?.[0] ?? {}) as Record<string, string>;
    }
    const codes = await erpCodes();
    const mapped = mapCustomer(c, main, codes, d);
    const blocking = mapped.issues.filter((i) => i.level === "error");
    if (blocking.length) throw new Error(blocking.map((i) => `${i.field}: ${i.text}`).join(" · "));
    // εμπορικά πεδία (χώρα, νόμισμα, καθεστώς ΦΠΑ, κατηγορία, πληρωμή): μόνο σε νέα καρτέλα ή όπου η καρτέλα είναι κενή —
    // το SoftOne δεν επιτρέπει αλλαγή νομίσματος σε συναλλασσόμενο με παραστατικά
    const commercial = Object.fromEntries(Object.entries(mapped.commercial).filter(([k]) => !c.erpTrdr || !existing[k]));
    const row = { ...existing, ...toErpCustomer(c, main, d), ...mapped.fields, ...commercial };
    // ERP owns fiscal identity once linked: never blank AFM/IRSDATA from the shop
    if (c.erpTrdr && existing.AFM && !c.vatNumber) row.AFM = existing.AFM;
    if (c.erpTrdr && existing.IRSDATA && !mapped.fields.IRSDATA) row.IRSDATA = existing.IRSDATA;
    const data: Record<string, unknown> = { CUSTOMER: [row] };
    const districtOf = (a: Address) => mapCustomer(c, a, codes, d).fields.DISTRICT ?? null;
    if (extras.length) data.CUSBRANCH = toErpBranches(extras, districtOf);
    const res = await s1("setData", { OBJECT: "CUSTOMER", KEY: c.erpTrdr ?? "", data });
    if (!res.success) throw new Error(res.error ?? `setData errorcode ${res.errorcode}`);
    const trdr = String(res.id ?? c.erpTrdr ?? "");
    // read back to confirm (success:true ≠ persisted)
    const back = await s1("getData", { object: "CUSTOMER", key: trdr, locateinfo: "CUSTOMER:CODE,NAME,AFM,EMAIL;CUSBRANCH:LINENUM,CODE" });
    const saved = (back.data?.CUSTOMER?.[0] ?? {}) as Record<string, string>;
    const branches = (back.data?.CUSBRANCH ?? []) as { LINENUM: string; CODE: string }[];
    for (const a of extras) { const b = branches.find((x) => x.CODE === (a.label || a.city).slice(0, 25)); if (b) await db.address.update({ where: { id: a.id }, data: { erpBranch: Number(b.LINENUM) } }); }
    await db.customer.update({ where: { id: c.id }, data: { erpTrdr: trdr, erpCode: saved.CODE ?? row.CODE, erpSyncStatus: "sent", erpSyncedAt: new Date(), erpLastError: null } });
    await event(c.id, "erp-push", { trdr, code: saved.CODE ?? row.CODE, name: saved.NAME }, staffId);
    return { ok: true as const, trdr, code: saved.CODE ?? row.CODE };
  } catch (e) {
    const error = e instanceof Error ? e.message : "Αποτυχία";
    await db.customer.update({ where: { id: c.id }, data: { erpSyncStatus: "failed", erpLastError: error } });
    await event(c.id, "erp-push", { error }, staffId);
    return { ok: false as const, error };
  }
}

/** Refresh identity / contact fields from the ERP record (ERP wins). */
export async function pullCustomerFromErp(customerId: string, staffId?: string | null) {
  const c = await db.customer.findUniqueOrThrow({ where: { id: customerId } });
  if (!c.erpTrdr) return { ok: false as const, error: "Ο πελάτης δεν είναι συνδεδεμένος με το SoftOne." };
  try {
    const r = await s1("getData", { object: "CUSTOMER", key: c.erpTrdr, locateinfo: "CUSTOMER:CODE,NAME,AFM,IRSDATA,ADDRESS,ZIP,CITY,DISTRICT,PHONE01,PHONE02,EMAIL,ISACTIVE,JOBTYPETRD" });
    if (!r.success) throw new Error(r.error ?? "getData failed");
    const row = (r.data?.CUSTOMER?.[0] ?? {}) as Record<string, string>;
    await db.customer.update({ where: { id: c.id }, data: { erpCode: row.CODE, vatNumber: row.AFM || c.vatNumber, doy: row.IRSDATA || c.doy, phone: row.PHONE01 || c.phone, mobile: row.PHONE02 || c.mobile, profession: row.JOBTYPETRD || c.profession, ...(c.type === "business" ? { company: row.NAME || c.company } : {}), erpSyncStatus: "linked", erpSyncedAt: new Date(), erpLastError: null } });
    await event(c.id, "erp-pull", { code: row.CODE, name: row.NAME }, staffId);
    return { ok: true as const, row };
  } catch (e) {
    const error = e instanceof Error ? e.message : "Αποτυχία";
    await db.customer.update({ where: { id: c.id }, data: { erpSyncStatus: "failed", erpLastError: error } });
    return { ok: false as const, error };
  }
}

/** Search ERP customers by ΑΦΜ, email or name (browser CUSTOMER, filters use `=` and `*` prefix wildcard). */
export async function searchErpCustomers(q: { afm?: string; email?: string; name?: string }): Promise<ErpCustomerRow[]> {
  const filters = [q.afm && `CUSTOMER.AFM=${q.afm}`, q.email && `CUSTOMER.EMAIL=${q.email}`, q.name && `CUSTOMER.NAME=${q.name}*`].filter(Boolean).join("&");
  if (!filters) return [];
  const info = await s1("getBrowserInfo", { object: "CUSTOMER", list: "", filters });
  if (!info.success || !info.reqID) return [];
  const data = await s1("getBrowserData", { reqID: info.reqID, start: 0, limit: 20 });
  if (!data.success) return [];
  const fields = (info.fields as { name: string }[] | undefined)?.map((f) => f.name.replace(/^CUSTOMER\./, "")) ?? [];
  return ((data.rows ?? []) as string[][]).map((r) => Object.fromEntries(r.map((v, i) => [fields[i] ?? String(i), v]))) as unknown as ErpCustomerRow[];
}

/** Link an existing ERP customer to a shop customer (by TRDR) and pull its identity. */
export async function linkCustomerToErp(customerId: string, trdr: string, staffId?: string | null, opts: { pull?: boolean } = {}) {
  const clash = await db.customer.findFirst({ where: { erpTrdr: trdr, NOT: { id: customerId } } });
  if (clash) return { ok: false as const, error: `Ο TRDR ${trdr} είναι ήδη συνδεδεμένος με τον πελάτη ${clash.email}.` };
  await db.customer.update({ where: { id: customerId }, data: { erpTrdr: trdr, erpSyncStatus: "linked" } });
  await event(customerId, "erp-link", { trdr }, staffId);
  // `pull: false`: ο καλών κρατά τα δικά του στοιχεία (οι επαγγελματίες τα έχουν από το μητρώο ΑΑΔΕ)
  if (opts.pull === false) return { ok: true as const, trdr };
  return pullCustomerFromErp(customerId, staffId);
}

export async function shouldAutoPush() {
  return (await defaults()).autoPush && !!(await getS1Config());
}

/** Έλεγχος πριν την αποστολή: τι θα σταλεί και τι λείπει — χωρίς καμία κλήση στο SoftOne. */
export async function erpPreflight(customerId: string) {
  const c = await db.customer.findUnique({ where: { id: customerId }, include: { addresses: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] } } });
  if (!c) return null;
  const d = await defaults();
  const main = c.addresses.find((a) => a.isDefault) ?? c.addresses[0] ?? null;
  const codes = await erpCodes();
  const m = mapCustomer(c, main, codes, d);
  const row: Record<string, string> = { ...toErpCustomer(c, main, d), ...m.fields, ...(c.erpTrdr ? {} : m.commercial) };
  return { linked: !!c.erpTrdr, row, commercial: m.commercial, issues: m.issues, lastError: c.erpLastError };
}

/** Η κατηγορία των πελατών τιμολογίου του eshop στο SoftOne (267 καρτέλες, ανάγνωση 24/11/2026). Ισχύει όταν η ρύθμιση είναι κενή. */
const ESHOP_TRDCATEGORY = "8";

/**
 * Η καρτέλα πελάτη (TRDR) με αυτόν τον ΑΦΜ στο SoftOne, ή null. Πετά σφάλμα όταν δεν μπόρεσε να ελεγχθεί — ο καλών ΔΕΝ
 * πρέπει τότε να ανοίξει νέα καρτέλα στα τυφλά. Με πολλές καρτέλες στον ίδιο ΑΦΜ: πρώτα η κατηγορία ESHOP (8), μετά η παλαιότερη.
 */
export async function findErpCustomerByAfm(afm: string): Promise<string | null> {
  if (!/^\d{9}$/.test(afm)) return null; // μόνο ψηφία μπαίνουν στο φίλτρο (κείμενο SQL χωρίς παραμέτρους)
  const { getTable } = await import("./lookups");
  const rows = await getTable("TRDR", ["TRDR", "TRDCATEGORY"], `SODTYPE=13 AND AFM='${afm}'`);
  return rows.sort((a, b) => Number(b[1] === ESHOP_TRDCATEGORY) - Number(a[1] === ESHOP_TRDCATEGORY) || Number(a[0]) - Number(b[0]))[0]?.[0] || null;
}

/**
 * Νέα καρτέλα πελάτη τιμολογίου στο SoftOne για παραγγελία του eshop (ο αγοραστής μπορεί να είναι επισκέπτης, χωρίς
 * λογαριασμό). Ίδια μορφή με τις καρτέλες που ανοίγει σήμερα το προσωπικό με το χέρι: κατηγορία ESHOP, Ελλάδα / EUR,
 * κανονικό καθεστώς ΦΠΑ, Δ.Ο.Υ. ως ΟΝΟΜΑ (το TRDR.IRSDATA κρατά κείμενο: 572 καρτέλες με όνομα, μόνο οι 7 που έστειλε
 * παλιότερα το site με κωδικό έχουν αριθμό). Κωδικός = πρόθεμα ρυθμίσεων (WEB) + ΑΦΜ: μοναδικός ανά ΑΦΜ, δεν συγκρούεται με
 * την αρίθμηση του προσωπικού. Έδρα από το μητρώο ΑΑΔΕ όταν απαντά. Διαβάζεται πίσω: `success:true` ≠ αποθηκεύτηκε.
 * Καλείται μόνο από την αποστολή παραγγελίας· δεύτερη δικλείδα το S1_ORDER_WRITE, όπως στο παραστατικό.
 */
export async function createInvoiceCustomer(c: NewErpCustomer): Promise<{ ok: true; trdr: string; code: string } | { ok: false; error: string }> {
  if (process.env.S1_ORDER_WRITE !== "1") return { ok: false, error: "οι εγγραφές παραγγελιών στο SoftOne είναι κλειστές σε αυτόν τον διακομιστή" };
  try {
    const row = await invoiceCustomerRow(c);
    const res = await s1("setData", { OBJECT: "CUSTOMER", KEY: "", data: { CUSTOMER: [row] } });
    if (!res?.success) throw new Error(res?.error ?? `setData errorcode ${res?.errorcode}`);
    const trdr = String(res.id ?? "") || (await findErpCustomerByAfm(c.afm)) || "";
    if (!trdr) throw new Error("το SoftOne απάντησε «επιτυχία» αλλά η καρτέλα δεν βρίσκεται");
    const back = await s1("getData", { object: "CUSTOMER", key: trdr, locateinfo: "CUSTOMER:CODE,NAME,AFM" });
    const saved = (back?.data?.CUSTOMER?.[0] ?? {}) as Record<string, string>;
    if (String(saved.AFM ?? "").replace(/\D/g, "") !== c.afm) throw new Error(`η καρτέλα ${trdr} δεν διαβάζεται πίσω με ΑΦΜ ${c.afm} — έλεγξέ τη στο ERP`);
    return { ok: true, trdr, code: saved.CODE || row.CODE };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "αποτυχία" };
  }
}

/** Η γραμμή CUSTOMER της νέας καρτέλας. Χωρίς καμία κλήση στο SoftOne (μόνο το μητρώο ΑΑΔΕ για την έδρα). */
export async function invoiceCustomerRow(c: NewErpCustomer): Promise<Record<string, string>> {
  const d = await defaults(), codes = await erpCodes();
  const doy = resolveDoy(c.doy, codes.L);
  const seat = await import("@/lib/aade/vat").then((m) => m.lookupAfm(c.afm)).then((r) => (r.ok ? r.company : null)).catch(() => null);
  const zip = seat?.zip?.replace(/\D/g, "") ?? "";
  const district = zip ? codes.L.zips.get(zip) ?? null : null;
  const row: Record<string, string> = {
    CODE: `${d.prefix}${c.afm}`,
    // « ? » στη θέση παύλας: έτσι έρχονται κάποιες επωνυμίες από το μητρώο
    NAME: c.name.replace(/\s\?\s/g, " - ").slice(0, 128), AFM: c.afm, ISACTIVE: "1", ISPROSP: "0",
    COUNTRY: d.country || codes.country, SOCURRENCY: d.currency || codes.currency, VATSTS: d.vatSts, TRDCATEGORY: d.trdCategory || ESHOP_TRDCATEGORY,
    ...(d.payment ? { PAYMENT: d.payment } : {}),
    ...(c.doy ? { IRSDATA: (doy && "id" in doy ? doy.name : c.doy.toLocaleUpperCase("el-GR")).slice(0, 64) } : {}),
    ...(c.activity ? { JOBTYPETRD: c.activity.slice(0, 128) } : {}),
    ...(c.phone ? { PHONE01: c.phone.slice(0, 20) } : {}),
    ...(c.email ? { EMAIL: c.email.slice(0, 128) } : {}),
    ...(seat?.address ? { ADDRESS: seat.address.replace(/\s+/g, " ").trim().slice(0, 100) } : {}), ...(zip ? { ZIP: zip } : {}), ...(seat?.city ? { CITY: seat.city.slice(0, 30) } : {}), ...(district ? { DISTRICT: district } : {}),
    REMARKS: `e-shop: τιμολόγιο παραγγελίας ${c.order}`,
  };
  return row;
}

