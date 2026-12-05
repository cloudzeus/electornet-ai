import type { BrandBlock, Device, Schedule } from "./brand-store";
import type { WidgetInstance } from "./zones";
import type { Look } from "./look";

/**
 * Η αρχική σελίδα στη διαχείριση (Περιεχόμενο → Ζώνες αρχικής): οι ΕΝΟΤΗΤΕΣ του σχεδίου (slides, ticker, κατηγορίες,
 * προσφορές, καμπάνιες…) με σειρά, απόκρυψη, ημερομηνίες, συσκευές, κοινό και κείμενα, και ανάμεσά τους COMPONENTS
 * της κοινής συλλογής (ίδια με σελίδες μαρκών / ζώνες σελίδων). Κάθε component έχει ζώνη «top» (στην κορυφή) ή
 * «after:<ενότητα>» — έτσι ακολουθεί την ενότητα όταν αλλάζει η σειρά. Καθαρές συναρτήσεις (editor + βιτρίνα).
 */
export type HomeSectionId = "hero" | "ticker" | "categories" | "deals" | "campaigns" | "services" | "stores" | "guides" | "news" | "ad-strip" | "newsletter";
export type HomeAudience = "all" | "guest" | "customer";

export interface HomeSection {
  id: HomeSectionId;
  enabled?: boolean;
  hideOn?: Device[];
  audience?: HomeAudience;
  schedule?: Schedule;
  /** αλλαγές του διαχειριστή πάνω στις προεπιλογές της ενότητας (κείμενα, πλήθος, καμπάνιες) */
  props?: Record<string, unknown>;
  /** εμφάνιση της ενότητας (φόντο, χρώματα κειμένων, περιθώρια — ανά συσκευή), ίδια πεδία με τα components */
  look?: Look;
}
/** Ποιες ομάδες του πίνακα «Εμφάνιση» ισχύουν σε μια ενότητα: hero και ticker έχουν δικά τους χρώματα (πεδία της ενότητας). */
export const sectionLookGroups = (id: HomeSectionId): ("bg" | "text" | "space")[] => (id === "hero" || id === "ticker" ? ["space"] : ["bg", "text", "space"]);
export interface HomeDoc { sections: HomeSection[]; blocks: BrandBlock[] }

export type SectionField =
  | { key: string; kind: "text"; label: string; help?: string; max?: number }
  | { key: string; kind: "number"; label: string; help?: string; min: number; max: number; unit?: string }
  | { key: string; kind: "lines"; label: string; help?: string; max?: number }
  | { key: string; kind: "link"; label: string; help?: string }
  | { key: string; kind: "campaigns"; label: string; help?: string }
  | { key: string; kind: "category-cells"; label: string; help?: string }
  | { key: string; kind: "deals-source"; label: string; help?: string }
  | { key: string; kind: "hero-info"; label: string; help?: string }
  | { key: string; kind: "ticker-items"; label: string; help?: string; max?: number }
  | { key: string; kind: "service-cells"; label: string; help?: string }
  | { key: string; kind: "facts"; label: string; help?: string }
  | { key: string; kind: "color"; label: string; help?: string }
  | { key: string; kind: "image"; label: string; help?: string }
  | { key: string; kind: "choice"; label: string; help?: string; options: { value: string; label: string; help?: string }[] }
  | { key: string; kind: "order-toggle"; source: "smart-guides" | "guides"; label: string; help?: string };

export interface SectionDef {
  id: HomeSectionId; label: string; help: string;
  /** το widget της αρχικής (lib/cms/render.tsx) με τις προεπιλεγμένες ρυθμίσεις — "ad-strip" αποδίδεται χωριστά */
  widget: Omit<WidgetInstance, "id"> | null;
  /** επιπλέον widgets της ίδιας ενότητας (π.χ. οδηγοί: έξυπνοι + λίστα) */
  extra?: Omit<WidgetInstance, "id">[];
  fields: SectionField[];
  /** «Πώς το αλλάζω»: 1–3 απλά βήματα στην κορυφή των ρυθμίσεων */
  how: string[];
  /** πού ρυθμίζεται το περιεχόμενο, όταν δεν ρυθμίζεται εδώ */
  managedAt?: { label: string; href: string };
}

