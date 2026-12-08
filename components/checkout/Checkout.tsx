"use client";


import { track } from "@/lib/track";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { PickupStorePicker } from "@/components/pdp/PickupStorePicker";
import { readPickup, savePickup } from "@/lib/geo/pickup-pref";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CreditCard, Landmark, Banknote, Smartphone, Wallet as Wallet2, ExternalLink, Store as StoreIcon, Truck, Container, CalendarClock, ShieldCheck, Lock, RotateCcw, Pencil, Recycle, Check, Tag, Home, Zap, Loader2, Phone, MapPinOff, MapPin, Trash2, PackageOpen } from "lucide-react";
import { StoreMapClient } from "@/components/admin/stores/StoreMapClient";
import { instalment, maxInstalments, priceLong } from "@/lib/format";
import { InstalmentSelect } from "@/components/commerce/InstalmentSelect";
import { useCart, type Fulfilment } from "@/components/commerce/CartProvider";
import { Stepper } from "./Stepper";
import { ProductImage } from "@/components/commerce/ProductImage";
import { SocialLogin } from "./SocialLogin";
import { AppleMark, GoogleMark } from "./BrandMarks";
import { copyOf } from "@/lib/cms/copy";
import { DELIVERY_HOURS } from "@/lib/checkout/slots";
import { useServerQuote, quoteLineOf, savedCoupon, saveCoupon, type ServerQuote } from "./useServerQuote";
import { FreeShippingNote, GiftLines, PromoHints } from "./PromoPerks";
import { BoxNowPicker, type Locker } from "./BoxNowPicker";
import { Qty } from "./Qty";
import { carrierDef, noPriceArea, type CarrierOffer } from "@/lib/shipping/carriers";
import { DISTRICTS, districtByZip } from "@/lib/geo/regions";
import { phoneDigits } from "@/lib/orders/contact";

const c = copyOf("checkout");
const cartCopy = copyOf("cart");

type StoreLite = { id: string; slug: string; name: string; member?: string; city: string; address: string; zip: string; region: string; distanceKm: number; openUntil: string; lat: number; lng: number };
type Pay = "later" | "card" | "no-card" | "iris" | "bank" | "cod" | "store" | "apple" | "google" | "revolut" | "paypal" | "klarna" | "tbi";

/** Τρόποι μέσω Viva — ο πελάτης μεταφέρεται στη σελίδα της Viva, ανοιχτή στον τρόπο που διάλεξε. */
const VIVA_OPTS: { v: Pay; icon: typeof Truck; t: string; sub: string; mark?: React.ReactNode }[] = [
  { v: "card", icon: CreditCard, t: "Κάρτα", sub: "Visa · Mastercard · Amex" },
  { v: "apple", icon: CreditCard, t: "Apple Pay", sub: "Με Face ID / Touch ID", mark: <AppleMark className="size-5" /> },
  { v: "google", icon: CreditCard, t: "Google Pay", sub: "Με την κάρτα του Google λογαριασμού σου", mark: <GoogleMark className="size-5" /> },
  { v: "paypal", icon: Wallet2, t: "PayPal", sub: "Με τον λογαριασμό PayPal σου" },
  { v: "iris", icon: Smartphone, t: "IRIS", sub: "Άμεσα από το e-banking, χωρίς προμήθεια" },
  { v: "klarna", icon: Smartphone, t: "Klarna", sub: "Σε 3 άτοκες δόσεις χωρίς κάρτα" },
  { v: "tbi", icon: Smartphone, t: "Δόσεις χωρίς κάρτα", sub: "TBI Bank · έγκριση online σε λίγα λεπτά" },
];
const VIVA_NAME: Record<string, string> = { card: "την κάρτα", apple: "Apple Pay", google: "Google Pay", paypal: "PayPal", iris: "IRIS", klarna: "Klarna", tbi: "την TBI Bank (δόσεις χωρίς κάρτα)" };

// οι 51 νομοί της χώρας· ο σωστός διαλέγεται μόνος του από τον Τ.Κ. (βλ. set())
const REGIONS = [...DISTRICTS.map((d) => d.name).sort((a, b) => a.localeCompare(b, "el")), "Άλλη"];

/**
 * Checkout as specified in the proposal (p.9 «Checkout σε 3 βήματα»):
 * express checkout on top (Apple Pay / Google Pay / IRIS), then numbered
 * sections — 1 στοιχεία, 2 παράδοση, 3 τιμολόγιο, 4 πληρωμή — that
 * collapse to a one-line summary with «Αλλαγή» once completed. Guest by
 * default, account optional. Sticky order summary with images, coupon
 * and the full total before «Πληρωμή & ολοκλήρωση» (the button names the payment, as the consumer-rights rules require)
 * (Directive 2011/83). Mobile: sticky total + CTA at the bottom.
 * Every text ≥ 14px, every control ≥ 48px.
 */
