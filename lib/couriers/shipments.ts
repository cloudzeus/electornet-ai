import "server-only";
import { floorLabel, streetOnly } from "@/lib/orders/model";
import { db } from "@/lib/db";
import { getBulkyRules, shippingLimits } from "@/lib/shipping/bulky-server";
import { PDFDocument } from "pdf-lib";
import { genikiCancel, genikiClose, genikiConfig, genikiCreateVoucher, genikiLabels, genikiTrack, GenikiError } from "./geniki/client";
import { e164, stateFromCheckpoint, zip5 } from "./geniki/soap";
import { appendLabel, eltaCancel, eltaConfig, eltaCreateVoucher, eltaLabels, eltaTrack, EltaError } from "./elta/client";
import { asapConfig, asapCreateShipment, asapLabels, asapTrack, AsapError } from "./asap/client";
import { boxnowCancel, boxnowConfig, boxnowCreateVoucher, boxnowLabels, boxnowParcels, BoxNowError } from "./boxnow/client";
import { boxnowCheckpoints, boxnowState } from "./boxnow/api";
import { boxnowQuote, compartmentFees, type CompartmentSize } from "@/lib/shipping/boxnow";
import { getSetting } from "@/lib/settings/store";
import type { AsapWebhookItem } from "./asap/webhook";
import { carrierDef } from "@/lib/shipping/carriers";
import { renderTemplate } from "@/lib/email/templates";
import { emailCtx } from "@/lib/email/layout";
import { sendMail } from "@/lib/email/send";
import { sendSms, smsReady } from "@/lib/sms/send";
import { greekMobile } from "@/lib/sms/gsm";
import { etaPhrase, outForDeliverySms } from "./asap/notify-text";

/**
 * Αποστολές με courier (Γενική Ταχυδρομική, ΕΛΤΑ Courier, ASAP μέσω LastMily): προσχέδιο από την παραγγελία, έκδοση voucher, ετικέτες,
 * ακύρωση, κλείσιμο ημέρας (μόνο Γενική) και παρακολούθηση. Ο courier είναι αυτός που διάλεξε ο πελάτης στο checkout.
 */
export const VOUCHER_CARRIERS = ["geniki", "elta", "asap", "boxnow"] as const;
export type VoucherCarrier = (typeof VOUCHER_CARRIERS)[number];
export const isVoucherCarrier = (v: unknown): v is VoucherCarrier => VOUCHER_CARRIERS.includes(v as VoucherCarrier);
export const COURIER_NAME: Record<VoucherCarrier, string> = { geniki: "Γενική Ταχυδρομική", elta: "ΕΛΤΑ Courier", asap: "ASAP Couriers", boxnow: "BOX NOW" };
/** Περιβάλλον του courier όπως αποθηκεύεται στο Shipment.env (test | live) — null = χωρίς στοιχεία σύνδεσης. */
export async function courierEnv(carrier: VoucherCarrier): Promise<"test" | "live" | null> {
  if (carrier === "elta") { const c = await eltaConfig(); return c ? (c.env === "production" ? "live" : "test") : null; }
  // το LastMily δίνει μόνο παραγωγή
  if (carrier === "asap") return (await asapConfig()) ? "live" : null;
  if (carrier === "boxnow") { const c = await boxnowConfig(); return c ? (c.env === "production" ? "live" : "test") : null; }
  const c = await genikiConfig(); return c ? c.env : null;
}
const errText = (e: unknown, fallback: string) => (e instanceof GenikiError || e instanceof EltaError || e instanceof AsapError || e instanceof BoxNowError ? e.message : fallback);
export const COD_MAX = 2000; // μέγιστη αντικαταβολή μετρητοίς
const DEFAULT_KG = 2; // όταν δεν ξέρουμε το βάρος ενός προϊόντος (βασική χρέωση Γενικής: έως 2 κιλά)
const ACTIVE = ["created", "closed", "in-transit", "out-for-delivery", "attempted", "on-hold", "returning"];

type ShipTo = { firstName?: string; lastName?: string; email?: string; phone?: string; street?: string; number?: string; floor?: string; zip?: string; city?: string; carrier?: string; locker?: { id?: string; name?: string; address?: string; zip?: string } };