/**
 * Αριθμοί της ενότητας «Υπηρεσίες»: σταθερός αριθμός ή μέτρηση. «services» = όλες οι ενεργές υπηρεσίες (Εμπόριο → Υπηρεσίες),
 * «home» = όσες φαίνονται στην αρχική (μάτι). Η κρυφή υπηρεσία δεν μετρά.
 */
export type FactCount = "services" | "home";
export type HomeFact = { value: number; suffix: string; label: string; count?: FactCount };
export const DEFAULT_FACTS: HomeFact[] = [
  { value: 14, suffix: " ημέρες", label: "για επιστροφή, δωρεάν στο κατάστημα" },
  { value: 13, suffix: "", label: "υπηρεσίες με τιμή, πριν και μετά", count: "services" },
  { value: 2, suffix: " ώρες", label: "παραλαβή από το κοντινό κατάστημα" },
  { value: 24, suffix: " δόσεις", label: "άτοκες, με πιστωτική κάρτα" },
];
export const MAX_FACTS = 4;
/** Οι αριθμοί όπως φαίνονται: μετρημένοι όπου ζητήθηκε· όσοι δεν έχουν κείμενο δεν φαίνονται. */
export function resolveFacts(raw: unknown, counts: Record<FactCount, number>): HomeFact[] {
  const list = Array.isArray(raw) ? (raw as HomeFact[]) : DEFAULT_FACTS;
  return list.filter((f) => f && String(f.label ?? "").trim()).slice(0, MAX_FACTS).map((f) => ({
    value: f.count && f.count in counts ? counts[f.count] : Math.max(0, Number(f.value) || 0),
    suffix: String(f.suffix ?? ""), label: String(f.label).trim(), count: f.count,
  }));
}

