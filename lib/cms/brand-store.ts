import type { Look } from "./look";
import { cleanRegions, fitBlocks, type Region } from "./custom-pages-core";
/**
 * @dynamic Brand Store — a manufacturer's own page inside the shop, fully
 * described by data so the CMS can create/edit one without code.
 *
 * Shape (mirrors the home zones): a `BrandStore` has a theme (tokens only,
 * no CSS), a hero and an ordered list of `BrandBlock`s. Every block is a
 * discriminated union on `type`, carries `id`, optional `enabled` and
 * `schedule`, and references products **by id** (resolved server-side at
 * render time, never embedded). Assets are URLs from the DAM. Copy is
 * plain text. Adding a block type = one entry in the union + one renderer
 * in `brand-render.tsx`; the page never changes.
 */
export interface BrandTheme {
  /** page background and a second surface for cards */
  bg: string;
  bg2: string;
  /** main text and muted text on the background */
  ink: string;
  muted: string;
  /** brand accent and the text colour on top of it */
  accent: string;
  accentInk: string;
  /** light or dark mode decides card/ring defaults */
  mode: "light" | "dark";
}

export interface Schedule {
  from?: string;
  to?: string;
}

/** Ζώνες της σελίδας: top = πάνω από το hero · main = κάτω από το hero · bottom = πριν τον κατάλογο της μάρκας */
export type Zone = "top" | "main" | "bottom";
export const ZONES: { key: Zone; label: string; help: string }[] = [
  { key: "top", label: "Πάνω από το hero", help: "Λεπτές λωρίδες: ανακοίνωση, αντίστροφη μέτρηση, πλεονεκτήματα." },
  { key: "main", label: "Κύρια ροή", help: "Ακριβώς κάτω από το hero — το κυρίως περιεχόμενο." },
  { key: "bottom", label: "Πριν τον κατάλογο", help: "Στο τέλος, πριν το «Όλα τα προϊόντα» — FAQ, εγγύηση, κάλεσμα σε δράση." },
];
export type Device = "mobile" | "tablet" | "desktop";
export const DEVICES: { key: Device; label: string; help: string }[] = [
  { key: "mobile", label: "Κινητό", help: "έως 767px" },
  { key: "tablet", label: "Tablet", help: "768–1023px" },
  { key: "desktop", label: "Υπολογιστής", help: "από 1024px" },
];
export type TechIcon = "cpu" | "eye" | "zap" | "wifi" | "shield" | "sparkles" | "leaf" | "camera";
export type Cta = { label: string; href: string };
export type AutoSource = "newest" | "offers" | "top" | "value" | "in-stock";
/** «manual» = τα προϊόντα και τη σειρά τους τα ορίζει ο διαχειριστής (productIds)· τα υπόλοιπα τα βγάζει ο κατάλογος. */
export type ProductSource = AutoSource | "manual";

/** Τα πεδία εμφάνισης (φόντο, χρώματα κειμένων, αποστάσεις, περιθώρια) είναι κοινά με τις υπόλοιπες ζώνες — βλ. look.ts. */
interface BlockBase extends Look {
  id: string;
  enabled?: boolean;
  schedule?: Schedule;
  /** σε ποια ζώνη της σελίδας (σελίδα μάρκας: top | main | bottom · πληροφοριακή σελίδα: top | aside | bottom) */
  zone?: string;
  /** σε ποιες συσκευές ΔΕΝ εμφανίζεται (κινητό < 768px · tablet 768–1023px · υπολογιστής ≥ 1024px) */
  hideOn?: Device[];
  /** σε ποιους εμφανίζεται (αρχική): όλους · μόνο επισκέπτες χωρίς σύνδεση · μόνο συνδεδεμένους πελάτες */
  audience?: "all" | "guest" | "customer";
  /** optional editorial title/kicker override for the block */
  kicker?: string;
  title?: string;
}

