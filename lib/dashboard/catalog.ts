/**
 * Ο «πανόπτης» της διαχείρισης: dashboard με ζώνες και components ανά ρόλο.
 * Εδώ ζουν μόνο οι ορισμοί (ασφαλές και για τον browser): ποια components υπάρχουν, ποιος τα βλέπει (δικαιώματα),
 * οι ζώνες και η προεπιλεγμένη διάταξη κάθε ρόλου. Τα δεδομένα τα φέρνει το lib/dashboard/data (server).
 */

export type WidgetSize = "s" | "m" | "l";
export type WidgetCategory = "Λειτουργία" | "Εγκρίσεις" | "Πωλήσεις" | "Προσφορές" | "Κατάλογος" | "Περιεχόμενο" | "Πελάτες" | "Σύστημα";

export interface WidgetDef {
  id: string;
  title: string;
  /** μία πρόταση: τι δείχνει και γιατί */
  help: string;
  /** εικονίδιο lucide (όνομα, αντιστοιχίζεται στο UI) */
  icon: string;
  category: WidgetCategory;
  /** αρκεί ΕΝΑ από αυτά τα δικαιώματα· κενό = όλοι */
  perms: string[];
  superOnly?: boolean;
  size: WidgetSize;
  /** εμφανίζεται μόνο αν η λειτουργία είναι ενεργή στις Ρυθμίσεις (βλ. lib/admin/features) */
  feature?: "softone" | "advisor" | "courier" | "clickCollect";
  /** τα δεδομένα αλλάζουν με την περίοδο (Σήμερα / 7 / 30 ημέρες…) της γραμμής πάνω από τις κάρτες */
  period?: boolean;
}

