/**
 * Οι couriers του checkout. Ο διαχειριστής ενεργοποιεί όποιους θέλει (Ρυθμίσεις → Αποστολές & courier), με δικό τους
 * κόστος, «δωρεάν από» και χρόνο παράδοσης· ο πελάτης διαλέγει έναν στο checkout. Καθαρές συναρτήσεις — ίδιες σε
 * server (υπολογισμός, παραγγελία) και browser. Ποσά σε λεπτά.
 */
import NO_PRICE_AREAS from "./no-price-areas.json";
import PRICED_AREAS from "./priced-areas.json";
import PRICED_AREA_PRICES from "./priced-area-prices.json";
import { ISLAND_PREFIXES } from "@/lib/delivery/rates";
import { type ShipClass, SHIP_CLASSES } from "./ship-class";

export type CarrierId = "acs" | "geniki" | "elta" | "asap" | "boxnow";
/** address = στη διεύθυνση του πελάτη · locker = σε αυτόματο θυρίδα (ο πελάτης διαλέγει θυρίδα) */
export type CarrierKind = "address" | "locker";

export interface CarrierDef { id: CarrierId; name: string; kind: CarrierKind; eta: string; fee: number }
export const CARRIERS: CarrierDef[] = [
  { id: "acs", name: "ACS Courier", kind: "address", eta: "1–3 εργάσιμες", fee: 490 },
  { id: "geniki", name: "Γενική Ταχυδρομική", kind: "address", eta: "1–3 εργάσιμες", fee: 490 },
  { id: "elta", name: "ΕΛΤΑ Courier", kind: "address", eta: "2–4 εργάσιμες", fee: 390 },
  { id: "asap", name: "ASAP Couriers", kind: "address", eta: "Αυθημερόν στην Αττική", fee: 690 },
  { id: "boxnow", name: "BOX NOW", kind: "locker", eta: "1–2 εργάσιμες σε θυρίδα", fee: 290 },
];
/**
 * Η χρέωση courier που δηλώνουμε όπου δεν ξέρουμε την περιοχή του επισκέπτη (δομημένα δεδομένα για τη Google):
 * η ακριβότερη κανονική χρέωση διεύθυνσης, ώστε ποτέ να μη δηλώνουμε λιγότερα από όσα θα πληρώσει ο πελάτης.
 * Η δωρεάν αποστολή ισχύει μόνο στις περιοχές με κατάστημα και δεν εκφράζεται ανά επισκέπτη στο schema.org.
 */
export const ADVERTISED_COURIER_FEE = 490;
export const carrierDef = (id: string | null | undefined) => CARRIERS.find((c) => c.id === id) ?? null;
export const isCarrierId = (v: unknown): v is CarrierId => CARRIERS.some((c) => c.id === v);

/**
 * Περιοχές χωρίς συμφωνημένη τιμή αποστολής (lib/shipping/no-price-areas.json). Όπως ζήτησε η Euronics (19/11/2026):
 * ΔΕΝ μπλοκάρονται — ο πελάτης παραγγέλνει κανονικά, χωρίς πληρωμή, τα μεταφορικά ορίζονται στο τηλέφωνο και το email
 * επιβεβαίωσης λέει ότι θα τον καλέσουμε. Βγάζεις μια περιοχή από το JSON μόλις τιμολογηθεί.
 */
export const noPriceArea = (zip: string | null | undefined): string | null =>
  NO_PRICE_AREAS.find((a) => a.zips.includes((zip ?? "").trim()))?.name ?? null;
export const ON_REQUEST_REASON = "Τα μεταφορικά εδώ ορίζονται κατόπιν συνεννόησης — σε καλούμε εμείς, ή επικοινώνησε με το κατάστημα της περιοχής σου";
export const ON_REQUEST_LABEL = "Κατόπιν συνεννόησης";
/**
 * Μεγάλη συσκευή εκτός περιοχής καταστήματος όταν ο χάρτης δεν βρίσκει τη διεύθυνση: δεν ξέρουμε ποιο κατάστημα παραδίδει
 * ούτε πόσο απέχει, άρα ούτε τη χρέωση. Ίδια ροή με τις περιοχές χωρίς τιμή (εντολή 25/11/2026). Η φράση μπαίνει στο
 * «Τα μεταφορικά για … δεν υπολογίζονται αυτόματα».
 */
export const ON_REQUEST_ADDRESS = "τη διεύθυνσή σου";