export type BrandBlock =
  | (BlockBase & { type: "new-arrivals"; productIds: string[]; lead?: string })
  | (BlockBase & { type: "series"; items: { name: string; blurb: string; image: string; productIds: string[]; href?: string }[] })
  | (BlockBase & { type: "offers"; productIds: string[]; endsAt: string })
  | (BlockBase & { type: "story"; image: string; body: string; cta?: { label: string; href: string }; align?: "left" | "right" })
  | (BlockBase & { type: "tech"; items: { icon: TechIcon; title: string; blurb: string }[] })
  | (BlockBase & { type: "support"; facts: string[]; askAris?: string[] })
  | (BlockBase & { type: "video"; src: string; poster: string; caption?: string })
  // ---- δυναμικά components (Περιεχόμενο → Σελίδες μαρκών) ----
  | (BlockBase & { type: "announcement"; text: string; href?: string; endsAt?: string })
  | (BlockBase & { type: "usp"; items: { icon: TechIcon; text: string }[] })
  | (BlockBase & { type: "banner"; image: string; imageMobile?: string; body?: string; cta?: Cta; align?: "left" | "center" | "right"; overlay?: "dark" | "light" | "none"; height?: "s" | "m" | "l";
      /** εικόνα για tablet (641–1023px)· κενό = η εικόνα του υπολογιστή */ imageTablet?: string;
      /** πώς μπαίνει η εικόνα: cover = γεμίζει το πλαίσιο (κόβονται οι άκρες) · natural = ολόκληρη, στις αναλογίες της · contain = ολόκληρη μέσα στο πλαίσιο */ fit?: "cover" | "natural" | "contain";
      /** σύνδεσμος όλης της εικόνας */ href?: string;
      /** μέγεθος τίτλου και πού μπαίνουν τα κείμενα: πάνω στην εικόνα, πάνω από αυτήν ή κάτω της */ headSize?: "s" | "m" | "l"; textPlace?: "over" | "above" | "below";
      /** σε όλο το πλάτος της οθόνης, χωρίς στρογγυλές γωνίες */ bleed?: boolean })
  | (BlockBase & { type: "products-auto"; source: ProductSource; productIds?: string[]; categoryId?: string; categoryName?: string; limit: number; cta?: Cta; brand?: { slug: string; name: string } })
  | (BlockBase & { type: "categories"; mode: "auto" | "manual"; items?: { id: string; name: string; image?: string }[]; limit?: number; brand?: { slug: string; name: string } })
  | (BlockBase & { type: "faq"; items: { q: string; a: string }[] })
  | (BlockBase & { type: "text"; body: string; align?: "left" | "center" })
  | (BlockBase & { type: "gallery"; images: { src: string; caption?: string; href?: string }[]; layout?: "grid" | "mosaic" })
  | (BlockBase & { type: "cta"; body?: string; primary: Cta; secondary?: Cta })
  // ---- από τις Προσφορές & δυναμικό περιεχόμενο ----
  | (BlockBase & { type: "ad"; mode: "slot" | "placement" | "design"; /** mode "design": σωσμένο σχέδιο του Banner Design, όπως είναι (χωρίς τοποθέτηση, χωρίς μέτρηση κλικ) */ designKey?: string; designTitle?: string; /** mode "design": η προσφορά που δίνει τα προϊόντα (ένα σε κάθε κάρτα) και πόσες γραμμές καρτών */ promotionId?: string; promotionName?: string; rows?: 1 | 2 | 3; slot?: string; placementId?: string; placementTitle?: string; /** σε όλο το πλάτος της οθόνης (header καμπάνιας) */ bleed?: boolean; /** τετράγωνα ανά σειρά σε αυτό το σημείο (υπερισχύει του banner): υπολογιστής 2–6, κινητό 1 ή 2 */ perRow?: number; perRowMobile?: 1 | 2; /** false = πάντα τα ίδια προϊόντα· αλλιώς αλλάζουν σε κάθε άνοιγμα της σελίδας */ rotate?: boolean })
  | (BlockBase & { type: "promo-products"; promotionId: string; promotionName?: string; limit: number; countdown?: boolean; cta?: Cta;
      /** υπότιτλος κάτω από τον τίτλο της ζώνης και μέγεθος τίτλου (s | m | l· κενό = m) */ subtitle?: string; headSize?: "s" | "m" | "l"; /** μέγεθος υπέρτιτλου και υπότιτλου (κενό = m) */ kickerSize?: "s" | "m" | "l"; subSize?: "s" | "m" | "l";
      /** τι έχει η ζώνη κάτω από τους τίτλους: προϊόντα προσφοράς (κενό) ή τίποτα — μόνο τα κείμενα και το κουμπί */ content?: "none" | "image";
      /** content = "image": έτοιμη εικόνα banner ανά συσκευή, πώς μπαίνει, ύψος πλαισίου και σύνδεσμος όλης της εικόνας */ image?: string; imageTablet?: string; imageMobile?: string; fit?: "cover" | "natural" | "contain"; height?: "s" | "m" | "l"; href?: string;
      /** συγκεκριμένα προϊόντα της προσφοράς για αυτή τη ζώνη, με τη σειρά τους· κενό = τα διαλέγει μόνη της η ζώνη */ productIds?: string[];
      /** σχέδιο banner για τα προϊόντα: «b:<id banner>» ή «t:<κλειδί έτοιμου προτύπου>»· κενό = απλές κάρτες προϊόντων */ design?: string;
      /** προϊόντα ανά σειρά: υπολογιστής 2–6, tablet 1–4, κινητό 1–2· κενό = του σχεδίου */ perRow?: number; perRowTablet?: number; perRowMobile?: 1 | 2;
      /** false = πάντα τα ίδια προϊόντα (μεγαλύτερη έκπτωση πρώτα)· αλλιώς αλλάζουν σε κάθε άνοιγμα της σελίδας */ rotate?: boolean })
  | (BlockBase & { type: "promo-landing"; landingId: string; landingTitle?: string })
  | (BlockBase & { type: "coupon"; code: string; text?: string })
  | (BlockBase & { type: "stores"; mode: "near" | "region"; region?: string; limit: number })
  // ---- νέα: προσφορές ----
  | (BlockBase & { type: "deal-hero"; source: "promotion" | "product"; promotionId?: string; promotionName?: string; productId?: string; endsAt?: string })
  | (BlockBase & { type: "promo-grid"; limit: number })
  | (BlockBase & { type: "countdown"; promotionId: string; promotionName?: string; body?: string; cta?: Cta })
  // ---- νέα: σελίδες ----
  | (BlockBase & { type: "steps"; items: { title: string; text: string }[] })
  | (BlockBase & { type: "contact"; phone?: boolean; email?: boolean; stores?: boolean; hours?: string })
  | (BlockBase & { type: "newsletter"; body?: string })
  | (BlockBase & { type: "guides"; mode: "auto" | "manual"; slugs?: string[]; limit?: number; /** κατηγορία του Blog (slug) ή "*" = όλο το Blog· χωρίς: οδηγοί αγοράς */ category?: string })
  | (BlockBase & { type: "services"; mode: "auto" | "manual"; slugs?: string[]; limit?: number })
  | (BlockBase & { type: "callout"; tone: "info" | "warning" | "success"; body: string; cta?: Cta });

