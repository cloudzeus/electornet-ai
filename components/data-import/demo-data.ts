import type { FileKind } from "@/lib/data-import/detect";
import type { PreviewRow, RowStatus } from "@/lib/data-import/diff";
import type { PathItem } from "./PathCategoryMapper";
import type { CellGroup } from "./TargetGroup";
import type { Choice } from "./ChoiceSelect";

/**
 * Ψεύτικα δεδομένα που αναπαράγουν το εγκεκριμένο mockup του Κέντρου εισαγωγής (οθόνες 1–2). Για σελίδα οπτικού ελέγχου
 * και για το skill data-import — ποτέ σε παραγωγή.
 */
export const DEMO_STEPS = ["Αρχείο", "Τι θα γίνει", "Χαρακτηριστικά", "Προεπισκόπηση", "Εκτέλεση"];

type Check = { tone: "ok" | "info" | "warn"; text: string };
export const DEMO_DETECTED: { file: string; kind: FileKind["kind"]; title: string; meta: string; memory?: string; checks: Check[]; next: string; reject: string }[] = [
  {
    file: "hoover-template-28-11.xlsx", kind: "template", title: "Δικό μας template", meta: "Hoover · 2 ομάδες · 48 είδη · βγήκε 28/11",
    checks: [
      { tone: "ok", text: "Έχει το κρυφό φύλλο που βάζουμε εμείς στα templates" },
      { tone: "ok", text: "Και τα 48 είδη έχουν MTRL και υπάρχουν στο SoftOne" },
      { tone: "info", text: "Θα γραφτεί ό,τι άλλαξες στο αρχείο. Αν κάτι άλλαξε στο SoftOne μετά τις 28/11, θα το δεις στην προεπισκόπηση." },
    ],
    next: "Επόμενο: τι θα γίνει, μετά προεπισκόπηση. Δεν χρειάζεται αντιστοίχιση στηλών.", reject: "Δεν είναι αυτό",
  },
  {
    file: "estia-timokatalogos-dek.xlsx", kind: "foreign", title: "Excel προμηθευτή", meta: "312 γραμμές · φύλλο «Τιμοκατάλογος» · 19 στήλες",
    memory: "Το έχω ξαναδεί: εφαρμόζω την αντιστοίχιση «Estia τιμοκατάλογος». 18 από 19 στήλες είναι ίδιες με την εισαγωγή της 14/11.",
    checks: [
      { tone: "ok", text: "Κωδικός, EAN, Μάρκα, Μοντέλο, Περιγραφή, Βάρος" },
      { tone: "warn", text: "Νέα στήλη «Χαρακτηριστικά» με πολλά σε ένα κελί: θα τη σπάσω σε ετικέτες στο βήμα 3" },
    ],
    next: "Επόμενο: τι θα γίνει, χαρακτηριστικά, προεπισκόπηση.", reject: "Δες τις στήλες",
  },
  {
    file: "telos-kyklou-dek.csv", kind: "keys", title: "Λίστα κωδικών", meta: "40 είδη → προτείνεται απενεργοποίηση",
    checks: [
      { tone: "ok", text: "Μία στήλη μόνο, με EAN. Καμία περιγραφή ή τιμή" },
      { tone: "ok", text: "38 βρέθηκαν στο SoftOne" },
      { tone: "warn", text: "2 δεν βρέθηκαν πουθενά: θα τα δεις στην προεπισκόπηση" },
    ],
    next: "Αν ήθελες κάτι άλλο από απενεργοποίηση, το αλλάζεις στο επόμενο βήμα.", reject: "Δεν είναι αυτό",
  },
];