export interface ShipmentDraft {
  orderId: string; number: string; carrier: string | null; name: string; address: string; city: string; zip: string; phone: string; email: string | null;
  pieces: number; weightKg: number; weightKnown: boolean; cod: number; comments: string; blockers: string[];
  /** διαστάσεις σε εκ. (μήκος, πλάτος, ύψος) όταν η παραγγελία είναι ένα τεμάχιο με γνωστές διαστάσεις */
  dimsCm: [number, number, number] | null;
  /** αξία προϊόντων με ΦΠΑ (χωρίς μεταφορικά) — ποσό ασφάλισης */
  goodsValue: number;
  /** BOX NOW: η θυρίδα που διάλεξε ο πελάτης και τα δέματα (ένα ανά τεμάχιο, με το μέγεθος θυρίδας του) */
  locker: { id: string; name: string } | null;
  lockerParcels: { size: CompartmentSize; name: string; value: number; weightKg: number | null }[];
}

/** Το προσχέδιο του voucher από την παραγγελία: παραλήπτης, τεμάχια, βάρος (από τα χαρακτηριστικά), αντικαταβολή. */
export async function shipmentDraft(orderId: string): Promise<ShipmentDraft | null> {
  const o = await db.order.findUnique({ where: { id: orderId }, select: { id: true, number: true, status: true, fulfilment: true, shipping: true, total: true, paymentMethod: true, guestEmail: true, customer: { select: { email: true } }, lines: { select: { qty: true, unitPrice: true, title: true, variant: { select: { productId: true } } } }, shipments: { where: { status: { in: ACTIVE } }, select: { id: true } } } });
  if (!o) return null;
  const s = (o.shipping ?? {}) as ShipTo;
  const limits = await shippingLimits(o.lines.map((l) => l.variant.productId));
  let kg = 0, known = true;
  for (const l of o.lines) { const w = limits.get(l.variant.productId)?.weightKg; if (w == null) known = false; kg += (w ?? DEFAULT_KG) * l.qty; }
  const cod = o.paymentMethod === "cod" ? Number(o.total) : 0;
  const one = o.lines.length === 1 && o.lines[0].qty === 1 ? limits.get(o.lines[0].variant.productId)?.dimsCm ?? null : null;
  const goodsValue = Math.round(o.lines.reduce((a, l) => a + Number(l.unitPrice) * l.qty, 0) * 100) / 100;
  // BOX NOW: ένα δέμα ανά τεμάχιο, καθένα στη μικρότερη θυρίδα που το δέχεται — όπως τιμολογεί και χρεώνεται
  const lockerPick = s.locker?.id ? { id: String(s.locker.id), name: String(s.locker.name ?? "") } : null;
  const toLocker = s.carrier === "boxnow";
  const rules = toLocker ? await getBulkyRules() : null;
  const fees = toLocker ? compartmentFees(await getSetting("shipping").then((x) => x.data).catch(() => ({}))) : null;
  // ανά γραμμή, ώστε κάθε δέμα να κρατά το όνομα και την αξία του προϊόντος του· ένα που δεν χωράει αδειάζει τη λίστα
  const perLine = !toLocker || !rules || !fees ? [] : o.lines.map((l) => {
    const lim = limits.get(l.variant.productId);
    const q = boxnowQuote([{ qty: l.qty, dimsCm: lim?.dimsCm ?? null, weightKg: lim?.weightKg ?? null }], fees, rules.lockerMaxKg);
    return q?.parcels.map((p) => ({ size: p.size, name: l.title, value: Number(l.unitPrice), weightKg: lim?.weightKg ?? null })) ?? null;
  });
  const lockerParcels = perLine.every((x) => x !== null) ? perLine.flatMap((x) => x!) : [];
  const blockers: string[] = [];
  if (o.fulfilment !== "courier") blockers.push("Η παραγγελία δεν είναι για αποστολή με courier.");
  if (s.carrier && !isVoucherCarrier(s.carrier)) blockers.push(`Ο courier που διάλεξε ο πελάτης (${carrierDef(s.carrier)?.name ?? s.carrier}) δεν έχει ακόμη έκδοση voucher από εδώ.`);
  if (o.shipments.length) blockers.push("Υπάρχει ήδη ενεργό voucher.");
  if (toLocker && !lockerPick) blockers.push("Η παραγγελία είναι για θυρίδα BOX NOW αλλά δεν έχει αποθηκευμένη θυρίδα.");
  if (toLocker && lockerPick && !lockerParcels.length) blockers.push("Κάποιο προϊόν του καλαθιού δεν χωράει σε θυρίδα BOX NOW (διαστάσεις ή βάρος) — χρειάζεται άλλος courier.");
  if (o.status === "cancelled" || o.status === "returned") blockers.push("Η παραγγελία έχει ακυρωθεί.");
  if (o.status === "pending" && o.paymentMethod !== "cod") blockers.push("Η παραγγελία δεν έχει πληρωθεί ακόμη.");
  if (cod > COD_MAX) blockers.push(`Αντικαταβολή πάνω από ${COD_MAX} €.`);
  if (o.lines.some((l) => limits.get(l.variant.productId)?.courier === false)) blockers.push("Περιέχει μεγάλη συσκευή (μόνο από κατάστημα).");
  return {
    orderId: o.id, number: o.number, carrier: s.carrier ?? "geniki",
    name: `${s.firstName ?? ""} ${s.lastName ?? ""}`.trim(), address: [streetOnly(s.street, s.number), s.number].filter(Boolean).join(" ") + (s.floor ? `, ${s.floor}ος` : ""),
    city: s.city ?? "", zip: zip5(s.zip), phone: e164(s.phone), email: s.email ?? o.customer?.email ?? o.guestEmail ?? null,
    pieces: Math.max(1, o.lines.reduce((a, l) => a + l.qty, 0)), weightKg: Math.max(0.5, Math.round(kg * 10) / 10), weightKnown: known, cod, comments: "", blockers,
    dimsCm: one, goodsValue, locker: lockerPick, lockerParcels,
  };
}

