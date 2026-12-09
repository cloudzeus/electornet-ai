import type { HeroSlide } from "@/lib/data/types";
import { ELEMENT_ANIMS } from "@/lib/promo/banner-design";
import type { StickerParams } from "@/lib/stickers/model";
import { cleanHref } from "@/lib/href";

/**
 * Hero slides της αρχικής (CmsDocument «hero.slides»/«home»): ο τύπος του εγγράφου, τα αρχικά slides και οι καθαρές
 * συναρτήσεις επιλογής/ελέγχου — χωρίς βάση, ώστε να τρέχουν και στον επεξεργαστή (browser) και στα tests.
 * Ημερομηνίες: ημέρες ώρας Ελλάδας «YYYY-MM-DD», και τα δύο άκρα μετρούν.
 * «Μόνιμα»: εφεδρικά — βγαίνουν μόνο όταν δεν υπάρχει άλλο ενεργό slide, ώστε ο hero να μη μείνει ποτέ άδειος.
 */
export interface HeroLink { label: string; href: string }
export interface HeroSlideDoc {
  id: string;
  active: boolean;
  from: string | null;
  to: string | null;
  permanent: boolean;
  kicker: string;
  /** χρώμα απόχρωσης για το kicker και το κύριο κουμπί· χωρίς τιμή = το κίτρινο branding */
  accentColor?: string | null;
  title: string[];
  body: string;
  primary: HeroLink;
  secondary: HeroLink | null;
  bullets: string[];
  image: { url: string; alt: string };
  imageMobile: { url: string } | null;
  video: { url: string } | null;
  productId: string | null;
  /** slide «άρθρο του blog»: τίτλος, περίληψη, φωτογραφία, κατηγορία και λεπτά έρχονται από το άρθρο */
  postSlug?: string | null;
  /** μόνο τα αρχικά slides: έτοιμο cutout / σύνδεσμος χωρίς προϊόν της βάσης */
  cutout?: string | null;
  productHref?: string | null;
  /** ελεύθερα στοιχεία πάνω στο slide (βλ. HeroCanvasElement) */
  canvas?: HeroCanvasElement[];
  /** η καμπάνια (Campaign.id) στην οποία ανήκει το slide: φίλτρο στη λίστα και ημερομηνίες από εκείνη· χωρίς τιμή = κανενός */
  campaignId?: string | null;
  /** σταθερά μέρη που κρύφτηκαν από τη «Σχεδίαση»: το slide στήνεται τότε μόνο με ελεύθερα στοιχεία */
  hide?: HeroFixed[];
  /** χρώμα φόντου όλου του slide (#rrggbb)· χωρίς τιμή = το σκούρο μπλε με το πέπλο του hero */
  bgColor?: string | null;
}
/** Εικόνα ή βίντεο για μια ημέρα του πάνω δεξιά πλακιδίου — με προαιρετικό τίτλο και σύνδεσμο. */
export interface HeroDealMedia { url: string; kind: "image" | "video"; title?: string | null; href?: string | null }
/** Πάνω δεξιά πλακίδιο ανά ημέρα (ώρα Ελλάδας): προϊόν «Προσφορά ημέρας», άρθρο του blog ή εικόνα/βίντεο — ένα από τα τρία. */
export interface HeroDeal { day: string; productId?: string | null; postSlug?: string | null; media?: HeroDealMedia | null; /** πλακίδιο που σχεδιάστηκε ελεύθερα, όπως η «Σχεδίαση» ενός slide */ design?: HeroTileDesign | null }
/** Πλακίδιο δεξιά του hero σχεδιασμένο στον καμβά (ίδια στοιχεία με τα slides). `href`: όλο το πλακίδιο γίνεται σύνδεσμος. */
export interface HeroTileDesign { canvas: HeroCanvasElement[]; bgColor?: string | null; href?: string | null }
/** πλάτος σχεδίασης πλακιδίου (px): τα μεγέθη γραμμάτων γίνονται ποσοστό του, ώστε το πλακίδιο να δείχνει ίδιο σε κάθε πλάτος */
export const TILE_W = 420;
export interface HeroDoc {
  slides: HeroSlideDoc[];
  /** id του slide-προτύπου: κάθε νέο slide ξεκινά με τα δικά του στοιχεία «Σχεδίασης» στην ίδια θέση, και τα υπόλοιπα μπορούν να τα πάρουν με ένα κουμπί */
  templateId?: string;
  /** επιλογές «Προσφορά ημέρας»· χωρίς επιλογή για σήμερα → αυτόματα η μεγαλύτερη πραγματική έκπτωση */
  deals?: HeroDeal[];
  /** slugs των υπηρεσιών του πλακιδίου, με τη σειρά τους· κενό = οι πρώτες 4 */
  services?: string[];
  /** κάτω δεξιά: σχεδιασμένο πλακίδιο στη θέση της λίστας υπηρεσιών· χωρίς τιμή = η λίστα */
  servicesDesign?: HeroTileDesign;
  /** Προεπιλεγμένη ζώνη: τι δείχνει το hero όταν δεν τρέχει καμπάνια — ένα άρθρο του blog. Πρώτα το `postSlug` που
   *  διάλεξε ο διαχειριστής· αν λείπει ή αποσυρθεί, το νεότερο άρθρο της κατηγορίας `categorySlug`. */
  fallback?: { postSlug?: string | null; categorySlug?: string | null };
}
/** Η κατηγορία που τραβά η προεπιλεγμένη ζώνη όταν ο διαχειριστής δεν έχει ορίσει άλλη. */
export const DEFAULT_FALLBACK_CATEGORY = "odigoi-agoras";
/** Ό,τι χρειάζεται ο hero από ένα άρθρο του blog. */
export interface ArticleInfo { slug: string; title: string; excerpt: string; cover: string | null; minutes: number | null; category: string | null }
export interface SlideIssue { field: "title" | "image" | "primary" | "secondary" | "dates"; message: string }
/** Ό,τι χρειάζεται ο hero από ένα προϊόν του καταλόγου — η τιμή διαβάζεται τη στιγμή της προβολής */
export interface ProductInfo { title: string; slug: string; cutout: string | null; /** η φωτογραφία του καταλόγου· αν είναι ίδια με το `cutout`, το προϊόν δεν έχει φωτογραφία χωρίς φόντο */ photo?: string | null; price: number | null; /** αρχική τιμή, όταν το προϊόν είναι σε προσφορά (φαίνεται διαγραμμένη) */ wasPrice?: number | null }