export type DemoIntent = "upsert" | "fill" | "deactivate";
export const DEMO_WHY = "Προτείνω «Νέα και συμπλήρωση», γιατί 34 από τις 312 γραμμές δεν βρέθηκαν στο SoftOne ούτε με κωδικό, ούτε με EAN, ούτε με μάρκα και μοντέλο.";
export const DEMO_INTENTS: { value: DemoIntent; title: string; text: string; nums: { status: RowStatus; value: number; text: string }[]; warn?: string }[] = [
  { value: "upsert", title: "Νέα και συμπλήρωση", text: "Δημιουργεί στο SoftOne και στο eshop όσα δεν υπάρχουν πουθενά. Στα υπάρχοντα συμπληρώνει μόνο τα κενά.",
    nums: [{ status: "create", value: 34, text: "νέα είδη" }, { status: "fill", value: 120, text: "συμπληρώσεις, από τις οποίες 12 μπαίνουν τώρα στο eshop" }] },
  { value: "fill", title: "Μόνο συμπλήρωση υπαρχόντων", text: "Δεν δημιουργεί κανένα είδος. Συμπληρώνει όσα υπάρχουν ήδη στο SoftOne, μαζί με όσα λείπουν για να φανούν στο eshop.",
    nums: [{ status: "fill", value: 120, text: "συμπληρώσεις" }, { status: "unchanged", value: 34, text: "μένουν εκτός, ως «δεν βρέθηκε»" }] },
  { value: "deactivate", title: "Απενεργοποίηση", text: "Βγάζει από το eshop τα είδη του αρχείου. Δεν διαγράφει τίποτα και επαναφέρεται από το Ιστορικό.",
    nums: [{ status: "problem", value: 278, text: "είδη θα έβγαιναν από το eshop" }], warn: "Συνήθως γίνεται με λίστα κωδικών, όχι με τιμοκατάλογο" },
];

export const DEMO_ENRICH = {
  title: "Συμπλήρωση κενών από Icecat και EPREL",
  hint: "Βρίσκει χαρακτηριστικά, φωτογραφίες και ενεργειακή κλάση από τις επίσημες βάσεις. Συμπληρώνει μόνο ό,τι λείπει· το αρχείο σου έχει προτεραιότητα.",
  sources: [{ key: "icecat", label: "Icecat", hint: "Χαρακτηριστικά και φωτογραφίες" }, { key: "eprel", label: "EPREL", hint: "Ενεργειακή κλάση, για συσκευές με ενεργειακή σήμανση" }],
};

const S1 = "SoftOne", ES = "eshop";
/** Γραμμές προεπισκόπησης (οθόνη 4 του mockup): συμπλήρωση που μπαίνει στο eshop, νέο με αβέβαιη κατηγορία, αλλαγή, πρόβλημα. */
export const DEMO_PREVIEW: PreviewRow[] = [
  { key: "2", rowNo: 2, title: "Hoover H-Wash 500 HW 49AMC/1-S", subtitle: "EAN 8059019034567", status: "fill", ref: { label: "MTRL 152384", href: "#" }, matchedBy: "EAN",
    category: { label: "Πλυντήρια ρούχων", source: "από διαδρομή κελιού" }, highlight: "Θα μπει στο eshop",
    groups: [
      { key: "fields", title: "Πεδία eshop", state: "fill", diffs: [
        { field: "name", label: "Όνομα στο eshop", before: "", after: "Πλυντήριο ρούχων Hoover H-Wash 500 9 kg", targets: [S1], reason: "blank", source: "αρχείο", note: "Χωρίς αυτό δεν φαίνεται στο eshop" },
        { field: "cat", label: "Κατηγορία στο eshop", before: "", after: "Λευκές συσκευές › Πλυντήρια ρούχων", targets: [S1, ES], reason: "blank", source: "διαδρομή κελιού" },
      ] },
      { key: "webPrice", title: "Τιμή web", state: "pending", stateNote: "Η εγγραφή της τιμής web δεν έχει ενεργοποιηθεί ακόμη.", diffs: [
        { field: "price", label: "Τιμή web", before: "", after: "429,00 €", targets: [S1], reason: "blank" },
      ] },
      { key: "specTable", title: "Χαρακτηριστικά", state: "fill", diffs: [
        { field: "specs", label: "Χαρακτηριστικά", before: "0 γραμμές", after: "Χωρητικότητα 9 kg, 1400 rpm και 9 ακόμη", targets: [S1, ES], reason: "blank", source: "αρχείο + Icecat" },
      ] },
      { key: "eshop", title: "Μόνο στο eshop", state: "fill", diffs: [
        { field: "photos", label: "Φωτογραφίες", before: "καμία", after: "6 φωτογραφίες", targets: [ES], reason: "blank", source: "Icecat" },
      ] },
    ], notes: [], warnings: [], errors: [] },
  { key: "3", rowNo: 3, title: "LG F4WV709P1E", subtitle: "EAN 8806098765432", status: "create",
    category: { label: "Χωρίς κατηγορία: διάλεξε μία από τις προτάσεις", pending: true, candidates: [
      { id: "c1", label: "Λευκές συσκευές › Πλυντήρια ρούχων", evidence: ["μνήμη", "χαρακτηριστικά"] },
      { id: "c2", label: "Λευκές συσκευές › Πλυντήρια-στεγνωτήρια", evidence: ["λέξεις-κλειδιά"] },
    ] },
    groups: [{ key: "fields", title: "Πεδία eshop", state: "fill", diffs: [
      { field: "name", label: "Όνομα", before: "", after: "Πλυντήριο ρούχων LG F4WV709P1E 9 kg", targets: [S1, ES], reason: "new", source: "αρχείο" },
      { field: "code", label: "Κωδικός", before: "", after: "F4WV709P1E", targets: [S1], reason: "new", source: "αρχείο" },
    ] }],
    notes: ["Νέο είδος: δημιουργείται ανενεργό στο SoftOne μέχρι να το ελέγξεις και να το ενεργοποιήσεις."], warnings: [], errors: [] },
  { key: "4", rowNo: 4, title: "Samsung WW90T534DAW", subtitle: "Κωδικός WW90T534DAW", status: "update", ref: { label: "MTRL 148902", href: "#" }, matchedBy: "κωδικό",
    category: { label: "Πλυντήρια ρούχων", source: "από μνήμη" },
    groups: [{ key: "fields", title: "Πεδία eshop", state: "fill", diffs: [
      { field: "weight", label: "Βάρος (kg)", before: "6,4", after: "64", targets: [S1], reason: "changed", source: "αρχείο" },
    ] }], notes: [], warnings: ["Το βάρος διαφέρει δέκα φορές από το τωρινό: έλεγξέ το."], errors: [] },
  { key: "5", rowNo: 5, title: "Bosch WAN28282GR", subtitle: "EAN 4242005143762", status: "unchanged", ref: { label: "MTRL 151077", href: "#" }, matchedBy: "EAN", groups: [], notes: [], warnings: [], errors: [] },
  { key: "6", rowNo: 6, title: "HWP 48AMBC", subtitle: "χωρίς EAN", status: "problem", groups: [], notes: [], warnings: [], errors: ["Λείπουν μάρκα και EAN: δεν μπορώ να ξέρω αν υπάρχει ήδη."] },
];