/**
 * Τα νησιά του Σαρωνικού έχουν Τ.Κ. Αττικής αλλά για τις αποστολές δεν είναι Αττική (καράβι, δικός τους τιμοκατάλογος):
 * Αίγινα/Αγκίστρι 18010, Πόρος 18020, Ύδρα 18040, Σπέτσες 18050. Η Σαλαμίνα (18900) μένει Αττική.
 */
export const NON_ATTICA_ZIPS = ["18010", "18020", "18040", "18050"];
/** Αττική: ΤΚ 10xxx–19xxx (Αθήνα, Πειραιάς, Ανατολική/Δυτική Αττική) — χωρίς τα νησιά του Σαρωνικού. */
export const isAtticaZip = (zip: string | null | undefined) => /^1\d{4}$/.test(zip ?? "") && !NON_ATTICA_ZIPS.includes(zip!.trim());

/**
 * Οι περιοχές του συμφωνημένου τιμοκαταλόγου (Περίπτωση 2 της Euronics: περιοχές ΧΩΡΙΣ δικό μας κατάστημα, με δικές τους
 * τιμές ανά κλάση Α–Ε). Χρεώνονται πάντα, ακόμη κι αν τυχαίνει να έχουμε κατάστημα στον Τ.Κ. — έτσι το επιβεβαίωσε η
 * Euronics για Χαλκιδική, Κάλυμνο, Σκόπελο, Ιθάκη, Σκύρο και Σπέτσες (19/11/2026). Τα `zips` είναι προθέματα Τ.Κ.
 */
const normSettle = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
/**
 * Πόρος/Γαλατάς έχουν κοινό Τ.Κ. 18020: ο Πόρος μπαίνει στη λίστα μόνο όταν ο οικισμός (το πεδίο «πόλη») περιέχει
 * «Πόρος» — ο Γαλατάς ΔΕΝ είναι ειδική περιοχή (πολιτική 26/11/2026, §2, υποσημείωση) και χρεώνεται με τον βασικό
 * πίνακα, σαν κάθε άλλη διεύθυνση εκτός περιοχής καταστήματος.
 */
export const pricedArea = (zip: string | null | undefined, city?: string | null): string | null => {
  const z = (zip ?? "").trim();
  if (!/^\d{5}$/.test(z)) return null;
  const c = normSettle(city ?? "");
  return (PRICED_AREAS as { name: string; zips: string[]; settle?: string[] }[])
    .find((a) => a.zips.some((p) => z.startsWith(p)) && (!a.settle?.length || a.settle.some((s) => c.includes(s))))?.name ?? null;
};

export interface PricedAreaRate { name: string; prices: Record<ShipClass, number>; excludeCourierGDE: boolean }
/** Ο πίνακας τιμών Α–Ε της ειδικής περιοχής (§2), σε λεπτά. null = όχι ειδική περιοχή → ισχύει ο βασικός πίνακας. */
export function pricedAreaRate(zip: string | null | undefined, city?: string | null): PricedAreaRate | null {
  const name = pricedArea(zip, city);
  if (!name) return null;
  const row = (PRICED_AREA_PRICES as Record<string, { prices: number[]; excludeCourierGDE: boolean }>)[name];
  if (!row) return null;
  const prices = Object.fromEntries(SHIP_CLASSES.map((c, i) => [c, Math.round(row.prices[i] * 100)])) as Record<ShipClass, number>;
  return { name, prices, excludeCourierGDE: row.excludeCourierGDE };
}

/**
 * «Ανεξάρτητα ποσού έχουμε δωρεάν μεταφορικά σε περιοχές με καταστήματα» (Euronics, σημείωση στο έγγραφο 2.0, 20/11/2026).
 * Δωρεάν όταν υπάρχει ενεργό κατάστημα-μέλος στον ίδιο Τ.Κ. ή σε Τ.Κ. της ίδιας πόλης (ίδια 3 πρώτα ψηφία). Στα νησιά
 * και στην Κρήτη μόνο ο ίδιος Τ.Κ. μετρά: ένα 3ψήφιο πρόθεμα εκεί πιάνει πολλά διαφορετικά νησιά.
 * Οι περιοχές του τιμοκαταλόγου (`pricedArea`) και οι περιοχές χωρίς τιμή (`noPriceArea`) ελέγχονται ΠΡΙΝ από αυτό.
 */
export function storeAreaZip(zip: string | null | undefined, storeZips: Iterable<string>): boolean {
  const z = (zip ?? "").trim();
  if (!/^\d{5}$/.test(z)) return false;
  const list = [...storeZips];
  if (list.includes(z)) return true;
  if (ISLAND_PREFIXES.includes(z.slice(0, 2))) return false;
  return list.some((s) => s.slice(0, 3) === z.slice(0, 3));
}