/**
 * Ελεύθερος καμβάς πάνω στο slide: στοιχεία που προσθέτει ο διαχειριστής (κείμενο/εικόνα/βίντεο/sticker), με δική τους
 * θέση, μέγεθος, περιστροφή, γραμματοσειρά/χρώμα και κίνηση. Όσα στοιχεία θέλει — χωρίς όριο πλήθους. Η θέση/κλίμακα
 * ακολουθούν το ίδιο % σύστημα με το `BannerFree` (lib/promo/banner-design.ts) και η κίνηση το ίδιο `ELEMENT_ANIMS` —
 * ίδιος μηχανισμός, γενικευμένος να δουλεύει και στις 3 ζώνες του hero.
 */
export const HERO_FIXED = [["kicker", "Ετικέτα"], ["title", "Μεγάλος τίτλος"], ["body", "Κείμενο ή τιμή"], ["buttons", "Κουμπιά"], ["bullets", "Σημεία κάτω"]] as const;
export type HeroFixed = (typeof HERO_FIXED)[number][0];
export type CanvasKind = "text" | "image" | "video" | "sticker" | "button" | "area" | "products";
/** Slider προϊόντων στον καμβά: όσα προϊόντα δείχνει το πολύ, και ένα προϊόν του όπως το βλέπει ο πελάτης (λύνεται στη στιγμή, δεν αποθηκεύεται). */
export const MAX_SLIDER_PRODUCTS = 8;
export interface SliderProduct { id: string; title: string; href: string; image: string | null; cutout: boolean; price: number | null; wasPrice?: number | null }
/** Τα προϊόντα του slider με τη σειρά τους και τα τωρινά στοιχεία του καταλόγου· όποιο δεν υπάρχει πια, φεύγει. */
export const sliderProducts = (ids: string[], infos: Record<string, ProductInfo>): SliderProduct[] => ids.flatMap((id) => { const p = infos[id]; return p ? [{ id, title: p.title, href: `/proion/${p.slug}`, image: p.cutout ?? p.photo ?? null, cutout: !!p.cutout && p.cutout !== p.photo, price: p.price, wasPrice: p.wasPrice ?? null }] : []; });
/** Σχήματα της «Περιοχής φόντου» και το CSS τους (γωνίες ή κόψιμο). */
export const AREA_SHAPES = [["rect", "Ορθογώνιο"], ["circle", "Κύκλος / οβάλ"], ["arch", "Αψίδα"], ["slant-r", "Λοξό δεξιά"], ["slant-l", "Λοξό αριστερά"]] as const;
export type AreaShape = (typeof AREA_SHAPES)[number][0];
export const AREA_CSS: Record<AreaShape, Record<string, string>> = { rect: {}, circle: { borderRadius: "50%" }, arch: { borderRadius: "999px 999px 0 0" }, "slant-r": { clipPath: "polygon(0 0, 100% 0, 78% 100%, 0 100%)" }, "slant-l": { clipPath: "polygon(22% 0, 100% 0, 100% 100%, 0 100%)" } };
export const CANVAS_FONTS = [
  { key: "sans", label: "Manrope (προεπιλογή)", css: "var(--font-manrope), Arial, sans-serif" },
  { key: "serif", label: "Georgia", css: "Georgia, 'Times New Roman', serif" },
  { key: "didot", label: "GFS Didot (κλασική, διακοσμητική)", css: "var(--font-gfs-didot), Georgia, serif" },
  { key: "slab", label: "Roboto Slab (έντονη, για προσφορές)", css: "var(--font-roboto-slab), Georgia, serif" },
  { key: "condensed", label: "Fira Condensed (στενή, πολύ κείμενο)", css: "var(--font-fira-condensed), Arial, sans-serif" },
  { key: "syne", label: "Syne (μοντέρνα, έντονη)", css: "var(--font-syne), Arial, sans-serif" },
  { key: "ubuntu", label: "Ubuntu", css: "var(--font-ubuntu), Arial, sans-serif" },
  { key: "comfortaa", label: "Comfortaa (στρογγυλή, φιλική)", css: "var(--font-comfortaa), Arial, sans-serif" },
  { key: "mono", label: "JetBrains Mono (τεχνολογική)", css: "var(--font-jetbrains), ui-monospace, monospace" },
] as const;
export type CanvasFont = (typeof CANVAS_FONTS)[number]["key"];
export interface HeroCanvasElement {
  id: string;
  kind: CanvasKind;
  /** κείμενο (text/sticker/button) ή URL από τη βιβλιοθήκη μέσων (image/video) */
  content: string;
  /** button μόνο: πού οδηγεί — σελίδα του site (/…) ή https://… */
  href?: string;
  /** κέντρο του στοιχείου, % του σταδίου· −150…250 ώστε να βγαίνει κι από το κουτί του (όπως BannerFree) */
  x: number;
  y: number;
  /** κλίμακα μεγέθους, 0,05…12 (1 = κανονικό· μια εικόνα σε όλο το πλάτος θέλει περίπου 4,5) */
  s: number;
  /** περιστροφή σε μοίρες, −180…180 */
  rot: number;
  /** στρώση (μεγαλύτερο = πιο μπροστά)· −50…999 — αρνητικό ώστε να μπορεί να περάσει και πίσω από τον σταθερό τίτλο/κείμενο του slide (z-10) */
  z: number;
  /** text/button μόνο */
  font?: CanvasFont;
  size?: number;
  weight?: 400 | 800;
  italic?: boolean;
  align?: "left" | "center" | "right";
  color?: string;
  /** κλειδί του ELEMENT_ANIMS (κίνηση σε βρόχο)· χωρίς = ακίνητο */
  anim?: string;
  /** μόνο text: εφέ εμφάνισης με το που φανεί το slide (δεν επαναλαμβάνεται σε βρόχο) */
  reveal?: "typewriter";
  /** μόνο text: πλάτος του πλαισίου μέσα στο οποίο «ζει» και τυλίγεται το κείμενο, % του σταδίου· χωρίς τιμή = αυτόματο */
  w?: number;
  /** text: χρώμα φόντου πίσω από το κείμενο (σαν ετικέτα)· button: χρώμα του κουμπιού. Χωρίς τιμή = χωρίς φόντο / κίτρινο */
  bg?: string;
  /** μόνο text: απόσταση γραμμάτων σε em (−0,05…0,4), ύψος γραμμής (0,8…2), όλα κεφαλαία */
  ls?: number;
  lh?: number;
  upper?: boolean;
  /** image: περικοπή. `ar` = πλάτος/ύψος του πλαισίου, x/y = ποιο σημείο της φωτογραφίας μένει στο κέντρο (0…100 %), zoom 1…12. Χωρίς τιμή = ολόκληρη, στις αναλογίες της */
  crop?: { ar: number; x: number; y: number; zoom: number };
  /** διαφάνεια όλου του στοιχείου, 0,05…1· χωρίς τιμή = αδιαφανές (όπως στο περιοδικό) */
  opacity?: number;
  /** σκιά που ακολουθεί το σχήμα του στοιχείου: 1 απαλή, 2 μέτρια, 3 έντονη */
  shadow?: 1 | 2 | 3;
  /** στρογγυλεμένες γωνίες σε px (0…120)· χωρίς τιμή = ό,τι έχει από μόνο του το είδος */
  radius?: number;
  /** area μόνο: ύψος σε % του καμβά (το πλάτος είναι το `w`), επανάληψη της εικόνας (χωρίς τιμή = μία φορά, γεμίζει την περιοχή), μέγεθος ενός αντιγράφου σε % της περιοχής, σχήμα */
  h?: number;
  repeat?: "x" | "y" | "xy";
  tile?: number;
  shape?: AreaShape;
  /** περίγραμμα: χρώμα και πάχος σε px (1…20)· χωρίς χρώμα = χωρίς περίγραμμα */
  borderColor?: string;
  borderW?: number;
  /** κλειδωμένο: δεν σέρνεται, δεν αλλάζει μέγεθος/περιστροφή με το ποντίκι και δεν σβήνει με Delete */
  locked?: boolean;
  /** image: καθρέφτισμα αριστερά-δεξιά */
  flip?: boolean;
  /** image: η φωτογραφία είναι ήδη χωρίς φόντο (διαφάνεια) */
  cutout?: boolean;
  /** image: λευκή κάρτα πίσω από την εικόνα· χωρίς τιμή = μόνο σε φωτογραφία προϊόντος που έχει ακόμη το φόντο της */
  frame?: boolean;
  /** image από προϊόν καταλόγου (για το κουμπί «Αφαίρεση φόντου» ειδικά για προϊόντα) */
  productId?: string;
  /** text: γράφει στοιχείο προϊόντος (μάρκα / όνομα / τιμή) — `factOf` = id του προϊόντος· με «Άλλαξε προϊόν» ξαναγράφεται */
  factOf?: string;
  fact?: "brand" | "title" | "price";
  /** image: id του αρχείου στη βιβλιοθήκη μέσων (για το κουμπί «Αφαίρεση φόντου») */
  assetId?: string;
  /** sticker: κλειδί από τη συλλογή stickers (/admin/stickers) */
  stickerKey?: string;
  /** sticker: ο σχεδιασμός του — λυμένο στη στιγμή (δεν αποθηκεύεται, γεμίζει το toHeroSlide/ο editor από το κλειδί) */
  stickerParams?: StickerParams;
  /** products: ποια προϊόντα του καταλόγου εναλλάσσονται (με τη σειρά) και κάθε πόσα δευτερόλεπτα (2…15) */
  productIds?: string[];
  interval?: number;
  /** products: μορφή κάρτας· χωρίς τιμή = ημιδιάφανη για σκούρο φόντο, «white» = λευκή με σκούρα γράμματα */
  card?: "white";
  /** products: τα προϊόντα λυμένα στη στιγμή (δεν αποθηκεύεται, γεμίζει το toHeroSlide ώστε η τιμή να είναι πάντα η τωρινή) */
  products?: SliderProduct[];
  /** παράκαμψη για το κινητό (κάτω από το breakpoint @md) — ό,τι δεν δίνεται κληρονομεί την τιμή του desktop από πάνω */
  mobile?: { x?: number; y?: number; s?: number; rot?: number; w?: number; /** κείμενο/κουμπί: δικό του μέγεθος γραμμάτων στη συσκευή */ size?: number };
  /** δική του θέση σε tablet (banners): όπως το mobile, πάνω στη βάση του υπολογιστή. Κενό = ακολουθεί τον υπολογιστή. */
  tablet?: { x?: number; y?: number; s?: number; rot?: number; w?: number; /** κείμενο/κουμπί: δικό του μέγεθος γραμμάτων στη συσκευή */ size?: number };
}
const CANVAS_KINDS: CanvasKind[] = ["text", "image", "video", "sticker", "button", "area", "products"];

