import "server-only";
import { db } from "@/lib/db";
import { quoteCart, type Quote, type currentCart } from "@/lib/cart/server";
import { cancelShipment, createShipment, isVoucherCarrier, shipmentDraft } from "@/lib/couriers/shipments";
import { carrierDef } from "@/lib/shipping/carriers";
import { districtByZip } from "@/lib/geo/regions";
import { audit } from "@/lib/rbac/audit";
import { destinationBlock } from "./model";

export interface DestinationAddr { street: string; number: string; floor: string; city: string; zip: string }

/** Καλάθι-είδωλο με τις γραμμές της ήδη τοποθετημένης παραγγελίας, μόνο για να ξαναπεράσει από τον ίδιο υπολογισμό μεταφορικών (quoteCart) — καμία προσφορά/κουπόνι δεν μετράει εδώ, μόνο τα μεταφορικά. */
async function virtualCart(orderId: string) {
  const lines = await db.orderLine.findMany({ where: { orderId }, select: { id: true, variantId: true, qty: true } });
  return {
    id: `order:${orderId}`, customerId: null, sessionId: null, updatedAt: new Date(), remindedAt: null,
    lines: lines.map((l) => ({ id: l.id, cartId: "", variantId: l.variantId, qty: l.qty, addons: null })),
  } as unknown as NonNullable<Awaited<ReturnType<typeof currentCart>>>;
}

export interface DestinationQuote {
  fee: number; carrier: string | null; carrierName: string; storeLabel: string | null;
  addressGeo: Quote["addressGeo"]; addressPoint: Quote["addressPoint"]; blockers: string[];
}

/** Ο ίδιος υπολογισμός μεταφορικών/courier/καταστήματος με το checkout, για τη ΝΕΑ διεύθυνση — καμία εγγραφή ακόμη. */
export async function recalcDestination(orderId: string, addr: DestinationAddr): Promise<DestinationQuote> {
  const cart = await virtualCart(orderId);
  const q = await quoteCart({ delivery: "courier", zip: addr.zip, city: addr.city, street: addr.street, number: addr.number, settle: true }, cart);
  const storeLabel = q.home.store ? `${q.home.store.name} — ${q.home.store.city}` : q.attica.attica ? "Κανονική παράδοση Euronics (χωρίς εξωτερικό courier)" : null;
  const blockers: string[] = [];
  if (q.onRequest) blockers.push(`Η περιοχή είναι «κατόπιν συνεννόησης»: ${q.onRequest}.`);
  else if (!q.carrier && !q.attica.attica) blockers.push("Κανένας ενεργός courier για αυτόν τον Τ.Κ.");
  return { fee: q.shipping, carrier: q.carrier, carrierName: q.carrier ? carrierDef(q.carrier)?.name ?? q.carrier : storeLabel ?? "—", storeLabel, addressGeo: q.addressGeo, addressPoint: q.addressPoint, blockers };
}

/**
 * Αλλαγή διεύθυνσης σε ήδη τοποθετημένη παραγγελία: ξαναϋπολογίζει μεταφορικά/courier/κατάστημα, ακυρώνει το παλιό
 * voucher (αν υπάρχει και επιτρέπεται) και εκδίδει νέο. Ελέγχει ξανά τις προϋποθέσεις εδώ — ποτέ μόνο στο UI.
 */
export async function applyDestinationChange(orderId: string, addr: DestinationAddr, staffId: string | null) {
  const o = await db.order.findUnique({ where: { id: orderId }, select: { fulfilment: true, shipping: true, erpSync: { select: { status: true } }, shipments: { where: { status: { not: "cancelled" } }, select: { id: true, carrier: true, status: true } } } });
  if (!o) return { ok: false as const, error: "Η παραγγελία δεν βρέθηκε." };
  const active = o.shipments[0] ?? null;
  // ξαναελέγχεται εδώ, ποτέ μόνο στο UI — ο πελάτης του request μπορεί να είναι παλιός
  const blocked = destinationBlock({ fulfilment: o.fulfilment, erpStatus: o.erpSync?.status ?? null, shipment: active ? { carrier: active.carrier, status: active.status } : null });
  if (blocked) return { ok: false as const, error: blocked };
  const q = await recalcDestination(orderId, addr);
  if (q.blockers.length) return { ok: false as const, error: q.blockers.join(" ") };
  const prevShipping = (o.shipping ?? {}) as Record<string, unknown>;
  await db.order.update({ where: { id: orderId }, data: {
    // το carrier/carrierName ΠΡΕΠΕΙ να ενημερωθούν εδώ: το shipmentDraft() διαβάζει s.carrier από αυτό το JSON, όχι από το q.carrier
    shipping: { ...prevShipping, street: addr.street, number: addr.number, floor: addr.floor, city: addr.city, zip: addr.zip, region: districtByZip(addr.zip)?.name ?? String(prevShipping.region ?? ""), carrier: q.carrier, carrierName: q.carrierName },
    shippingFee: q.fee / 100, courier: q.carrier,
  } });
  await audit(staffId, "order.destination", "Order", orderId, { shipping: prevShipping }, { street: addr.street, number: addr.number, city: addr.city, zip: addr.zip, fee: q.fee / 100, carrier: q.carrier });
  if (active) {
    const c = await cancelShipment(active.id);
    if (!c.ok) return { ok: false as const, error: `Η διεύθυνση άλλαξε, αλλά η ακύρωση του παλιού voucher απέτυχε: ${c.error} Διόρθωσέ το χειροκίνητα.` };
  }
  let voucher: string | null = null;
  if (isVoucherCarrier(q.carrier)) {
    const d = await shipmentDraft(orderId);
    const made = d && !d.blockers.length ? await createShipment(orderId, { weightKg: d.weightKg, pieces: d.pieces }, staffId) : null;
    if (made && !made.ok) return { ok: false as const, error: `Η διεύθυνση άλλαξε, αλλά η έκδοση νέου voucher απέτυχε: ${made.error} Δοκίμασε «Έκδοση voucher» ξανά.` };
    voucher = made?.ok ? made.shipment.voucher : null;
  }
  return { ok: true as const, fee: q.fee, carrier: q.carrier, voucher };
}