export const HOME_SECTIONS: SectionDef[] = [
  { id: "hero", label: "Κεντρικά slides (hero)", help: "Το μεγάλο πλαίσιο στην κορυφή: slides, προσφορά ημέρας, κοντινό κατάστημα, υπηρεσίες.", widget: { type: "bento-hero", zoneNo: 4, props: { slides: "all", intervalMs: 6000 } }, how: ["Τα μεγάλα slides και η «Προσφορά ημέρας» (το πλακίδιο δεξιά) ορίζονται στη σελίδα «Hero slides».","Εδώ αλλάζεις μόνο πόσο μένει κάθε slide και πότε/σε ποιους φαίνεται η ενότητα."], fields: [{ key: "heroInfo", kind: "hero-info", label: "Τι δείχνει σήμερα" }, { key: "bg", kind: "color", label: "Χρώμα φόντου", help: "Για περίοδο καμπάνιας: το hero και τα πλακίδια δίπλα του παίρνουν αυτό το χρώμα αντί για το μπλε. «Προεπιλογή» το γυρίζει στο μπλε Euronics." }, { key: "accent", kind: "color", label: "Χρώμα έμφασης", help: "Ετικέτα, κουμπί και τιμή των slides (αντί για το κίτρινο). Διάλεξε χρώμα που διαβάζεται πάνω στο φόντο." }, { key: "titleColor", kind: "color", label: "Χρώμα τίτλου", help: "Ο μεγάλος τίτλος κάθε slide. «Προεπιλογή» = λευκό." }, { key: "textColor", kind: "color", label: "Χρώμα κειμένου", help: "Το κείμενο κάτω από τον τίτλο. «Προεπιλογή» = ανοιχτό γκρι-μπλε." }, { key: "emblem", kind: "image", label: "Σήμα καμπάνιας", help: "Εικόνα με διαφάνεια (π.χ. το «Black Friday»). Μπαίνει στα slides χωρίς προϊόν, στη θέση του αστεριού." }, { key: "theme", kind: "choice", label: "Φωτισμός φόντου", options: [{ value: "", label: "Κανονικός" }, { value: "night", label: "Προβολέας", help: "Φωτεινή κηλίδα που κινείται αργά πίσω από το hero — για σκούρο φόντο." }] }, { key: "services", kind: "choice", label: "Πλακίδιο «Υπηρεσίες» δίπλα στο hero", options: [{ value: "", label: "Φαίνεται" }, { value: "hide", label: "Κρυφό", help: "Δίπλα στο hero μένουν η προσφορά ημέρας και το κατάστημα." }] }, { key: "intervalMs", kind: "number", label: "Χρόνος ανά slide", min: 3, max: 20, unit: "δευτ.", help: "Πόσο μένει κάθε slide πριν αλλάξει." }], managedAt: { label: "Hero slides", href: "/admin/cms/slides" } },
  { id: "ticker", label: "Κίτρινο ticker", help: "Λωρίδα που κυλά με σύντομα εμπορικά μηνύματα.", widget: { type: "ticker", zoneNo: 5, props: { items: ["Δωρεάν μεταφορικά στις περιοχές με κατάστημα Euronics", "Άτοκες δόσεις με κάρτα", "Επίσημη εγγύηση αντιπροσωπείας", "Φύλαξη συσκευών μέχρι να ετοιμαστεί ο χώρος σου", "Παραλαβή σε 2 ώρες"] } }, how: ["Γράψε κάθε μήνυμα στο δικό του πλαίσιο — «Νέο μήνυμα» για προσθήκη.","Σύρε από τη λαβή (ή βέλη) για τη σειρά· ο διακόπτης το κάνει ενεργό ή ανενεργό χωρίς να σβηστεί.","Κράτα τα σύντομα: έως ~60 χαρακτήρες διαβάζονται άνετα καθώς κυλούν."], fields: [{ key: "bg", kind: "color", label: "Χρώμα λωρίδας", help: "Άλλαξέ το για να ταιριάζει με την καμπάνια που τρέχει. «Προεπιλογή» = κίτρινο." }, { key: "color", kind: "color", label: "Χρώμα γραμμάτων", help: "Διάλεξε χρώμα που διαβάζεται καθαρά πάνω στη λωρίδα. «Προεπιλογή» = σκούρο μπλε." }, { key: "items", kind: "ticker-items", label: "Μηνύματα", help: "Σύρε για σειρά · διακόπτης = ενεργό ή ανενεργό (μένει αποθηκευμένο). 3–6 σύντομα μηνύματα προτείνονται.", max: 12 }] },
  { id: "categories", label: "Πλέγμα κατηγοριών", help: "Πλέγμα με τις κύριες κατηγορίες· μία τονίζεται σκούρα.", widget: { type: "category-grid", zoneNo: 6, props: {} }, how: ["Σύρε τα κελιά για να αλλάξεις τη σειρά.","Πάτα ★ για να τονίσεις ένα κελί (σκούρο) και το μάτι για να το κρύψεις.","«Προσθήκη κατηγορίας» για νέο κελί από τον κατάλογο."], fields: [{ key: "cells", kind: "category-cells", label: "Κατηγορίες του πλέγματος", help: "Σύρε για σειρά · ★ = τονισμένη (σκούρο κελί) · μάτι = ορατή ή κρυφή. Πλήθος προϊόντων και σύνδεσμος ενημερώνονται μόνα τους από τον κατάλογο." }, { key: "title", kind: "text", label: "Τίτλος ενότητας", max: 80, help: "Κενό = «Ό,τι χρειάζεται το σπίτι σου, σε εννέα κατηγορίες.» με τον αριθμό των ορατών κατηγοριών." }] },
  { id: "deals", label: "Προσφορές της εβδομάδας", help: "Τα προϊόντα που διαλέγεις εσύ (ή μιας προσφοράς), με πραγματική αντίστροφη μέτρηση μέχρι τη λήξη.", widget: { type: "deals-rail", zoneNo: 7, props: { title: "Προσφορές της εβδομάδας", source: "auto", limit: 4 } }, how: ["Πάτα «Διάλεξε προϊόντα» και επίλεξε όσα θέλεις να φαίνονται στην αρχική.","Βάλε τη σειρά τους (σύρσιμο ή βέλη) και ως πότε ισχύουν — αυτή είναι η αντίστροφη μέτρηση.","Εναλλακτικά: τα προϊόντα μιας προσφοράς ή αυτόματα οι μεγαλύτερες εκπτώσεις."], fields: [{ key: "deals", kind: "deals-source", label: "Από πού έρχονται τα προϊόντα" }, { key: "title", kind: "text", label: "Τίτλος", max: 60 }, { key: "limit", kind: "number", label: "Πλήθος προϊόντων", min: 2, max: 12 }] },

  { id: "campaigns", label: "Καμπάνιες κατασκευαστών", help: "«Τρέχουν τώρα» στην αρχική: κάρτες με τις εικόνες καμπάνιας των κατασκευαστών (Samsung, Miele…) προς τις αντίστοιχες λίστες. Μόνο περιεχόμενο — οι καμπάνιες προσφορών είναι στις Προσφορές → Καμπάνιες.", widget: { type: "campaign-spotlight", zoneNo: 8, props: { kicker: "Τρέχουν τώρα", title: "Καμπάνιες κατασκευαστών", link: { label: "Όλες οι προσφορές", href: "/prosfores" }, campaigns: [
    { id: "samsung-vision-ai", brand: "Samsung", title: "Samsung Vision AI is here", text: "QLED · Neo QLED · Neo QLED 8K · OLED · The Frame.", cta: "Ανακάλυψε τις νέες AI τηλεοράσεις", href: "/k/eikona-ixos/tileoraseis", image: "/img/campaigns/samsung-vision-ai.jpg", alt: "Samsung Vision AI — QLED, Neo QLED, Neo QLED 8K, OLED, The Frame" },
    { id: "samsung-oled-s95f", brand: "Samsung", title: "OLED S95F", text: "Απογείωσε την κινηματογραφική σου εμπειρία, με Glare Free Technology.", cta: "Δες τις OLED S95F", href: "/k/eikona-ixos/tileoraseis", image: "/img/campaigns/samsung-oled-s95f.jpg", alt: "Samsung OLED S95F — Απογείωσε την κινηματογραφική σου εμπειρία" },
    { id: "miele-25y-motor", brand: "Miele", title: "25 χρόνια εγγύηση μοτέρ", text: "Σε πλυντήρια, στεγνωτήρια και πλυντήρια-στεγνωτήρια Miele, από 1 Οκτωβρίου 2025.", cta: "Δες τα πλυντήρια Miele", href: "/k/leykes-syskeyes/plyntiria", image: "/img/campaigns/miele-25y-motor.jpg", alt: "Miele — 25 χρόνια εγγύηση μοτέρ" },
    { id: "dell-monitors", brand: "Dell", title: "Οθόνες κορυφαίων επιδόσεων", text: "S2721HN · S2421HN · E2221HN · E2421HN.", cta: "Δες τις οθόνες Dell", href: "/k/computing/othones", image: "/img/campaigns/dell-monitors.jpg", alt: "Dell Οθόνες Κορυφαίων Επιδόσεων" },
  ] } }, how: ["Σύρε τις καμπάνιες (ή βέλη) για τη σειρά τους· το μάτι τις κάνει ορατές ή κρυφές χωρίς να σβηστούν.","Πάτα μια καμπάνια για να αλλάξεις εικόνα, τίτλο, κουμπί και σύνδεσμο.","«Νέα καμπάνια» για προσθήκη."], fields: [{ key: "kicker", kind: "text", label: "Μικρός τίτλος", max: 40 }, { key: "title", kind: "text", label: "Τίτλος", max: 60 }, { key: "link", kind: "link", label: "Σύνδεσμος «Όλες»" }, { key: "campaigns", kind: "campaigns", label: "Καμπάνιες", help: "Κάθε κάρτα: εικόνα (key visual), μάρκα, τίτλος, κείμενο, κουμπί και σύνδεσμος." }] },
  { id: "services", label: "Υπηρεσίες", help: "Σκούρη ζώνη με τις υπηρεσίες Euronics (εγκατάσταση, μεταφορά, επέκταση εγγύησης…).", widget: { type: "services-band", zoneNo: 9, props: { limit: 6, facts: DEFAULT_FACTS, kicker: "Υπηρεσίες Euronics", title: "Πριν, κατά και μετά την αγορά,", title2: "είμαστε δίπλα σου", link: { label: "Όλες οι υπηρεσίες →", href: "/ypiresies" } } }, how: ["Οι 4 αριθμοί στην κορυφή: άλλαξε αριθμό, κατάληξη και κείμενο. Ο αριθμός υπηρεσιών μετρά μόνος του (ή γράψε δικό σου).", "Σύρε τις υπηρεσίες για να αλλάξεις τη σειρά τους στην αρχική· το μάτι ορίζει ποιες φαίνονται (προτείνονται 3, 6 ή 9).", "Τίτλους, κείμενα και νέες υπηρεσίες αλλάζεις στο Εμπόριο → Υπηρεσίες."], fields: [{ key: "facts", kind: "facts", label: "Αριθμοί πάνω από τις υπηρεσίες", help: "Εμφανίζονται με μεγάλα κίτρινα ψηφία· ο αριθμός «μετρά» προς τα πάνω όταν φανεί η ενότητα." }, { key: "kicker", kind: "text", label: "Μικρός τίτλος", max: 40 }, { key: "title", kind: "text", label: "Τίτλος · 1η γραμμή", max: 60 }, { key: "title2", kind: "text", label: "Τίτλος · 2η γραμμή", max: 60, help: "Στον υπολογιστή μπαίνει σε δική της γραμμή· στο κινητό συνεχίζει την πρώτη. Κενό = ο τίτλος σε μία γραμμή." }, { key: "link", kind: "link", label: "Σύνδεσμος «Όλες»" }, { key: "items", kind: "service-cells", label: "Υπηρεσίες στην αρχική" }] },
  { id: "stores", label: "Εντοπισμός καταστήματος", help: "Το πιο κοντινό κατάστημα στον επισκέπτη, με χάρτη και ωράριο.", widget: { type: "store-finder", zoneNo: 10, props: {} }, how: ["Δείχνει μόνο του το πιο κοντινό κατάστημα στον επισκέπτη — δεν χρειάζεται ρύθμιση."], fields: [] },
  { id: "guides", label: "Οδηγοί αγοράς", help: "Οι έξυπνοι οδηγοί («Ποια τηλεόραση σού ταιριάζει;») και τα άρθρα της κατηγορίας «Οδηγοί αγοράς» του Blog.", managedAt: { label: "Blog · άρθρα", href: "/admin/blog" }, widget: { type: "smart-guides", zoneNo: 11, props: {} }, extra: [{ type: "guides", zoneNo: 11, props: {}, visibility: { hideOnSaveData: true } }], how: ["Σύρε τους οδηγούς (ή βέλη) για τη σειρά τους στην αρχική.", "Το μάτι ορίζει ποιοι φαίνονται· αν κρύψεις όλους τους έξυπνους οδηγούς (ή όλα τα άρθρα), η αντίστοιχη ζώνη δεν εμφανίζεται.", "Στα άρθρα, το πρώτο ορατό εμφανίζεται μεγάλο.", "Νέο άρθρο οδηγού: γράψ' το στο Blog, στην κατηγορία «Οδηγοί αγοράς», και δημοσίευσέ το· μετά εμφανίζεται εδώ για να το ανοίξεις με το μάτι."], fields: [{ key: "smart", kind: "order-toggle", source: "smart-guides", label: "Έξυπνοι οδηγοί (σκούρα ζώνη)" }, { key: "articles", kind: "order-toggle", source: "guides", label: "Άρθρα οδηγών αγοράς" }] },
  { id: "news", label: "Νέα & ανακοινώσεις", help: "Τα πρώτα άρθρα της κατηγορίας «Νέα & ανακοινώσεις» του Blog, με τη σειρά της λίστας άρθρων.", managedAt: { label: "Blog · άρθρα", href: "/admin/blog" }, widget: { type: "news-band", zoneNo: 12, props: { limit: 3 } }, how: ["Δείχνει μόνο του τα πρώτα άρθρα της κατηγορίας «Νέα & ανακοινώσεις» του Blog· εδώ ορίζεις πόσα.", "Ποια βγαίνουν πρώτα: η σειρά στη λίστα άρθρων του Blog (σύρσιμο)."], fields: [{ key: "limit", kind: "number", label: "Πλήθος νέων", min: 1, max: 6 }] },
  { id: "ad-strip", label: "Διαφημιστική λωρίδα", help: "Η διαφημιστική θέση «home-strip» των Προσφορών: όποιο banner είναι ενεργό εκεί.", widget: null, how: ["Πάτα «Βάλε banner στη λωρίδα», διάλεξε προσφορά και σχέδιο, και τέλος.", "Για ημερομηνίες, προτεραιότητα, αλλαγή σχεδίου ή τα κείμενα ενός banner (υπέρτιτλος, τίτλος, σύνδεσμος): «Άνοιγμα» δίπλα του.", "Φόντο της ζώνης, χρώματα των τίτλων και αποστάσεις: «Εμφάνιση», πιο κάτω."], fields: [], managedAt: { label: "Προσφορές → Διαφημιστικές θέσεις", href: "/admin/prosfores" } },
  { id: "newsletter", label: "Newsletter", help: "Εγγραφή στο newsletter, πριν το υποσέλιδο.", widget: { type: "newsletter", zoneNo: 13, props: {} }, how: ["Η φόρμα εγγραφής στο newsletter — δεν χρειάζεται ρύθμιση."], fields: [] },
];
export const sectionDef = (id: string) => HOME_SECTIONS.find((s) => s.id === id);
export const TOP_ZONE = "top";
export const afterZone = (id: HomeSectionId) => `after:${id}`;