/** Μπαίνει λευκή κάρτα πίσω από την εικόνα; Εικόνες της βιβλιοθήκης (PNG/SVG με διαφάνεια) μένουν όπως είναι. */
/** drop-shadow και όχι box-shadow: ακολουθεί το περίγραμμα μιας διαφανούς εικόνας, όχι το κουτί της */
export const CANVAS_SHADOWS = { 1: "drop-shadow(0 4px 8px rgba(0,0,0,.25))", 2: "drop-shadow(0 10px 18px rgba(0,0,0,.35))", 3: "drop-shadow(0 18px 30px rgba(0,0,0,.5))" } as const;
/** Η περικοπή που αφήνει μέσα στο πλαίσιο ακριβώς το ορθογώνιο (bx,by,bw,bh) μιας εικόνας W×H — π.χ. το σχέδιο χωρίς το διάφανο κενό γύρω του.
 * Ταιριάζει με το rendering: object-fit cover, object-position και transform-origin στο ίδιο x/y, scale = zoom. */
export function cropToRect(W: number, H: number, bx: number, by: number, bw: number, bh: number): NonNullable<HeroCanvasElement["crop"]> {
  const ar = bw / bh;
  return { ar, zoom: Math.min(W, ar * H) / bw, x: W > bw ? (bx / (W - bw)) * 100 : 50, y: H > bh ? (by / (H - bh)) * 100 : 50 };
}
/** Πλάτος του πλαισίου μιας εικόνας σε cqi (= % του πλάτους του σταδίου) για αναλογία ar, πριν την κλίμακα s. Κοινό με το rendering. */
export const canvasImageW = (ar: number) => Math.round(Math.min(22, 29.33 * ar) * 100) / 100;
export const canvasFramed = (el: HeroCanvasElement) => el.kind === "image" && (el.frame ?? (!!el.productId && !el.cutout));

