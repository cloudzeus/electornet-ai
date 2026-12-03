import type { FileKind } from "@/lib/data-import/detect";
import type { PreviewRow, RowStatus } from "@/lib/data-import/diff";
import type { PathItem } from "./PathCategoryMapper";
import type { CellGroup } from "./CellMapper";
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
export const DEMO_CELL_GROUPS: CellGroup[] = [{
  key: "814", title: "Ακουστικά", targets: [{ key: "Χρώμα", label: "Χρώμα", group: "Χαρακτηριστικά της ομάδας" }, { key: "Συνδεσιμότητα", label: "Συνδεσιμότητα", group: "Χαρακτηριστικά της ομάδας" }, { key: "Αυτονομία", label: "Αυτονομία", group: "Χαρακτηριστικά της ομάδας" }, { key: "field:weightKg", label: "Βάρος (πεδίο είδους)", group: "Πεδία είδους" }],
  labels: [
    { key: "χρωμα", label: "Χρώμα", count: 120, samples: ["Μαύρο", "Λευκό"], suggestion: { key: "Χρώμα", how: "exact" } },
    { key: "connectivity", label: "Connectivity", count: 98, samples: ["Bluetooth 5.3"], suggestion: { key: "Συνδεσιμότητα", how: "memory" } },
    { key: "χρονος αναπαραγωγης", label: "Χρόνος αναπαραγωγής", count: 77, samples: ["30 ώρες"], suggestion: { key: "Αυτονομία", how: "similar" } },
    { key: "βαρος", label: "Βάρος", count: 64, samples: ["0.25 kg"], suggestion: { key: "field:weightKg", how: "alias" } },
    { key: "κωδικος συσκευασιας", label: "Κωδικός συσκευασίας", count: 12, samples: ["PK-22"] },
  ],
}];
// Task 14c: κοινές ετικέτες σε πολλές ομάδες, συνώνυμο, ετικέτες χωρίς θέση
const DIMS_T = { key: "field:dims", label: "Διαστάσεις (πεδίο είδους)", group: "Πεδία είδους" }, W_T = { key: "field:weightKg", label: "Βάρος (πεδίο είδους)", group: "Πεδία είδους" }, G_T = { key: "field:guaranteeMonths", label: "Εγγύηση (πεδίο είδους)", group: "Πεδία είδους" };
const commonOf = (n: number) => [
  { key: "brand", label: "Brand", count: 40 * n, samples: ["NOVA"] },
  { key: "βαρος", label: "Βάρος (gr)", count: 22 * n, samples: ["180", "240"] },
  { key: "διαρκεια εγγυησης", label: "Διάρκεια εγγύησης", count: 30 * n, samples: ["2 Χρόνια"] },
];
export const DEMO_CELL_GROUPS_14C: CellGroup[] = [
  { ...DEMO_CELL_GROUPS[0], targets: [...DEMO_CELL_GROUPS[0].targets, G_T], labels: [...DEMO_CELL_GROUPS[0].labels.filter((l) => l.key !== "βαρος"), ...commonOf(2)] },
  { key: "901", title: "Φορητά ηχεία", targets: [{ key: "Ισχύς", label: "Ισχύς", group: "Χαρακτηριστικά της ομάδας" }, W_T, G_T, DIMS_T],
    labels: [...commonOf(1), { key: "μεγιστη ισχυς σε watt", label: "Μέγιστη ισχύς σε WATT", count: 30, samples: ["20"], suggestion: { key: "Ισχύς", how: "synonym" } },
      { key: "αδιαβροχο", label: "Αδιάβροχο", count: 27, samples: ["IPX7"] }, { key: "διαρκεια μπαταριας", label: "Διάρκεια μπαταρίας", count: 25, samples: ["12 ώρες"] },
      { key: "bluetooth", label: "Bluetooth", count: 24, samples: ["5.3"] }, { key: "φωτισμος", label: "Φωτισμός", count: 9, samples: ["RGB"] }] },
  { key: "902", title: "Θήκες κινητών", targets: [{ key: "Χρώμα", label: "Χρώμα", group: "Χαρακτηριστικά της ομάδας" }, W_T, G_T, DIMS_T],
    labels: [...commonOf(3), { key: "διαστασεις πxυxβ mm", label: "Διαστάσεις ΠxΥxΒ mm (με βάση)", count: 63, samples: ["1230x770x240"] },
      { key: "υλικο θηκης", label: "Υλικό θήκης", count: 158, samples: ["Σιλικόνη"] }, { key: "συμβατο μοντελο", label: "Συμβατό μοντέλο", count: 152, samples: ["NOVA A55"] }] },
];
/** αρχικές επιλογές: διαφορετικές ανά ομάδα για το «Brand» → «Πριν: …» */
export const DEMO_CELL_VALUE_14C: Record<string, Record<string, string>> = { "814": { brand: "ignore", "χρωμα": "Χρώμα" }, "902": { brand: "ignore" } };
export const DEMO_HIER = { parent: "SubCategory1", childValues: 41, level: 3, paths: 66, before: 29,
  top: { parent: "Αξεσουάρ προστασίας", rows: 1920, parts: [{ value: "Θήκες κινητών", rows: 1650 }, { value: "Προστασία οθόνης", rows: 120 }, { value: "Θήκες tablet", rows: 70 }, { value: "Τζάμια κάμερας", rows: 45 }, { value: "Λουράκια", rows: 35 }] } };
export const DEMO_CONTENT = [
  { column: "Description", why: "Ίδια με το Όνομα σε 91% των ειδών", meter: 0.91, sure: true, ignore: true },
  { column: "NotesEL", why: "Ελληνικό κείμενο, μέσο μήκος 620 χαρακτήρες", meter: 0.62, sure: true, ignore: false },
  { column: "NotesEN", why: "Το ίδιο κείμενο στα αγγλικά (υπάρχει και ελληνικό)", meter: 0.6, sure: false, ignore: true },
  { column: "GroupCode", why: "Μόνο 12 διαφορετικές σύντομες τιμές, μάλλον κωδικοί του προμηθευτή", meter: 0.04, sure: false, ignore: true },
];
export const DEMO_STATUS = [{ value: "Active", count: 2610, known: true }, { value: "Obsolete", count: 214, known: true }, { value: "EOL-Q4", count: 52, known: false }];