// ---- Βήμα «Στήλες» (Task 14): κατηγορία ανά διαδρομή, σύνθετο κελί, κελί χαρακτηριστικών, ερωτήσεις — φανταστικές τιμές ----

export const DEMO_CATEGORY_OPTIONS: Choice[] = [
  { key: "c-hp", label: "Ήχος › Ακουστικά" }, { key: "c-sp", label: "Ήχος › Ηχεία Bluetooth" }, { key: "c-ch", label: "Κινητά › Φορτιστές" },
  { key: "c-cb", label: "Κινητά › Καλώδια" }, { key: "c-cs", label: "Κινητά › Θήκες" }, { key: "c-pb", label: "Κινητά › Power banks" },
];
export const DEMO_PATHS: PathItem[] = [
  { key: "a", trail: ["Mobile", "Accessories", "Chargers"], rows: 412, names: ["AX-410-B", "AX-220-W", "AX-PD65"], sure: true,
    candidates: [{ id: "c-ch", label: "Κινητά › Φορτιστές", share: 0.86, evidence: ["μνήμη", "παρόμοιο είδος"], why: ["312 είδη έχουν ίδιο μοντέλο με δικά μας στους «Φορτιστές»"] }, { id: "c-cb", label: "Κινητά › Καλώδια", share: 0.1, evidence: ["λέξεις του ονόματος"], why: [] }] },
  { key: "b", trail: ["Mobile", "Accessories", "Cases"], rows: 980, names: ["BX-CASE-12", "BX-CASE-15P"], sure: true, memory: true,
    candidates: [{ id: "c-cs", label: "Κινητά › Θήκες", share: 1, evidence: ["μνήμη"], why: ["Το διάλεξες στο αρχείο της 14/11"] }] },
  { key: "c", trail: ["Audio", "Wireless"], rows: 133, names: ["ZQ-BUDS-2", "ZQ-BOOM-S"], sure: false,
    candidates: [{ id: "c-hp", label: "Ήχος › Ακουστικά", share: 0.55, evidence: ["τα χαρακτηριστικά του", "λέξεις του ονόματος"], why: ["Ετικέτες όπως «Χρόνος ομιλίας», «ANC»"] }, { id: "c-sp", label: "Ήχος › Ηχεία Bluetooth", share: 0.4, evidence: ["παρόμοιο είδος"], why: [] }] },
  { key: "d", trail: ["Power", "Portable"], rows: 58, names: ["PB-10000-K"], sure: false,
    candidates: [{ id: "c-pb", label: "Κινητά › Power banks", share: 0.7, evidence: ["λέξεις του ονόματος"], why: ["Το όνομα λέει «Power bank»"] }] },
  { key: "e", trail: ["Misc", "Promo"], rows: 7, names: ["GIFT-BOX-1"], sure: false, candidates: [] },
  // Task 14c: «Ίδιο όνομα» + κάλυψη χαρακτηριστικών, «Συνώνυμο» (ποτέ μόνο του βέβαιο)
  { key: "f", trail: ["Mobiles", "Smartphones"], rows: 58, names: ["NOVA A55", "NOVA X9"], sure: true,
    candidates: [
      { id: "c-sm", label: "Κινητά › Smartphones", share: 0.81, evidence: ["Ίδιο όνομα", "Χαρακτηριστικά 19/22"], why: ["Ίδιο όνομα: η διαδρομή «Smartphones» → «Smartphones»"], coverage: { hit: 19, of: 22 } },
      { id: "c-sw", label: "Wearables › Smartwatches", share: 0.11, evidence: ["λέξεις του ονόματος"], why: [], coverage: { hit: 5, of: 22 } },
      { id: "c-tb", label: "Υπολογιστές › Tablets", share: 0.08, evidence: ["παρόμοιο είδος"], why: [], coverage: { hit: 12, of: 22 } },
    ] },
  { key: "g", trail: ["Audio", "True Wireless"], rows: 78, names: ["ZQ-BUDS-3"], sure: false,
    candidates: [{ id: "c-hp", label: "Ήχος › Ακουστικά › Ψείρες", share: 0.64, evidence: ["Συνώνυμο"], why: ["«True Wireless» = «Ψείρες» στο λεξικό συνωνύμων (έλεγξέ το)"] }] },
];
export const DEMO_COMPOSITE = {
  column: "Dimensions",
  samples: [{ cell: "10.6 x 9.4 x 15.8", pieces: ["10.6", "9.4", "15.8"] }, { cell: "12 x 4.5 x 20", pieces: ["12", "4.5", "20"] }],
  cellUnits: [undefined, undefined, undefined] as (string | undefined)[],
  coverage: "2.812 από 2.876 διαφορετικές τιμές της στήλης έχουν 3 τιμές· οι υπόλοιπες δεν γράφονται.",
  targets: [{ key: "field:widthCm", label: "Πλάτος (εκ.)", group: "Πεδία είδους" }, { key: "field:heightCm", label: "Ύψος (εκ.)", group: "Πεδία είδους" }, { key: "field:lengthCm", label: "Βάθος (εκ.)", group: "Πεδία είδους" }, { key: "field:weightKg", label: "Βάρος (kg)", group: "Πεδία είδους" }, { key: "ignore", label: "Αγνόηση" }] as Choice[],
};
// Task 14d: προβολή από τη ΔΙΚΗ ΜΑΣ λίστα (ψεύτικα δεδομένα, μάρκα AX)
const ex = (...xs: [string, number][]) => xs.map(([value, count]) => ({ value, count }));
const AUTO = [{ key: "Εταιρία", label: "Εταιρία", auto: "από τη στήλη μάρκας" }, { key: "Εύρος τιμής", label: "Εύρος τιμής", auto: "από την τιμή πώλησης" }];
const FIELDS = [{ key: "field:guaranteeMonths", label: "Εγγύηση (πεδίο είδους)", kind: "field" as const }, { key: "field:weightKg", label: "Βάρος (πεδίο είδους)", kind: "field" as const }];
// 14f: βάρος από στήλη («αυτόματα»), διαστάσεις από το αρχείο, άξονες: Icecat («χωρίς» πριν από «με βάση»), ύψος χωρίς μονάδα (δεν διαβάζεται)
const FIELDS_TV = [FIELDS[0], { ...FIELDS[1], auto: "από τη στήλη «NetProductWeight»" }, { key: "field:dims", label: "Διαστάσεις (πεδίο είδους)", kind: "field" as const }, { key: "field:widthCm", label: "Πλάτος (πεδίο είδους)", kind: "field" as const },
  { key: "field:heightCm", label: "Ύψος (πεδίο είδους)", kind: "field" as const }, { key: "field:lengthCm", label: "Βάθος (πεδίο είδους)", kind: "field" as const }];