/** Το στοιχείο με τις τιμές του κινητού (όπου δόθηκαν) πάνω στη desktop βάση — ίδιο αντικείμενο αν device==="desktop" ή χωρίς mobile. */
export type CanvasDevice = "desktop" | "tablet" | "mobile";
export function canvasElFor(el: HeroCanvasElement, device: CanvasDevice): HeroCanvasElement {
  const o = device === "desktop" ? undefined : el[device];
  if (!o) return el;
  const { x, y, s, rot, w, size } = o;
  return { ...el, ...(x !== undefined ? { x } : {}), ...(y !== undefined ? { y } : {}), ...(s !== undefined ? { s } : {}), ...(rot !== undefined ? { rot } : {}), ...(w !== undefined ? { w } : {}), ...(size !== undefined ? { size } : {}) };
}

/** Πώς αποθηκεύεται μια αλλαγή x/y/s/rot/w: desktop → στα βασικά πεδία, mobile → μέσα στο el.mobile (χωρίς να αγγίξει τα desktop). */
export const patchCanvasEl = (base: HeroCanvasElement, device: CanvasDevice, patch: Partial<Pick<HeroCanvasElement, "x" | "y" | "s" | "rot" | "w" | "size">>): HeroCanvasElement =>
  device === "desktop" ? { ...base, ...patch } : { ...base, [device]: { ...base[device], ...patch } };

export const MAX_SLIDES = 24; // 12 γέμιζε με ληγμένα/ανενεργά και έκρυβε το «Νέο slide»

const none = { imageMobile: null, video: null, productId: null, from: null, to: null } as const;
export const DEFAULT_HERO_DOC: HeroDoc = {
  slides: [
    {
      ...none, id: "summer-clima", active: true, permanent: false, to: "2026-09-30",
      kicker: "Καλοκαίρι 2026 · κλιματισμός", title: ["Δροσιά", "που δεν καίει", "ρεύμα"],
      body: "Inverter έως A+++, τοποθέτηση από πιστοποιημένο τεχνικό του καταστήματος της γειτονιάς σου, άτοκες δόσεις με κάρτα.",
      primary: { label: "Δες τα 186 μοντέλα", href: "/k/klimatismos/air-condition" }, secondary: { label: "Υπολόγισε BTU", href: "/blog/epilogi-klimatistikou" },
      bullets: ["Παράδοση με ραντεβού", "Εγκατάσταση", "Εγγύηση έως 5 έτη"],
      image: { url: "/img/hero-clima.jpg", alt: "Δροσερό σαλόνι με κλιματιστικό inverter" }, video: { url: "/video/hero-clima.mp4" },
      cutout: "/img/cutouts/r-152092-0.webp", productHref: "/proion/inventor-veri-vero-18wfi-klimatistiko",
    },
    {
      ...none, id: "back-to-school", active: true, permanent: false, to: "2026-09-30",
      kicker: "Σεπτέμβριος · computing", title: ["Laptop", "για κάθε", "σχολή"],
      body: "Από 399 €, με δωρεάν τσάντα και εγκατάσταση Office από το κατάστημα.",
      primary: { label: "Δες τα 154 μοντέλα", href: "/k/computing/laptops" }, secondary: { label: "Οδηγός επιλογής", href: "/blog/k/odigoi-agoras" },
      bullets: ["Παραλαβή σε 2 ώρες", "Άτοκες δόσεις", "Επίσημη εγγύηση"],
      image: { url: "/img/hero-laptop.jpg", alt: "Φοιτήτρια με laptop στο γραφείο της" },
      cutout: "/img/cutouts/r-157206-0.webp", productHref: "/proion/apple-mdhe4gr-a-midnight",
    },
    {
      ...none, id: "renew", active: true, permanent: true,
      kicker: "Euronics Renew", title: ["Refurbished", "με 2 χρόνια", "εγγύηση"],
      body: "Έλεγχος 60 σημείων, μπαταρία ≥85%, Grade A/B με σαφή περιγραφή.",
      primary: { label: "Δες τα Renew", href: "/renew" }, secondary: { label: "Τι είναι το Renew", href: "/renew" },
      bullets: ["2 έτη εγγύηση", "Επιστροφή σε 14 ημέρες", "Δόσεις"],
      image: { url: "/img/hero-renew.jpg", alt: "Refurbished smartphone στο χέρι" },
      cutout: "/img/cutouts/r-146037-0.webp", productHref: "/renew",
    },
  ],
};