const SALES = ["orders.read", "reports.read"];
export const WIDGETS: WidgetDef[] = [
  // ---- Επισκόπηση: τι κάνω τώρα
  { id: "todo", title: "Χρειάζονται εσένα", help: "Ό,τι θέλει ενέργεια τώρα, το πιο επείγον πρώτο· κάθε γραμμή ανοίγει τη σελίδα όπου λύνεται.", icon: "list-checks", category: "Λειτουργία", perms: [], size: "m" },
  { id: "flow", title: "Πού βρίσκονται οι παραγγελίες", help: "Κάθε βήμα από την πληρωμή ως την παράδοση: πόσες είναι εκεί και πόσο περιμένει η παλαιότερη.", icon: "workflow", category: "Λειτουργία", perms: ["orders.read"], size: "s" },
  // ---- Πωλήσεις ανά περίοδο
  { id: "sx-insights", title: "Τι λένε τα νούμερα", help: "Τα 4 πιο σημαντικά συμπεράσματα της περιόδου, σε απλά λόγια, με το επόμενο βήμα.", icon: "lightbulb", category: "Πωλήσεις", perms: SALES, size: "l", period: true },
  { id: "sx-kpis", title: "Πωλήσεις περιόδου", help: "Τζίρος, παραγγελίες, μέση αξία, ακυρώσεις και έκπτωση, έναντι της προηγούμενης ίδιας περιόδου.", icon: "trending-up", category: "Πωλήσεις", perms: SALES, size: "l", period: true },
  { id: "sx-trend", title: "Πορεία τζίρου", help: "Η περίοδος (συνεχής γραμμή) πάνω στην προηγούμενη (διακεκομμένη). Το κίτρινο σημείο είναι το τώρα.", icon: "line-chart", category: "Πωλήσεις", perms: SALES, size: "l", period: true },
  { id: "sx-categories", title: "Κατηγορίες", help: "Πού έγινε ο τζίρος: μερίδιο κάθε κατηγορίας και μεταβολή από την προηγούμενη περίοδο.", icon: "layers", category: "Πωλήσεις", perms: SALES, size: "m", period: true },
  { id: "sx-products", title: "Προϊόντα που πουλάνε", help: "Τα 10 προϊόντα με τον μεγαλύτερο τζίρο, με το απόθεμα που μένει.", icon: "package", category: "Πωλήσεις", perms: SALES, size: "m", period: true },
  { id: "sx-cancel", title: "Ακυρώσεις", help: "Πόσες παραγγελίες ακυρώθηκαν και γιατί — οι περισσότερες είναι πληρωμές που δεν ολοκληρώθηκαν.", icon: "circle-x", category: "Πωλήσεις", perms: SALES, size: "m", period: true },
  { id: "sx-hours", title: "Πότε αγοράζουν", help: "Παραγγελίες ανά ημέρα και ώρα — πιο σκούρο = περισσότερες. Χρήσιμο για προσφορές, newsletter και βάρδιες.", icon: "calendar-clock", category: "Πωλήσεις", perms: SALES, size: "m", period: true },
  { id: "sx-fulfilment", title: "Τρόπος παράδοσης", help: "Πώς παραλαμβάνουν οι πελάτες: courier, μεταφορική, κατάστημα, ραντεβού.", icon: "truck", category: "Πωλήσεις", perms: SALES, size: "s", period: true },
  { id: "sx-payment", title: "Τρόπος πληρωμής", help: "Πώς πληρώνουν και πόσες παραγγελίες ολοκληρώθηκαν με κάθε τρόπο.", icon: "credit-card", category: "Πωλήσεις", perms: SALES, size: "s", period: true },
  { id: "sx-customers", title: "Νέοι και πιστοί πελάτες", help: "Παραγγελίες από νέους πελάτες, από πελάτες που ξαναγοράζουν και από επισκέπτες χωρίς λογαριασμό.", icon: "users", category: "Πωλήσεις", perms: SALES, size: "s", period: true },
  { id: "sx-regions", title: "Περιοχές", help: "Τζίρος αποστολών ανά περιοχή παράδοσης.", icon: "map-pin", category: "Πωλήσεις", perms: SALES, size: "s", period: true },
  { id: "sx-promos", title: "Προσφορές & κουπόνια", help: "Πόση έκπτωση δόθηκε και ποιες προσφορές έφεραν τις περισσότερες παραγγελίες.", icon: "percent", category: "Πωλήσεις", perms: SALES, size: "s", period: true },
  { id: "sx-carts", title: "Καλάθια που έμειναν", help: "Καλάθια χωρίς παραγγελία, πόσα έχουν email για υπενθύμιση και πόσα γύρισαν.", icon: "shopping-basket", category: "Πωλήσεις", perms: SALES, size: "s", period: true },
  { id: "sx-brands", title: "Μάρκες", help: "Οι μάρκες με τον μεγαλύτερο τζίρο της περιόδου.", icon: "tag", category: "Πωλήσεις", perms: SALES, size: "m", period: true },
  { id: "sx-stores", title: "Παραλαβή από κατάστημα", help: "Ποια καταστήματα παραδίδουν τις περισσότερες παραγγελίες «παραλαβή από κατάστημα».", icon: "store", category: "Πωλήσεις", perms: SALES, size: "m", period: true, feature: "clickCollect" },
  // ---- Λειτουργία ανά περίοδο
  { id: "ops-kpis", title: "Πώς δουλεύουμε", help: "Ανοιχτές παραγγελίες, πόσο γρήγορα εκτελούνται, πέρασμα στο SoftOne, service και επιστροφές.", icon: "gauge", category: "Λειτουργία", perms: ["orders.read"], size: "l", period: true },
  { id: "ops-load", title: "Φόρτος: ήρθαν και εκτελέστηκαν", help: "Παραγγελίες που ήρθαν και παραγγελίες που στάλθηκαν ή ετοιμάστηκαν. Όταν η μπλε γραμμή μένει ψηλότερα, η ουρά μεγαλώνει.", icon: "activity", category: "Λειτουργία", perms: ["orders.read"], size: "l", period: true },
  { id: "ops-time", title: "Χρόνος εκτέλεσης ανά τρόπο", help: "Από την πληρωμή ως την αποστολή ή την ετοιμασία στο κατάστημα (διάμεσος χρόνος).", icon: "timer", category: "Λειτουργία", perms: ["orders.read"], size: "m", period: true },
  { id: "ops-stores", title: "Καταστήματα", help: "Παραλαβές ανά κατάστημα: τι ετοιμάζεται, τι περιμένει τον πελάτη και πόσο κρατά η ετοιμασία.", icon: "store", category: "Λειτουργία", perms: ["orders.read"], size: "m", period: true, feature: "clickCollect" },
  // ---- Αποστολές ανά περίοδο
  { id: "ship-kpis", title: "Αποστολές περιόδου", help: "Πόσες στάλθηκαν και παραδόθηκαν, σε πόσες ημέρες, και πόσες είχαν πρόβλημα. Μόνο πραγματικές αποστολές (όχι δοκιμαστικές).", icon: "truck", category: "Λειτουργία", perms: ["orders.read"], size: "l", period: true },
  { id: "ship-trend", title: "Αποστολές ανά courier", help: "Πόσα vouchers βγήκαν ανά ημέρα και με ποιον courier.", icon: "bar-chart", category: "Λειτουργία", perms: ["orders.read"], size: "l", period: true },
  { id: "ship-carriers", title: "Σύγκριση couriers", help: "Ανά courier: αποστολές, παραδόσεις, χρόνος παράδοσης και προβλήματα.", icon: "truck", category: "Λειτουργία", perms: ["orders.read"], size: "m", period: true },
  { id: "ship-regions", title: "Χρόνος παράδοσης ανά περιοχή", help: "Σε πόσες ημέρες φτάνει ένα δέμα σε κάθε περιοχή (διάμεσος χρόνος, από το voucher ως την παράδοση).", icon: "map-pin", category: "Λειτουργία", perms: ["orders.read"], size: "m", period: true },
  // ---- Χρειάζονται εσένα
  { id: "approvals", title: "Εγκρίσεις", help: "Ό,τι περιμένει την έγκρισή σου: αλλαγές σε προσφορές, αρχική και σελίδες μαρκών.", icon: "stamp", category: "Εγκρίσεις", perms: ["catalog.promos.approve", "cms.zones.publish", "cms.publish", "cms.zones.write", "cms.brandstores.write"], size: "s" },
  { id: "orders-queue", title: "Παραγγελίες προς εκτέλεση", help: "Νέες, πληρωμένες και σε επεξεργασία — οι παλαιότερες πρώτα.", icon: "shopping-cart", category: "Λειτουργία", perms: ["orders.read"], size: "m" },
  { id: "shipments", title: "Αποστολές", help: "Παραγγελίες χωρίς voucher, vouchers για κλείσιμο ημέρας και αποστολές με πρόβλημα.", icon: "truck", category: "Λειτουργία", perms: ["orders.read"], size: "s", feature: "courier" },
  { id: "couriers", title: "Couriers", help: "Ποιοι couriers είναι ενεργοί, σε ποιο περιβάλλον, και vouchers ανά courier.", icon: "truck", category: "Λειτουργία", perms: ["orders.read", "catalog.products.read"], size: "s" },
  { id: "pickups", title: "Παραλαβές από κατάστημα", help: "Παραγγελίες «παραλαβή από κατάστημα» που ετοιμάζονται ή περιμένουν τον πελάτη.", icon: "store", category: "Λειτουργία", perms: ["orders.read"], size: "s", feature: "clickCollect" },
  { id: "service", title: "Service & ραντεβού", help: "Ανοιχτά αιτήματα service, εγκαταστάσεις και ραντεβού της ημέρας.", icon: "wrench", category: "Λειτουργία", perms: ["service.tickets.read"], size: "m" },
  { id: "gdpr", title: "Αιτήματα GDPR", help: "Ανοιχτά αιτήματα δεδομένων και προθεσμίες 30 ημερών.", icon: "shield", category: "Πελάτες", perms: ["customers.read"], size: "s" },
  { id: "payments", title: "Πληρωμές & ERP", help: "Πληρωμές που απέτυχαν ή κρέμονται και παραγγελίες που δεν πέρασαν στο SoftOne.", icon: "credit-card", category: "Λειτουργία", perms: ["orders.read"], size: "s" },
  // ---- Σήμερα
  { id: "sales", title: "Σήμερα στο eshop", help: "Τζίρος, παραγγελίες και μέση αξία σήμερα έναντι χθες την ίδια ώρα· ακυρώσεις 7 ημερών.", icon: "trending-up", category: "Πωλήσεις", perms: SALES, size: "l" },
  { id: "orders-trend", title: "Τζίρος 14 ημερών", help: "Κάθε ημέρα (συνεχής γραμμή) πάνω στις 14 προηγούμενες (διακεκομμένη). Το κίτρινο σημείο είναι σήμερα, που δεν έχει τελειώσει.", icon: "line-chart", category: "Πωλήσεις", perms: SALES, size: "l" },
  { id: "promos", title: "Προσφορές τώρα", help: "Ενεργές προσφορές, όσες λήγουν σε 48 ώρες, όσες ξεκινούν και τα budget που τελειώνουν.", icon: "percent", category: "Προσφορές", perms: ["catalog.promos.write", "catalog.promos.approve"], size: "s" },
  { id: "ads", title: "Διαφημιστικές θέσεις", help: "Ενεργά banners με εμφανίσεις, κλικ και CTR.", icon: "megaphone", category: "Προσφορές", perms: ["catalog.promos.write"], size: "s" },
  { id: "customers", title: "Πελάτες & newsletter", help: "Νέοι λογαριασμοί, εγγραφές και επιβεβαιώσεις newsletter.", icon: "users", category: "Πελάτες", perms: ["customers.read", "marketing.newsletter.write"], size: "s" },
  { id: "warranty", title: "Επεκτάσεις εγγύησης", help: "Πληρωμένες επεκτάσεις του μήνα, εκκρεμότητες και συσκευές που λήγουν σύντομα.", icon: "badge-check", category: "Πωλήσεις", perms: ["catalog.products.read", "customers.read"], size: "s" },
  // ---- Παρακολούθηση
  { id: "catalog-health", title: "Ποιότητα καταλόγου", help: "Ενεργά προϊόντα χωρίς εικόνα, τιμή ή απόθεμα, χωρίς ενεργειακή ετικέτα ή με λάθος διαστάσεις.", icon: "package-search", category: "Κατάλογος", perms: ["catalog.products.read"], size: "m" },
  { id: "cms", title: "Περιεχόμενο σε εκκρεμότητα", help: "Πρόχειρα που δεν έχουν δημοσιευτεί και προγραμματισμένες δημοσιεύσεις.", icon: "file-pen", category: "Περιεχόμενο", perms: ["cms.zones.read", "cms.brandstores.write", "cms.slides.write", "cms.pages.write"], size: "s" },
  { id: "hero", title: "Hero slides", help: "Πόσα slides παίζουν, ποια έρχονται και ποια έληξαν.", icon: "gallery", category: "Περιεχόμενο", perms: ["cms.slides.write"], size: "s" },
  { id: "ar", title: "AR μοντέλα", help: "Προϊόντα με AR και μετατροπές που απέτυχαν ή περιμένουν.", icon: "box", category: "Κατάλογος", perms: ["catalog.products.read"], size: "s" },
  { id: "wishlist", title: "Ειδοποιήσεις τιμής", help: "Πόσοι περιμένουν πτώση τιμής ή επαναφορά αποθέματος.", icon: "heart", category: "Πελάτες", perms: ["reports.read"], size: "s" },
  { id: "ermis", title: "Ερμής & Snap", help: "Συνομιλίες του συμβούλου σήμερα και σαρώσεις Snap της εβδομάδας.", icon: "sparkles", category: "Πελάτες", perms: ["marketing.radar.read", "reports.read"], size: "s", feature: "advisor" },
  // ---- Σύστημα
  { id: "erp", title: "SoftOne", help: "Τελευταίοι συγχρονισμοί καταλόγου, αποτυχίες και πελάτες σε σύγκρουση.", icon: "refresh", category: "Σύστημα", perms: ["settings.integrations.write"], size: "s", feature: "softone" },
  { id: "emails", title: "Emails", help: "Αποστολές του τελευταίου 24ώρου και όσα απέτυχαν.", icon: "mail", category: "Σύστημα", perms: ["marketing.emails.write"], size: "s" },
  { id: "ai", title: "Κόστος AI", help: "Όλο το κόστος AI του μήνα σε € (Claude, Gemini, φωνή, αναζήτηση web…) με κλήσεις και tokens, ανά υπηρεσία.", icon: "cpu", category: "Σύστημα", perms: ["reports.read"], size: "m" },
  { id: "backups", title: "Αντίγραφα ασφαλείας", help: "Πότε έγινε το τελευταίο backup και αν πέτυχε.", icon: "database", category: "Σύστημα", perms: [], superOnly: true, size: "s" },
  { id: "activity", title: "Τελευταίες ενέργειες", help: "Ποιος έκανε τι στη διαχείριση (audit), σε πραγματικό χρόνο.", icon: "history", category: "Σύστημα", perms: ["audit.read"], size: "m" },
  { id: "staff", title: "Προσωπικό", help: "Ποιοι συνδέθηκαν σήμερα και πόσοι λογαριασμοί είναι ενεργοί.", icon: "user-cog", category: "Σύστημα", perms: ["staff.read"], size: "s" },
  { id: "quick", title: "Γρήγορη πρόσβαση", help: "Οι σελίδες της διαχείρισης που μπορείς να ανοίξεις.", icon: "zap", category: "Σύστημα", perms: [], size: "m" },
];
export const widgetDef = (id: string) => WIDGETS.find((w) => w.id === id);