export const DEMO_CELL_GROUPS: CellGroup[] = [{
  key: "814", title: "Τηλεοράσεις", items: 46,
  targets: [
    { key: "Εύρος Οθόνης", label: "Εύρος Οθόνης", existing: ex(["55″", 30], ["65″", 22], ["75″", 12]), distinct: 9 },
    { key: "Ανάλυση", label: "Ανάλυση", existing: ex(["4K Ultra HD", 80], ["Full HD", 31]), distinct: 4 },
    { key: "Χρώμα", label: "Χρώμα", existing: ex(["Μαύρο", 120], ["Black", 30], ["Ασημί", 20]), distinct: 6 },
    { key: "Ενεργειακή Κλάση", label: "Ενεργειακή Κλάση", existing: ex(["E", 64], ["F", 30], ["G", 12]), distinct: 5 },
    { key: "Σύνδεση", label: "Σύνδεση", existing: ex(["Wi-Fi", 40], ["Ethernet", 22]), distinct: 7 },
    { key: "Smart TV", label: "Smart TV", existing: ex(["Ναι", 120]), distinct: 1 },
    { key: "WiFi", label: "WiFi", existing: ex(["Ναι", 30], ["Όχι", 4]), distinct: 2 },
    { key: "Τεχνολογία Panel", label: "Τεχνολογία Panel", existing: ex(["VA", 10], ["IPS", 6]), distinct: 3 },
    ...AUTO, ...FIELDS_TV,
  ],
  labels: [
    { key: "μεγεθος οθονης", label: "Μέγεθος Οθόνης", count: 46, samples: ["115 / 292", "55 / 139", "65 / 164"], suggestion: { key: "Εύρος Οθόνης", how: "value", sure: false, evidence: { score: 0.7, reason: "ίδιο είδος τιμής: ίντσες", transform: "παίρνουμε το πρώτο μέρος (ίντσες)" } } },
    { key: "αναλυση οθονης", label: "Ανάλυση οθόνης", count: 46, samples: ["4K Ultra HD"], suggestion: { key: "Ανάλυση", how: "similar", sure: true, evidence: { score: 1, reason: "οι τιμές μοιάζουν με τις δικές μας (1 από 1)" } } },
    { key: "χρωμα", label: "Χρώμα", count: 44, samples: ["BLACK", "Fuchsia"], suggestion: { key: "Χρώμα", how: "exact", sure: true } },
    { key: "bluetooth", label: "Bluetooth", count: 30, samples: ["5.3", "5.0"] },
    { key: "εγγυηση", label: "Εγγύηση", count: 46, samples: ["2 Χρόνια"], suggestion: { key: "field:guaranteeMonths", how: "alias", sure: true } },
    { key: "ρυθμος ανανεωσης", label: "Ρυθμός ανανέωσης", count: 40, samples: ["120Hz"] },
    { key: "hdr", label: "HDR", count: 38, samples: ["HDR10+"] },
    { key: "ηχεια", label: "Ηχεία", count: 36, samples: ["2 x 10 W"] },
    { key: "βαση", label: "Βάση", count: 12, samples: ["Κεντρική"] },
    { key: "wi-fi προτυπα", label: "Wi-Fi πρότυπα", count: 40, samples: ["Wi-Fi 6 (802.11ax)", "Wi-Fi 5 (802.11ac)"], suggestion: { key: "WiFi", how: "similar", sure: false, evidence: { score: 0.6, reason: "η ετικέτα ονομάζει «WiFi»", transform: "υπάρχει τιμή → Ναι" } } },
    { key: "βαρος καθαρο /μικτο σε kg", label: "Βάρος καθαρό /μικτό σε Kg", count: 46, samples: ["12,5 / 15,8"], suggestion: { key: "field:weightKg", how: "similar", sure: false, evidence: { score: 0.6, reason: "όνομα πεδίου και η τιμή διαβάζεται", transform: "«12,5 / 15,8» → 12,5 κιλά" } } },
    { key: "διαστασεις συσκευασιας (πxυxμ) σε mm", label: "Διαστάσεις συσκευασίας (ΠxΥxΜ) σε mm", count: 46, samples: ["1300x800x150"] },
    { key: "αριθμος ηχειων", label: "Αριθμός ηχείων", count: 30, samples: ["2", "6"] },
    { key: "διαστασεις (πxυxβ) σε cm", label: "Διαστάσεις (ΠxΥxΒ) σε cm", count: 46, samples: ["123x71x8"], suggestion: { key: "field:dims", how: "exact", sure: true } },
    { key: "πλατοσ/βαθοσ βασησ σε mm", label: "Πλάτος/Βάθος βάσης σε mm", count: 40, samples: ["2055 / 445"] },
    { key: "υψοσ", label: "Ύψος", count: 20, samples: ["71"], suggestion: { key: "field:heightCm", how: "exact", sure: true } },
  ],
}, {
  key: "902", title: "Κινητά", items: 12,
  targets: [
    { key: "Μνήμη Ram", label: "Μνήμη Ram", existing: ex(["8 GB", 40], ["12 GB", 18]), distinct: 6 },
    { key: "Χωρητικότητα", label: "Χωρητικότητα", existing: ex(["128 GB", 33], ["256 GB", 30]), distinct: 6 },
    { key: "Dual Sim", label: "Dual Sim", existing: ex(["Ναι", 300]), distinct: 1 },
    { key: "Χρώμα", label: "Χρώμα", existing: ex(["Μαύρο", 120], ["Λευκό", 64]), distinct: 6 },
    ...AUTO, FIELDS[0],
  ],
  labels: [
    { key: "ram / εσωτερικη μνημη", label: "RAM / Εσωτερική Μνήμη", count: 12, samples: ["8 GB", "12 GB"], suggestion: { key: "Μνήμη Ram", how: "similar", sure: true, evidence: { score: 1, reason: "οι τιμές μοιάζουν με τις δικές μας (2 από 2)" } } },
    { key: "rom size", label: "ROM Size", count: 12, samples: ["256GB", "512 GB"], suggestion: { key: "Χωρητικότητα", how: "value", sure: false, evidence: { score: 0.75, reason: "οι τιμές μοιάζουν με τις δικές μας (1 από 2)" } } },
    { key: "dual sim", label: "Dual SIM", count: 12, samples: ["Yes"], suggestion: { key: "Dual Sim", how: "exact", sure: true } },
    { key: "μοντελο", label: "Μοντέλο", count: 12, samples: ["AX-410-B"] },
    { key: "χρωμα", label: "Χρώμα", count: 12, samples: ["Black"] },
  ],
}];
/** αρχική επιλογή όπως θα την έδινε η προσυμπλήρωση (βέβαιες μέσα, τα υπόλοιπα «μόνο στο site») */
export const DEMO_CELL_VALUE: Record<string, Record<string, string>> = {};
export const DEMO_HIER = { parent: "SubCategory1", childValues: 41, level: 3, paths: 66, before: 29,
  top: { parent: "Αξεσουάρ προστασίας", rows: 1920, parts: [{ value: "Θήκες κινητών", rows: 1650 }, { value: "Προστασία οθόνης", rows: 120 }, { value: "Θήκες tablet", rows: 70 }, { value: "Τζάμια κάμερας", rows: 45 }, { value: "Λουράκια", rows: 35 }] } };