/** Η ημέρα στην Ελλάδα για μια στιγμή (ο server τρέχει σε UTC). */
export const athensDay = (now: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Athens", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
const inDates = (s: HeroSlideDoc, day: string) => (!s.from || day >= s.from) && (!s.to || day <= s.to);

/** Τα slides που βλέπει ο επισκέπτης τώρα: ενεργά εντός ημερομηνιών → αλλιώς τα μόνιμα → αλλιώς τα αρχικά. */
export function ownSlides(doc: HeroDoc | null, now: Date): HeroSlideDoc[] {
  const d = doc ?? DEFAULT_HERO_DOC;
  const day = athensDay(now);
  const live = d.slides.filter((s) => s.active && !isBlankSlide(s) && !s.permanent && inDates(s, day));
  return live.length ? live : d.slides.filter((s) => s.active && !isBlankSlide(s) && s.permanent);
}
export function pickSlides(doc: HeroDoc | null, now: Date): HeroSlideDoc[] {
  const own = ownSlides(doc, now);
  if (own.length) return own;
  return doc ? pickSlides(null, now) : [];
}

/** Ο τίτλος ενός άρθρου σε έως 3 ισορροπημένες γραμμές, για τον μεγάλο τίτλο του hero. */
export function titleLines(title: string, lines = 3): string[] {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return words;
  const n = Math.min(lines, words.length);
  const per = Math.ceil(words.length / n);
  const out: string[] = [];
  for (let i = 0; i < words.length; i += per) out.push(words.slice(i, i + per).join(" "));
  return out.slice(0, lines);
}

/** Slide εγγράφου «άρθρο» → ό,τι λείπει το συμπληρώνει το άρθρο· ό,τι έγραψε ο διαχειριστής υπερισχύει. */
/** «1 λεπτό» / «6 λεπτά» — ο χρόνος ανάγνωσης του άρθρου, όπως τον δείχνουν το hero και το πλακίδιο. */
export const readTime = (m: number | null) => (m ? `${m} ${m === 1 ? "λεπτό" : "λεπτά"}` : null);

export function withArticle(s: HeroSlideDoc, a: ArticleInfo): HeroSlideDoc {
  const href = `/blog/${a.slug}`;
  const read = readTime(a.minutes);
  return {
    ...s,
    kicker: s.kicker || [a.category, read].filter(Boolean).join(" · ") || "Από το blog",
    title: s.title.filter((t) => t.trim()).length ? s.title : titleLines(a.title),
    body: s.body || a.excerpt,
    primary: s.primary.label && s.primary.href ? s.primary : { label: "Διάβασε το άρθρο", href },
    image: { url: s.image.url || a.cover || "", alt: s.image.alt || a.title },
  };
}

/** Η επιλογή του διαχειριστή για σήμερα — προϊόν, άρθρο ή μέσο (ή null → αυτόματη επιλογή προσφοράς). */
export function dealFor(doc: HeroDoc | null, now: Date): HeroDeal | null {
  const day = athensDay(now);
  return doc?.deals?.find((d) => d.day === day) ?? null;
}

/** 23:59:59 ώρας Ελλάδας της ημέρας, ως ISO (UTC) — η πραγματική λήξη για το countdown. */
export function endOfAthensDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, 23, 59, 59));
  const off = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Athens", timeZoneName: "shortOffset" }).formatToParts(guess).find((x) => x.type === "timeZoneName")?.value ?? "GMT+2";
  const hours = Number(off.replace("GMT", "")) || 0;
  return new Date(guess.getTime() - hours * 3600_000).toISOString();
}

const dm = (day: string) => `${+day.slice(8, 10)}/${+day.slice(5, 7)}`;
export type SlideTone = "live" | "soon" | "ended" | "permanent" | "off";
export function slideStatus(s: HeroSlideDoc, now: Date): { tone: SlideTone; label: string } {
  if (!s.active) return { tone: "off", label: "Ανενεργό" };
  if (s.permanent) return { tone: "permanent", label: "Μόνιμο" };
  const day = athensDay(now);
  if (s.from && day < s.from) return { tone: "soon", label: `Από ${dm(s.from)}` };
  if (s.to && day > s.to) return { tone: "ended", label: `Έληξε ${dm(s.to)}` };
  return { tone: "live", label: s.to ? `Ενεργό έως ${dm(s.to)}` : "Ενεργό τώρα" };
}

const HREF = /^(\/(?!\/)|https:\/\/)/;
export function validateSlide(s: HeroSlideDoc): SlideIssue[] {
  const out: SlideIssue[] = [];
  // slide άρθρου: τίτλο, περίληψη, φωτογραφία και σύνδεσμο τα δίνει το ίδιο το άρθρο — μόνο οι ημερομηνίες ελέγχονται
  if (s.postSlug) return s.from && s.to && s.to < s.from ? [{ field: "dates", message: "Η τελευταία ημέρα είναι πριν από την πρώτη." }] : [];
  const hid = (k: HeroFixed) => !!s.hide?.includes(k);
  if (!hid("title") && !s.title.some((t) => t.trim())) out.push({ field: "title", message: "Γράψε τουλάχιστον μία γραμμή στον μεγάλο τίτλο." });
  // slide σχεδιασμένο με δικά του στοιχεία («Σχεδίαση») στέκει και χωρίς φωτογραφία φόντου
  if (!s.image.url) { if (!s.canvas?.length) out.push({ field: "image", message: "Διάλεξε φωτογραφία από τη βιβλιοθήκη." }); }
  else if (!s.image.alt.trim()) out.push({ field: "image", message: "Γράψε τι δείχνει η φωτογραφία (για χρήστες με αναγνώστη οθόνης και για τη Google)." });
  if (hid("buttons")) { /* κρυμμένα κουμπιά: δεν ζητάμε κείμενο και σύνδεσμο */ }
  else if (!s.primary.label.trim() || !s.primary.href.trim()) out.push({ field: "primary", message: "Το κύριο κουμπί θέλει κείμενο και σύνδεσμο." });
  else if (!HREF.test(s.primary.href.trim())) out.push({ field: "primary", message: "Ο σύνδεσμος ξεκινά με / (σελίδα του site) ή https://." });
  if (!hid("buttons") && s.secondary && (!s.secondary.label.trim() || !HREF.test(s.secondary.href.trim()))) out.push({ field: "secondary", message: "Το δεύτερο κουμπί θέλει κείμενο και σύνδεσμο που ξεκινά με / ή https:// — ή άφησε και τα δύο κενά." });
  if (s.from && s.to && s.to < s.from) out.push({ field: "dates", message: "Η τελευταία ημέρα είναι πριν από την πρώτη." });
  return out;
}

/** Τα κείμενα ενός slide που διορθώνονται από την οθόνη κατάστασης καμπάνιας (χωρίς εικόνα, ημερομηνίες, καμβά). */
export type SlideText = Pick<HeroSlideDoc, "kicker" | "title" | "body" | "primary">;
/** Αλλάζει μόνο τα κείμενα ΕΝΟΣ slide, με τα ίδια όρια του normalizeDoc· τα υπόλοιπα slides και πεδία μένουν όπως είναι. */
export const patchSlideText = (doc: HeroDoc, id: string, t: SlideText): HeroDoc => ({
  ...doc,
  slides: doc.slides.map((s) => (s.id === id ? { ...s, kicker: str(t.kicker, 60), title: t.title.map((x) => str(x, 40)).filter(Boolean).slice(0, 3), body: str(t.body, 300), primary: { label: str(t.primary.label, 60), href: str(t.primary.href, 300) } } : s)),
});