/* ---------------- καρτέλες ---------------- */
export type TabId = "overview" | "ops" | "shipping" | "sales" | "catalog" | "customers" | "system";
export const TABS: { id: TabId; title: string; help: string }[] = [
  { id: "overview", title: "Επισκόπηση", help: "Ό,τι καρφίτσωσες — σύρε εδώ μια κάρτα από άλλη καρτέλα για να την καρφιτσώσεις." },
  { id: "ops", title: "Λειτουργία", help: "Παραγγελίες, service, πληρωμές, εγκρίσεις." },
  { id: "shipping", title: "Αποστολές", help: "Couriers, vouchers, αποστολές με πρόβλημα, παραλαβές από κατάστημα." },
  { id: "sales", title: "Πωλήσεις & Προσφορές", help: "Τζίρος, τάσεις, προσφορές, διαφημίσεις, εγγυήσεις." },
  { id: "catalog", title: "Κατάλογος & Περιεχόμενο", help: "Ποιότητα καταλόγου, AR, πρόχειρα, hero." },
  { id: "customers", title: "Πελάτες", help: "Λογαριασμοί, newsletter, GDPR, ειδοποιήσεις, Ερμής." },
  { id: "system", title: "Σύστημα", help: "SoftOne, emails, κόστος AI, backups, ενέργειες προσωπικού." },
];
/** η «σπιτική» καρτέλα κάθε component (όπου μπαίνει αν δεν το έχει μετακινήσει ο χρήστης) */
export const HOME_TAB: Record<string, Exclude<TabId, "overview">> = {
  todo: "ops", flow: "ops", "ops-kpis": "ops", "ops-load": "ops", "ops-time": "ops", "ops-stores": "ops",
  "ship-kpis": "shipping", "ship-trend": "shipping", "ship-carriers": "shipping", "ship-regions": "shipping",
  "sx-insights": "sales", "sx-kpis": "sales", "sx-trend": "sales", "sx-categories": "sales", "sx-products": "sales", "sx-cancel": "sales", "sx-hours": "sales",
  "sx-fulfilment": "sales", "sx-payment": "sales", "sx-customers": "sales", "sx-regions": "sales", "sx-promos": "sales", "sx-carts": "sales", "sx-brands": "sales", "sx-stores": "sales",
  approvals: "ops", "orders-queue": "ops", service: "ops", payments: "ops",
  shipments: "shipping", couriers: "shipping", pickups: "shipping",
  sales: "sales", "orders-trend": "sales", promos: "sales", ads: "sales", warranty: "sales",
  "catalog-health": "catalog", ar: "catalog", cms: "catalog", hero: "catalog",
  customers: "customers", gdpr: "customers", wishlist: "customers", ermis: "customers",
  erp: "system", emails: "system", ai: "system", backups: "system", activity: "system", staff: "system", quick: "system",
};