export interface CarrierOffer {
  id: CarrierId; name: string; kind: CarrierKind; eta: string;
  /** τι πληρώνει ο πελάτης για αυτό το καλάθι */
  fee: number; baseFee: number;
  available: boolean; reason: string | null;
  /** η τιμή έρχεται από την ASAP και δεν έχει απαντήσει ακόμη (το fee είναι προσωρινά η σταθερή τιμή) */
  pending?: boolean;
}

type Data = Record<string, unknown>;
const num = (v: unknown): number | null => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const cents = (n: number) => Math.round(n * 100);

/**
 * Οι ενεργοί couriers, με τη σειρά του μητρώου. Η αξία του καλαθιού δεν μηδενίζει τα μεταφορικά — δεν υπάρχει «δωρεάν από»
 * (απόφαση Euronics 20/11/2026): κάθε αποστολή χρεώνεται με τον τιμοκατάλογο.
 * ASAP: μόνο Αττική (εκτός αν το κλείσει ο διαχειριστής) — με άγνωστο ΤΚ μένει διαθέσιμος.
 * ΕΛΤΑ: αντίστροφα, μόνο εκτός Αττικής (πολιτική 27/11/2026: ASAP στην Αττική, ΕΛΤΑ στην υπόλοιπη επικράτεια) — με
 * άγνωστο ΤΚ μένει διαθέσιμη, όπως η ASAP.
 * BOX NOW: μόνο με Partner ID — χωρίς αυτό ο χάρτης θυρίδων δεν ανοίγει.
 */
export function carrierOffers(data: Data, zip: string | null): CarrierOffer[] {
  return CARRIERS.filter((c) => data[`${c.id}On`] === true && (c.id !== "boxnow" || String(data.boxnowPartnerId ?? "").trim() !== "")).map((c) => {
    const baseFee = num(data[`${c.id}Fee`]) != null ? cents(num(data[`${c.id}Fee`])!) : c.fee;
    const knownZip = /^\d{5}$/.test(zip ?? "");
    const away = knownZip && !isAtticaZip(zip);
    const asapAtticaOnly = c.id === "asap" && data.asapAtticaOnly !== false;
    const outside = (asapAtticaOnly && away) || (c.id === "elta" && knownZip && !away);
    // η ASAP εκτός Αττικής (όταν ανοίξει για όλη τη χώρα) δεν παραδίδει αυθημερόν
    const eta = String(data[`${c.id}Eta`] ?? "").trim() || (c.id === "asap" && away ? "1–3 εργάσιμες" : c.eta);
    const reason = outside ? (c.id === "elta" ? "Μόνο για διευθύνσεις εκτός Αττικής" : "Μόνο για διευθύνσεις στην Αττική") : null;
    return { id: c.id, name: c.name, kind: c.kind, eta, baseFee, fee: baseFee, available: !outside, reason };
  });
}

/**
 * Ο courier που ισχύει: ο επιλεγμένος αν είναι διαθέσιμος, αλλιώς ο φθηνότερος για παράδοση στο σπίτι (η θυρίδα
 * θέλει επιλογή από τον πελάτη, γι' αυτό δεν γίνεται προεπιλογή), αλλιώς ο φθηνότερος διαθέσιμος.
 */
export function pickCarrier(offers: CarrierOffer[], chosen: string | null | undefined): CarrierOffer | null {
  const ok = offers.filter((o) => o.available);
  const cheapest = (l: CarrierOffer[]) => [...l].sort((a, b) => a.fee - b.fee)[0];
  return ok.find((o) => o.id === chosen) ?? cheapest(ok.filter((o) => o.kind === "address")) ?? cheapest(ok) ?? null;
}

/**
 * Μεταφορική (εσωτερική διαδικασία, χωρίς voucher): για τις κατηγορίες «μεταφορική» της σελίδας Αποστολές (λευκές /
 * ογκώδεις συσκευές). Ρυθμίσεις → Αποστολές & courier: διακόπτης, κόστος, χρόνος. null = κλειστή.
 */
export interface FreightOffer { fee: number; baseFee: number; eta: string }
export const FREIGHT_DEFAULT = { fee: 2500, eta: "3–7 εργάσιμες, με τηλεφωνική συνεννόηση" };
export function freightOffer(data: Data): FreightOffer | null {
  if (data.freightOn !== true) return null;
  const baseFee = num(data.freightFee) != null ? cents(num(data.freightFee)!) : FREIGHT_DEFAULT.fee;
  return { baseFee, fee: baseFee, eta: String(data.freightEta ?? "").trim() || FREIGHT_DEFAULT.eta };
}
