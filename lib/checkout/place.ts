import "server-only";
import { maxInstalments } from "@/lib/format";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/account/session";
import { currentCart, publicQuote, quoteCart } from "@/lib/cart/server";
import { invalidatePromos } from "@/lib/promo/server";
import { cartGates } from "@/lib/promo/cart-gate";
import { gateOf } from "@/lib/promo/campaign-core";
import { getServiceList } from "@/lib/services/catalog";
import { cleanSlots } from "./slots";
import { guestCustomerData, newsletterConsent } from "./customer-core";
import { saldocForOrder } from "@/lib/softone/order-doc";
import { setPartsSnapshot, spcsOf } from "@/lib/catalog/set-core";
import { getSetting } from "@/lib/settings/store";
import { renderTemplate } from "@/lib/email/templates";
import { sendMail } from "@/lib/email/send";
import { carrierDef } from "@/lib/shipping/carriers";
import { isVivaPay } from "@/lib/payments/viva-core";
import { vivaConfig } from "@/lib/payments/viva";
import { cancelUnpaid, paymentPagePath, startVivaPayment } from "@/lib/payments/order-payment";
import { sameLines, twinAction } from "./twin-core";
import { klarnaConfig } from "@/lib/payments/klarna";
import { startKlarnaPayment } from "@/lib/payments/klarna-order";
import { bankTransfer } from "@/lib/payments/bank-transfer";
import { payLabel } from "@/lib/account/labels";
import { publicOrigin } from "@/lib/account/oauth-flow";
import { streetOnly } from "@/lib/orders/model";

/**
 * Ολοκλήρωση παραγγελίας. Ο server ξαναϋπολογίζει ΤΑ ΠΑΝΤΑ από την αρχή (τιμές, προσφορές, κουπόνι, μεταφορικά) — ο
 * browser στέλνει μόνο στοιχεία πελάτη και επιλογές. Σε μία συναλλαγή: παραγγελία + γραμμές με εκπτώσεις ανά είδος,
 * πληρωμή, χρήσεις προσφορών με ΑΤΟΜΙΚΟΥΣ μετρητές (δεν ξεπερνιέται όριο χρήσεων / budget σε ταυτόχρονες παραγγελίες),
 * κουπόνι, παραστατικό SoftOne σε «προεπισκόπηση», άδειασμα καλαθιού.
 * dryRun: όλα εκτελούνται και στο τέλος αναιρούνται — για δοκιμή χωρίς να μείνει παραγγελία στη βάση.
 */

export interface PlaceInput {
  contact: { firstName: string; lastName: string; email: string; phone: string };
  address?: { street?: string; number?: string; floor?: string; city?: string; zip?: string; region?: string; notes?: string };
  /** ώρες που βολεύουν τον πελάτη για την κλήση του καταστήματος (09:00–17:00, ανά ώρα)· κενό = οποιαδήποτε */
  slots?: string[];
  invoice?: { vatNumber: string; company?: string; doy?: string; activity?: string } | null;
  fulfilment: "courier" | "freight" | "click-collect" | "appointment";
  storeId?: string | null;
  /** ο courier (lib/shipping/carriers) και, για BOX NOW, η θυρίδα που διάλεξε ο πελάτης στον χάρτη */
  carrier?: string | null;
  /** παράδοση στο σπίτι από συνεργαζόμενο κατάστημα: αυτό που διάλεξε ο πελάτης */
  localStoreId?: string | null;
  locker?: { id: string; name?: string; address?: string; zip?: string } | null;
  payment: string; instalments?: number;
  coupon?: string | null;
  terms: boolean; newsletter?: boolean;
  /** η διατύπωση του τικ «θέλω προσφορές» όπως την είδε ο πελάτης (αποδεικτικό συγκατάθεσης) */
  newsletterText?: string;
  /** το σύνολο που είδε ο πελάτης (λεπτά): αν άλλαξε στο μεταξύ, δεν χρεώνουμε σιωπηλά διαφορετικό ποσό */
  expectedTotal?: number;
  dryRun?: boolean;
}

class Abort extends Error { constructor(public reason: string) { super(reason); } }
const eur = (c: number) => new Prisma.Decimal((c / 100).toFixed(2));

function validate(i: PlaceInput): string | null {
  if (!i.terms) return "Χρειάζεται η αποδοχή των όρων.";
  if (!i.contact?.firstName?.trim() || !i.contact?.lastName?.trim()) return "Συμπλήρωσε όνομα και επώνυμο.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.contact.email ?? "")) return "Το email δεν φαίνεται σωστό.";
  if (!/^\d{10}$/.test((i.contact.phone ?? "").replace(/\s/g, ""))) return "Το τηλέφωνο θέλει 10 ψηφία.";
  if (!["courier", "freight", "click-collect", "appointment"].includes(i.fulfilment)) return "Διάλεξε τρόπο παράδοσης.";
  const toLocker = i.fulfilment === "courier" && carrierDef(i.carrier)?.kind === "locker";
  if (toLocker && !i.locker?.id) return "Διάλεξε θυρίδα BOX NOW στον χάρτη.";
  if (i.fulfilment !== "click-collect" && !toLocker && !/^\d{5}$/.test(i.address?.zip ?? "")) return "Ο ΤΚ θέλει 5 ψηφία.";
  // χωρίς πόλη ο χάρτης δεν ψάχνει κατάστημα για τη μεγάλη συσκευή και η παράδοση θα περνούσε δωρεάν
  if (i.fulfilment !== "click-collect" && !toLocker && !i.address?.city?.trim()) return "Συμπλήρωσε την πόλη.";
  if (i.fulfilment === "click-collect" && !i.storeId) return "Διάλεξε κατάστημα παραλαβής.";
  if (i.invoice && !/^\d{9}$/.test(i.invoice.vatNumber ?? "")) return "Ο ΑΦΜ θέλει 9 ψηφία.";
  return null;
}