/** Η σημερινή αρχική: όλες οι ενότητες με τη σειρά του σχεδίου, χωρίς components. */
export const defaultHomeDoc = (): HomeDoc => ({ sections: HOME_SECTIONS.map((s) => ({ id: s.id })), blocks: [] });

/** Καθαρό έγγραφο: κάθε ενότητα μία φορά (όσες προστίθενται στον κώδικα μπαίνουν στο τέλος), components σε υπαρκτή ζώνη. */
export function normalizeHomeDoc(raw: unknown): HomeDoc {
  const o = (raw ?? {}) as { sections?: unknown; blocks?: unknown };
  const seen = new Set<string>();
  const sections: HomeSection[] = [];
  for (const x of Array.isArray(o.sections) ? o.sections : []) {
    const s = x as HomeSection;
    if (!s || !sectionDef(s.id) || seen.has(s.id)) continue;
    seen.add(s.id);
    // παλιό πεδίο «Φόντο της ζώνης» της διαφημιστικής λωρίδας → «Εμφάνιση», όπως στις άλλες ενότητες
    if (s.id === "ad-strip" && s.props && "bg" in s.props) {
      const { bg, ...props } = s.props;
      const next: HomeSection = { ...s, props };
      if (!Object.keys(props).length) delete next.props;
      if (typeof bg === "string" && !s.look?.bg) next.look = { ...s.look, bg };
      sections.push(next);
      continue;
    }
    sections.push(s);
  }
  for (const d of HOME_SECTIONS) if (!seen.has(d.id)) sections.push({ id: d.id });
  const zones = new Set([TOP_ZONE, ...HOME_SECTIONS.map((d) => afterZone(d.id))]);
  const blocks = (Array.isArray(o.blocks) ? o.blocks : []).filter((b): b is BrandBlock => !!b && typeof b === "object" && typeof (b as BrandBlock).type === "string").map((b) => (zones.has(b.zone ?? "") ? b : { ...b, zone: TOP_ZONE }));
  return { sections, blocks };
}