/** Επόμενη εργάσιμη για την παραλαβή από τον courier (σήμερα αν είναι εργάσιμη). */
function receivedDate(now = new Date()) {
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}

export async function createShipment(orderId: string, input: { weightKg: number; pieces: number; comments?: string }, staffId: string | null) {
  const d = await shipmentDraft(orderId);
  if (!d) return { ok: false as const, error: "Η παραγγελία δεν βρέθηκε." };
  if (d.blockers.length) return { ok: false as const, error: d.blockers.join(" ") };
  // στη θυρίδα δεν υπάρχει διεύθυνση παραλήπτη: το δέμα πάει στο APM, αρκούν όνομα, τηλέφωνο και email
  if (d.carrier === "boxnow" ? !d.name || !d.phone || !d.email : !d.name || !d.address || !d.city || d.zip.length !== 5) return { ok: false as const, error: d.carrier === "boxnow" ? "Λείπουν στοιχεία παραλήπτη (ονοματεπώνυμο, κινητό, email) — το BOX NOW τα απαιτεί." : "Λείπουν στοιχεία παραλήπτη (ονοματεπώνυμο, διεύθυνση, πόλη, ΤΚ)." };
  const weightKg = Math.min(999, Math.max(0.5, Number(input.weightKg) || d.weightKg)), pieces = Math.min(99, Math.max(1, Math.round(Number(input.pieces) || d.pieces)));
  const carrier: VoucherCarrier = d.carrier === "elta" || d.carrier === "asap" || d.carrier === "boxnow" ? d.carrier : "geniki";
  try {
    let made: { env: "test" | "live"; jobId: string | null; voucher: string; subVouchers: string[]; services: string | null };
    if (carrier === "boxnow") {
      const c = await boxnowConfig();
      if (!c) return { ok: false as const, error: "Λείπουν τα στοιχεία του BOX NOW (Ρυθμίσεις → Αποστολές & courier → BOX NOW: Client ID, Client secret)." };
      if (!d.locker || !d.lockerParcels.length) return { ok: false as const, error: "Η παραγγελία δεν έχει θυρίδα ή κάποιο προϊόν δεν χωράει σε θυρίδα." };
      const v = await boxnowCreateVoucher(c, {
        order: d.number, lockerId: d.locker.id,
        recipient: { name: d.name, phone: d.phone, email: d.email ?? "" },
        invoiceValue: d.goodsValue, cod: d.cod,
        parcels: d.lockerParcels,
      });
      made = { env: c.env === "production" ? "live" : "test", jobId: v.requestId, voucher: v.voucher, subVouchers: v.children, services: d.cod > 0 ? "cod" : null };
    } else if (carrier === "asap") {
      const c = await asapConfig();
      if (!c) return { ok: false as const, error: "Λείπουν τα στοιχεία της ASAP (Ρυθμίσεις → Αποστολές & courier → ASAP Couriers: Client ID, Client secret, ID της ASAP στο LastMily)." };
      // ο LastMily θέλει οδό / αριθμό χωριστά (για τις συντεταγμένες) — από τη διεύθυνση της παραγγελίας
      const o = await db.order.findUnique({ where: { id: orderId }, select: { shipping: true } });
      const s = (o?.shipping ?? {}) as ShipTo & { notes?: string };
      const notes = [floorLabel(s.floor), input.comments ?? "", s.notes ?? ""].filter((x) => x.trim()).join(" · ");
      const v = await asapCreateShipment(c, {
        order: d.number, pieces, weightKg, cod: d.cod,
        recipient: { name: d.name, phone: d.phone, street: s.street ? streetOnly(s.street, s.number) : d.address, number: s.number ?? null, zip: d.zip, city: d.city, notes },
      });
      made = { env: "live", jobId: v.shipmentId, voucher: v.voucher, subVouchers: v.parcels.filter((x) => x !== v.voucher), services: d.cod > 0 ? "cod" : null };
    } else if (carrier === "elta") {
      const c = await eltaConfig();
      if (!c) return { ok: false as const, error: "Λείπουν τα στοιχεία της ΕΛΤΑ Courier (ELTA_PELATIS, ELTA_USER, ELTA_PASS στο .env ή Ρυθμίσεις → Αποστολές & courier)." };
      const v = await eltaCreateVoucher(c, {
        receiver: { name: d.name, address: d.address, area: d.city, zip: d.zip, phone: d.phone, email: d.email, remarks: input.comments ?? "" },
        pieces, weightKg, cod: d.cod, refs: [d.number],
        // shortcut: διαστάσεις μόνο για ένα τεμάχιο — για πολλά δεν ξέρουμε πώς πακετάρονται, η ΕΛΤΑ μετρά με το βάρος
        dims: pieces === 1 && d.dimsCm ? { x: d.dimsCm[0], y: d.dimsCm[1], z: d.dimsCm[2] } : null,
        insurance: c.insurance ? d.goodsValue : 0,
        pickup: c.pickup ? { date: receivedDate() } : null,
      });
      made = { env: c.env === "production" ? "live" : "test", jobId: v.pickupOrder, voucher: v.voucher, subVouchers: v.children, services: d.cod > 0 ? "cod" : null };
    } else {
      const c = await genikiConfig();
      if (!c) return { ok: false as const, error: "Συμπλήρωσε τα στοιχεία της Γενικής Ταχυδρομικής (Ρυθμίσεις → Αποστολές & courier)." };
      const services = d.cod > 0 ? "αμ" : "";
      const v = await genikiCreateVoucher(c, {
        OrderId: d.number, Name: d.name.slice(0, 60), Address: d.address.slice(0, 80), Email: d.email ?? undefined, City: d.city.slice(0, 40), Telephone: d.phone, Zip: d.zip,
        Pieces: pieces, Weight: weightKg, Comments: (input.comments ?? "").slice(0, 40) || undefined, Services: services || undefined, CodAmount: d.cod, InsAmount: 0, ReceivedDate: receivedDate(),
      });
      made = { env: c.env, jobId: v.jobId, voucher: v.voucher, subVouchers: v.subVouchers, services: services || null };
    }
    const sh = await db.shipment.create({ data: { orderId, carrier, env: made.env, jobId: made.jobId, voucher: made.voucher, subVouchers: made.subVouchers, pieces: carrier === "boxnow" ? d.lockerParcels.length : pieces, weightKg, codAmount: d.cod, services: made.services, createdById: staffId } });
    await db.order.update({ where: { id: orderId }, data: { tracking: made.voucher, courier: carrier, ...(d.cod === 0 ? { status: "processing" } : {}) } });
    void import("@/lib/orders/staff-mail").then((m) => m.sendStaffOrderMail(orderId, "voucher")).catch(() => null);
    return { ok: true as const, shipment: sh };
  } catch (e) {
    return { ok: false as const, error: errText(e, `Η σύνδεση με ${carrier === "elta" ? "την ΕΛΤΑ Courier" : carrier === "asap" ? "την ASAP" : carrier === "boxnow" ? "το BOX NOW" : "τη Γενική"} απέτυχε.`) };
  }
}