/** Λάθη ανά slide — μόνο για τα ενεργά (τα ανενεργά μπορούν να μείνουν μισοτελειωμένα). */
/** Άδειο slide: μόλις φτιάχτηκε και δεν έχει τίποτα. Δεν μπλοκάρει τη δημοσίευση και δεν βγαίνει στο site. */
export const isBlankSlide = (s: HeroSlideDoc) => !s.postSlug && !s.title.some(Boolean) && !s.image.url && !s.canvas?.length && !s.body && !s.kicker;
export function validateDoc(d: HeroDoc): Record<string, SlideIssue[]> {
  const out: Record<string, SlideIssue[]> = {};
  for (const s of d.slides) { if (!s.active || isBlankSlide(s)) continue; const v = validateSlide(s); if (v.length) out[s.id] = v; }
  return out;
}

/** Το στήσιμο ενός slide-προτύπου για άλλο slide: ίδια ελεύθερα στοιχεία στην ίδια θέση (με δικά τους id), ίδια σβησμένα σταθερά μέρη, ίδιο φόντο. Κείμενα, φωτογραφία και ημερομηνίες του slide δεν αγγίζονται. */
export const templateLayout = (t: HeroSlideDoc): Pick<HeroSlideDoc, "canvas" | "hide" | "bgColor"> => ({
  canvas: (t.canvas ?? []).map((e) => ({ ...structuredClone(e), id: `c-${Math.random().toString(36).slice(2, 10)}` })),
  hide: t.hide?.length ? [...t.hide] : undefined,
  bgColor: t.bgColor ?? undefined,
});

export const newSlideId = () => `s-${Math.random().toString(36).slice(2, 10)}`;
export const emptySlide = (): HeroSlideDoc => ({
  id: newSlideId(), active: true, from: null, to: null, permanent: false,
  kicker: "", title: [""], body: "", primary: { label: "", href: "" }, secondary: null, bullets: [],
  image: { url: "", alt: "" }, imageMobile: null, video: null, productId: null, postSlug: null,
});

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const link = (v: unknown): HeroLink | null => { const o = obj(v); const label = str(o.label, 60), href = str(o.href, 300); return label || href ? { label, href } : null; };
const url = (v: unknown) => { const u = str(obj(v).url, 500); return u ? { url: u } : null; };