export type DashItem = { id: string; size?: WidgetSize };
export type DashTab = { id: Exclude<TabId, "overview">; items: DashItem[] };
/** pinned = η Επισκόπηση (σειρά + μέγεθος) · tabs = όλα τα υπόλοιπα · hidden = όσα αφαίρεσε ο χρήστης */
export type DashLayout = { pinned: DashItem[]; tabs: DashTab[]; hidden: string[]; v?: number };
/** v2 (12/2026): νέο dashboard — «Χρειάζονται εσένα» + ροή παραγγελιών στην Επισκόπηση, αναλύσεις περιόδου πρώτες στην καρτέλα τους */
export const LAYOUT_V = 2;

/** Τι καρφιτσώνει κάθε ρόλος στην Επισκόπηση (οι καρτέλες έχουν πάντα ό,τι επιτρέπουν τα δικαιώματα). */
export const ROLE_PINS: Record<string, string[]> = {
  "super-admin": ["todo", "flow", "approvals", "orders-queue", "sales", "orders-trend", "shipments", "payments", "promos", "catalog-health", "ai", "erp", "backups"],
  admin: ["todo", "flow", "approvals", "orders-queue", "sales", "orders-trend", "shipments", "payments", "promos", "catalog-health", "ai", "erp"],
  manager: ["todo", "flow", "orders-queue", "shipments", "pickups", "service", "sales", "orders-trend", "payments", "warranty", "gdpr"],
  marketer: ["todo", "approvals", "promos", "ads", "sales", "orders-trend", "customers", "cms", "ermis"],
  editor: ["todo", "approvals", "cms", "hero", "catalog-health", "ar"],
  employee: ["todo", "flow", "pickups", "orders-queue", "service", "warranty"],
};
export const ROLE_DEFAULTS = ROLE_PINS;
const ROLE_ORDER = ["super-admin", "admin", "manager", "marketer", "editor", "employee"];
export const primaryRole = (roles: string[]) => ROLE_ORDER.find((r) => roles.includes(r)) ?? roles[0] ?? "employee";
export const codeDefault = (role: string): DashLayout => ({ pinned: (ROLE_PINS[role] ?? ["approvals", "orders-queue", "sales"]).map((id) => ({ id })), tabs: [], hidden: [] });