export async function cancelShipment(id: string) {
  const sh = await db.shipment.findUnique({ where: { id }, select: { id: true, jobId: true, status: true, orderId: true, voucher: true, subVouchers: true, carrier: true } });
  if (!sh || !isVoucherCarrier(sh.carrier)) return { ok: false as const, error: "Η αποστολή δεν βρέθηκε." };
  // το API του LastMily δεν έχει ακύρωση αποστολής
  if (sh.carrier === "asap") return { ok: false as const, error: "Η ακύρωση αποστολής ASAP γίνεται από την ίδια την ASAP (τηλεφωνικά / στην πλατφόρμα LastMily) — το API δεν την υποστηρίζει." };
  if (sh.status !== "created") return { ok: false as const, error: sh.carrier === "geniki" ? "Ακυρώνεται μόνο πριν το κλείσιμο ημέρας. Μετά, επικοινωνία με το κατάστημα της Γενικής." : sh.carrier === "boxnow" ? "Ακυρώνεται μόνο όσο το δέμα είναι «νέο». Μετά, επικοινωνία με το BOX NOW (care@boxnow.gr)." : "Ακυρώνεται μόνο πριν την παραλάβει η ΕΛΤΑ. Μετά, επικοινωνία με την ΕΛΤΑ Courier." };
  try {
    if (sh.carrier === "boxnow") {
      const c = await boxnowConfig();
      if (!c || !sh.voucher) return { ok: false as const, error: "Λείπουν τα στοιχεία του BOX NOW." };
      // κάθε δέμα ακυρώνεται χωριστά (το master και τα παιδιά του)
      for (const id of [sh.voucher, ...sh.subVouchers]) await boxnowCancel(c, id);
    } else if (sh.carrier === "elta") {
      const c = await eltaConfig();
      if (!c || !sh.voucher) return { ok: false as const, error: "Λείπουν τα στοιχεία της ΕΛΤΑ Courier." };
      await eltaCancel(c, sh.voucher, "Ακύρωση από το e-shop");
    } else {
      const c = await genikiConfig();
      if (!c || !sh.jobId) return { ok: false as const, error: "Λείπουν τα στοιχεία της Γενικής." };
      await genikiCancel(c, sh.jobId, true);
    }
  } catch (e) { return { ok: false as const, error: errText(e, "Η ακύρωση απέτυχε.") }; }
  await db.shipment.update({ where: { id }, data: { status: "cancelled", cancelledAt: new Date() } });
  await db.order.updateMany({ where: { id: sh.orderId, tracking: sh.voucher }, data: { tracking: null } });
  return { ok: true as const };
}