const clamp = (v: unknown, lo: number, hi: number, d: number) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : d);
const CANVAS_HEX = /^#[0-9a-f]{6}$/i;
/** Μόνο γνωστά/έγκυρα στοιχεία του καμβά, τιμές μέσα σε όρια — ό,τι δεν βγάζει νόημα πετιέται σιωπηλά. Χωρίς όριο πλήθους. */
export function normalizeCanvas(v: unknown): HeroCanvasElement[] {
  if (!Array.isArray(v)) return [];
  const out: HeroCanvasElement[] = [];
  for (const raw of v) {
    const o = (raw ?? {}) as Partial<HeroCanvasElement>;
    if (!CANVAS_KINDS.includes(o.kind as CanvasKind)) continue;
    const stickerKey = o.kind === "sticker" ? str(o.stickerKey, 80) : "";
    if (o.kind === "sticker" && (!stickerKey || !/^[a-z0-9-]+$/.test(stickerKey))) continue;
    const content = o.kind === "sticker" ? stickerKey : str(o.content, o.kind === "text" || o.kind === "button" ? 120 : 500);
    // περιοχή φόντου: στέκει και μόνο με χρώμα, χωρίς εικόνα
    const productIds = o.kind === "products" && Array.isArray(o.productIds) ? [...new Set(o.productIds.filter((x): x is string => typeof x === "string" && !!x).map((x) => str(x, 60)))].slice(0, MAX_SLIDER_PRODUCTS) : [];
    if (o.kind === "products" && !productIds.length) continue;
    if (!content && o.kind !== "area" && o.kind !== "products") continue;
    if ((o.kind === "image" || o.kind === "video" || (o.kind === "area" && content)) && !HREF.test(content)) continue;
    const href = o.kind === "button" ? str(o.href, 300) : "";
    if (o.kind === "button" && (!href || !HREF.test(href))) continue;
    out.push({
      id: str(o.id, 40) || newSlideId(),
      kind: o.kind as CanvasKind,
      content,
      ...(o.kind === "sticker" ? { stickerKey } : {}),
      ...(o.kind === "button" ? { href } : {}),
      ...(o.kind === "products" ? { productIds, interval: Math.round(clamp(o.interval, 2, 15, 4)), ...(o.card === "white" ? { card: "white" as const } : {}) } : {}),
      x: Math.round(clamp(o.x, -150, 250, 50) * 10) / 10,
      y: Math.round(clamp(o.y, -150, 250, 50) * 10) / 10,
      s: Math.round(clamp(o.s, 0.05, 12, 1) * 100) / 100,
      rot: Math.round(clamp(o.rot, -180, 180, 0)),
      z: Math.round(clamp(o.z, -50, 999, 0)),
      ...(CANVAS_FONTS.some((f) => f.key === o.font) ? { font: o.font } : {}),
      ...(Number.isFinite(Number(o.size)) ? { size: Math.round(clamp(o.size, 10, 96, 16)) } : {}),
      ...(o.weight === 400 || o.weight === 800 ? { weight: o.weight } : {}),
      ...(o.italic === true ? { italic: true } : {}),
      ...(o.align === "left" || o.align === "center" || o.align === "right" ? { align: o.align } : {}),
      ...(typeof o.color === "string" && CANVAS_HEX.test(o.color) ? { color: o.color.toLowerCase() } : {}),
      ...(typeof o.anim === "string" && o.anim in ELEMENT_ANIMS ? { anim: o.anim } : {}),
      ...(o.kind === "text" && o.reveal === "typewriter" ? { reveal: "typewriter" as const } : {}),
      ...(o.kind === "text" && Number.isFinite(Number(o.w)) ? { w: Math.round(clamp(o.w, 10, 100, 40)) } : {}),
      ...(o.kind === "area" ? { w: Math.round(clamp(o.w, 2, 300, 100)), h: Math.round(clamp(o.h, 2, 300, 100)) } : {}),
      ...(o.kind === "area" && (o.repeat === "x" || o.repeat === "y" || o.repeat === "xy") ? { repeat: o.repeat, tile: Math.round(clamp(o.tile, 2, 100, 25)) } : {}),
      ...(o.kind === "area" && AREA_SHAPES.some(([k]) => k === o.shape && k !== "rect") ? { shape: o.shape } : {}),
      ...((o.kind === "text" || o.kind === "button" || o.kind === "area") && typeof o.bg === "string" && CANVAS_HEX.test(o.bg) ? { bg: o.bg.toLowerCase() } : {}),
      ...(o.kind === "text" && Number.isFinite(Number(o.ls)) && Number(o.ls) !== 0 ? { ls: Math.round(clamp(o.ls, -0.05, 0.4, 0) * 100) / 100 } : {}),
      ...(o.kind === "text" && Number.isFinite(Number(o.lh)) ? { lh: Math.round(clamp(o.lh, 0.8, 2, 1.15) * 100) / 100 } : {}),
      ...(o.kind === "text" && o.upper === true ? { upper: true } : {}),
      ...(() => {
        const c = obj(o.crop) as Record<string, unknown>;
        return (o.kind === "image" || o.kind === "area") && Number.isFinite(Number(c.ar)) ? { crop: { ar: Math.round(clamp(c.ar, 0.1, 10, 1) * 1000) / 1000, x: Math.round(clamp(c.x, 0, 100, 50) * 10) / 10, y: Math.round(clamp(c.y, 0, 100, 50) * 10) / 10, zoom: Math.round(clamp(c.zoom, 1, 12, 1) * 100) / 100 } } : {};
      })(),
      ...(Number.isFinite(Number(o.opacity)) && clamp(o.opacity, 0.05, 1, 1) < 1 ? { opacity: Math.round(clamp(o.opacity, 0.05, 1, 1) * 100) / 100 } : {}),
      ...(o.shadow === 1 || o.shadow === 2 || o.shadow === 3 ? { shadow: o.shadow } : {}),
      ...(Number.isFinite(Number(o.radius)) ? { radius: Math.round(clamp(o.radius, 0, 120, 0)) } : {}),
      ...(typeof o.borderColor === "string" && CANVAS_HEX.test(o.borderColor) ? { borderColor: o.borderColor.toLowerCase(), borderW: Math.round(clamp(o.borderW, 1, 20, 2)) } : {}),
      ...(o.locked === true ? { locked: true } : {}),
      ...(o.kind === "image" && o.flip === true ? { flip: true } : {}),
      ...(o.kind === "image" && o.cutout === true ? { cutout: true } : {}),
      ...(o.kind === "image" && typeof o.frame === "boolean" ? { frame: o.frame } : {}),
      ...(o.kind === "image" && typeof o.assetId === "string" && o.assetId ? { assetId: str(o.assetId, 40) } : {}),
      ...(o.kind === "image" && typeof o.productId === "string" && o.productId ? { productId: str(o.productId, 60) } : {}),
      ...(o.kind === "text" && typeof o.factOf === "string" && o.factOf && (o.fact === "brand" || o.fact === "title" || o.fact === "price") ? { factOf: str(o.factOf, 60), fact: o.fact } : {}),
      ...(["mobile", "tablet"] as const).reduce<Pick<HeroCanvasElement, "mobile" | "tablet">>((acc, dev) => {
        const m = obj(o[dev]) as Partial<Record<"x" | "y" | "s" | "rot" | "w" | "size", unknown>>;
        const mobile: NonNullable<HeroCanvasElement["mobile"]> = {};
        if (Number.isFinite(Number(m.x))) mobile.x = Math.round(clamp(m.x, -150, 250, 50) * 10) / 10;
        if (Number.isFinite(Number(m.y))) mobile.y = Math.round(clamp(m.y, -150, 250, 50) * 10) / 10;
        if (Number.isFinite(Number(m.s))) mobile.s = Math.round(clamp(m.s, 0.05, 12, 1) * 100) / 100;
        if (Number.isFinite(Number(m.rot))) mobile.rot = Math.round(clamp(m.rot, -180, 180, 0));
        if (o.kind === "text" && Number.isFinite(Number(m.w))) mobile.w = Math.round(clamp(m.w, 10, 100, 40));
        if ((o.kind === "text" || o.kind === "button") && Number.isFinite(Number(m.size))) mobile.size = Math.round(clamp(m.size, 10, 96, 16));
        return Object.keys(mobile).length ? { ...acc, [dev]: mobile } : acc;
      }, {}),
    });
  }
  return out;
}

/** Καθαρισμός εισόδου από τον browser πριν μπει στη βάση: σχήμα, μήκη, όρια. */
/** Σχεδιασμένο πλακίδιο· χωρίς κανένα στοιχείο δεν υπάρχει (null). */
export function normalizeTile(v: unknown): HeroTileDesign | null {
  const o = (v ?? {}) as Record<string, unknown>, canvas = normalizeCanvas(o.canvas);
  if (!canvas.length) return null;
  const href = typeof o.href === "string" ? o.href.trim().slice(0, 300) : "";
  return { canvas, ...(typeof o.bgColor === "string" && CANVAS_HEX.test(o.bgColor) ? { bgColor: o.bgColor.toLowerCase() } : {}), ...(href && HREF.test(href) ? { href } : {}) };
}
/** τα stickers ενός πλακιδίου με το σχέδιό τους (όπως το `toHeroSlide` για τα slides) */
export const tileWithStickers = (d: HeroTileDesign, stickers?: Record<string, StickerParams>): HeroTileDesign => ({ ...d, canvas: d.canvas.map((el) => (el.kind === "sticker" && el.stickerKey ? { ...el, stickerParams: stickers?.[el.stickerKey] ?? el.stickerParams } : el)) });