/**
 * Καθαρή διάταξη: γνωστά/επιτρεπτά components, χωρίς διπλά ανά καρτέλα· όσα επιτρέπονται και δεν τα έχει κρύψει ο
 * χρήστης μπαίνουν στη «σπιτική» τους καρτέλα (έτσι τα νέα components εμφανίζονται μόνα τους).
 */
export function normalizeLayout(raw: unknown, allowed?: (id: string) => boolean): DashLayout {
  const o = (raw ?? {}) as Partial<DashLayout>;
  const ok = (id: unknown): id is string => typeof id === "string" && !!widgetDef(id) && (!allowed || allowed(id));
  const clean = (list: unknown, seen: Set<string>): DashItem[] => (Array.isArray(list) ? list : [])
    .filter((it: DashItem) => it && ok(it.id) && !seen.has(it.id))
    .map((it: DashItem) => { seen.add(it.id); return it.size && it.size !== widgetDef(it.id)!.size ? { id: it.id, size: it.size } : { id: it.id }; });
  const hidden = [...new Set((Array.isArray(o.hidden) ? o.hidden : []).filter(ok))];
  const pinned = clean(o.pinned, new Set());
  const placed = new Set<string>();
  const tabs: DashTab[] = TABS.filter((t) => t.id !== "overview").map((t) => ({ id: t.id as DashTab["id"], items: clean((Array.isArray(o.tabs) ? o.tabs : []).find((x) => x?.id === t.id)?.items, placed) }));
  const old = raw != null && (o.v ?? 1) < LAYOUT_V;
  const added: string[] = [];
  for (const w of WIDGETS) if (ok(w.id) && !placed.has(w.id) && !hidden.includes(w.id)) { tabs.find((t) => t.id === HOME_TAB[w.id])!.items.push({ id: w.id }); added.push(w.id); }
  if (old) {
    // παλιά αποθηκευμένη διάταξη: τα νέα components της περιόδου μπαίνουν πρώτα στην καρτέλα τους (με τη σειρά του καταλόγου),
    // και τα «Χρειάζονται εσένα» / ροή παραγγελιών καρφιτσώνονται στην αρχή της Επισκόπησης
    for (const t of tabs) { const fresh = t.items.filter((i) => added.includes(i.id) && widgetDef(i.id)!.period); t.items = [...fresh, ...t.items.filter((i) => !fresh.includes(i))]; }
    for (const id of ["flow", "todo"]) if (ok(id) && !hidden.includes(id) && !pinned.some((i) => i.id === id)) pinned.unshift({ id });
  }
  return { pinned, tabs, hidden: hidden.filter((id) => !placed.has(id)), v: LAYOUT_V };
}