/** Ετικέτες PDF για όσα vouchers δοθούν — αν είναι από δύο couriers, σε ένα PDF (πρώτα Γενική, μετά ΕΛΤΑ). */
export async function shipmentLabels(ids: string[]): Promise<Buffer> {
  const rows = await db.shipment.findMany({ where: { id: { in: ids }, carrier: { in: [...VOUCHER_CARRIERS] }, status: { not: "cancelled" }, voucher: { not: null } }, select: { voucher: true, carrier: true, jobId: true, subVouchers: true }, orderBy: { createdAt: "asc" } });
  const of = (c: VoucherCarrier) => rows.filter((r) => r.carrier === c).map((r) => r.voucher!);
  const parts: Buffer[] = [];
  if (of("geniki").length) { const c = await genikiConfig(); if (!c) throw new GenikiError("Λείπουν τα στοιχεία της Γενικής."); parts.push(await genikiLabels(c, of("geniki"))); }
  if (of("elta").length) { const c = await eltaConfig(); if (!c) throw new EltaError("Λείπουν τα στοιχεία της ΕΛΤΑ Courier."); parts.push(await eltaLabels(c, of("elta"))); }
  const asapIds = rows.filter((r) => r.carrier === "asap" && r.jobId).map((r) => r.jobId!);
  if (asapIds.length) { const c = await asapConfig(); if (!c) throw new AsapError("Λείπουν τα στοιχεία της ASAP."); parts.push(await asapLabels(c, asapIds)); }
  // BOX NOW: ένα PDF A6 ανά δέμα — μαζί και τα παιδιά, γιατί κάθε δέμα έχει δική του ετικέτα
  const bnIds = rows.filter((r) => r.carrier === "boxnow").flatMap((r) => [r.voucher!, ...r.subVouchers]);
  if (bnIds.length) { const c = await boxnowConfig(); if (!c) throw new BoxNowError("Λείπουν τα στοιχεία του BOX NOW."); parts.push(await boxnowLabels(c, bnIds)); }
  if (!parts.length) throw new GenikiError("Δεν υπάρχουν vouchers για εκτύπωση.");
  if (parts.length === 1) return parts[0];
  const out = await PDFDocument.create();
  for (const p of parts) await appendLabel(out, p);
  return Buffer.from(await out.save());
}