export function normalizeDoc(input: unknown): HeroDoc {
  const raw = obj(input).slides;
  const slides = (Array.isArray(raw) ? raw : []).slice(0, MAX_SLIDES).map((x): HeroSlideDoc => {
    const s = obj(x), img = obj(s.image), permanent = s.permanent === true;
    return {
      id: str(s.id, 60) || newSlideId(),
      active: s.active !== false,
      from: permanent ? null : day(s.from),
      to: permanent ? null : day(s.to),
      permanent,
      kicker: str(s.kicker, 60),
      accentColor: typeof s.accentColor === "string" && CANVAS_HEX.test(s.accentColor) ? s.accentColor.toLowerCase() : null,
      title: (Array.isArray(s.title) ? s.title : []).map((t) => str(t, 40)).filter(Boolean).slice(0, 3),
      body: str(s.body, 300),
      primary: link(s.primary) ?? { label: "", href: "" },
      secondary: link(s.secondary),
      bullets: (Array.isArray(s.bullets) ? s.bullets : []).map((b) => str(b, 40)).filter(Boolean).slice(0, 3),
      image: { url: str(img.url, 500), alt: str(img.alt, 160) },
      imageMobile: url(s.imageMobile),
      video: url(s.video),
      productId: str(s.productId, 60) || null,
      postSlug: str(s.postSlug, 200) || null,
      cutout: str(s.cutout, 500) || null,
      productHref: str(s.productHref, 300) || null,
      canvas: normalizeCanvas(s.canvas),
      ...(str(s.campaignId, 40) ? { campaignId: str(s.campaignId, 40) } : {}),
      ...(() => { const h = HERO_FIXED.map(([k]) => k).filter((k) => Array.isArray(s.hide) && (s.hide as unknown[]).includes(k)); return h.length ? { hide: h } : {}; })(),
      ...(typeof s.bgColor === "string" && CANVAS_HEX.test(s.bgColor) ? { bgColor: s.bgColor.toLowerCase() } : {}),
    };
  });
  const deals = new Map<string, HeroDeal>();
  for (const x of Array.isArray(obj(input).deals) ? (obj(input).deals as unknown[]) : []) {
    const o = obj(x), dd = day(o.day);
    if (!dd) continue;
    // μία επιλογή ανά ημέρα, ένα είδος ανά επιλογή (προϊόν > άρθρο > μέσο) — η τελευταία κερδίζει
    const pid = str(o.productId, 60), slug = str(o.postSlug, 200), m = obj(o.media);
    const mUrl = str(m.url, 500), mKind = m.kind === "video" ? ("video" as const) : m.kind === "image" ? ("image" as const) : null;
    if (pid) deals.set(dd, { day: dd, productId: pid });
    else if (slug) deals.set(dd, { day: dd, postSlug: slug });
    else if (mUrl && mKind && HREF.test(mUrl)) {
      const title = str(m.title, 60), href = str(m.href, 300);
      deals.set(dd, { day: dd, media: { url: mUrl, kind: mKind, ...(title ? { title } : {}), ...(href && HREF.test(href) ? { href } : {}) } });
    } else { const design = normalizeTile(o.design); if (design) deals.set(dd, { day: dd, design }); }
  }
  const rawServices = obj(input).services;
  const services = [...new Set((Array.isArray(rawServices) ? rawServices : []).map((x) => str(x, 80)).filter(Boolean))].slice(0, 13);
  const fb = obj(obj(input).fallback);
  const fallback = { postSlug: str(fb.postSlug, 200) || null, categorySlug: str(fb.categorySlug, 120) || null };
  const templateId = slides.find((x) => x.id === str(obj(input).templateId, 60))?.id;
  const servicesDesign = normalizeTile(obj(input).servicesDesign);
  const base = { slides, ...(templateId ? { templateId } : {}), ...(servicesDesign ? { servicesDesign } : {}), deals: [...deals.values()].sort((a, b) => a.day.localeCompare(b.day)).slice(-120), services };
  // άδεια προεπιλογή δεν αποθηκεύεται: το έγγραφο μένει όπως ήταν πριν υπάρξει η ενότητα
  return fallback.postSlug || fallback.categorySlug ? { ...base, fallback } : base;
}

/**
 * Έγγραφο → ό,τι ζωγραφίζει ο hero. Με προϊόν του καταλόγου: το cutout, ο σύνδεσμος και η τρέχουσα τιμή του.
 * `stickers`: σχέδιο ανά κλειδί (/admin/stickers) για τα στοιχεία sticker του καμβά — λύνεται απ' έξω (server: ανά
 * κλειδί· browser: όλη η συλλογή μία φορά) γιατί το ίδιο το `toHeroSlide` μένει καθαρή συνάρτηση χωρίς βάση.
 */
export function toHeroSlide(s: HeroSlideDoc, p: ProductInfo | null, stickers?: Record<string, StickerParams>, a?: ArticleInfo | null, /** τα προϊόντα των sliders του καμβά */ infos?: Record<string, ProductInfo>): HeroSlide {
  return {
    article: a ? { href: `/blog/${a.slug}`, cover: a.cover, minutes: a.minutes, category: a.category, title: a.title, excerpt: a.excerpt } : undefined,
    id: s.id, kicker: s.kicker, accentColor: s.accentColor ?? undefined, bgColor: s.bgColor ?? undefined, title: s.title.filter((t) => t.trim()), body: s.body,
    // οι σύνδεσμοι καθαρίζονται εδώ, στο διάβασμα: παλιά slides με «/https://…» (404) δείχνουν σωστά χωρίς να ξανασωθούν
    primary: { ...s.primary, href: cleanHref(s.primary.href) }, secondary: s.secondary ? { ...s.secondary, href: cleanHref(s.secondary.href) } : undefined, bullets: s.bullets.filter((b) => b.trim()), hide: s.hide?.length ? s.hide : undefined,
    image: s.image.url, alt: s.image.alt, imageMobile: s.imageMobile?.url, video: s.video?.url,
    cutout: p?.cutout ?? s.cutout ?? undefined, productHref: p ? `/proion/${p.slug}` : s.productHref ?? undefined, price: p?.price ?? undefined, wasPrice: p?.wasPrice ?? undefined,
    canvas: s.canvas?.length ? s.canvas.map((el) => (el.kind === "sticker" && el.stickerKey ? { ...el, stickerParams: stickers?.[el.stickerKey] ?? el.stickerParams } : el.kind === "products" ? { ...el, products: sliderProducts(el.productIds ?? [], infos ?? {}) } : el.kind === "button" && el.href ? { ...el, href: cleanHref(el.href) } : el)) : undefined,
  };
}