/* ---------------- δεδομένα ενός component (ίδιο σχήμα για όλα → ένας κοινός τρόπος απόδοσης) ---------------- */
export type Tone = "ok" | "warn" | "bad" | "info" | "muted";
/** μεταβολή έναντι προηγούμενης περιόδου· good=null → ουδέτερη (γκρι) */
export type Delta = { text: string; dir: "up" | "down" | "flat"; good: boolean | null };
export interface TrendLine { label: string; values: (number | null)[]; style: "main" | "prev" | "alt" }
export interface WidgetData {
  /** ο κύριος αριθμός (π.χ. τζίρος σήμερα) */
  headline?: { value: string; label: string; delta?: Delta };
  /** σειρά δεικτών: τιμή, μεταβολή, με τι συγκρίνεται και μια πρόταση «τι σημαίνει» */
  kpis?: { label: string; value: string; delta?: Delta; vs?: string; verdict?: string; tone?: Tone; href?: string }[];
  /** συμπεράσματα σε απλά λόγια (**έντονο**), με σύνδεσμο για το επόμενο βήμα */
  insights?: { tone: Tone; text: string; href?: string; cta?: string }[];
  /** «Χρειάζονται εσένα»: ενέργειες, οι πιο επείγουσες πρώτες· okList = ό,τι ελέγχθηκε και είναι εντάξει */
  todo?: { tone: Tone; title: string; sub?: string; href?: string; cta?: string }[];
  okList?: string[];
  /** ροή βημάτων (π.χ. παραγγελίες): πλήθος + ηλικία της παλαιότερης */
  flow?: { label: string; n: number; age?: string; tone?: Tone; href?: string }[];
  /** γράφημα γραμμών με σύγκριση· ένας ή περισσότεροι δείκτες με εναλλαγή */
  trend?: { labels: string[]; full: string[]; metrics: { key: string; label: string; money?: boolean; unit?: string; lines: TrendLine[] }[]; partial?: boolean };
  /** κατάταξη με λεπτές μπάρες */
  rank?: { label: string; value: number; display: string; share?: number; delta?: Delta; sub?: string; other?: boolean; tone?: Tone; href?: string }[];
  /** μερίδια σε μία ράβδο (κατηγορικά χρώματα) */
  mix?: { label: string; value: number; display?: string }[];
  /** μικρός πίνακας */
  table?: { head: string[]; rows: { title: string; sub?: string; img?: string; cells: string[]; tone?: Tone; badge?: string; href?: string }[] };
  /** θερμικός χάρτης (π.χ. ημέρα × ώρα) */
  heat?: { rows: string[]; cols: string[]; values: number[][]; unit: string };
  /** στοιβαγμένες στήλες ανά κάδο χρόνου */
  stack?: { labels: string[]; full: string[]; series: { label: string; color: string; values: number[] }[] };
  /** μία πρόταση-συμπέρασμα στην κορυφή της κάρτας */
  verdict?: { tone: Tone; text: string };
  /** μικροί μετρητές, ο καθένας με σύνδεσμο· `of` = σύνολο → μικρή μπάρα αναλογίας */
  stats?: { label: string; value: string; tone?: Tone; href?: string; n?: number; of?: number }[];
  /** μικρή καμπύλη τάσης (π.χ. 14 ημέρες) */
  series?: { label: string; value: number; display: string }[];
  /** κατανομή σε μία ράβδο (π.χ. αποστολές ανά κατάσταση) */
  parts?: { label: string; value: number; tone: Tone }[];
  /** ουρά / λίστα */
  rows?: { title: string; sub?: string; meta?: string; tone?: Tone; href?: string }[];
  /** μικρό ραβδόγραμμα (χρονοσειρά) */
  bars?: { label: string; value: number; display: string }[];
  /** μήνυμα όταν δεν υπάρχει τίποτα (θετικό: «όλα εντάξει»· με emptyTone «warn» = κάτι λείπει) */
  empty?: string;
  emptyTone?: "ok" | "warn";
  /** πόσα υπάρχουν συνολικά στην ουρά (όταν δείχνονται λιγότερα) */
  total?: number;
  href?: string; hrefLabel?: string;
  note?: string;
  /** σήμα στον τίτλο: πόσα θέλουν ενέργεια */
  badge?: { n: number; tone: Tone };
  error?: string;
}