const STATE_KEY = "couriers.geniki";
/**
 * Κλείσιμο ημέρας: η Γενική ενημερώνεται για όσα vouchers εκδόθηκαν από το προηγούμενο κλείσιμο (πρόταση της τεκμηρίωσης:
 * ClosePendingJobsByDate από την τελευταία φορά). Οι αποστολές γίνονται «closed» και οι παραγγελίες «shipped».
 */
export async function closeDay() {
  const c = await genikiConfig();
  if (!c) return { ok: false as const, error: "Λείπουν τα στοιχεία της Γενικής." };
  const row = await db.setting.findUnique({ where: { section: STATE_KEY } }).catch(() => null);
  const state = (row?.data ?? {}) as { lastClosedAt?: Record<string, string> };
  const now = new Date();
  const open = await db.shipment.findMany({ where: { carrier: "geniki", env: c.env, status: "created" }, select: { id: true, orderId: true, createdAt: true }, orderBy: { createdAt: "asc" } });
  const from = new Date(Math.min(open[0]?.createdAt.getTime() ?? now.getTime(), state.lastClosedAt?.[c.env] ? new Date(state.lastClosedAt[c.env]).getTime() : now.getTime()) - 60_000);
  try { await genikiClose(c, from, now); } catch (e) { return { ok: false as const, error: e instanceof GenikiError ? e.message : "Το κλείσιμο απέτυχε." }; }
  await db.shipment.updateMany({ where: { id: { in: open.map((s) => s.id) } }, data: { status: "closed", closedAt: now } });
  await db.order.updateMany({ where: { id: { in: open.map((s) => s.orderId) }, status: { in: ["paid", "processing", "pending"] } }, data: { status: "shipped" } });
  if (c.env === "live") await notifyShipped(open.map((s) => s.orderId)).catch(() => null);
  const data = { ...state, lastClosedAt: { ...(state.lastClosedAt ?? {}), [c.env]: now.toISOString() } };
  await db.setting.upsert({ where: { section: STATE_KEY }, update: { data }, create: { section: STATE_KEY, data } });
  return { ok: true as const, closed: open.length };
}

const MOVING = ["closed", "in-transit", "out-for-delivery", "attempted", "on-hold", "returning"];
/**
 * Παρακολούθηση (cron): αποστολές που έφυγαν και δεν έχουν παραδοθεί, έλεγχος κάθε 2 ώρες. Παράδοση → η παραγγελία
 * «delivered»· επιστροφή → «returned». Η ΕΛΤΑ δεν έχει κλείσιμο ημέρας: ελέγχονται και τα «created» — με την πρώτη
 * κίνηση (παραλαβή από την ΕΛΤΑ) η αποστολή φεύγει, η παραγγελία γίνεται «shipped» και ο πελάτης παίρνει email.
 */
export async function trackShipments(limit = 100) {
  let checked = 0, updated = 0;
  for (const carrier of VOUCHER_CARRIERS) {
    const env = await courierEnv(carrier);
    if (!env) continue;
    // ΕΛΤΑ και ASAP δεν έχουν κλείσιμο ημέρας: ελέγχονται και τα «created» (η πρώτη κίνηση = έφυγε)
    const statuses = carrier === "elta" || carrier === "asap" || carrier === "boxnow" ? ["created", ...MOVING] : MOVING;
    const due = await db.shipment.findMany({ where: { carrier, env, status: { in: statuses }, OR: [{ trackedAt: null }, { trackedAt: { lt: new Date(Date.now() - 2 * 3600_000) } }] }, select: { id: true, orderId: true, voucher: true, status: true }, take: limit, orderBy: { trackedAt: { sort: "asc", nulls: "first" } } });
    checked += due.length;
    const shipped: string[] = [];
    for (const s of due) {
      if (!s.voucher) continue;
      try {
        const r = await applyTrack(s, await trackOne(carrier, s.voucher));
        if (r.shipped) shipped.push(s.orderId);
        if (r.changed) updated++;
      } catch (e) {
        await db.shipment.update({ where: { id: s.id }, data: { trackedAt: new Date(), error: e instanceof Error ? e.message.slice(0, 300) : "tracking failed" } });
      }
    }
    if (shipped.length && env === "live") await notifyShipped(shipped).catch(() => null);
  }
  return { checked, updated };
}

/**
 * Νέα κατάσταση από τον courier → αποστολή και παραγγελία. Πρώτη κίνηση μετά το «created» = έφυγε («shipped», το email
 * το στέλνει ο καλών)· παράδοση → «delivered»· επιστροφή → «returned». Κοινό για cron και webhook.
 */