export interface BrandStore {
  slug: string;
  name: string;
  /** wordmark shown in the hero and the strip (text until the official asset is licensed) */
  wordmark: string;
  /** optional official logo (Media library ή hotlink Brandfetch) — αν υπάρχει, αντικαθιστά το wordmark κειμένου */
  logo?: string;
  /** αναλογία πλάτος/ύψος του λογοτύπου μετά την αυτόματη περικοπή — για ομοιόμορφο μέγεθος σε όλες τις μάρκες */
  logoAspect?: number;
  /** επίσημο site της μάρκας — από εκεί προτείνεται το στυλ (Περιεχόμενο → Brand stores) */
  website?: string;
  tagline: string;
  theme: BrandTheme;
  hero: {
    kicker: string;
    title: string[];
    body: string;
    cta: { label: string; href: string };
    /** product whose cutout floats in the hero */
    productId: string;
    /** optional key visual behind everything (dimmed) */
    image?: string;
    video?: string;
  };
  blocks: BrandBlock[];
  /** Οι ΠΕΡΙΟΧΕΣ της σελίδας από πάνω προς τα κάτω (με στήλες), μαζί τα σταθερά κομμάτια της (BRAND_FIXED). Παλιές σελίδες δεν το έχουν: βλ. withRegions. */
  regions?: Region[];
  /** SEO */
  seo: { title: string; description: string };
}