/** Εμφανίζεται τώρα σε αυτό το κοινό; (Οι συσκευές κρύβονται με CSS — βλ. hideClass.) */
export function audienceOk(a: HomeAudience | undefined, viewer: "guest" | "customer") { return !a || a === "all" || a === viewer; }
export function sectionActive(s: HomeSection, now: Date, viewer: "guest" | "customer") {
  if (s.enabled === false) return false;
  if (s.schedule?.from && new Date(s.schedule.from) > now) return false;
  if (s.schedule?.to && new Date(s.schedule.to) < now) return false;
  return audienceOk(s.audience, viewer);
}

/** Αλλάζει props ΜΙΑΣ ενότητας· οι υπόλοιπες ενότητες και τα components μένουν όπως είναι. */
export const patchSectionProps = (doc: HomeDoc, id: HomeSectionId, props: Record<string, unknown>): HomeDoc => ({ ...doc, sections: doc.sections.map((s) => (s.id === id ? { ...s, props: { ...s.props, ...props } } : s)) });

/** Μήνυμα του ticker: παλιά μορφή (κείμενο) ή { text, off } — το «off» μένει αποθηκευμένο αλλά δεν φαίνεται. */
export type TickerItem = { text: string; off?: boolean };
export const tickerItems = (raw: unknown): TickerItem[] => (Array.isArray(raw) ? raw : []).map((x) => (typeof x === "string" ? { text: x } : { text: String((x as TickerItem)?.text ?? ""), off: (x as TickerItem)?.off === true || undefined })).map((x) => ({ ...x, text: x.text.trim() })).filter((x) => x.text);