async function applyTrack(s: { id: string; orderId: string; status: string }, t: VoucherTrack) {
  const state = t.state ?? s.status;
  const shipped = s.status === "created" && state !== "created";
  await db.shipment.update({ where: { id: s.id }, data: { status: state, trackedAt: new Date(), lastCheckpoint: t.last ?? undefined, error: null, ...(shipped ? { closedAt: new Date() } : {}), ...(state === "delivered" ? { deliveredAt: t.deliveredAt ? new Date(t.deliveredAt) : new Date(), eta: null } : {}) } });
  if (shipped) await db.order.updateMany({ where: { id: s.orderId, status: { in: ["paid", "processing", "pending"] } }, data: { status: "shipped" } });
  if (state === "delivered") await db.order.updateMany({ where: { id: s.orderId, status: { not: "delivered" } }, data: { status: "delivered" } });
  if (state === "returned") await db.order.updateMany({ where: { id: s.orderId }, data: { status: "returned" } });
  return { shipped, changed: state !== s.status };
}

/**
 * Webhook ASAP (LastMily). Διαδρομή → σύνδεσμος ζωντανής παρακολούθησης + εκτιμώμενη άφιξη στην αποστολή. Αλλαγή
 * κατάστασης → το περιεχόμενο ΔΕΝ το εμπιστευόμαστε: ξαναρωτάμε το API για το voucher (όπως στο cron), απλώς αμέσως.
 */
export async function asapWebhook(items: AsapWebhookItem[]) {
  let matched = 0;
  const shipped: string[] = [];
  const refreshed = new Set<string>();
  for (const it of items) {
    const rows = await db.shipment.findMany({ where: { carrier: "asap", status: { not: "cancelled" }, OR: [{ voucher: { in: it.barcodes } }, { subVouchers: { hasSome: it.barcodes } }] }, select: { id: true, orderId: true, status: true, voucher: true, env: true } });
    matched += rows.length;
    for (const s of rows) {
      if (it.kind === "route") {
        await db.shipment.update({ where: { id: s.id }, data: { liveUrl: it.liveUrl, ...(it.eta && s.status !== "delivered" ? { eta: it.eta } : {}) } });
        if (it.liveUrl && s.env === "live" && !["delivered", "returned", "returning"].includes(s.status)) await notifyOutForDelivery(s.id, it.liveUrl, it.eta).catch(() => null);
        continue;
      }
      if (!s.voucher || refreshed.has(s.id)) continue;
      refreshed.add(s.id);
      try {
        const r = await applyTrack(s, await trackOne("asap", s.voucher));
        if (r.shipped && s.env === "live") shipped.push(s.orderId);
      } catch { /* το cron θα το ξαναδοκιμάσει */ }
    }
  }
  if (shipped.length) await notifyShipped(shipped).catch(() => null);
  return { items: items.length, matched };
}

export type Checkpoint = { code: string; text: string; at: string | null; shop: string | null };
export interface VoucherTrack { state: string | null; deliveredAt: string | null; checkpoints: Checkpoint[]; last: Checkpoint | null }
/** Η διαδρομή ενός voucher από τον courier (σημεία με χρονολογική σειρά)· state null = δεν έχει φύγει ακόμη. */
export async function trackVoucher(carrier: VoucherCarrier, voucher: string): Promise<VoucherTrack> {
  if (carrier === "asap") {
    const c = await asapConfig();
    if (!c) throw new AsapError("Λείπουν τα στοιχεία της ASAP.");
    const t = await asapTrack(c, voucher);
    return { state: t.state, deliveredAt: t.deliveredAt, checkpoints: t.checkpoints, last: t.checkpoints.at(-1) ?? null };
  }
  if (carrier === "boxnow") {
    const c = await boxnowConfig();
    if (!c) throw new BoxNowError("Λείπουν τα στοιχεία του BOX NOW.");
    const p = (await boxnowParcels(c, { parcelId: voucher }))[0];
    const checkpoints = boxnowCheckpoints(p?.events);
    const state = boxnowState(p?.state);
    const deliveredAt = state === "delivered" ? checkpoints.findLast((x) => x.code === "delivered")?.at ?? null : null;
    // «created» δεν είναι κίνηση: όσο το δέμα είναι «new» η αποστολή δεν έχει φύγει
    return { state: state === "created" ? null : state, deliveredAt, checkpoints, last: checkpoints.at(-1) ?? null };
  }
  if (carrier === "elta") {
    const c = await eltaConfig();
    if (!c) throw new EltaError("Λείπουν τα στοιχεία της ΕΛΤΑ Courier.");
    const t = await eltaTrack(c, voucher);
    return { state: t.state, deliveredAt: t.deliveredAt, checkpoints: t.checkpoints, last: t.checkpoints.at(-1) ?? null };
  }
  const c = await genikiConfig();
  if (!c) throw new GenikiError("Λείπουν τα στοιχεία της Γενικής.");
  const t = await genikiTrack(c, voucher);
  const checkpoints = t.checkpoints.map((x) => ({ ...x, at: x.at || null }));
  const last = checkpoints.at(-1) ?? null;
  const state = t.deliveredAt || /DELIVERED/i.test(t.status ?? "") ? (/RETURN/i.test(t.status ?? "") ? "returned" : "delivered") : stateFromCheckpoint(last?.code) ?? null;
  return { state: state === "created" ? null : state, deliveredAt: t.deliveredAt, checkpoints, last };
}
const trackOne = trackVoucher;