export const DEMO_CONTENT = [
  { column: "Description", why: "Ίδια με το Όνομα σε 91% των ειδών", meter: 0.91, sure: true, ignore: true },
  { column: "NotesEL", why: "Ελληνικό κείμενο, μέσο μήκος 620 χαρακτήρες", meter: 0.62, sure: true, ignore: false },
  { column: "NotesEN", why: "Το ίδιο κείμενο στα αγγλικά (υπάρχει και ελληνικό)", meter: 0.6, sure: false, ignore: true },
  { column: "GroupCode", why: "Μόνο 12 διαφορετικές σύντομες τιμές, μάλλον κωδικοί του προμηθευτή", meter: 0.04, sure: false, ignore: true },
];
export const DEMO_STATUS = [{ value: "Active", count: 2610, known: true }, { value: "Obsolete", count: 214, known: true }, { value: "EOL-Q4", count: 52, known: false }];
// Task 14e: «Ψάξε τώρα» (Icecat / EPREL) για τις δύο ομάδες παραπάνω — ψεύτικα νούμερα, ίδιο σχήμα με την απάντηση του server
type DemoSrcLabel = { label: string; count: number; samples: string[]; key: string | null; how: "memory" | "exact" | "alias" | "synonym" | "similar" | "none" | "value"; sure: boolean; evidence?: { score: number; reason: string } };
export const DEMO_ENRICH_FOUND: {
  total: number; asked: number; icecat: { asked: number; found: number; none: number; failed: number; late: number }; eprel: { asked: number; matched: number; none: number; ambiguous: number; failed: number; late: number };
  groups: { groupS1Id: number; searched: number; found: number; labels: DemoSrcLabel[]; eprel?: { target: string; searched: number; matched: number; samples: string[] } }[];
} = {
  total: 58, asked: 58, icecat: { asked: 58, found: 41, none: 12, failed: 0, late: 5 }, eprel: { asked: 46, matched: 38, none: 5, ambiguous: 1, failed: 0, late: 2 },
  groups: [{
    groupS1Id: 814, searched: 46, found: 33,
    labels: [
      { label: "Smart TV", count: 31, samples: ["QuuxOS (40 γλώσσες)", "QuuxOS"], key: "Smart TV", how: "exact", sure: true },
      { label: "Wi-Fi", count: 29, samples: ["Wi-Fi 5 (802.11ac)"], key: "Σύνδεση", how: "similar", sure: false, evidence: { score: 0.6, reason: "οι τιμές μοιάζουν με τις δικές μας (1 από 2)" } },
      { label: "Ανάλυση οθόνης", count: 33, samples: ["3840 x 2160 pixels"], key: "Ανάλυση", how: "alias", sure: true },
      { label: "Panel type", count: 20, samples: ["VA"], key: null, how: "none", sure: false },
      { label: "Πλάτος (χωρίς βάση)", count: 30, samples: ["956 mm", "1233 mm"], key: "field:widthCm", how: "similar", sure: false, evidence: { score: 0.7, reason: "η συσκευή χωρίς βάση" } },
      { label: "Βάθος (με τη βάση)", count: 30, samples: ["270 mm"], key: "field:lengthCm", how: "similar", sure: false, evidence: { score: 0.5, reason: "μαζί με τη βάση — το SoftOne θέλει τη συσκευή χωρίς βάση" } },
      { label: "Βάθος (χωρίς βάση)", count: 28, samples: ["80 mm"], key: "field:lengthCm", how: "similar", sure: false, evidence: { score: 0.7, reason: "η συσκευή χωρίς βάση" } },
      { label: "Βάρος πακέτου", count: 30, samples: ["14,2 kg"], key: null, how: "none", sure: false },
    ],
    eprel: { target: "Ενεργειακή Κλάση", searched: 46, matched: 38, samples: ["E", "F", "G"] },
  }, {
    groupS1Id: 902, searched: 12, found: 8,
    labels: [
      { label: "Colour", count: 8, samples: ["Black"], key: "Χρώμα", how: "alias", sure: true },
      { label: "Dual SIM", count: 8, samples: ["Yes"], key: "Dual Sim", how: "exact", sure: true },
    ],
  }],
};
/** «Πρόταση AI» στη σελίδα ελέγχου: σταθερή απάντηση, χωρίς κλήση */
export const DEMO_AI_PICKS: Record<string, { target: string; label: string; reason: string; confidence: number }[]> = {
  "Τηλεοράσεις": [{ target: "Σύνδεση", label: "bluetooth", reason: "Το Bluetooth είναι τρόπος σύνδεσης της τηλεόρασης", confidence: 0.55 },
    { target: "Τεχνολογία Panel", label: "icecat:panel type", reason: "Panel type = τεχνολογία πάνελ", confidence: 0.8 },
    // στόχος με πρόταση του αρχείου: η πρόταση AI στο Icecat δεν φαίνεται — δεν μετρά στο «Το AI πρότεινε N»
    { target: "WiFi", label: "icecat:wi-fi", reason: "Wi-Fi = WiFi", confidence: 0.7 }],
};