/** Υπηρεσίες της αρχικής: σειρά και ορατότητα ανά slug· χωρίς επιλογή, οι πρώτες `limit` του καταλόγου. */
export type ServiceCell = { slug: string; hidden?: boolean };
export function homeServiceSlugs(props: Record<string, unknown> | undefined, catalog: string[]): string[] {
  const items = Array.isArray(props?.items) ? (props!.items as ServiceCell[]).filter((x) => x && typeof x.slug === "string") : null;
  if (!items) return catalog.slice(0, Math.max(1, Math.min(12, Number(props?.limit) || 6)));
  const known = new Set(catalog);
  return items.filter((x) => !x.hidden && known.has(x.slug)).map((x) => x.slug);
}

/** Το widget της ενότητας με τις αλλαγές του διαχειριστή (κείμενα, πλήθος, καμπάνιες). */
export function sectionWidget(s: HomeSection): WidgetInstance | null {
  const d = sectionDef(s.id);
  if (!d?.widget) return null;
  const p = { ...d.widget.props, ...(s.props ?? {}) } as Record<string, unknown>;
  if (s.id === "hero" && typeof p.intervalMs === "number" && p.intervalMs < 100) p.intervalMs = p.intervalMs * 1000; // δευτερόλεπτα στη φόρμα
  if (s.id === "campaigns" && Array.isArray(p.campaigns)) p.campaigns = (p.campaigns as { hidden?: boolean }[]).filter((c) => c && !c.hidden);
  if (s.id === "ticker" && Array.isArray(p.items)) p.items = tickerItems(p.items).filter((x) => !x.off).map((x) => x.text);
  const query = d.widget.query && s.id === "deals" && typeof p.limit === "number" ? { ...d.widget.query, limit: p.limit } : d.widget.query;
  return { ...d.widget, id: `home-${s.id}`, label: d.label, props: p, query };
}