/**
 * «Έρχεται»: SMS + email με τον σύνδεσμο του οδηγού, την πρώτη φορά που η ASAP στέλνει σύνδεσμο για την αποστολή (ο
 * λογαριασμός ASAP δεν ειδοποιεί μόνος του τον πελάτη). Μία φορά ανά αποστολή: το liveNotifiedAt «κλειδώνεται» πριν
 * σταλεί οτιδήποτε, ώστε δύο ταυτόχρονα webhooks να μη στείλουν δύο φορές.
 */
async function notifyOutForDelivery(shipmentId: string, liveUrl: string, eta: Date | null) {
  const claimed = await db.shipment.updateMany({ where: { id: shipmentId, liveNotifiedAt: null }, data: { liveNotifiedAt: new Date() } });
  if (!claimed.count) return;
  const sh = await db.shipment.findUnique({ where: { id: shipmentId }, select: { carrier: true, order: { select: { id: true, number: true, shipping: true, guestEmail: true, customer: { select: { email: true, firstName: true, phone: true } } } } } });
  if (!sh) return;
  const o = sh.order;
  const s = (o.shipping ?? {}) as ShipTo;
  const when = etaPhrase(eta);
  const phone = s.phone ?? o.customer?.phone ?? null;
  if (phone && greekMobile(phone) && (await smsReady())) await sendSms({ to: phone, text: outForDeliverySms(o.number, eta, liveUrl), template: "order-out-for-delivery", meta: { orderId: o.id, shipmentId } }).catch(() => null);
  const to = s.email ?? o.customer?.email ?? o.guestEmail;
  if (to) {
    const { baseUrl } = await emailCtx();
    const m = await renderTemplate("order-out-for-delivery", { firstName: s.firstName ?? o.customer?.firstName ?? "", number: o.number, courier: COURIER_NAME.asap, when, liveUrl, trackUrl: `${baseUrl}/entopismos?no=${encodeURIComponent(o.number)}` });
    await sendMail({ to, template: "order-out-for-delivery", meta: { orderId: o.id, shipmentId }, ...m });
  }
}

/** Email «Η παραγγελία στάλθηκε» (μόνο σε vouchers παραγωγής), με σύνδεσμο στην παρακολούθηση του site. */
async function notifyShipped(orderIds: string[]) {
  const { baseUrl } = await emailCtx();
  const orders = await db.order.findMany({ where: { id: { in: orderIds } }, select: { id: true, number: true, tracking: true, courier: true, shipping: true, guestEmail: true, customer: { select: { email: true, firstName: true } } } });
  for (const o of orders) {
    const s = (o.shipping ?? {}) as ShipTo;
    const to = s.email ?? o.customer?.email ?? o.guestEmail;
    if (!to || !o.tracking) continue;
    const m = await renderTemplate("order-shipped", { firstName: s.firstName ?? o.customer?.firstName ?? "", number: o.number, courier: carrierDef(o.courier)?.name ?? "Γενική Ταχυδρομική", code: o.tracking, url: `${baseUrl}/entopismos?no=${encodeURIComponent(o.number)}`, eta: o.courier === "elta" ? "2–4 εργάσιμες" : o.courier === "asap" ? "αυθημερόν / την επόμενη εργάσιμη" : "1–2 εργάσιμες" });
    await sendMail({ to, template: "order-shipped", meta: { orderId: o.id }, ...m });
  }
}