export async function placeOrder(input: PlaceInput, _retry = 0) {
  const bad = validate(input);
  if (bad) return { ok: false as const, error: bad };
  // κατάθεση χωρίς λογαριασμούς (ή κλειστή στις Ρυθμίσεις) = παραγγελία χωρίς τρόπο πληρωμής
  if (input.payment === "bank" && !(await bankTransfer()).enabled) return { ok: false as const, error: "Η κατάθεση σε τράπεζα δεν είναι διαθέσιμη αυτή τη στιγμή. Διάλεξε άλλον τρόπο πληρωμής." };
  if (input.payment === "cod" && (await getSetting("payments").catch(() => null))?.data.cod === false) return { ok: false as const, error: "Η αντικαταβολή δεν είναι διαθέσιμη αυτή τη στιγμή. Διάλεξε άλλον τρόπο πληρωμής." };
  if (input.payment === "store" && (await getSetting("payments").catch(() => null))?.data.payInStore !== true) return { ok: false as const, error: "Η πληρωμή στο κατάστημα δεν είναι διαθέσιμη αυτή τη στιγμή. Διάλεξε άλλον τρόπο πληρωμής." };
  if (input.fulfilment === "click-collect" && !(await import("@/lib/stores/repo").then((m) => m.pickupStoreIds())).has(input.storeId ?? "")) return { ok: false as const, error: "Αυτό το κατάστημα δεν εξυπηρετεί παραλαβές του e-shop. Διάλεξε άλλο κατάστημα." };
  // online πληρωμή μέσω Viva: η παραγγελία περιμένει την πληρωμή (χωρίς email, χωρίς ERP μέχρι να πληρωθεί)
  // Klarna με απευθείας σύμβαση (Ρυθμίσεις → Πληρωμές → Klarna «απευθείας»)· αλλιώς η Klarna πάει μέσω Viva
  const klarna = input.payment === "klarna" && !input.dryRun ? await klarnaConfig() : null;
  const viva = !klarna && isVivaPay(input.payment) && !input.dryRun ? await vivaConfig() : null;
  // online τρόπος χωρίς πάροχο (Viva/Klarna αρύθμιστα) = παραγγελία που «πληρώθηκε» χωρίς πληρωμή — δεν καταχωρείται
  if (!viva && !klarna && !input.dryRun && !["cod", "bank", "store", "later"].includes(input.payment))
    return { ok: false as const, error: "Η online πληρωμή δεν είναι διαθέσιμη αυτή τη στιγμή. Διάλεξε άλλον τρόπο πληρωμής." };
  // ο αριθμός γραμμένος και μέσα στην οδό («Πλαπούτα 115» + «115») φεύγει από την οδό πριν αποθηκευτεί η διεύθυνση
  if (input.address?.street) input = { ...input, address: { ...input.address, street: streetOnly(input.address.street, input.address.number) } };
  const me = await getCustomerSession();
  const email = (me?.email ?? input.contact.email).trim().toLowerCase();
  const cart = await currentCart(false);
  if (!cart?.lines.length) return { ok: false as const, error: "Το καλάθι είναι άδειο." };
  // και με θυρίδα μετρά ο Τ.Κ. του πελάτη (ίδιος με το checkout): αυτός ορίζει ποιοι τρόποι προσφέρονται· ο Τ.Κ. της θυρίδας
  // μόνο όταν ο πελάτης δεν έδωσε δικό του — αλλιώς η επιλογή θυρίδας άλλαζε τις επιλογές και έδειχνε «Δωρεάν» πριν διαλέξει
  const zip = /^\d{5}$/.test(input.address?.zip ?? "") ? input.address!.zip! : carrierDef(input.carrier)?.kind === "locker" ? input.locker?.zip ?? null : input.address?.zip ?? null;
  // οι ώρες επικοινωνίας που διάλεξε ο πελάτης: μόνο ώρες του ωραρίου και μόνο για παράδοση από συνεργαζόμενο κατάστημα
  const slots = input.fulfilment === "appointment" ? cleanSlots(input.slots) : [];
  const q = await quoteCart({ coupon: input.coupon, payment: input.payment, delivery: input.fulfilment, storeId: input.storeId ?? null, localStoreId: input.localStoreId ?? null, zip, email, carrier: input.carrier ?? null, street: input.address?.street ?? null, number: input.address?.number ?? null, city: input.address?.city ?? null, settle: (input.fulfilment === "courier" && input.carrier === "asap") || input.fulfilment === "freight" || input.fulfilment === "appointment" }, cart);
  // ο χάρτης ψάχνει ακόμη κατάστημα για τη μεγάλη συσκευή: δεν καταχωρούμε πριν ξέρουμε τη χρέωση
  if (q.shipPending && !q.bulky.courier && input.fulfilment !== "click-collect") return { ok: false as const, error: "Υπολογίζουμε ακόμη την παράδοση για τη διεύθυνσή σου. Δοκίμασε ξανά σε λίγα δευτερόλεπτα.", quote: publicQuote(q) };
  // περιοχή χωρίς συμφωνημένη τιμή αποστολής: η παραγγελία περνά, αλλά χωρίς courier/μεταφορική και χωρίς πληρωμή —
  // τα μεταφορικά και τον τρόπο πληρωμής τα ορίζουμε στο τηλέφωνο (απόφαση Euronics 19/11/2026)
  const onRequestHome = !!q.onRequest && input.fulfilment === "appointment";
  if (q.onRequest && !["click-collect", "appointment"].includes(input.fulfilment)) return { ok: false as const, error: `${q.onRequestWhy === "address" ? "Για τη διεύθυνσή σου" : `Στην περιοχή «${q.onRequest}»`} τα μεταφορικά ορίζονται κατόπιν συνεννόησης. Διάλεξε «Κατόπιν συνεννόησης» ή «Παραλαβή από κατάστημα».`, quote: publicQuote(q) };
  if (onRequestHome && input.payment !== "later") return { ok: false as const, error: "Η παραγγελία αυτή καταχωρείται χωρίς πληρωμή — θα σε καλέσουμε για τα μεταφορικά και τον τρόπο πληρωμής.", quote: publicQuote(q) };
  if (input.payment === "later" && !onRequestHome) return { ok: false as const, error: "Διάλεξε τρόπο πληρωμής.", quote: publicQuote(q) };
  // ό,τι πάει με courier σε περιοχή χωρίς κατάστημα: δεν υπάρχει δωρεάν παράδοση «από κατάστημα» (ο server δεν εμπιστεύεται το ταμείο)
  if (input.fulfilment === "appointment" && !q.storeDelivery) return { ok: false as const, error: `Δεν έχουμε κατάστημα έως ${q.home.freeKm} χλμ από τη διεύθυνσή σου για δωρεάν παράδοση στο σπίτι. Διάλεξε αποστολή με courier ή παραλαβή από κατάστημα.`, quote: publicQuote(q) };
  // έως το δωρεάν όριο από το κατάστημα δεν στέλνουμε courier (Euronics 27/11/2026)· το Express της Αττικής μένει επιλογή επί πληρωμή
  if (input.fulfilment === "courier" && q.storeArea && !q.attica.attica) return { ok: false as const, error: `Το κατάστημα ${q.home.store ? `Euronics ${q.home.store.city} ` : ""}απέχει έως ${q.home.freeKm} χλμ: σου φέρνει δωρεάν την παραγγελία. Διάλεξε «Παράδοση από το κατάστημα» ή παραλαβή από κατάστημα.`, quote: publicQuote(q) };
  // ογκώδη εκτός Αττικής με συνεργαζόμενο κατάστημα κοντά: στο σπίτι τα φέρνει το κατάστημα που διάλεξε ο πελάτης (υποχρεωτικό)
  if (q.freight?.localStores.length && !q.attica.attica) {
    if (input.fulfilment === "appointment") return { ok: false as const, error: "Για αυτό το καλάθι διάλεξε παράδοση από κατάστημα Euronics ή παραλαβή από κατάστημα.", quote: publicQuote(q) };
    if (input.fulfilment === "freight" && q.freight.localStore?.id !== input.localStoreId) return { ok: false as const, error: "Διάλεξε το κατάστημα που θα σου φέρει την παραγγελία.", quote: publicQuote(q) };
  }
  // …και χωρίς συνεργαζόμενο κατάστημα κοντά: μόνο μεταφορική από το κεντρικό (όχι το δωρεάν «ραντεβού»)
  if (q.freight?.central && !q.attica.attica && input.fulfilment === "appointment") return { ok: false as const, error: "Σε αυτή την περιοχή η παράδοση στο σπίτι γίνεται με μεταφορική. Διάλεξε μεταφορική ή παραλαβή από κατάστημα.", quote: publicQuote(q) };
  // Αττική: «Κανονική παράδοση euronics» (fulfilment appointment) ή ASAP Express με τιμή που ξαναϋπολογίστηκε εδώ
  const expressPicked = input.fulfilment === "courier" && input.carrier === "asap";
  if (q.attica.attica && expressPicked && q.carrier !== "asap") return { ok: false as const, error: "Το ASAP Express δεν είναι διαθέσιμο για αυτή τη διεύθυνση ή το καλάθι. Διάλεξε «Κανονική παράδοση euronics».", quote: publicQuote(q) };
  if (q.attica.attica && (input.fulfilment === "freight" || (input.fulfilment === "courier" && !expressPicked))) return { ok: false as const, error: "Στην Αττική διάλεξε «Κανονική παράδοση euronics» ή «ASAP Express».", quote: publicQuote(q) };
  const isExpress = q.attica.attica && q.carrier === "asap";
  // ο courier που χρεώθηκε· αν ο πελάτης διάλεξε κάποιον που δεν ισχύει (π.χ. ASAP εκτός Αττικής), δεν αλλάζουμε σιωπηλά
  if (input.fulfilment === "courier" && !isExpress && !q.bulky.courier) return { ok: false as const, error: `${q.bulky.titles[0] ?? "Μια συσκευή"} δεν αποστέλλεται με courier. Διάλεξε «Με ραντεβού» ή «Παραλαβή από κατάστημα».`, quote: publicQuote(q) };
  if (input.fulfilment === "courier" && !isExpress && q.carriers.length && input.carrier && q.carrier !== input.carrier) return { ok: false as const, error: `Ο courier «${carrierDef(input.carrier)?.name ?? input.carrier}» δεν είναι διαθέσιμος για αυτή τη διεύθυνση. Διάλεξε άλλον.`, quote: publicQuote(q) };
  if (input.fulfilment === "freight" && !q.freight) return { ok: false as const, error: "Η αποστολή με μεταφορική δεν είναι διαθέσιμη. Διάλεξε άλλον τρόπο παράδοσης.", quote: publicQuote(q) };
  if (input.fulfilment === "freight" && !q.freight!.available) return { ok: false as const, error: `${q.freight!.reason ?? "Ένα προϊόν δεν φεύγει με μεταφορική"}. Διάλεξε «Με ραντεβού» ή «Παραλαβή από κατάστημα».`, quote: publicQuote(q) };
  const lockerAt = input.fulfilment === "courier" && carrierDef(q.carrier)?.kind === "locker" ? input.locker ?? null : null;
  const carrier = isExpress ? { carrier: "asap", carrierName: "ASAP Express", service: "asap-express", expressFee: q.shipping / 100, expressZone: q.attica.express?.state === "ok" ? q.attica.express.zone : null }
    : q.attica.attica && input.fulfilment === "appointment" ? { carrierName: "Κανονική παράδοση euronics", service: "euronics-standard" }
    : input.fulfilment === "courier" && q.carrier ? { carrier: q.carrier, carrierName: carrierDef(q.carrier)!.name, ...(carrierDef(q.carrier)!.kind === "locker" && input.locker ? { locker: input.locker } : {}),
        // από πού φεύγει το δέμα: κατάστημα πέρα από το δωρεάν όριο ή τα κεντρικά
        courierFrom: q.home.mode === "courier-store" && q.home.store ? { store: q.home.store } : q.home.mode ? { central: true } : null }
    : input.fulfilment === "appointment" && q.storeArea && q.home.store ? { carrierName: `Κατάστημα ${q.home.store.name}`, localStore: q.home.store }
    : input.fulfilment === "freight" ? (q.freight?.localStore ? { carrierName: `Κατάστημα ${q.freight.localStore.name}`, localStore: q.freight.localStore } : q.freight?.central ? { carrierName: "Μεταφορική από το κεντρικό κατάστημα", central: true } : { carrierName: "Μεταφορική" }) : {};
  if (!q.lines.length) return { ok: false as const, error: "Τα προϊόντα του καλαθιού δεν είναι πια διαθέσιμα." };
  // προϊόντα καμπάνιας πριν την «έναρξη αγορών»: δεν περνά παραγγελία, ό,τι κι αν έχει ο browser στο καλάθι
  const gates = await cartGates();
  const gate = q.lines.map((l) => gateOf(gates, l.productId)).find(Boolean);
  if (gate) return { ok: false as const, error: `${gate.message} Βγάλε το προϊόν από το καλάθι για να ολοκληρώσεις την παραγγελία.` };
  if (input.expectedTotal != null && input.expectedTotal !== q.total) return { ok: false as const, changed: true, error: "Το σύνολο άλλαξε (τιμή ή προσφορά). Δες το νέο ποσό πριν συνεχίσεις.", quote: publicQuote(q) };
  if (input.coupon && !q.coupon.applied) return { ok: false as const, error: q.coupon.message ?? "Το κουπόνι δεν ισχύει.", quote: publicQuote(q) };
  const shippingJson = { ...input.contact, ...input.address, ...carrier, ...(slots.length ? { slots } : {}), calc: q.shippingWhy } as Prisma.InputJsonValue;
  // δόσεις μόνο με κάρτα και ποτέ πάνω από την κλίμακα του ποσού (ο browser δεν ορίζει το όριο)
  const instalments = input.payment === "card" ? Math.max(1, Math.min(Math.floor(input.instalments ?? 1) || 1, maxInstalments(q.total / 100))) : 1;

  // ο πελάτης γύρισε από τη σελίδα πληρωμής και ξαναπάτησε «Ολοκλήρωση»: ίδια παραγγελία, ίδιος αριθμός (lib/checkout/twin-core)
  const online = !!(viva || klarna);
  const twins = input.dryRun ? [] : await db.order.findMany({
    where: { status: "pending", createdAt: { gte: new Date(Date.now() - 24 * 3600_000) }, fulfilment: input.fulfilment, total: eur(q.total), OR: [{ guestEmail: email }, { customer: { email } }], payment: { status: { notIn: ["paid", "processing", "review"] } } },
    orderBy: { createdAt: "desc" }, take: 5,
    select: { id: true, number: true, createdAt: true, couponCode: true, paymentMethod: true, payment: { select: { psp: true } }, lines: { where: { isGift: false }, select: { variantId: true, qty: true } } },
  }).then((r) => r.filter((t) => sameLines(t.lines, q.engine.lines))).catch(() => []);
  const twinOf = (t: (typeof twins)[number]) => twinAction({ online: t.payment?.psp === "viva" || t.payment?.psp === "klarna", method: t.paymentMethod, ageMin: (Date.now() - +t.createdAt) / 60000 }, { online, method: input.payment });
  const twin = twins.find((t) => ["reuse", "same"].includes(twinOf(t)));
  if (twin) {
    const reuse = twinOf(twin) === "reuse";
    await db.$transaction([
      ...(reuse ? [
        db.order.update({ where: { id: twin.id }, data: { paymentMethod: input.payment, shipping: shippingJson, invoice: input.invoice ? (input.invoice as Prisma.InputJsonValue) : Prisma.DbNull } }),
        db.payment.update({ where: { orderId: twin.id }, data: { method: input.payment, instalments } }),
      ] : []),
      db.cartLine.deleteMany({ where: { cartId: cart.id } }),
    ]);
    const number = twin.number;
    if (!reuse) return { ok: true as const, number, total: q.total, nextCoupon: null }; // ίδιος offline τρόπος: το email επιβεβαίωσης έχει ήδη φύγει
    const redirect = klarna ? await startKlarnaPayment(twin.id, await publicOrigin()).catch(() => paymentPagePath(number, "&e=start"))
      : await startVivaPayment(twin.id, input.payment as Parameters<typeof startVivaPayment>[1]).catch(() => paymentPagePath(number, "&e=start"));
    return { ok: true as const, number, total: q.total, nextCoupon: null, redirect };
  }

  // όροι και έκδοση κάθε προσφοράς που εφαρμόστηκε (για το παραστατικό και το reporting)
  const appliedIds = [...new Set([...q.engine.lines.flatMap((l) => l.adjustments.map((a) => a.promotionId)), ...q.gifts.map((g) => g.promotionId), ...q.lines.flatMap((l) => l.addons.flatMap((a) => (a.free ? [a.free.promotionId] : []))), ...(q.freeShipping ? [q.freeShipping.promotionId] : [])])];
  const promoRows = appliedIds.length ? await db.promotion.findMany({ where: { id: { in: appliedIds } }, select: { id: true, code: true, version: true } }) : [];
  const services = await getServiceList();
  const svcBySlug = new Map(services.map((s) => [s.slug, s]));
  const usedSlugs = [...new Set(q.lines.flatMap((l) => l.addons.map((a) => a.slug)))];

  let number = "";
  try {
    const result = await db.$transaction(async (tx) => {
      // οι υπηρεσίες ζουν στον κατάλογο υπηρεσιών· γράφονται στη βάση την πρώτη φορά που χρειάζονται σε παραγγελία
      const svcIds = new Map<string, string>();
      for (const slug of usedSlugs) {
        const s = svcBySlug.get(slug)!;
        const row = await tx.service.upsert({ where: { slug }, update: {}, create: { slug, no: services.indexOf(s) + 1, title: s.title, blurb: s.blurb ?? s.title, priceFrom: s.priceFrom != null ? new Prisma.Decimal(s.priceFrom) : null, addonAt: (s.addonAt ?? []) as Prisma.InputJsonValue } });
        svcIds.set(slug, row.id);
      }
      // αύξουσα σειρά ανά ημέρα (όχι τυχαίος αριθμός) — TKT-2026-0005
      const dayPrefix = `EUR-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-`;
      for (let i = 0; i < 5 && !number; i++) {
        const last = await tx.order.findFirst({ where: { number: { startsWith: dayPrefix } }, orderBy: { number: "desc" }, select: { number: true } });
        const next = (last ? parseInt(last.number.slice(dayPrefix.length), 10) : 0) + i + 1;
        const n = `${dayPrefix}${String(next).padStart(4, "0")}`;
        if (!(await tx.order.findUnique({ where: { number: n }, select: { id: true } }))) number = n;
      }
      if (!number) throw new Abort("Δεν δημιουργήθηκε αριθμός παραγγελίας. Δοκίμασε ξανά.");
      const discountTotal = q.discPrice + q.discCoupon + q.discPayment;
      // επισκέπτης: το email της παραγγελίας μπαίνει σε καρτέλα πελάτη (χωρίς κωδικό, χωρίς newsletter)· αν υπάρχει ήδη
      // καρτέλα με αυτό το email η παραγγελία δένεται πάνω της και τα στοιχεία της δεν αλλάζουν. Το guestEmail μένει:
      // δείχνει ότι η αγορά έγινε χωρίς σύνδεση (όρια προσφορών ανά email, lib/promo/server)
      const customerId = me?.id ?? (await tx.customer.upsert({ where: { email }, update: {}, create: guestCustomerData(input.contact, email), select: { id: true } })).id;
      const order = await tx.order.create({
        data: {
          number, customerId, guestEmail: me ? null : email, status: "pending", fulfilment: input.fulfilment, pickupStoreId: input.fulfilment === "click-collect" ? input.storeId : null,
          shipping: shippingJson, invoice: input.invoice ? (input.invoice as Prisma.InputJsonValue) : undefined,
          subtotal: eur(q.goods + q.addons), shippingFee: eur(q.shipping + q.codFee), vat: eur(q.vat), total: eur(q.total), discountTotal: eur(discountTotal),
          couponCode: q.coupon.applied, paymentMethod: input.payment,
          promoTrace: q.trace.map((t) => ({ code: t.code, name: t.name, applied: t.applied, amount: t.amount, reason: t.reason })) as Prisma.InputJsonValue,
          payment: { create: { method: input.payment, instalments, ...(viva ? { psp: "viva" } : klarna ? { psp: "klarna" } : {}) } },
        },
      });
      // σετ: στιγμιότυπο των μελών τη στιγμή της παραγγελίας (το παραστατικό βγαίνει από αυτό, όχι από το σημερινό σετ)
      // (και για τα δώρα)· σετ χωρίς ορισμό (χάθηκε από το SoftOne στο μεταξύ) → η παραγγελία δεν περνά, αντί για ελλιπές παραστατικό
      const setIds = [...new Set([...q.lines.map((x) => x.erpCode), ...q.gifts.map((g) => g.erpCode)].map((c) => spcsOf(c)).filter((x): x is number => x != null))];
      const setDefs = new Map((setIds.length ? await tx.s1Set.findMany({ where: { spcs: { in: setIds } }, select: { spcs: true, mtrl: true, lines: { orderBy: { lineNum: "asc" }, select: { mtrl: true, qty: true, name: true } } } }) : []).map((x) => [x.spcs, x]));
      const lost = setIds.filter((id) => !setDefs.get(id)?.lines.some((l) => l.mtrl === setDefs.get(id)!.mtrl));
      if (lost.length) throw new Abort("Ένα σετ του καλαθιού δεν διατίθεται πια. Αφαίρεσέ το και δοκίμασε ξανά.");
      const setData = (erpCode: string | null) => { const d = setDefs.get(spcsOf(erpCode) ?? -1); return d ? { setSpcs: d.spcs, setParts: setPartsSnapshot(d) as unknown as Prisma.InputJsonValue } : {}; };
      for (const l of q.engine.lines) {
        const info = q.lines.find((x) => x.key === l.key)!;
        const ol = await tx.orderLine.create({
          data: {
            orderId: order.id, variantId: l.variantId, title: `${info.brand} ${info.title}`, qty: l.qty, unitPrice: eur(l.unitFinal), listPrice: eur(l.unit),
            discPrice: eur(l.discPrice), discCoupon: eur(l.discCoupon), discPayment: eur(l.discPayment), lineTotal: eur(l.total), erpCode: info.erpCode,
            ...setData(info.erpCode),
            promotions: l.adjustments.map((a) => ({ promotionId: a.promotionId, code: a.code, version: a.version, kind: a.kind, amount: a.amount, label: a.label })) as Prisma.InputJsonValue,
            addons: info.addons.length ? { create: info.addons.map((a) => ({ serviceId: svcIds.get(a.slug)!, price: eur(a.price * l.qty) })) } : undefined,
          },
        });
        for (const a of l.adjustments) await tx.promotionUsage.create({ data: { promotionId: a.promotionId, version: a.version, orderId: order.id, orderLineId: ol.id, customerId: me?.id ?? null, email, couponCode: a.kind === "coupon" ? q.coupon.applied : null, amount: eur(a.amount) } });
      }
      // ατομικοί μετρητές: μία χρήση ανά παραγγελία, ποσό = όλη η έκπτωση / αξία που δόθηκε· αν τελείωσε στο μεταξύ, αναίρεση όλων
      const perPromo = new Map<string, number>();
      for (const l of q.engine.lines) for (const a of l.adjustments) perPromo.set(a.promotionId, (perPromo.get(a.promotionId) ?? 0) + a.amount);
      // δώρα: γραμμή με την αξία τους και έκπτωση 100 %
      for (const g of q.gifts) {
        const gl = await tx.orderLine.create({ data: { orderId: order.id, variantId: g.variantId, title: `${g.brand} ${g.title}`, qty: g.qty, unitPrice: eur(0), listPrice: eur(g.value / g.qty), discPrice: eur(g.value), lineTotal: eur(0), erpCode: g.erpCode, ...setData(g.erpCode), isGift: true, promotions: [{ promotionId: g.promotionId, code: g.code, version: g.version, kind: "gift", amount: g.value, label: g.label }] as Prisma.InputJsonValue } });
        await tx.promotionUsage.create({ data: { promotionId: g.promotionId, version: g.version, orderId: order.id, orderLineId: gl.id, customerId: me?.id ?? null, email, amount: eur(g.value) } });
        perPromo.set(g.promotionId, (perPromo.get(g.promotionId) ?? 0) + g.value);
      }
      // δωρεάν υπηρεσίες: η αξία τους μετρά στο budget της προσφοράς
      for (const l of q.lines) for (const a of l.addons) if (a.free) {
        const v = a.value * l.qty;
        await tx.promotionUsage.create({ data: { promotionId: a.free.promotionId, version: a.free.version, orderId: order.id, customerId: me?.id ?? null, email, amount: eur(v) } });
        perPromo.set(a.free.promotionId, (perPromo.get(a.free.promotionId) ?? 0) + v);
      }
      if (q.freeShipping) {
        await tx.promotionUsage.create({ data: { promotionId: q.freeShipping.promotionId, version: q.freeShipping.version, orderId: order.id, customerId: me?.id ?? null, email, amount: eur(q.freeShipping.saved) } });
        perPromo.set(q.freeShipping.promotionId, (perPromo.get(q.freeShipping.promotionId) ?? 0) + q.freeShipping.saved);
      }
      for (const [id, amt] of perPromo) {
        const n = await tx.$executeRaw`UPDATE "Promotion" SET "usedCount" = "usedCount" + 1, "spentEur" = "spentEur" + ${amt / 100} WHERE id = ${id} AND ("maxUses" IS NULL OR "usedCount" < "maxUses") AND ("budgetEur" IS NULL OR "spentEur" + ${amt / 100} <= "budgetEur")`;
        if (n !== 1) { const p = promoRows.find((x) => x.id === id); throw new Abort(`Η προσφορά ${p?.code ?? ""} μόλις εξαντλήθηκε. Δες το νέο σύνολο.`); }
      }
      if (q.coupon.applied) {
        const n = await tx.$executeRaw`UPDATE "Coupon" SET "usedCount" = "usedCount" + 1 WHERE code = ${q.coupon.applied} AND ("maxUses" IS NULL OR "usedCount" < "maxUses")`;
        if (n !== 1) throw new Abort("Το κουπόνι μόλις χρησιμοποιήθηκε. Δοκίμασε χωρίς αυτό.");
      }
      // παραστατικό SoftOne: χτίζεται πάντα, αποθηκεύεται σε «προεπισκόπηση» — καμία κλήση στο ERP από εδώ
      const doc = await saldocForOrder(order.id, tx);
      const mode = String((await getSetting("softone").catch(() => ({ data: {} as Record<string, unknown> }))).data.orderPush ?? "preview");
      if (mode !== "off") await tx.erpSync.create({ data: { orderId: order.id, status: viva || klarna ? "awaiting-payment" : "preview", payload: doc as unknown as Prisma.InputJsonValue } });
      await tx.cartLine.deleteMany({ where: { cartId: cart.id } });
      if (input.dryRun) throw Object.assign(new Abort("dry-run"), { preview: { number, quote: publicQuote(q), erp: doc } });
      return { orderId: order.id, customerId };
    }, { timeout: 20000 });
    // άλλαξε από online σε κατάθεση/αντικαταβολή/κατάστημα: η απλήρωτη online του ίδιου καλαθιού ακυρώνεται (δεν πήγε στο ERP)
    for (const t of twins) if (twinOf(t) === "supersede") await cancelUnpaid(t.id, t.couponCode).catch(() => null);
    invalidatePromos(); // οι μετρητές άλλαξαν
    // newsletter: ΜΟΝΟ με το τικ του ταμείου. Γράφεται η συγκατάθεση με αποδεικτικά και φεύγει email επιβεβαίωσης
    // (double opt-in)· συνδρομητής γίνεται όταν πατήσει τον σύνδεσμο. Εδώ, πριν την απάντηση, για να γραφτούν IP/συσκευή.
    if (newsletterConsent(input.newsletter)) await import("@/lib/newsletter").then((m) => m.subscribe({ email, firstName: input.contact.firstName, source: "checkout", customerId: result.customerId, consentText: typeof input.newsletterText === "string" ? input.newsletterText.slice(0, 500) : undefined })).catch(() => null); // ποτέ δεν μπλοκάρει την παραγγελία
    if (klarna) {
      const redirect = await startKlarnaPayment(result.orderId, await publicOrigin()).catch(() => paymentPagePath(number, "&e=start"));
      return { ok: true as const, number, total: q.total, nextCoupon: null, redirect };
    }
    // Viva: ο πελάτης πάει στη σελίδα πληρωμής· το email φεύγει όταν επιβεβαιωθεί η πληρωμή (lib/payments/order-payment)
    if (viva && isVivaPay(input.payment)) {
      const redirect = await startVivaPayment(result.orderId, input.payment).catch(() => paymentPagePath(number, "&e=start"));
      return { ok: true as const, number, total: q.total, nextCoupon: null, redirect };
    }
    // «Οι συσκευές μου»: εγγύηση (και η επέκταση που αγόρασε ο πελάτης στη γραμμή) στο προφίλ του πελάτη
    void import("@/lib/warranty/server").then((m) => m.devicesFromOrder(result.orderId)).catch(() => null);
    // αποστολή στο SoftOne για όσες δεν περιμένουν online πληρωμή (αντικαταβολή, κατάθεση, στο κατάστημα) — μόνο σε
    // «Αποστολή»· οι πληρωμές με Viva/Klarna στέλνονται από το markPaid όταν επιβεβαιωθεί η πληρωμή
    // «κατόπιν συνεννόησης»: δεν φεύγει παραστατικό πριν μπουν τα μεταφορικά — μένει σε προεπισκόπηση για τη διαχείριση
    if (input.payment !== "later") void import("@/lib/softone/order-doc").then((m) => m.maybeSendSaldoc(result.orderId)).catch(() => null);
    // πλήρης ανάλυση της παραγγελίας στο προσωπικό (οι πληρωμές με Viva/Klarna: από το markPaid, όταν επιβεβαιωθούν)
    void import("@/lib/orders/staff-mail").then((m) => m.sendStaffOrderMail(result.orderId, "new")).catch(() => null);
    // email επιβεβαίωσης — εκτός συναλλαγής· αποτυχία αποστολής δεν ακυρώνει την παραγγελία
    void (async () => {
      const store = input.fulfilment === "click-collect" && input.storeId ? await db.store.findUnique({ where: { id: input.storeId } }).catch(() => null) : null;
      // έτοιμη μικρογραφία email (JPEG 360px) ανά προϊόν — το καλάθι κρατά τη WebP, που δεν δείχνουν Gmail/Outlook
      const mails = new Map((await db.variant.findMany({ where: { id: { in: q.lines.map((l) => l.variantId) } }, select: { id: true, product: { select: { media: { where: { kind: "image", hidden: false, emailUrl: { not: null } }, orderBy: { sortNo: "asc" }, take: 1, select: { emailUrl: true } } } } } }).catch(() => [])).map((v) => [v.id, v.product.media[0]?.emailUrl ?? null]));
      const tpl = await renderTemplate("order-confirmation", {
        firstName: input.contact.firstName, number,
        lines: q.lines.map((l) => ({ title: l.title, brand: l.brand, image: mails.get(l.variantId) ?? l.image, qty: l.qty, unitPrice: l.unitFinal / 100, addons: l.addons.map((a) => ({ title: a.title, price: a.price / 100 })) })),
        subtotal: (q.goods + q.addons - q.discPrice - q.discCoupon - q.discPayment) / 100, shippingFee: (q.shipping + q.codFee) / 100, total: q.total / 100,
        ...(onRequestHome ? { shippingNote: "Κατόπιν συνεννόησης" } : {}),
        payment: payLabel(input.payment), fulfilment: input.fulfilment, method: "carrierName" in carrier && typeof carrier.carrierName === "string" ? carrier.carrierName : undefined,
        ...(input.payment === "bank" ? { bankAccounts: (await bankTransfer()).accounts } : {}),
        address: lockerAt ? `Θυρίδα BOX NOW: ${[lockerAt.name, lockerAt.address, lockerAt.zip].filter(Boolean).join(", ")}` : [input.address?.street, input.address?.number, input.address?.zip, input.address?.city].filter(Boolean).join(" "),
        ...(store ? { store } : {}), eta: onRequestHome ? "θα σας καλέσουμε για τα μεταφορικά και την ημέρα παράδοσης" : input.fulfilment === "click-collect" ? "θα λάβετε SMS όταν είναι έτοιμη για παραλαβή" : isExpress ? "ASAP Express · 1–2 ημέρες" : q.attica.attica && input.fulfilment === "appointment" ? q.attica.standard.eta : input.fulfilment === "freight" ? `Μεταφορική · ${q.freight?.eta ?? ""} — θα σας τηλεφωνήσουμε για την παράδοση` : (() => { const o = q.carriers.find((x) => x.id === q.carrier); return o ? `${o.name} · ${o.eta}` : "1–3 εργάσιμες"; })(),
      }).catch(() => null);
      if (tpl) await sendMail({ to: email, subject: tpl.subject, html: tpl.html, text: tpl.text, template: "order-confirmation", meta: { orderId: result.orderId } }).catch(() => null);
    })();
    // κουπόνι επόμενης αγοράς (αν το έχει ορίσει ο υπεύθυνος προσφορών): φαίνεται στη σελίδα επιτυχίας·
    // email μόνο σε πελάτη με λογαριασμό που έχει δώσει συναίνεση για προωθητικά
    let nextCoupon: { code: string; value: string; until: string | null } | null = null;
    try {
      const { issueTriggerCoupon, marketingAllowed, couponValueLabel } = await import("@/lib/promo/issue");
      const send = me ? (await marketingAllowed([me.id])).has(me.id) : false;
      const r = await issueTriggerCoupon("next-order", { email, customerId: me?.id ?? null, firstName: input.contact.firstName }, { send });
      if (r?.ok) {
        const promo = await db.promotion.findUnique({ where: { id: r.coupon.promotionId }, select: { mechanism: true, reward: true } });
        nextCoupon = { code: r.coupon.code, value: promo ? couponValueLabel(promo) : "", until: r.coupon.expiresAt ? r.coupon.expiresAt.toLocaleDateString("el-GR", { day: "numeric", month: "long" }) : null };
      }
    } catch { /* ποτέ δεν μπλοκάρει την παραγγελία */ }
    return { ok: true as const, number, total: q.total, nextCoupon };
  } catch (e) {
    if (e instanceof Abort && e.reason === "dry-run") return { ok: true as const, dryRun: true, ...(e as Abort & { preview: object }).preview };
    if (e instanceof Abort) { invalidatePromos(); return { ok: false as const, error: e.reason, quote: publicQuote(await quoteCart({ coupon: input.coupon, payment: input.payment, delivery: input.fulfilment, storeId: input.storeId ?? null, localStoreId: input.localStoreId ?? null, zip: input.address?.zip ?? null, email, carrier: input.carrier ?? null, street: input.address?.street ?? null, number: input.address?.number ?? null, city: input.address?.city ?? null })) }; }
    // δύο ταυτόχρονες παραγγελίες διάλεξαν τον ίδιο αριθμό ημέρας (race ανάμεσα στην ανάγνωση του τελευταίου και το create)·
    // ξαναδοκίμασε από την αρχή (φρέσκο καλάθι/απόθεμα) μέχρι 2 φορές πριν αφήσεις το σφάλμα να ανέβει
    if (_retry < 2 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && (e.meta?.target as string[] | undefined)?.includes("number")) return placeOrder(input, _retry + 1);
    throw e;
  }
}