const BLOCK_TYPES = new Set(["new-arrivals", "series", "offers", "story", "tech", "support", "video", "announcement", "usp", "banner", "products-auto", "categories", "faq", "text", "gallery", "cta", "ad", "promo-products", "promo-landing", "coupon", "stores", "deal-hero", "promo-grid", "countdown", "steps", "contact", "newsletter", "guides", "services", "callout"]);

/** Cheap structural validation for CMS payloads: returns a list of problems (empty = ok). */
export function validateBrandStore(s: BrandStore): string[] {
  const errs: string[] = [];
  if (!s.slug) errs.push("slug missing");
  if (!s.hero?.productId) errs.push("hero.productId missing");
  for (const k of ["bg", "bg2", "ink", "muted", "accent", "accentInk"] as const) if (!/^#([0-9a-f]{3}){1,2}$/i.test(s.theme?.[k] ?? "")) errs.push(`theme.${k} must be a hex colour`);
  s.blocks?.forEach((b, i) => {
    if (!BLOCK_TYPES.has(b.type)) errs.push(`blocks[${i}]: unknown type ${String((b as { type: string }).type)}`);
    if (!b.id) errs.push(`blocks[${i}]: id missing`);
    if ("productIds" in b && !Array.isArray(b.productIds)) errs.push(`blocks[${i}]: productIds must be an array`);
  });
  return errs;
}

/** Σταθερά κομμάτια της σελίδας μάρκας μέσα στις περιοχές της: μετακινούνται, δεν σβήνονται. */
export const BRAND_FIXED = { hero: "Hero", catalog: "Όλα τα προϊόντα της μάρκας" };
const LEGACY: Record<string, string> = { top: "Πάνω από το hero", main: "Κύρια ροή", bottom: "Πριν τον κατάλογο" };
const fixedRegion = (k: keyof typeof BRAND_FIXED): Region => ({ id: k, name: BRAND_FIXED[k], layout: "1", fixed: k });
/**
 * Η σελίδα με ΠΕΡΙΟΧΕΣ. Σελίδα φτιαγμένη πριν από τις περιοχές (τρεις ζώνες top/main/bottom γύρω από το hero) διαβάζεται ως
 * περιοχές με την ίδια σειρά και το ίδιο περιεχόμενο· στη βάση δεν αλλάζει τίποτα μέχρι την επόμενη αποθήκευσή της.
 */
export function withRegions(s: BrandStore): BrandStore {
  const blocks = Array.isArray(s.blocks) ? s.blocks : [];
  if (Array.isArray(s.regions) && s.regions.length) { const regions = cleanRegions(s.regions, BRAND_FIXED); return { ...s, regions, blocks: fitBlocks(regions, blocks) }; }
  const z = (b: BrandBlock) => (b.zone && b.zone in LEGACY ? b.zone : "main");
  const free = (k: string): Region[] => (k === "main" || blocks.some((b) => z(b) === k) ? [{ id: k, name: LEGACY[k], layout: "1" }] : []);
  return { ...s, regions: [...free("top"), fixedRegion("hero"), ...free("main"), ...free("bottom"), fixedRegion("catalog")], blocks: blocks.map((b) => ({ ...b, zone: `${z(b)}-0` })) };
}

export function blockActive(b: BrandBlock, now = new Date()): boolean {
  if (b.enabled === false) return false;
  if (b.schedule?.from && new Date(b.schedule.from) > now) return false;
  if (b.schedule?.to && new Date(b.schedule.to) < now) return false;
  return true;
}