/** Τα επιπλέον widgets της ενότητας (χωρίς αλλαγές του διαχειριστή). */
export const sectionExtras = (s: HomeSection): WidgetInstance[] => (sectionDef(s.id)?.extra ?? []).map((w, i) => ({ ...w, id: `home-${s.id}-${i + 1}`, props: { ...w.props, ...(s.props ?? {}) } }));

/** Λίστα με σειρά και ορατότητα (ανά key): χωρίς επιλογή → `defaults` με τη σειρά τους· άγνωστα keys αγνοούνται. */
export type OrderCell = { key: string; hidden?: boolean };
export function orderedVisible(raw: unknown, known: string[], defaults: string[]): string[] {
  const set = new Set(known);
  if (!Array.isArray(raw)) return defaults.filter((k) => set.has(k));
  return (raw as OrderCell[]).filter((c) => c && set.has(c.key) && !c.hidden).map((c) => c.key);
}
export const DEFAULT_GUIDE_ARTICLES = ["epilogi-klimatistikou", "mikrosyskeves-foititiko", "nea-energeiaki-etiketa"];
/** Ποιοι οδηγοί φαίνονται όσο ο διαχειριστής δεν έχει ορίσει σειρά: οι τρεις αρχικοί· αν δεν υπάρχουν πια στο Blog, οι τρεις πρώτοι του. */
export const guideDefaults = (known: string[]): string[] => { const d = DEFAULT_GUIDE_ARTICLES.filter((k) => known.includes(k)); return d.length ? d : known.slice(0, 3); };

/** Κλάσεις απόκρυψης ανά συσκευή — ίδιες με τα components (κινητό < 768 · tablet 768–1023 · υπολογιστής ≥ 1024). */
const HIDE: Record<Device, string> = { mobile: "max-md:hidden", tablet: "md:max-lg:hidden", desktop: "lg:hidden" };
export const hideClass = (hideOn?: Device[]) => (hideOn ?? []).map((d) => HIDE[d]).join(" ");
