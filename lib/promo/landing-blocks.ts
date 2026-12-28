/**
 * Τα blocks των landing pages προσφορών — κοινά για τον editor (browser) και τη βιτρίνα. Κάθε block έχει
 * σταθερό σχήμα props· ο editor δείχνει φόρμα ανά τύπο, η βιτρίνα έναν renderer ανά τύπο.
 */
import type { Look } from "@/lib/cms/look";

export type BlockType = "hero" | "countdown" | "products" | "categories" | "coupon" | "text" | "banner" | "terms" | "faq";

export interface HeroProps { kicker?: string; title: string; subtitle?: string; image?: string; ctaLabel?: string; ctaHref?: string; tone?: "navy" | "yellow" | "red" }
export interface CountdownProps { label?: string }
export interface ProductsProps { title?: string; source: "promotion" | "category" | "manual"; categoryId?: string; ids?: string[]; limit?: number; sort?: "discount" | "price-asc" | "price-desc" }
export interface CategoriesProps { title?: string; ids: string[] }
export interface CouponProps { code: string; text?: string }
export interface TextProps { title?: string; body: string }
export interface BannerProps { image: string; alt?: string; href?: string }
export interface TermsProps { title?: string }
export interface FaqProps { title?: string; items: { q: string; a: string }[] }

/**
 * Κάθε block έχει και «Εμφάνιση» (φόντο, χρώματα κειμένων, περιθώρια ανά συσκευή) — ίδια πεδία με τις υπόλοιπες ζώνες
 * (lib/cms/look.ts) — και διακόπτη `hidden`: μένει στη σελίδα με τα κείμενά του, αλλά δεν βγαίνει στο site.
 */
export type Block = { look?: Look; hidden?: boolean } & (
  | { id: string; type: "hero"; props: HeroProps }
  | { id: string; type: "countdown"; props: CountdownProps }
  | { id: string; type: "products"; props: ProductsProps }
  | { id: string; type: "categories"; props: CategoriesProps }
  | { id: string; type: "coupon"; props: CouponProps }
  | { id: string; type: "text"; props: TextProps }
  | { id: string; type: "banner"; props: BannerProps }
  | { id: string; type: "terms"; props: TermsProps }
  | { id: string; type: "faq"; props: FaqProps });

export const BLOCKS: { type: BlockType; label: string; help: string; make: () => Block["props"] }[] = [
  { type: "hero", label: "Hero", help: "Μεγάλος τίτλος με εικόνα και κουμπί", make: () => ({ title: "Τίτλος προσφοράς", subtitle: "", tone: "navy", ctaLabel: "Δες τις προσφορές", ctaHref: "#proionta" }) },
  { type: "countdown", label: "Αντίστροφη μέτρηση", help: "Η πραγματική λήξη της προσφοράς", make: () => ({ label: "Λήγει σε" }) },
  { type: "products", label: "Προϊόντα", help: "Της προσφοράς, μιας κατηγορίας ή επιλεγμένα", make: () => ({ title: "Τα προϊόντα της προσφοράς", source: "promotion", limit: 24, sort: "discount" }) },
  { type: "categories", label: "Κατηγορίες", help: "Πλακίδια κατηγοριών", make: () => ({ title: "Διάλεξε κατηγορία", ids: [] }) },
  { type: "coupon", label: "Κουπόνι", help: "Κωδικός με κουμπί αντιγραφής", make: () => ({ code: "", text: "Γράψε τον κωδικό στο καλάθι" }) },
  { type: "text", label: "Κείμενο", help: "Τίτλος και παράγραφος", make: () => ({ title: "", body: "" }) },
  { type: "banner", label: "Banner", help: "Εικόνα πλάτους σελίδας με σύνδεσμο", make: () => ({ image: "", alt: "", href: "" }) },
  { type: "terms", label: "Όροι", help: "Οι όροι της προσφοράς όπως ισχύουν", make: () => ({ title: "Όροι προσφοράς" }) },
  { type: "faq", label: "Συχνές ερωτήσεις", help: "Ερωτήσεις και απαντήσεις", make: () => ({ title: "Συχνές ερωτήσεις", items: [{ q: "", a: "" }] }) },
];

/**
 * `w`: το πλάτος που έχει το banner μέσα στη ζώνη σε οθόνη υπολογιστή 1440px (μετρημένο στο site: καμβάς 1360 − περιθώρια,
 * στήλη λίστας, στήλη φωτογραφίας προϊόντος). Με αυτό στήνεται η προεπισκόπηση της διαχείρισης, ώστε να δείχνει όσα τετράγωνα
 * ανά σειρά δείχνει και το site. `info-aside`: εκτίμηση (η πλευρική στήλη εξαρτάται από τη σελίδα).
 */
export const SLOTS: { key: string; label: string; size: string; w: number; square?: true; bleed?: true }[] = [
  { key: "home-strip", label: "Αρχική · λωρίδα πριν το κάτω μέρος", size: "1600×300 (κινητό 800×400)", w: 1308 },
  { key: "offers-top", label: "Σελίδα προσφορών · πάνω", size: "1600×300", w: 1440, bleed: true },
  { key: "listing-top", label: "Λίστες κατηγοριών · πάνω από τα προϊόντα", size: "1600×200", w: 1004 },
  { key: "pdp-below-buybox", label: "Σελίδα προϊόντος · κάτω από τη φωτογραφία (κινητό: μετά την αγορά)", size: "800×400", w: 808 },
  { key: "cart-top", label: "Καλάθι · πάνω", size: "1600×200", w: 1308 },
  { key: "info-top", label: "Πληροφοριακές σελίδες · σε όλο το πλάτος (ζώνες σελίδων)", size: "1600×300 (κινητό 800×400)", w: 1308 },
  { key: "info-aside", label: "Πληροφοριακές σελίδες · πλευρική στήλη (ζώνες σελίδων)", size: "600×600", w: 380, square: true },
];

/** Πλάτος του banner μέσα στη ζώνη ανά συσκευή (px): υπολογιστής = `w` της ζώνης· σε tablet (768) και κινητό (375) κάθε ζώνη πιάνει όλο το πλάτος μείον τα περιθώρια της σελίδας. */
export const slotWidth = (slot: string, device: "desktop" | "tablet" | "mobile") => device === "mobile" ? 347 : device === "tablet" ? 722 : SLOTS.find((s) => s.key === slot)?.w ?? 1308;

export const newBlockId = () => Math.random().toString(36).slice(2, 10);