export function Checkout({ stores, boxnowPartnerId = null, vivaPays = [], klarnaDirect = false, bankSub = null, cod = true, storePay = false, cardInstMax = 0 }: { /** Ρυθμίσεις → Πληρωμές → «Πληρωμή στο κατάστημα»· κλειστή (προεπιλογή) = δεν προσφέρεται */ storePay?: boolean; /** Ρυθμίσεις → Πληρωμές → «Μέγιστες άτοκες δόσεις»· 0 = δεν δίνονται δόσεις */ cardInstMax?: number; /** Ρυθμίσεις → Πληρωμές → Αντικαταβολή· κλειστή = δεν προσφέρεται */ cod?: boolean; stores: StoreLite[]; boxnowPartnerId?: string | null; vivaPays?: string[]; klarnaDirect?: boolean; /** οι τράπεζες των λογαριασμών (Ρυθμίσεις → Πληρωμές)· null = η κατάθεση δεν προσφέρεται */ bankSub?: string | null }) {
  // Viva: οι online τρόποι (κάρτα, Apple/Google Pay, PayPal, IRIS, Klarna) ολοκληρώνονται στη σελίδα της Viva
  const viva = vivaPays.length > 0;
  const viaViva = (p: string) => viva && vivaPays.includes(p);
  // Klarna με απευθείας σύμβαση: ο πελάτης μεταφέρεται στη σελίδα της Klarna
  const viaKlarna = (p: string) => klarnaDirect && p === "klarna";
  const KLARNA_OPT = { v: "klarna" as Pay, icon: Smartphone, t: "Klarna", sub: "Σε 3 άτοκες δόσεις, χωρίς πιστωτική κάρτα" };
  const router = useRouter();
  const { lines, subtotal, addonsTotal, hydrated, clear, setQty, remove } = useCart();
  const [step, setStep] = useState<2 | 3>(2);
  const [f, setF] = useState({ firstName: "", lastName: "", email: "", phone: "", street: "", number: "", floor: "", city: "", zip: "", region: "Αττική", notes: "", invoice: false, vat: "", company: "", doy: "", activity: "", createAccount: false, password: "", newsletter: false, terms: false, recycle: false });
  const [fulPick, setFul] = useState<Fulfilment>("courier");
  // ο courier (όταν ο διαχειριστής έχει ενεργοποιήσει couriers) και, για BOX NOW, η θυρίδα
  const [carrierPick, setCarrierPick] = useState<string | null>(null);
  const [locker, setLocker] = useState<Locker | null>(null);
  // παράδοση στο σπίτι από συνεργαζόμενο κατάστημα (ογκώδη, εκτός Αττικής): το κατάστημα το διαλέγει ο πελάτης, υποχρεωτικά
  const [localStoreId, setLocalStoreId] = useState<string | null>(null);
  const pickLocker = useCallback((l: Locker) => setLocker(l), []);
  const [storeId, setStoreId] = useState(stores[0]?.id ?? "");
  // η επιλογή από τη σελίδα προϊόντος (ή από προηγούμενη επίσκεψη) — το ταμείο δεν ξαναρωτά
  const [keptStore, setKeptStore] = useState(false);
  useEffect(() => {
    const pr = readPickup();
    if (pr?.where !== "store") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- αρχικοποίηση από localStorage μία φορά
    if (pr.storeId && stores.some((s) => s.id === pr.storeId)) { setStoreId(pr.storeId); setKeptStore(true); }
    setFul("click-collect");
  }, [stores]);
  const chooseStore = useCallback((id: string) => { setStoreId(id); savePickup({ where: "store", storeId: id }); }, []);
  // ώρες που βολεύουν τον πελάτη για την κλήση του καταστήματος (ωράριο 09:00–17:00) — όχι ώρα παράδοσης
  const [slots, setSlots] = useState<string[]>([]);
  // χωρίς ρυθμισμένη Viva δεν υπάρχει online πληρωμή: μόνο αντικαταβολή / κατάθεση / στο κατάστημα
  const [pay, setPay] = useState<Pay>(viva ? "card" : cod || !bankSub ? "cod" : "bank");
  // άτοκες δόσεις με κάρτα: τις διαλέγει ο πελάτης εδώ και η Viva χρεώνει ακριβώς τόσες
  const [instPick, setInst] = useState(1);
  const [vatLookup, setVatLookup] = useState<"idle" | "loading" | "ok" | "err">("idle");
  const [err, setErr] = useState<string | null>(null);
  const [coupon, setCoupon] = useState(() => savedCoupon() ?? "");
  const [signedIn, setSignedIn] = useState<string | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  // Ο υπολογισμός είναι του server (τιμές από το SoftOne, προσφορές, κουπόνι, μεταφορικά): ο browser μόνο τον δείχνει
  const [couponCode, setCouponCode] = useState<string | null>(() => savedCoupon());
  const [placing, setPlacing] = useState(false);
  // η διεύθυνση πάει στον υπολογισμό (τιμή ASAP Express) όταν ο πελάτης φεύγει από το πεδίο, όχι σε κάθε πλήκτρο
  const [addrQ, setAddrQ] = useState({ street: "", number: "", city: "" });
  const commitAddr = () => setAddrQ((a) => (a.street === f.street.trim() && a.number === f.number.trim() && a.city === f.city.trim() ? a : { street: f.street.trim(), number: f.number.trim(), city: f.city.trim() }));
  const offline = lines.filter((l) => !l.product.fromDb);
  // περιοχή χωρίς συμφωνημένη τιμή αποστολής: παραγγελία χωρίς πληρωμή, τα μεταφορικά τα λέμε στο τηλέφωνο (ο server ξαναελέγχει)
  // …ή μεγάλη συσκευή με διεύθυνση που δεν βρίσκει ο χάρτης: το λέει ο server στον υπολογισμό (κρατιέται εδώ, γιατί αλλάζει και την πληρωμή)
  const [addrOnRequest, setAddrOnRequest] = useState<string | null>(null);
  // ο πελάτης επιβεβαίωσε ρητά ότι η πόλη είναι σωστή παρότι ο Τ.Κ. δείχνει αλλού· σβήνει αν ξαναλλάξει κάποιο από τα πεδία
  const [addrConfirmed, setAddrConfirmed] = useState(false);
  const onRequest = noPriceArea(/^\d{5}$/.test(f.zip) ? f.zip : null) ?? addrOnRequest;
  const payUse: Pay = onRequest && fulPick !== "click-collect" ? "later" : pay;
  const { quote, setQuote, loading } = useServerQuote(lines, hydrated, { coupon: couponCode, payment: payUse, delivery: fulPick, storeId: fulPick === "click-collect" ? storeId : null, zip: /^\d{5}$/.test(f.zip) ? f.zip : carrierDef(carrierPick)?.kind === "locker" ? locker?.zip ?? null : null, email: f.email || null, carrier: carrierPick, localStoreId, ...addrQ });
  const srvAddrOnRequest = quote?.onRequestWhy === "address" ? quote.onRequest : null;
  if (quote && srvAddrOnRequest !== addrOnRequest) setAddrOnRequest(srvAddrOnRequest);
  // μεγάλες συσκευές: ο server αποφασίζει (κατηγορία, βάρος, μέγεθος) — χωρίς courier, με ραντεβού ή παραλαβή
  const courierBlocked = !!quote && !quote.bulky.courier;
  // μεταφορική (εσωτερική, για λευκές / ογκώδεις): μόνο αν είναι ανοιχτή στις ρυθμίσεις και φεύγουν όλα έτσι
  const freight = quote?.freight ?? null;
  const freightOk = !!freight?.available;
  const localStores = useMemo(() => freight?.localStores ?? [], [freight?.localStores]);
  const localPick = localStores.find((x) => x.id === localStoreId) ?? null;
  // «Παράδοση από συνεργαζόμενο κατάστημα»: όχι για ό,τι πάει με courier σε περιοχή χωρίς κατάστημα (ο server το ξαναελέγχει)
  const storeDeliveryOk = quote?.storeDelivery !== false;
  // έως το δωρεάν όριο από το κατάστημα δεν προσφέρεται courier: το φέρνει δωρεάν το κατάστημα (ο server το ξαναελέγχει)
  const homeFree = !!quote?.storeArea && !courierBlocked;
  const home = quote?.home ?? null;
  const fulBase: Fulfilment = onRequest && fulPick !== "click-collect" ? "appointment"
    : fulPick === "courier" && homeFree ? "appointment"
    : fulPick === "appointment" && !storeDeliveryOk ? "courier"
    : fulPick === "courier" && courierBlocked ? (freightOk ? "freight" : "appointment")
    : fulPick === "freight" && !freightOk ? (courierBlocked ? "appointment" : "courier") : fulPick;
  // Αττική (παράδοση στο σπίτι): μόνο «Κανονική παράδοση euronics» (appointment) ή «ASAP Express» (courier + asap)
  const zipOk = /^\d{5}$/.test(f.zip);
  const attica = fulPick !== "click-collect" && zipOk && !!quote?.attica.attica;
  const xp = attica ? quote!.attica.express : null;
  const expressSel = attica && fulPick === "courier" && carrierPick === "asap" && (xp?.state === "ok" || xp?.state === "pending");
  // σειρά που ζήτησε η Euronics: ASAP, ΕΛΤΑ, οι υπόλοιποι (μετά μεταφορική, ραντεβού)
  const rank = (id: string) => (id === "asap" ? 0 : id === "elta" ? 1 : 2);
  const offers = useMemo(() => [...(quote?.carriers ?? [])].sort((a, b) => rank(a.id) - rank(b.id)), [quote?.carriers]);
  // η επιλογή φαίνεται αμέσως· το κόστος το επιβεβαιώνει ο server (quote.carrier)
  const offer = offers.find((o) => o.id === carrierPick && o.available) ?? offers.find((o) => o.id === quote?.carrier) ?? null;
  /** θυρίδες που μπορεί να διαλέξει ο πελάτης — προσφέρονται παντού όπου υπάρχει BOX NOW (εντολή 8/12/2026) */
  const lockerOffers = useMemo(() => offers.filter((o) => o.kind === "locker" && o.available), [offers]);
  // η θυρίδα είναι «courier» και στην Αττική: χρεώνεται, αλλά ο πελάτης μπορεί να την προτιμήσει από τη δωρεάν παράδοση
  const lockerSel = fulPick === "courier" && !!lockerOffers.find((o) => o.id === carrierPick);
  const ful: Fulfilment = attica && !lockerSel ? (expressSel ? "courier" : "appointment") : fulBase;
  const toLocker = ful === "courier" && offer?.kind === "locker";
  // συνδεδεμένος πελάτης (και μετά από σύνδεση με Google / Microsoft / Facebook / Apple): συμπλήρωση στοιχείων
  useEffect(() => {
    let on = true;
    fetch("/api/account/me").then((r) => r.json()).then((m: { authenticated?: boolean; firstName?: string; lastName?: string; email?: string; mobile?: string | null }) => {
      if (!on || !m.authenticated) return;
      setF((x) => ({ ...x, firstName: x.firstName || m.firstName || "", lastName: x.lastName || m.lastName || "", email: x.email || m.email || "", phone: x.phone || m.mobile || "" }));
      setSignedIn(m.firstName ?? m.email ?? "μέλος");
    }).catch(() => null);
    return () => { on = false; };
  }, []);
  const couponMsg = couponCode ? (loading && !quote?.coupon.message ? "Έλεγχος κωδικού…" : quote?.coupon.message ?? null) : null;

  // έναρξη ταμείου: μία φορά, μόλις διαβαστεί το καλάθι
  useEffect(() => {
    if (hydrated && lines.length) track("begin_checkout", { value: subtotal + addonsTotal, items: lines.map((l) => ({ id: l.product.id, name: l.product.title, brand: l.product.brand, price: l.product.price, qty: l.qty })) });
  }, [hydrated]); // eslint-disable-line react-hooks/exhaustive-deps
  const localGoods = subtotal + addonsTotal;
  const goods = quote ? (quote.goods + quote.addons) / 100 : localGoods;
  const discPrice = quote ? quote.discPrice / 100 : 0;
  const discCoupon = quote ? quote.discCoupon / 100 : 0;
  const discPayment = quote ? quote.discPayment / 100 : 0;
  const discount = discPrice + discCoupon + discPayment;
  const heavy = quote ? !quote.bulky.courier : lines.some((l) => l.product.installation);
  const shipping = quote ? quote.shipping / 100 : 0;
  const codFee = quote ? quote.codFee / 100 : payUse === "cod" ? 2 : 0;
  const total = quote ? quote.total / 100 : Math.max(0, localGoods) + shipping + codFee;
  const maxInst = viaViva("card") ? maxInstalments(total, cardInstMax) : 1;
  const inst = payUse === "card" ? Math.min(instPick, maxInst) : 1;
  const store = stores.find((s) => s.id === storeId);
  const eta = onRequest && ful !== "click-collect" ? "Κατόπιν συνεννόησης · σε καλούμε για τα μεταφορικά και την ημέρα" : ful === "click-collect" ? "Θα λάβεις SMS όταν είναι έτοιμη για παραλαβή" : expressSel ? "ASAP Express · 1–2 ημέρες" : attica ? quote!.attica.standard.eta : ful === "appointment" ? "Από συνεργαζόμενο κατάστημα · κατόπιν συνεννόησης για ημέρα και ώρα"  : ful === "freight" ? freight?.eta ?? "" : offer ? offer.eta : "Παράδοση σε 1–3 εργάσιμες";

  const set = (k: keyof typeof f, v: string | boolean) =>
    setF((s) => {
      const next = { ...s, [k]: v };
      // ο νομός βγαίνει από τον Τ.Κ.: χωρίς αυτό η παραγγελία φεύγει στο SoftOne με την προεπιλογή «Αττική»
      if (k === "zip" && typeof v === "string") next.region = districtByZip(v)?.name ?? (/^\d{5}$/.test(v) ? "Άλλη" : s.region);
      // ξαναρωτάμε αν αλλάξει κάτι από όσα έλεγξε ο πελάτης όταν επιβεβαίωσε την τοποθεσία
      if (["street", "number", "city", "zip"].includes(k)) setAddrConfirmed(false);
      return next;
    });
  const touch = (k: string) => setTouched((t) => ({ ...t, [k]: true }));

  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    if (!f.firstName.trim()) e.firstName = "Συμπλήρωσε το όνομά σου";
    if (!f.lastName.trim()) e.lastName = "Συμπλήρωσε το επώνυμό σου";
    if (!/\S+@\S+\.\S+/.test(f.email)) e.email = "Έγκυρο email, π.χ. maria@example.gr";
    if (!/^\d{10}$/.test(phoneDigits(f.phone))) e.phone = "10 ψηφία, με ή χωρίς +30, π.χ. 6912345678";
    if (toLocker) { if (!locker?.id) e.locker = "Διάλεξε θυρίδα BOX NOW"; }
    if (ful === "freight" && localStores.length && !localStores.some((x) => x.id === localStoreId)) e.localStore = "Διάλεξε το κατάστημα που θα σου το φέρει";
    else if (ful !== "click-collect") {
      if (!f.street.trim()) e.street = "Οδός";
      if (!f.number.trim()) e.number = "Αριθμός";
      if (!f.city.trim()) e.city = "Πόλη";
      if (!/^\d{5}$/.test(f.zip)) e.zip = "5 ψηφία";
    }
    if (expressSel && xp?.state !== "ok") e.express = "Περίμενε λίγο: υπολογίζουμε την τιμή του ASAP Express";
    if (f.invoice && !/^\d{9}$/.test(f.vat)) e.vat = "Ο ΑΦΜ έχει 9 ψηφία";
    return e;
  }, [f, ful, toLocker, locker, expressSel, xp, localStores, localStoreId]);
  const validStep2 = Object.keys(errors).length === 0;

  const lookupVat = () => {
    if (!/^\d{9}$/.test(f.vat)) return setVatLookup("err");
    setVatLookup("loading");
    setTimeout(() => {
      setF((s) => ({ ...s, company: s.company || "ΠΑΠΑΔΟΠΟΥΛΟΣ Ι. & ΣΙΑ Ο.Ε.", doy: s.doy || "Αθηνών Α΄", activity: s.activity || "Λιανικό εμπόριο" }));
      setVatLookup("ok");
    }, 700);
  };
  const applyCoupon = () => {
    const c = coupon.trim().toUpperCase();
    setCouponCode(c || null);
    saveCoupon(c || null);
  };

  // ο Τ.Κ. δεν ανήκει στην πόλη που γράφτηκε (π.χ. Νάξος με Τ.Κ. Αγρινίου): δεν προχωράει μέχρι να διορθωθεί ή να επιβεβαιωθεί ρητά
  const addrMismatch = ful !== "click-collect" && quote?.addressPoint?.farFromZip === true;
  const next = () => {
    if (!validStep2) {
      setTouched(Object.fromEntries(Object.keys(errors).map((k) => [k, true])));
      document.getElementById(`fld-${Object.keys(errors)[0]}`)?.focus();
      return;
    }
    if (addrMismatch && !addrConfirmed) {
      document.getElementById("addr-mismatch")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setStep(3);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const submit = () => {
    if (placing) return;
    if (!f.terms) return setErr("Πρέπει να αποδεχτείς τους όρους χρήσης για να συνεχίσεις.");
    if (offline.length) return setErr(`Το «${offline[0].product.title}» δεν διατίθεται για online αγορά. Αφαίρεσέ το από το καλάθι για να συνεχίσεις.`);
    setErr(null);
    if (!payments.some((o) => o.v === pay && !o.disabled)) return setErr("Διάλεξε τρόπο πληρωμής.");
    finish();
  };
  const finish = async () => {
    setPlacing(true); setErr(null);
    try {
      const r = await fetch("/api/checkout/place", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
        contact: { firstName: f.firstName, lastName: f.lastName, email: f.email, phone: f.phone },
        address: ful === "click-collect" ? {} : { street: f.street, number: f.number, floor: f.floor, city: f.city, zip: f.zip, region: f.region, notes: f.notes },
        invoice: f.invoice ? { vatNumber: f.vat, company: f.company, doy: f.doy, activity: f.activity } : null,
        fulfilment: ful, storeId: ful === "click-collect" ? storeId : null, payment: payUse, instalments: inst,
        carrier: expressSel ? "asap" : ful === "courier" ? offer?.id ?? null : null, locker: toLocker ? locker : null, localStoreId: ful === "freight" ? localStoreId : null,
        coupon: couponCode, terms: f.terms, newsletter: f.newsletter, newsletterText: f.newsletter ? c.thelo_prosfores_me_email : undefined, expectedTotal: quote?.total,
        slots: ful === "appointment" ? slots : [],
      }) });
      const j = (await r.json()) as { ok: boolean; number?: string; error?: string; quote?: ServerQuote; redirect?: string; nextCoupon?: { code: string; value: string; until: string | null } | null };
      if (!j.ok || !j.number) { if (j.quote) setQuote(j.quote); return setErr(j.error ?? "Η παραγγελία δεν ολοκληρώθηκε. Δοκίμασε ξανά."); }
      const order = { number: j.number, date: new Date().toISOString(), lines: lines.map((l) => ({ id: l.product.id, title: l.product.title, brand: l.product.brand, image: l.product.image, qty: l.qty, unitPrice: l.product.price, addons: l.addons, variant: l.variant })), total, shipping, goods, discount, pay, inst, ful, store: store ? `${store.name} — ${store.address}, ${store.city}` : null, slots, attica: attica ? (expressSel ? "express" : "standard") : null, eta, address: { ...f, password: "" }, recycle: f.recycle, nextCoupon: j.nextCoupon ?? null };
      try { localStorage.setItem("euronics.lastOrder", JSON.stringify(order)); } catch {}
      clear();
      saveCoupon(null);
      // Viva: η πληρωμή ολοκληρώνεται στη σελίδα της· επιστρέφει στο /api/payments/viva/success|failure
      if (j.redirect) { window.location.assign(j.redirect); return; }
      router.push(`/checkout/epityxia?no=${j.number}`);
    } catch { setErr("Σφάλμα δικτύου. Η παραγγελία δεν ολοκληρώθηκε."); } finally { setPlacing(false); }
  };

  if (!hydrated) return <div className="eu-canvas eu-gutter py-12 text-eu-muted text-[length:var(--fs-16)]">{c.fortosi}</div>;
  if (lines.length === 0)
    return (
      <div className="eu-canvas eu-gutter py-10">
        <Stepper step={2} />
        <div className="rounded-2xl bg-eu-surface p-10 text-center">
          <p className="m-0 text-eu-ink font-bold text-[length:var(--fs-21)]">{c.to_kalathi_soy_einai}</p>
          <Link href="/proionta" className="inline-flex mt-5 rounded-full bg-eu-navy text-white font-extrabold text-[length:var(--fs-16)] px-6 min-h-12 items-center">
            {c.des_ta_proionta}
          </Link>
        </div>
      </div>
    );

  const inputCls = (k?: string) => `rounded-xl border-2 bg-white px-4 min-h-12 text-[length:var(--fs-16)] w-full outline-none focus-visible:border-eu-blue ${k && touched[k] && errors[k] ? "border-eu-red" : "border-eu-line"}`;
  const field = (k: keyof typeof f, label: string, input: ReactNode, span = "", hint?: string) => (
    <label className={`grid gap-1.5 text-[length:var(--fs-15)] font-bold text-eu-ink ${span}`}>
      <span>
        {label}
        {hint && <span className="font-normal text-eu-muted"> · {hint}</span>}
      </span>
      {input}
      {touched[k] && errors[k] && <span className="text-eu-red font-semibold text-[length:var(--fs-14)]">{errors[k]}</span>}
    </label>
  );
  const text = (k: keyof typeof f, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => <input id={`fld-${k}`} value={f[k] as string} onChange={(e) => set(k, e.target.value)} onBlur={() => { touch(k); if (k === "street" || k === "number" || k === "city" || k === "zip") commitAddr(); }} className={inputCls(k)} {...extra} />;

  // τρόποι αποστολής για παράδοση στο σπίτι (εκτός Αττικής· στην Αττική βλ. «attica»)
  type ShipOpt = { key: string; icon: typeof Truck; t: string; sub: string; price: string; on: boolean; disabled?: boolean; pick: () => void };
  const free = (n: number) => (n === 0 ? "Δωρεάν" : priceLong(n / 100));
  /** «0 χλμ» το διαβάζει ο πελάτης σαν σφάλμα — κάτω από χιλιόμετρο το λέμε με λόγια */
  const km = (n: number) => (n < 1 ? "κάτω από 1 χλμ" : `${String(n).replace(".", ",")} χλμ`);
  // από πού φεύγει το courier: από το κατάστημα (πέρα από το δωρεάν όριο) ή από τα κεντρικά (κανένα κατάστημα κοντά)
  const courierFromTxt = home?.mode === "courier-store" && home.store ? `Από το κατάστημα ${home.store.city} · ` : home?.mode === "courier-hq" ? "Από τα κεντρικά μας · " : "";
  // ογκώδη εκτός Αττικής με συνεργαζόμενο κατάστημα κοντά: στο σπίτι τα φέρνει το κατάστημα που διαλέγει ο πελάτης (παρακάτω),
  // αλλιώς η παράδοση γίνεται από το κατάστημα της περιοχής κατόπιν συνεννόησης
  const storeDelivery: ShipOpt | null = localStores.length || freight?.central || !storeDeliveryOk ? null : {
    key: "appointment", icon: CalendarClock, t: homeFree && home?.store ? `Παράδοση από το κατάστημα Euronics ${home.store.city}` : "Παράδοση από συνεργαζόμενο κατάστημα",
    sub: `${homeFree && home?.store ? `${km(home.store.km)} από εσένα · ` : ""}${heavy ? "Κατόπιν συνεννόησης για ημέρα και ώρα παράδοσης · με εγκατάσταση από τεχνικό του καταστήματος" : "Κατόπιν συνεννόησης για ημέρα και ώρα παράδοσης"}`,
    price: "Δωρεάν", on: ful === "appointment", pick: () => setFul("appointment"),
  };
  const lockerOpt = (o: CarrierOffer): ShipOpt => ({ key: o.id, icon: PackageOpen, t: `${o.name} · σε θυρίδα`, sub: `Παραλαβή 24/7 από θυρίδα της περιοχής σου · ${o.eta}`, price: free(o.fee), on: ful === "courier" && offer?.id === o.id, pick: () => { setFul("courier"); setCarrierPick(o.id); } });
  const shipOpts: ShipOpt[] = onRequest ? [
    { key: "appointment", icon: Phone, t: "Κατόπιν συνεννόησης", sub: "Σε καλούμε για το κόστος αποστολής και την ημέρα παράδοσης", price: "—", on: ful !== "courier", pick: () => setFul("appointment") },
    // η θυρίδα έχει γνωστή τιμή ακόμη κι εδώ που τα μεταφορικά στο σπίτι συμφωνούνται στο τηλέφωνο
    ...lockerOffers.map(lockerOpt),
  ] : [
    // παράδοση από το συνεργαζόμενο κατάστημα της περιοχής: πρώτη επιλογή όπου υπάρχει κατάστημα, γιατί είναι και η δωρεάν
    ...(storeDelivery && quote?.storeArea ? [storeDelivery] : []),
    ...(homeFree ? lockerOffers.map(lockerOpt) : offers.length
      ? offers.map((o): ShipOpt => ({ key: o.id, icon: Truck, t: `${o.name}${o.kind === "locker" ? " · σε θυρίδα" : ""}`, sub: courierBlocked ? "Δεν αποστέλλεται με courier" : o.reason ?? `${courierFromTxt}${o.eta}`, price: courierBlocked || !o.available ? "—" : o.pending ? "Υπολογισμός…" : free(o.fee), on: ful === "courier" && offer?.id === o.id, disabled: courierBlocked || !o.available, pick: () => { setFul("courier"); setCarrierPick(o.id); } }))
      : [{ key: "courier", icon: Truck, t: "Με courier", sub: courierBlocked ? "Δεν αποστέλλεται με courier" : "1–3 εργάσιμες", price: courierBlocked ? "—" : "Δωρεάν ή από 3,90 €", on: ful === "courier", disabled: courierBlocked, pick: () => setFul("courier") }]),
    ...(freight ? [{ key: "freight", icon: Container, t: freight.local ? "Από κατάστημα Euronics κοντά σου" : freight.central ? "Με μεταφορική από το κεντρικό κατάστημα" : "Με μεταφορική", sub: freightOk ? (freight.central ? `${freight.eta} · δεν υπάρχει συνεργαζόμενο κατάστημα σε ${freight.localMaxKm} χλμ από εσένα` : localStores.length ? (localPick ? `${localPick.name}, ${localPick.city} · ${km(localPick.km)} · ${freight.eta}` : `Διάλεξε κατάστημα · δωρεάν έως ${freight.localFreeKm} χλμ από το κατάστημα`) : `${freight.eta} · ${freight.local ? "σου το φέρνει συνεργάτης μας της περιοχής σου" : "για ογκώδεις συσκευές"}`) : freight.reason ?? "Δεν είναι διαθέσιμη για αυτό το καλάθι", price: !freightOk ? "—" : localStores.length && !localPick ? (localStores.some((x) => x.fee === 0) ? "Δωρεάν" : `από ${free(Math.min(...localStores.map((x) => x.fee)))}`) : free(freight.fee), on: ful === "freight", disabled: !freightOk, pick: () => setFul("freight") }] : []),
    ...(storeDelivery && !quote?.storeArea ? [storeDelivery] : []),
  ];
  // οι τρόποι που δέχεται το κατάστημα· σε περιοχή «κατόπιν συνεννόησης» το βήμα «Πληρωμή» δίνει μόνο αυτό (βλ. payments)
  const allPayments: { v: Pay; icon: typeof Truck; t: string; sub: string; disabled?: boolean; mark?: React.ReactNode }[] = viva ? [
    ...VIVA_OPTS.filter((o) => vivaPays.includes(o.v)).map((o) => (o.v === "card" ? { ...o, sub: `Visa · Mastercard · Amex${maxInst > 1 ? ` · έως ${maxInst} άτοκες` : ""}` } : o)),
    ...(klarnaDirect ? [KLARNA_OPT] : []),
    ...(bankSub ? [{ v: "bank" as Pay, icon: Landmark, t: "Κατάθεση σε τράπεζα", sub: bankSub }] : []),
    ...(!cod ? [] : [{ v: "cod" as Pay, icon: Banknote, t: "Αντικαταβολή", sub: total <= 500 ? "Μετρητά ή κάρτα στον διανομέα · +2,00 €" : "Δεν ισχύει άνω των 500 € — διάλεξε κάρτα ή κατάθεση", disabled: total > 500 }]),
    ...(storePay && ful === "click-collect" ? [{ v: "store" as Pay, icon: StoreIcon, t: "Στο κατάστημα", sub: "Μετρητά ή κάρτα κατά την παραλαβή" }] : []),
  ] : [
    ...(klarnaDirect ? [KLARNA_OPT] : []),
    ...(bankSub ? [{ v: "bank" as Pay, icon: Landmark, t: "Κατάθεση σε τράπεζα", sub: bankSub }] : []),
    ...(!cod ? [] : [{ v: "cod" as Pay, icon: Banknote, t: "Αντικαταβολή", sub: total <= 500 ? "Μετρητά ή κάρτα στον διανομέα · +2,00 €" : "Δεν ισχύει άνω των 500 € — διάλεξε κάρτα ή κατάθεση", disabled: total > 500 }]),
    ...(storePay && ful === "click-collect" ? [{ v: "store" as Pay, icon: StoreIcon, t: "Στο κατάστημα", sub: "Μετρητά ή κάρτα κατά την παραλαβή" }] : []),
  ];
  const payments: typeof allPayments = onRequest && ful !== "click-collect" ? [
    { v: "later", icon: Phone, t: "Κατόπιν συνεννόησης", sub: "Δεν πληρώνεις τώρα: σε καλούμε για τα μεταφορικά και τον τρόπο πληρωμής" },
  ] : allPayments;

  // ό,τι δεν είναι κουμπί wallet πάνω πάνω (κάρτα, κατάθεση, αντικαταβολή): ίδια λίστα με το βήμα «Πληρωμή», χωρίς τα wallets
  const WALLETS: Pay[] = ["apple", "google", "paypal", "iris", "later"];
  const moreWays = allPayments.filter((o) => !o.disabled && !WALLETS.includes(o.v) && !(viva && o.v === "store"));
  return (
    <div className="eu-canvas eu-gutter pb-28 @3xl:pb-12">
      <Stepper step={step} />
      <div className="grid grid-cols-1 @3xl:grid-cols-[minmax(0,1fr)_360px] @5xl:grid-cols-[minmax(0,1fr)_420px] gap-6 @3xl:gap-8 items-start">
        <div className="min-w-0 grid gap-4 eu-container">
          {step === 2 && (
            <>
              {(viva || moreWays.length > 0) && <section className="bg-white rounded-2xl border border-eu-line p-5 @md:p-6 grid gap-3" aria-labelledby="express">
                <div className="flex items-center justify-between gap-3">
                  <h1 id="express" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-24)]">
                    {viva ? c.grigori_oloklirosi : "Τρόποι πληρωμής"}
                  </h1>
                  {viva && <span className="text-eu-muted text-[length:var(--fs-14)] hidden @sm:inline">{c.dieythynsi_pliromi_apo_to}</span>}
                </div>
                {viva ? (
                  <div className="grid grid-cols-2 @md:grid-cols-4 gap-2">
                    {(["apple", "google", "paypal", "iris"] as Pay[]).filter((m) => vivaPays.includes(m)).map((m) => (
                      <button key={m} type="button" onClick={() => { setPay(m); document.getElementById("fld-firstName")?.focus(); }} aria-label={`Πληρωμή με ${VIVA_NAME[m]}`}
                        className={`rounded-full font-extrabold text-[length:var(--fs-15)] min-h-12 inline-flex items-center justify-center gap-1.5 ${m === "google" ? "bg-white text-eu-ink border-2 border-eu-line hover:border-eu-blue" : m === "iris" ? "bg-eu-blue text-white hover:bg-eu-blue-dark" : m === "paypal" ? "bg-[#ffc439] text-[#003087] hover:brightness-95" : "bg-black text-white hover:bg-black/85"}`}>
                        {m === "apple" ? <><AppleMark className="size-5" /> Pay</> : m === "google" ? <><GoogleMark className="size-5" /> Pay</> : m === "paypal" ? "PayPal" : "IRIS"}
                      </button>
                    ))}
                  </div>
                ) : null}
                {/* κάρτα και κατάθεση φαίνονται από την αρχή (πριν, μόνο στο τελευταίο βήμα): αλλιώς ο πελάτης βλέπει μόνο wallets και νομίζει ότι δεν δεχόμαστε κάρτα */}
                {moreWays.length > 0 && (
                  <div className="grid gap-2">
                    {viva && <p className="m-0 text-eu-ink-2 font-semibold text-[length:var(--fs-15)]">Πληρώνεις επίσης με</p>}
                    <div className="grid grid-cols-1 @md:grid-cols-2 gap-2">
                      {moreWays.map((o) => (
                        <button key={o.v} type="button" aria-pressed={pay === o.v} onClick={() => { setPay(o.v); document.getElementById("fld-firstName")?.focus(); }}
                          className={`rounded-xl border-2 px-3.5 py-2.5 min-h-12 text-left grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 ${pay === o.v ? "border-eu-blue bg-eu-chip" : "border-eu-line bg-white hover:border-eu-blue"}`}>
                          <o.icon className="size-5 text-eu-blue row-span-2" aria-hidden />
                          <span className="font-bold text-eu-ink text-[length:var(--fs-15)]">{o.t}</span>
                          <span className="text-eu-muted text-[length:var(--fs-14)]">{o.sub}</span>
                        </button>
                      ))}
                    </div>
                    <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">Τον τρόπο τον επιβεβαιώνεις στο βήμα «Πληρωμή», αφού συμπληρώσεις τα στοιχεία σου</p>
                  </div>
                )}
                <div className="flex items-center gap-3 text-eu-muted text-[length:var(--fs-14)]">
                  <span className="flex-1 h-px bg-eu-line" /> {c.i_symplirose_ta_stoicheia} <span className="flex-1 h-px bg-eu-line" />
                </div>
              </section>}

              <Section n={1} title={c.stoicheia_epikoinonias} lead="Εδώ στέλνουμε την επιβεβαίωση και το SMS παράδοσης.">
                {signedIn ? (
                  <p className="m-0 rounded-xl bg-eu-green/10 text-eu-green font-bold text-[length:var(--fs-15)] px-4 py-3 inline-flex items-center gap-2">
                    <Check className="size-4" aria-hidden /> Συνδέθηκες ως {signedIn}. Τα στοιχεία σου συμπληρώθηκαν.
                  </p>
                ) : (
                  <div className="grid gap-2">
                    <div className="text-eu-ink-3 text-[length:var(--fs-14)] font-semibold">{c.syndesi_gia_aytomati_symplirosi}</div>
                    <SocialLogin next="/checkout" />
                  </div>
                )}
                <div className="grid grid-cols-1 @sm:grid-cols-2 gap-4">
                  {field("firstName", "Όνομα", text("firstName", { autoComplete: "given-name", required: true }), "")}
                  {field("lastName", "Επώνυμο", text("lastName", { autoComplete: "family-name", required: true }), "")}
                  {field("email", "Email", text("email", { type: "email", autoComplete: "email", inputMode: "email", required: true }), "")}
                  {field("phone", "Κινητό", text("phone", { type: "tel", autoComplete: "tel", inputMode: "tel", placeholder: "69xxxxxxxx", required: true }), "", "για SMS παράδοσης")}
                </div>
                <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">
                  Ολοκληρώνεις ως επισκέπτης.{" "}
                  <Link href="/eisodos" className="text-eu-blue font-bold underline">
                    {c.echeis_logariasmo}
                  </Link>
                </p>
              </Section>

              <Section n={2} title={c.paradosi} lead="Το κόστος και ο χρόνος φαίνονται πριν διαλέξεις.">
                <div role="radiogroup" aria-label="Πού θέλεις την παραγγελία" className="grid grid-cols-2 gap-2.5">
                  {([["store", StoreIcon, "Παραλαβή στο Κατάστημα", "Click & Collect · Δωρεάν"], ["home", Home, "Στο σπίτι", "Στη διεύθυνσή σου"]] as const).map(([v, Icon, t, sub]) => {
                    const on = (v === "store") === (fulPick === "click-collect");
                    return (
                      <label key={v} className={`rounded-xl border-2 p-3 @sm:p-4 grid gap-1 cursor-pointer transition-colors ${on ? "border-eu-blue bg-eu-chip" : "border-eu-line hover:border-eu-blue"}`}>
                        <span className="flex items-center gap-2 font-bold text-eu-ink text-[length:var(--fs-16)] leading-tight">
                          <input type="radio" name="where" checked={on} onChange={() => { setFul(v === "store" ? "click-collect" : "courier"); savePickup({ where: v === "store" ? "store" : "home", storeId }); }} className="accent-eu-blue size-[18px] shrink-0" />
                          <Icon className="size-5 text-eu-blue shrink-0 hidden @sm:block" aria-hidden /> {t}
                        </span>
                        <span className="@sm:pl-7 text-eu-muted text-[length:var(--fs-14)] leading-snug">{sub}</span>
                      </label>
                    );
                  })}
                </div>

                {ful === "click-collect" ? (
                  <div className="grid gap-3 rounded-xl bg-eu-surface p-4">
                    <span className="text-[length:var(--fs-15)] font-bold text-eu-ink">{c.katastima_paralavis}</span>
                    <PickupStorePicker stores={stores} value={storeId} onChange={chooseStore} keep={keptStore} hoursLabel="ωράριο & χάρτης"
                      stockLine={() => <span>Δωρεάν παραλαβή· θα λάβεις SMS όταν η παραγγελία είναι έτοιμη</span>} />
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 @sm:grid-cols-6 gap-4">
                      {field("zip", "Τ.Κ.", text("zip", { inputMode: "numeric", autoComplete: "postal-code", maxLength: 5 }), "@sm:col-span-2", "δείχνει αμέσως τα μεταφορικά")}
                      {field("city", "Πόλη", text("city", { autoComplete: "address-level2" }), "@sm:col-span-2")}
                      <label className="grid gap-1.5 text-[length:var(--fs-15)] font-bold text-eu-ink @sm:col-span-2">
                        {c.nomos}
                        <select value={f.region} onChange={(e) => set("region", e.target.value)} className={inputCls()}>
                          {REGIONS.map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                      </label>
                      {field("street", "Οδός", text("street", { autoComplete: "address-line1", placeholder: "π.χ. Λεωφόρος Κηφισίας" }), "@sm:col-span-4")}
                      {field("number", "Αριθμός", text("number"), "@sm:col-span-1")}
                      {field("floor", "Όροφος", text("floor"), "@sm:col-span-1")}
                    </div>

                    {zipOk && quote?.addressGeo && (
                      // ο χάρτης δεν βρήκε τη διεύθυνση ή μόνο την περιοχή του Τ.Κ.: ο πελάτης ελέγχει τι έγραψε πριν διαλέξει αποστολή
                      <div role="status" className="flex items-start gap-3 rounded-xl border-2 border-eu-amber/50 bg-eu-amber/10 px-4 py-3">
                        <MapPinOff className="size-5 mt-0.5 shrink-0 text-eu-amber" aria-hidden />
                        <div className="grid gap-1 text-[length:var(--fs-15)]">
                          <b className="text-eu-ink">{quote.addressGeo === "zip" ? `Δεν βρίσκουμε τον Τ.Κ. ${f.zip}` : quote.addressGeo === "none" ? "Δεν βρήκαμε τη διεύθυνσή σου στον χάρτη" : "Δεν βρήκαμε ακριβώς την οδό σου στον χάρτη"}</b>
                          <span className="text-eu-ink-2">
                            {quote.addressGeo === "zip"
                              ? "Έλεγξε ότι γράφτηκε σωστά. Από τον Τ.Κ. υπολογίζονται τα μεταφορικά και αν σου το φέρνει κατάστημα της περιοχής σου."
                              : quote.addressGeo === "none"
                              ? `Έλεγξε την οδό, τον αριθμό και ότι ο Τ.Κ. ${f.zip} ανήκει στην πόλη «${f.city.trim()}». Αν όλα είναι σωστά, συνέχισε κανονικά: θα σε καλέσουμε για να επιβεβαιώσουμε τη διεύθυνση.`
                              : `Υπολογίσαμε την απόσταση από την περιοχή του Τ.Κ. ${f.zip}, όχι από την πόρτα σου. Έλεγξε την οδό και τον αριθμό. Αν είναι σωστά, συνέχισε κανονικά.`}
                          </span>
                        </div>
                      </div>
                    )}

                    {addrMismatch && (
                      // ο Τ.Κ. ανήκει σε άλλη περιοχή από την πόλη που γράφτηκε (π.χ. Νάξος με Τ.Κ. Αγρινίου): μπλοκάρει το επόμενο βήμα μέχρι διόρθωση ή ρητή επιβεβαίωση
                      <div id="addr-mismatch" role="alert" className={`flex flex-col gap-3 rounded-xl border-2 px-4 py-4 ${addrConfirmed ? "border-eu-green/40 bg-eu-green/5" : "border-eu-red/50 bg-eu-red/5"}`}>
                        <div className="flex items-start gap-3">
                          {addrConfirmed ? <Check className="size-5 mt-0.5 shrink-0 text-eu-green" aria-hidden /> : <MapPinOff className="size-5 mt-0.5 shrink-0 text-eu-red" aria-hidden />}
                          <div className="grid gap-1 text-[length:var(--fs-15)]">
                            <b className="text-eu-ink">{addrConfirmed ? "Επιβεβαίωσες τη διεύθυνση" : "Ο Τ.Κ. δεν ταιριάζει με την πόλη"}</b>
                            <span className="text-eu-ink-2">
                              {addrConfirmed
                                ? `Είπες ότι «${f.city.trim()}», Τ.Κ. ${f.zip} είναι σωστά, παρότι ο Τ.Κ. ανήκει στην περιοχή «${f.region}». Συνεχίζουμε με αυτά τα στοιχεία.`
                                : <>Έγραψες πόλη «{f.city.trim()}», αλλά ο Τ.Κ. {f.zip} είναι στην περιοχή «{f.region}». Αυτό αλλάζει το κόστος και τον τρόπο αποστολής — έλεγξε τα στοιχεία σου ή επιβεβαίωσε ότι είναι σωστά.</>}
                            </span>
                          </div>
                        </div>
                        {!addrConfirmed && quote?.addressPoint && (
                          <div className="h-[150px]">
                            <StoreMapClient markers={[{ id: "addr", lat: quote.addressPoint.lat, lng: quote.addressPoint.lng, label: f.city.trim() || "Η διεύθυνσή σου", tone: "yellow" }]} height={150} zoom={11} />
                          </div>
                        )}
                        {!addrConfirmed && (
                        <div className="flex flex-wrap gap-2">
                          <button type="button" onClick={() => document.getElementById("fld-zip")?.focus()} className="inline-flex items-center gap-1.5 rounded-full bg-eu-navy text-white font-bold px-4 min-h-10 text-[length:var(--fs-14)]">
                            <MapPin className="size-4" aria-hidden /> Διόρθωσε τον Τ.Κ. ή την πόλη
                          </button>
                          <button type="button" onClick={() => setAddrConfirmed(true)} className="rounded-full border-2 border-eu-line text-eu-ink font-bold px-4 min-h-10 text-[length:var(--fs-14)]">
                            Όχι, είναι σωστό — συνέχισε
                          </button>
                        </div>
                        )}
                      </div>
                    )}

                    <fieldset className="m-0 p-0 border-0 grid gap-2" aria-describedby="ship-status">
                      <legend className="mb-2 font-bold text-eu-ink text-[length:var(--fs-16)]">Τρόπος αποστολής</legend>
                      {!zipOk ? (
                        <div className="m-0 rounded-xl border-2 border-dashed border-eu-green/40 bg-eu-green/5 px-4 py-3 text-[length:var(--fs-15)]">
                          <b className="text-eu-green">Δωρεάν παράδοση από κατάστημα Euronics έως 15 χλμ από το σπίτι σου.</b>
                          <span className="block text-eu-ink-2">Συμπλήρωσε τον Τ.Κ. για να μετρήσουμε την απόσταση. Πιο μακριά, η παραγγελία έρχεται με courier, με χρέωση.</span>
                        </div>
                      ) : !quote ? (
                        <div className="h-[4.5rem] rounded-xl bg-eu-surface animate-pulse motion-reduce:animate-none" aria-hidden />
                      ) : attica ? (
                        <>
                          {xp && (
                            <ShipRow on={expressSel} disabled={xp.state === "need-address"} onPick={() => { setFul("courier"); setCarrierPick("asap"); }} icon={Zap} title="ASAP Express"
                              sub={xp.state === "need-address" ? "Συμπλήρωσε οδό, αριθμό και πόλη για να υπολογιστεί η τιμή" : "1–2 ημέρες · με courier ASAP"}
                              price={xp.state === "ok" ? free(xp.fee) : xp.state === "pending" ? <span className="inline-flex items-center gap-1.5 text-eu-muted font-semibold"><Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> Υπολογισμός…</span> : "—"} />
                          )}
                          <ShipRow on={!expressSel} onPick={() => setFul("appointment")} icon={Truck} title="Κανονική παράδοση euronics" sub={quote.attica.standard.eta} price="Δωρεάν" />
                          <p id="ship-status" role="status" className="m-0 text-[length:var(--fs-14)] text-eu-muted">
                            {carrierPick === "asap" && fulPick === "courier" && !xp ? "Το ASAP Express δεν είναι διαθέσιμο για αυτή τη διεύθυνση ή το καλάθι· ισχύει η κανονική παράδοση." : xp?.state === "pending" ? "Υπολογίζουμε την τιμή του ASAP Express για τη διεύθυνσή σου." : ""}
                          </p>
                          {touched.express && errors.express && <span className="text-eu-red font-semibold text-[length:var(--fs-14)]" id="fld-express">{errors.express}</span>}
                        </>
                      ) : (
                        <>
                          {!courierBlocked && !onRequest && home && home.mode && (
                            <p className={`m-0 rounded-xl px-4 py-3 text-[length:var(--fs-15)] text-eu-ink ${homeFree ? "bg-eu-green/10" : "bg-eu-surface"}`}>
                              {homeFree && home.store ? <><b className="text-eu-green">Δωρεάν παράδοση</b>: το κατάστημα Euronics {home.store.city} απέχει {km(home.store.km)} από εσένα, όσο μικρή κι αν είναι η παραγγελία.</>
                                : home.mode === "courier-store" && home.store ? <>Το κοντινό σου κατάστημα απέχει {km(home.store.km)}. Η δωρεάν παράδοση γίνεται έως {home.freeKm} χλμ, οπότε η παραγγελία έρχεται με courier από το κατάστημα, με χρέωση.</>
                                : <>Δεν υπάρχει κατάστημα Euronics σε {home.courierKm} χλμ από εσένα. Η παραγγελία έρχεται με courier από τα κεντρικά μας, με χρέωση.</>}
                            </p>
                          )}
                          {!courierBlocked && !onRequest && home && home.stores.length > 1 && (
                            <div id="fld-homeStore" role="radiogroup" aria-label="Κατάστημα που σε εξυπηρετεί" className="grid gap-2 rounded-xl bg-eu-surface p-3 @sm:p-4">
                              <div className="font-bold text-eu-ink text-[length:var(--fs-15)]">Ποιο κατάστημα σε εξυπηρετεί;</div>
                              <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">Δωρεάν παράδοση από το κατάστημα έως {home.freeKm} χλμ οδικώς. Πιο μακριά, courier από το κατάστημα με χρέωση.</p>
                              {home.stores.map((x) => {
                                const on = home.store?.id === x.id;
                                return (
                                  <label key={x.id} className={`flex items-center gap-3 rounded-xl border-2 bg-white px-3 py-2.5 min-h-12 cursor-pointer ${on ? "border-eu-blue" : "border-eu-line hover:border-eu-blue"}`}>
                                    <input type="radio" name="homeStore" checked={on} onChange={() => setLocalStoreId(x.id)} className="accent-eu-blue size-[18px] shrink-0" />
                                    <span className="flex-1 min-w-0">
                                      <span className="block font-bold text-eu-ink text-[length:var(--fs-15)] leading-tight">Euronics {x.city}{x.address ? ` — ${x.address}` : ""}</span>
                                      <span className="block text-eu-muted text-[length:var(--fs-14)]">{km(x.km)} οδικώς · {x.name}</span>
                                    </span>
                                    <span className={`font-extrabold text-[length:var(--fs-15)] shrink-0 ${x.km <= home.freeKm ? "text-eu-green" : "text-eu-ink"}`}>{x.km <= home.freeKm ? "Δωρεάν" : "Courier"}</span>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                          {shipOpts.map((o) => <ShipRow key={o.key} on={o.on} disabled={o.disabled} onPick={o.pick} icon={o.icon} title={o.t} sub={o.sub} price={o.price} />)}
                          {ful === "freight" && localStores.length > 0 && (
                            <div id="fld-localStore" tabIndex={-1} role="radiogroup" aria-label="Κατάστημα που παραδίδει στο σπίτι σου" className="grid gap-2 rounded-xl bg-eu-surface p-3 @sm:p-4">
                              <div className="font-bold text-eu-ink text-[length:var(--fs-15)]">Ποιο κατάστημα να σου το φέρει;</div>
                              <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">Δωρεάν έως {freight!.localFreeKm} χλμ οδικώς από το κατάστημα. Πιο μακριά υπάρχει χρέωση ανά συσκευή. Αν το παραλάβεις εσύ από το κατάστημα, είναι πάντα δωρεάν.</p>
                              {localStores.map((x) => (
                                <label key={x.id} className={`flex items-center gap-3 rounded-xl border-2 bg-white px-3 py-2.5 min-h-12 cursor-pointer ${localStoreId === x.id ? "border-eu-blue" : "border-eu-line hover:border-eu-blue"}`}>
                                  <input type="radio" name="localStore" checked={localStoreId === x.id} onChange={() => setLocalStoreId(x.id)} className="accent-eu-blue size-[18px] shrink-0" />
                                  <span className="flex-1 min-w-0">
                                    <span className="block font-bold text-eu-ink text-[length:var(--fs-15)] leading-tight">Euronics {x.city}{x.address ? ` — ${x.address}` : ""}</span>
                                    <span className="block text-eu-muted text-[length:var(--fs-14)]">{km(x.km)} οδικώς · {x.name}</span>
                                  </span>
                                  <span className={`font-extrabold text-[length:var(--fs-15)] shrink-0 ${x.fee === 0 ? "text-eu-green" : "text-eu-ink"}`}>{free(x.fee)}</span>
                                </label>
                              ))}
                              {touched.localStore && errors.localStore && <span className="text-eu-red font-semibold text-[length:var(--fs-14)]">{errors.localStore}</span>}
                            </div>
                          )}
                          {onRequest && (
                            <div role="status" className="rounded-xl bg-eu-amber/15 px-4 py-4 grid gap-2">
                              <b className="text-eu-ink text-[length:var(--fs-16)]">Τα μεταφορικά για {onRequest} δεν υπολογίζονται αυτόματα</b>
                              <p className="m-0 text-eu-ink-2 text-[length:var(--fs-15)]">Καταχωρείς την παραγγελία χωρίς πληρωμή και σε καλούμε για το κόστος αποστολής και την ημέρα παράδοσης.</p>
                              <div className="flex flex-wrap gap-2 pt-1">
                                <button type="button" onClick={() => { setFul("click-collect"); savePickup({ where: "store", storeId }); }} className="rounded-full bg-eu-navy text-white font-extrabold text-[length:var(--fs-15)] px-5 min-h-12 hover:bg-eu-blue">
                                  Παραλαβή από κατάστημα
                                </button>
                                <Link href="/katastimata" className="rounded-full border-2 border-eu-navy text-eu-navy font-extrabold text-[length:var(--fs-15)] px-5 min-h-12 inline-flex items-center hover:bg-eu-surface">
                                  Βρες το κατάστημά σου
                                </Link>
                              </div>
                            </div>
                          )}
                          {courierBlocked && !onRequest && (
                            <p role="status" className="m-0 rounded-xl bg-eu-amber/15 px-4 py-3 text-eu-ink-2 text-[length:var(--fs-15)]">
                              <b className="text-eu-ink">{quote.bulky.titles.length === 1 ? quote.bulky.titles[0] : `${quote.bulky.titles.length} προϊόντα του καλαθιού`}</b>{quote.bulky.titles.length === 1 ? " δεν αποστέλλεται" : " δεν αποστέλλονται"} με courier ({quote.bulky.reason?.split(":")[0].toLowerCase()}). {localStores.length ? "Διάλεξε κατάστημα Euronics να σου το φέρει" : freight?.central ? "Διάλεξε μεταφορική" : freightOk ? "Διάλεξε μεταφορική ή παράδοση από συνεργαζόμενο κατάστημα" : "Διάλεξε παράδοση από συνεργαζόμενο κατάστημα"}, ή παραλαβή από κατάστημα.
                            </p>
                          )}
                        </>
                      )}
                    </fieldset>
                    {lockerOffers.length > 0 && (
                      <div hidden={!toLocker} id="fld-locker">
                        <BoxNowPicker partnerId={boxnowPartnerId} zip={zipOk ? f.zip : undefined} value={locker} onSelect={pickLocker} />
                        {touched.locker && errors.locker && <span className="text-eu-red font-semibold text-[length:var(--fs-14)]">{errors.locker}</span>}
                      </div>
                    )}
                    {!attica && ful === "appointment" && (
                      <div className="grid gap-2 rounded-xl bg-eu-surface p-4">
                        <div className="font-bold text-eu-ink text-[length:var(--fs-15)]">{c.protimomeni_ora_epikoinonias}</div>
                        <p className="m-0 text-eu-ink-2 text-[length:var(--fs-14)]">{c.epilexe_pote_se_exypiretei}</p>
                        <div className="flex flex-wrap gap-2">
                          {DELIVERY_HOURS.map((t) => {
                            const on = slots.includes(t);
                            return (
                              <label key={t} className={`rounded-full border-2 px-3 min-h-11 inline-flex items-center gap-1 text-[length:var(--fs-badge)] font-bold tabular-nums cursor-pointer ${on ? "border-eu-navy bg-eu-navy text-white" : "border-eu-line bg-white hover:border-eu-navy"}`}>
                                <input type="checkbox" className="sr-only" checked={on} onChange={() => setSlots((v) => (v.includes(t) ? v.filter((x) => x !== t) : [...v, t].sort()))} />
                                {on && <Check className="size-3 shrink-0" aria-hidden />}
                                {t}
                              </label>
                            );
                          })}
                        </div>
                        <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">{slots.length ? `Θα σε καλέσουμε εντός 24 ωρών, ${slots.length === 1 ? "στην ώρα" : "στις ώρες"} που διάλεξες. ${c.i_imera_kai_i}` : `Θα σε καλέσουμε εντός 24 ωρών, οποιαδήποτε ώρα του ωραρίου — διάλεξε όσες σε βολεύουν. ${c.i_imera_kai_i}`}</p>
                      </div>
                    )}
                  </>
                )}
                {heavy && (
                  <label className="flex items-start gap-3 rounded-xl border-2 border-eu-line p-4 text-[length:var(--fs-15)] text-eu-ink-2 cursor-pointer hover:border-eu-green">
                    <input type="checkbox" checked={f.recycle} onChange={(e) => set("recycle", e.target.checked)} className="mt-0.5 size-[18px] accent-eu-green" />
                    <Recycle className="size-6 text-eu-green shrink-0" aria-hidden />
                    <span>
                      <strong className="text-eu-ink">{c.paralavi_palias_syskeyis_gia}</strong> {c.tin_pairnoyme_kata_tin}
                    </span>
                  </label>
                )}
                <label className="grid gap-1.5 text-[length:var(--fs-15)] font-bold text-eu-ink">
                  {c.scholia_gia_ton_dianomea} <span className="font-normal text-eu-muted">{c.proairetika}</span>
                  <textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} rows={2} className="rounded-xl border-2 border-eu-line bg-white px-4 py-3 text-[length:var(--fs-16)] font-normal" placeholder={c.p_ch_koydoyni_ores} />
                </label>
              </Section>

              <Section n={3} title={c.apodeixi_i_timologio} lead="Με ΑΦΜ τα στοιχεία συμπληρώνονται από την ΑΑΔΕ." optional>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    [false, "Απόδειξη λιανικής"],
                    [true, "Τιμολόγιο"],
                  ].map(([v, t]) => (
                    <label key={String(v)} className={`rounded-xl border-2 p-4 cursor-pointer flex items-center gap-2 font-bold text-eu-ink text-[length:var(--fs-16)] ${f.invoice === v ? "border-eu-blue bg-eu-chip" : "border-eu-line hover:border-eu-blue"}`}>
                      <input type="radio" name="doc" checked={f.invoice === v} onChange={() => set("invoice", v as boolean)} className="accent-eu-blue size-[18px]" /> {t}
                    </label>
                  ))}
                </div>
                {f.invoice && (
                  <div className="grid grid-cols-1 @sm:grid-cols-2 gap-4">
                    {field(
                      "vat",
                      "ΑΦΜ",
                      <>
                        <div className="flex gap-2">
                          {text("vat", { inputMode: "numeric", maxLength: 9 })}
                          <button type="button" onClick={lookupVat} className="rounded-xl bg-eu-navy text-white font-bold text-[length:var(--fs-15)] px-4 min-h-12 shrink-0 hover:bg-eu-blue">
                            {vatLookup === "loading" ? "…" : "ΑΑΔΕ"}
                          </button>
                        </div>
                        {vatLookup === "ok" && <span className="text-eu-green font-semibold text-[length:var(--fs-14)]">{c.vrethike_sto_mitroo_aade}</span>}
                      </>,
                    )}
                    {field("company", "Επωνυμία", text("company"), "")}
                    {field("doy", "ΔΟΥ", text("doy"), "")}
                    {field("activity", "Δραστηριότητα", text("activity"), "")}
                  </div>
                )}
              </Section>

              <div className="flex flex-wrap justify-between items-center gap-3 pt-2">
                <Link href="/kalathi" className="font-bold text-eu-blue text-[length:var(--fs-15)] hover:underline min-h-12 inline-flex items-center">
                  {c.piso_sto_kalathi}
                </Link>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="bg-white rounded-2xl border border-eu-line p-5 @md:p-6 grid gap-3">
                <Done label="Στοιχεία" value={`${f.firstName} ${f.lastName} · ${f.email} · ${f.phone}`} onEdit={() => setStep(2)} />
                <Done label="Παράδοση" value={ful === "click-collect" && store ? `Παραλαβή από ${store.name}, ${store.city} · δωρεάν, θα λάβεις SMS όταν είναι έτοιμη` : toLocker && locker ? `Θυρίδα BOX NOW: ${[locker.name, locker.address, locker.zip].filter(Boolean).join(", ")} · ${eta}` : `${f.street} ${f.number}${f.floor ? `, ${f.floor}` : ""}, ${f.zip} ${f.city} · ${eta}`} onEdit={() => setStep(2)} />
                <Done label="Παραστατικό" value={f.invoice ? `Τιμολόγιο · ΑΦΜ ${f.vat} · ${f.company}` : "Απόδειξη λιανικής"} onEdit={() => setStep(2)} />
              </div>

              <Section n={4} title={c.pliromi} lead="Το ποσό που βλέπεις δεξιά είναι το τελικό.">
                <div className="grid grid-cols-1 @xl:grid-cols-2 gap-2.5">
                  {payments.map((o) => (
                    <label key={o.v} className={`rounded-xl border-2 p-4 grid gap-1 ${o.disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"} ${payUse === o.v ? "border-eu-blue bg-eu-chip" : "border-eu-line hover:border-eu-blue"}`}>
                      <span className="flex items-center gap-2 font-bold text-eu-ink text-[length:var(--fs-16)]">
                        <input type="radio" name="pay" disabled={o.disabled} checked={payUse === o.v} onChange={() => setPay(o.v)} className="accent-eu-blue size-[18px]" />
                        {o.mark ?? <o.icon className="size-5 text-eu-blue shrink-0" aria-hidden />} {o.t}
                      </span>
                      <span className="text-eu-muted text-[length:var(--fs-14)] pl-7">{o.sub}</span>
                    </label>
                  ))}
                </div>

                {viaKlarna(payUse) && (
                  <div className="grid gap-3 rounded-xl bg-eu-surface p-4 @md:p-5 text-[length:var(--fs-15)] text-eu-ink-2">
                    <p className="m-0 flex items-start gap-2"><ExternalLink className="size-5 text-eu-blue shrink-0" aria-hidden /> <span>Θα μεταφερθείς στη σελίδα της <b className="text-eu-ink">Klarna</b>: εγκρίνεσαι σε λίγα δευτερόλεπτα και πληρώνεις σε 3 άτοκες δόσεις.</span></p>
                    <p className="m-0 text-eu-muted text-[length:var(--fs-14)] flex items-start gap-2"><ShieldCheck className="size-5 text-eu-green shrink-0" aria-hidden /> Τα στοιχεία πληρωμής δεν περνούν από εμάς.</p>
                  </div>
                )}
                {viaViva(payUse) && (
                  <div className="grid gap-3 rounded-xl bg-eu-surface p-4 @md:p-5 text-[length:var(--fs-15)] text-eu-ink-2">
                    <p className="m-0 flex items-start gap-2"><ExternalLink className="size-5 text-eu-blue shrink-0" aria-hidden /> <span>Θα μεταφερθείς στην ασφαλή σελίδα πληρωμής της <b className="text-eu-ink">Viva</b> για να πληρώσεις με {VIVA_NAME[payUse]}. Αν έχεις πληρώσει με Viva σε άλλο κατάστημα, θα δεις εκεί τις αποθηκευμένες κάρτες σου.</span></p>
                    {payUse === "card" && maxInst > 1 && (
                      <div className="grid gap-1.5">
                        <label htmlFor="co-inst" className="font-bold text-eu-ink text-[length:var(--fs-15)]">Σε πόσες άτοκες δόσεις;</label>
                        <InstalmentSelect id="co-inst" amount={total} max={maxInst} value={inst} onChange={setInst} none />
                        {inst > 1 ? (
                          <>
                            <dl className="m-0 mt-1 rounded-xl bg-white border border-eu-line px-4 py-3 grid gap-1.5 text-[length:var(--fs-15)]" aria-live="polite" data-testid="co-inst-calc">
                              <div className="flex justify-between items-baseline gap-3"><dt className="text-eu-ink-2">Πληρώνεις κάθε μήνα</dt><dd className="m-0 font-extrabold text-eu-blue text-[length:var(--fs-20)] tabular-nums">{priceLong(instalment(total, inst))}</dd></div>
                              <div className="flex justify-between gap-3"><dt className="text-eu-ink-2">Για πόσους μήνες</dt><dd className="m-0 font-bold text-eu-ink tabular-nums">{inst}</dd></div>
                              <div className="flex justify-between gap-3"><dt className="text-eu-ink-2">Τόκοι</dt><dd className="m-0 font-bold text-eu-green tabular-nums">0,00{"\u00a0"}€</dd></div>
                              <div className="flex justify-between gap-3 border-t border-eu-line pt-1.5"><dt className="font-bold text-eu-ink">Σύνολο</dt><dd className="m-0 font-bold text-eu-ink tabular-nums">{priceLong(total)}</dd></div>
                            </dl>
                            <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">Πληρώνεις ακριβώς το ίδιο ποσό, μοιρασμένο σε {inst} μήνες. Χρειάζεται πιστωτική κάρτα που δέχεται δόσεις</p>
                          </>
                        ) : (
                          <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">Έως {maxInst} άτοκες δόσεις για αυτό το ποσό. Διάλεξε πόσες για να δεις τη μηνιαία δόση· αλλιώς χρεώνεται όλο το ποσό μία φορά</p>
                        )}
                      </div>
                    )}
                    <p className="m-0 text-eu-muted text-[length:var(--fs-14)] flex items-start gap-2"><ShieldCheck className="size-5 text-eu-green shrink-0" aria-hidden /> Τα στοιχεία πληρωμής δεν περνούν από εμάς.</p>
                  </div>
                )}
                {payUse === "bank" && <p className="m-0 rounded-xl bg-eu-surface p-4 text-eu-ink-2 text-[length:var(--fs-15)]">{c.oi_logariasmoi_ethniki_peiraios}</p>}
              </Section>

              <section className="bg-white rounded-2xl border border-eu-line p-5 @md:p-6 grid gap-3">
                <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-19)]">{c.logariasmos_sygkatatheseis}</h2>
                <label className="flex items-start gap-3 text-[length:var(--fs-15)] text-eu-ink-2 cursor-pointer">
                  <input type="checkbox" checked={f.createAccount} onChange={(e) => set("createAccount", e.target.checked)} className="mt-0.5 size-[18px] accent-eu-blue" />
                  <span>
                    <strong className="text-eu-ink">{c.dimioyrgise_logariasmo}</strong> με το {f.email || "email μου"} για παραγγελίες, εγγυήσεις και επιστροφές σε ένα σημείο.
                  </span>
                </label>
                {f.createAccount && (
                  <label className="grid gap-1.5 text-[length:var(--fs-15)] font-bold text-eu-ink max-w-sm">
                    {c.kodikos} <span className="font-normal text-eu-muted">{c.toylachiston_8_charaktires}</span>
                    <input type="password" value={f.password} onChange={(e) => set("password", e.target.value)} className={inputCls()} autoComplete="new-password" />
                  </label>
                )}
                <label className="flex items-start gap-3 text-[length:var(--fs-15)] text-eu-ink-2 cursor-pointer">
                  <input type="checkbox" checked={f.newsletter} onChange={(e) => set("newsletter", e.target.checked)} className="mt-0.5 size-[18px] accent-eu-blue" />
                  <span>{c.thelo_prosfores_me_email}</span>
                </label>
                <label className={`flex items-start gap-3 text-[length:var(--fs-15)] text-eu-ink-2 cursor-pointer rounded-xl p-3 -m-3 ${err ? "bg-eu-red/10" : ""}`}>
                  <input type="checkbox" checked={f.terms} onChange={(e) => {
                    set("terms", e.target.checked);
                    setErr(null);
                  }} className="mt-0.5 size-[18px] accent-eu-blue" />
                  <span>
                    Αποδέχομαι τους{" "}
                    <Link href="/oroi-chrisis" className="text-eu-blue underline">
                      {c.oroys_chrisis}
                    </Link>{" "}
                    και την{" "}
                    <Link href="/aporrito" className="text-eu-blue underline">
                      {c.politiki_aporritoy}
                    </Link>
                    {c.mporo_na_epistrepso_o}
                  </span>
                </label>
                {err && <p className="m-0 text-eu-red font-semibold text-[length:var(--fs-15)]">{err}</p>}
              </section>

              <div className="flex flex-wrap justify-between items-center gap-3 pt-2">
                <button type="button" onClick={() => setStep(2)} className="font-bold text-eu-blue text-[length:var(--fs-15)] hover:underline min-h-12">
                  {c.stoicheia_paradosi}
                </button>
              </div>
            </>
          )}
        </div>

        <aside className="bg-white rounded-2xl border border-eu-line shadow-[var(--shadow-card)] @3xl:sticky @3xl:top-16 overflow-hidden" aria-label={c.synopsi_paraggelias}>
          <div className="bg-eu-navy text-white px-5 py-4 flex items-center justify-between">
            <h2 className="m-0 font-extrabold text-[length:var(--fs-17)]">{c.i_paraggelia_soy}</h2>
            <span className="text-eu-on-dark text-[length:var(--fs-14)]">{lines.reduce((n, l) => n + l.qty, 0)} τεμ.</span>
          </div>
          <ul className="m-0 p-0 list-none divide-y divide-eu-line-2">
            {lines.map((l) => (
              <li key={l.product.id + (l.variant ?? "")} className="flex gap-3 items-start p-4">
                <div className="relative shrink-0">
                  <ProductImage src={l.product.image} sizes="64px" className="size-16" rounded="rounded-lg" />
                  <span className="absolute -top-2 -right-2 size-6 rounded-full bg-eu-navy text-white text-[length:var(--fs-13)] font-bold inline-flex items-center justify-center">{l.qty}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-eu-muted-2 font-bold text-[length:var(--fs-13)] uppercase">{l.product.brand}</div>
                  <div className="font-bold text-eu-ink text-[length:var(--fs-15)] leading-tight line-clamp-2">{l.product.title}</div>
                  {l.variant && <div className="text-eu-muted text-[length:var(--fs-14)]">{l.variant}</div>}
                  {(quoteLineOf(quote, l.product.id)?.labels ?? []).filter((t, i, all) => all.indexOf(t) === i).map((t) => (
                    <div key={t} className="text-eu-red font-bold text-[length:var(--fs-14)] flex items-center gap-1">
                      <Tag className="size-3.5" aria-hidden /> {t}
                    </div>
                  ))}
                  {(quoteLineOf(quote, l.product.id)?.addons ?? l.addons.map((a) => ({ slug: a.slug, title: a.title, price: a.price * 100, value: a.price * 100, free: undefined }))).map((a) => (
                    <div key={a.slug} className={`${a.free ? "text-eu-green" : "text-eu-blue"} text-[length:var(--fs-14)] flex items-center gap-1`}>
                      <Check className="size-3.5" aria-hidden /> {a.title} · {a.price ? priceLong(a.price / 100) : a.free ? <>δωρεάν <s className="text-eu-muted-2">{priceLong(a.value / 100)}</s></> : "δωρεάν"}
                    </div>
                  ))}
                  {/* αλλαγή ποσότητας / αφαίρεση και εδώ, χωρίς επιστροφή στο καλάθι· το quote ξαναϋπολογίζει μεταφορικά και θυρίδα */}
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Qty qty={l.qty} onChange={(q) => setQty(l.product.id, q)} />
                    <button type="button" onClick={() => remove(l.product.id)} className="inline-flex items-center gap-1 min-h-11 text-eu-muted hover:text-eu-red text-[length:var(--fs-14)] cursor-pointer">
                      <Trash2 className="size-4" aria-hidden /> {cartCopy.afairesi}
                    </button>
                  </div>
                </div>
                <div className="font-extrabold text-eu-ink text-[length:var(--fs-15)] shrink-0">{(() => { const ql = quoteLineOf(quote, l.product.id); return priceLong(ql ? (ql.total + ql.addons.reduce((n, a) => n + a.price, 0) * ql.qty) / 100 : l.qty * (l.product.price + l.addons.reduce((n, a) => n + a.price, 0))); })()}</div>
              </li>
            ))}
          </ul>
          <div className="p-5 grid gap-4 border-t border-eu-line">
            <GiftLines quote={quote} compact />
            <PromoHints quote={quote} />
            <FreeShippingNote quote={quote} />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                applyCoupon();
              }}
              className="grid gap-1.5"
            >
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-eu-muted" aria-hidden />
                  <input value={coupon} onChange={(e) => setCoupon(e.target.value)} placeholder={c.koyponi_i_karta_doroy} aria-label={c.koyponi} className="w-full min-w-0 rounded-xl border-2 border-eu-line pl-10 pr-3 min-h-12 text-[length:var(--fs-15)]" />
                </div>
                <button type="submit" className="rounded-xl border-2 border-eu-navy text-eu-navy font-extrabold text-[length:var(--fs-15)] px-4 min-h-12 hover:bg-eu-surface">
                  {c.efarmogi}
                </button>
              </div>
              {couponMsg && <p role="status" className={`m-0 text-[length:var(--fs-14)] font-semibold ${quote?.coupon.applied ? "text-eu-green" : loading ? "text-eu-muted" : "text-eu-red"}`}>{couponMsg}</p>}
              {offline.length > 0 && <p role="alert" className="m-0 rounded-xl bg-eu-red/10 text-eu-red font-semibold px-3 py-2 text-[length:var(--fs-14)]">{offline.map((l) => `«${l.product.title}»`).join(", ")} {offline.length === 1 ? "δεν διατίθεται" : "δεν διατίθενται"} για online αγορά και δεν μετρά στο σύνολο. Αφαίρεσέ {offline.length === 1 ? "το" : "τα"} για να ολοκληρώσεις.</p>}
            </form>
            <dl className="m-0 grid gap-2 text-[length:var(--fs-15)] text-eu-ink-2">
              <Row k="Προϊόντα & υπηρεσίες" v={priceLong(goods)} />
              {discPrice > 0 && <Row k="Προσφορές" v={`− ${priceLong(discPrice)}`} cls="text-eu-green" />}
              {discCoupon > 0 && <Row k={`Κουπόνι ${quote?.coupon.applied ?? ""}`} v={`− ${priceLong(discCoupon)}`} cls="text-eu-green" />}
              {discPayment > 0 && <Row k={quote?.payment?.label ?? "Έκπτωση πληρωμής"} v={`− ${priceLong(discPayment)}`} cls="text-eu-green" />}
              {(quote?.gifts.length ?? 0) > 0 && <Row k={quote!.gifts.length === 1 ? "Δώρο" : `Δώρα (${quote!.gifts.length})`} v="0,00 €" cls="text-eu-green" />}
              {onRequest && ful !== "click-collect" ? <Row k="Παράδοση" v="Κατόπιν συνεννόησης" /> : <>
                {/* χωρίς Τ.Κ. δεν ονοματίζουμε courier: δεν έχει επιλεγεί τρόπος ακόμη, δείχνουμε μόνο ότι ισχύει η δωρεάν παράδοση */}
                <Row k="Μεταφορικά" k2={zipOk ? (expressSel ? "ASAP Express" : attica ? "Κανονική παράδοση euronics" : ful === "courier" ? offer?.name ?? null : ful === "freight" ? (freight?.localStore ? "από κατάστημα Euronics" : "με μεταφορική") : ful === "click-collect" ? "παραλαβή από κατάστημα" : "από συνεργαζόμενο κατάστημα") : null}
                  v={(expressSel && xp?.state !== "ok") || (ful === "courier" && offer?.pending) ? "Υπολογισμός…" : shipping === 0 ? "Δωρεάν" : priceLong(shipping)} cls={shipping === 0 && !expressSel ? "text-eu-green" : ""} />
                {shipping === 0 && !expressSel && ful !== "click-collect" && (
                  <p className="m-0 -mt-1 text-eu-muted text-[length:var(--fs-12)]">{!zipOk ? "Δωρεάν έως 15 χλμ από κατάστημα Euronics — το επιβεβαιώνουμε μόλις βάλεις τον Τ.Κ." : quote?.storeArea && quote.home.store ? `Το κατάστημα Euronics ${quote.home.store.city} απέχει ${String(quote.home.store.km).replace(".", ",")} χλμ, γι' αυτό δεν χρεώνονται μεταφορικά.` : ""}</p>
                )}
              </>}
              {codFee > 0 && <Row k="Αντικαταβολή" v={priceLong(codFee)} />}
              <Row k="ΦΠΑ 24% (περιλαμβάνεται)" v={priceLong(total - total / 1.24)} cls="text-eu-muted-2 text-[length:var(--fs-14)]" />
              <div className="flex justify-between items-baseline border-t-2 border-eu-line pt-3 mt-1">
                <dt className="font-extrabold text-eu-ink text-[length:var(--fs-17)]">{c.synolo}</dt>
                <dd className="m-0 font-extrabold text-eu-ink text-[length:var(--fs-28)] leading-none">{priceLong(total)}</dd>
              </div>
              {maxInst > 1 && <div className="text-eu-blue font-bold text-[length:var(--fs-14)] text-right">{inst > 1 ? `σε ${inst} άτοκες δόσεις × ${priceLong(instalment(total, inst))}` : `ή έως ${maxInst} άτοκες δόσεις × ${priceLong(instalment(total, maxInst))} με κάρτα`}</div>}
            </dl>
            <div className="rounded-xl bg-eu-surface px-4 py-3 text-[length:var(--fs-14)] text-eu-ink-2 flex items-center gap-2">
              <Truck className="size-5 text-eu-blue shrink-0" aria-hidden /> {eta}
            </div>
            {step === 3 && (
              <button type="button" onClick={submit} disabled={placing} className="hidden @3xl:block rounded-full bg-eu-yellow text-eu-navy font-extrabold text-[length:var(--fs-17)] py-4 min-h-14 hover:bg-eu-yellow-dark disabled:opacity-60">
                {placing ? "Καταχώρηση παραγγελίας…" : payUse === "later" ? "Καταχώρηση παραγγελίας" : `Πληρωμή ${priceLong(total)} & ολοκλήρωση`}
              </button>
            )}
            {step === 3 && <p className="m-0 text-eu-muted text-[length:var(--fs-14)] leading-snug">{payUse === "later" ? <>Δεν χρεώνεται τίποτα τώρα: η παραγγελία καταχωρείται και σε καλούμε για τα μεταφορικά και τον τρόπο πληρωμής. Θα λάβεις email επιβεβαίωσης αμέσως.</> : <>Πατώντας το κουμπί χρεώνεται το ποσό {priceLong(total)} και η παραγγελία σου καταχωρείται. Θα λάβεις email επιβεβαίωσης αμέσως.</>}</p>}
            {step === 2 && (
              <button type="button" onClick={next} className="hidden @3xl:block rounded-full bg-eu-navy text-white font-extrabold text-[length:var(--fs-17)] py-4 min-h-14 hover:bg-eu-blue">
                {c.synecheia_stin_pliromi}
              </button>
            )}
            <ul className="m-0 p-0 list-none grid gap-2 text-[length:var(--fs-14)] text-eu-muted">
              {[
                [Lock, "Ασφαλής πληρωμή με 3D Secure"],
                [RotateCcw, "Επιστροφή μέσα σε 14 ημέρες · δωρεάν σε κάθε κατάστημα"],
                [ShieldCheck, "Εγγύηση 2 ετών σε κάθε προϊόν"],
              ].map(([Icon, t]) => {
                const I = Icon as typeof Lock;
                return (
                  <li key={String(t)} className="flex items-center gap-2">
                    <I className="size-4 text-eu-green shrink-0" aria-hidden /> {String(t)}
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>
      </div>

      {/* Mobile: sticky total + CTA */}
      <div className="@3xl:hidden fixed inset-x-0 bottom-0 z-40 bg-white border-t border-eu-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center gap-3 shadow-[0_-6px_20px_rgba(18,42,88,0.12)]">
        <div className="min-w-0">
          <div className="text-eu-muted text-[length:var(--fs-13)]">{c.synolo}</div>
          <div className="font-extrabold text-eu-ink text-[length:var(--fs-21)] leading-none">{priceLong(total)}</div>
        </div>
        {step === 2 ? (
          <button type="button" onClick={next} className="flex-1 rounded-full bg-eu-navy text-white font-extrabold text-[length:var(--fs-16)] min-h-14">
            {c.synecheia_stin_pliromi}
          </button>
        ) : (
          <button type="button" onClick={submit} disabled={placing} className="flex-1 rounded-full bg-eu-yellow text-eu-navy font-extrabold text-[length:var(--fs-16)] min-h-14 disabled:opacity-60">
            Πληρωμή & ολοκλήρωση
          </button>
        )}
      </div>
    </div>
  );
}

function Section({ n, title, lead, optional, children }: { n: number; title: string; lead?: string; optional?: boolean; children: ReactNode }) {
  return (
    <section className="bg-white rounded-2xl border border-eu-line p-5 @md:p-6 grid gap-4" aria-labelledby={`sec-${n}`}>
      <div className="flex items-start gap-3">
        <span className="size-10 rounded-full bg-eu-yellow text-eu-navy font-extrabold text-[length:var(--fs-17)] inline-flex items-center justify-center shrink-0">{n}</span>
        <div>
          <h2 id={`sec-${n}`} className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-22)] leading-tight">
            {title}
            {optional && <span className="ml-2 text-eu-muted font-normal text-[length:var(--fs-14)]">{c.proairetika_2}</span>}
          </h2>
          {lead && <p className="m-0 mt-0.5 text-eu-muted text-[length:var(--fs-15)]">{lead}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

function Done({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return (
    <div className="flex items-start gap-3">
      <span className="size-8 rounded-full bg-eu-green text-white inline-flex items-center justify-center shrink-0 mt-0.5">
        <Check className="size-4" aria-hidden />
      </span>
      <div className="flex-1 min-w-0">
        <div className="font-bold text-eu-ink text-[length:var(--fs-15)]">{label}</div>
        <div className="text-eu-ink-2 text-[length:var(--fs-15)] break-words">{value}</div>
      </div>
      <button type="button" onClick={onEdit} className="inline-flex items-center gap-1 font-bold text-eu-blue text-[length:var(--fs-14)] min-h-10 hover:underline shrink-0">
        <Pencil className="size-3.5" aria-hidden /> {c.allagi}
      </button>
    </div>
  );
}

/** Ένας τρόπος αποστολής: όλη η γραμμή πατιέται (≥ 56px), τιμή δεξιά. */
function ShipRow({ on, disabled, onPick, icon: Icon, title, sub, price }: { on: boolean; disabled?: boolean; onPick: () => void; icon: typeof Truck; title: string; sub: string; price: ReactNode }) {
  return (
    <label className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3 min-h-14 transition-colors ${disabled ? "border-eu-line opacity-60 cursor-not-allowed" : on ? "border-eu-blue bg-eu-chip cursor-pointer" : "border-eu-line hover:border-eu-blue cursor-pointer"}`}>
      <input type="radio" name="ship" checked={on && !disabled} disabled={disabled} onChange={onPick} className="accent-eu-blue size-[18px] shrink-0" />
      <Icon className="size-5 text-eu-blue shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-eu-ink text-[length:var(--fs-16)]">{title}</span>
        <span className="block text-eu-muted text-[length:var(--fs-14)]">{sub}</span>
      </span>
      <span className={`shrink-0 font-extrabold text-[length:var(--fs-15)] tabular-nums ${price === "Δωρεάν" ? "text-eu-green" : "text-eu-ink"}`}>{price}</span>
    </label>
  );
}

function Row({ k, k2 = null, v, cls = "" }: { k: string; /** ο τρόπος αποστολής, μόνο όταν έχει επιλεγεί */ k2?: string | null; v: string; cls?: string }) {
  return (
    <div className={`flex justify-between gap-3 ${cls}`}>
      <dt>{k}{k2 ? <span className="text-eu-muted"> · {k2}</span> : null}</dt>
      <dd className="m-0 font-semibold">{v}</dd>
    </div>
  );
}
