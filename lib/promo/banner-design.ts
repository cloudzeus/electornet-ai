import type { EnergyClass } from "@/lib/data/types";
// κύκλος εισαγωγών με το μοντέλο του hero (εκείνο διαβάζει ELEMENT_ANIMS από εδώ): και τα δύο τα χρησιμοποιούν μόνο μέσα σε συναρτήσεις
import { normalizeCanvas, type HeroCanvasElement } from "@/lib/cms/hero-slides-model";

/**
 * Σχεδιασμένο banner (AdPlacement.design): αντί για έτοιμη εικόνα, το banner στήνεται από φόντο (χρώμα / εικόνα /
 * video, με κίνηση), σήμα καμπάνιας, κείμενα και προϊόντα του καταλόγου. Φωτογραφία και τιμή των προϊόντων διαβάζονται
 * τη στιγμή της προβολής. Καθαρό αρχείο (χωρίς βάση): τρέχει στον editor, στη βιτρίνα και στα tests.
 */
export type BannerAnim = "none" | "spotlight" | "ambient" | "rays" | "sweep" | "zoom";
/** Βήματα μεγέθυνσης του φόντου (%). Σταθερή λίστα, γιατί κάθε βήμα έχει δική του κλάση στο DesignedBanner. */
export const BG_ZOOMS = [100, 103, 105, 108, 110, 115, 120] as const;
export type BgZoom = (typeof BG_ZOOMS)[number];
/** ποιο σημείο της εικόνας/βίντεο φόντου μένει ορατό όταν το πλαίσιο την κόβει (χωρίς τιμή = κέντρο) */
export const BG_POSITIONS = [
  { key: "left-top", label: "Πάνω αριστερά" }, { key: "top", label: "Πάνω" }, { key: "right-top", label: "Πάνω δεξιά" },
  { key: "left", label: "Αριστερά" }, { key: "center", label: "Κέντρο" }, { key: "right", label: "Δεξιά" },
  { key: "left-bottom", label: "Κάτω αριστερά" }, { key: "bottom", label: "Κάτω" }, { key: "right-bottom", label: "Κάτω δεξιά" },
] as const;
export const BG_FITS = [{ key: "cover", label: "Γεμίζει (κόβει τις άκρες)" }, { key: "fill", label: "Ολόκληρη (τεντώνει)" }, { key: "contain", label: "Ολόκληρη (με κενά)" }] as const;
export type BgFit = "fill" | "contain";
export type BgPos = Exclude<(typeof BG_POSITIONS)[number]["key"], "center">;

export const BANNER_ANIMS: { key: BannerAnim; label: string; help: string }[] = [
  { key: "none", label: "Χωρίς", help: "Ακίνητο φόντο." },
  { key: "spotlight", label: "Προβολέας", help: "Φωτεινή κηλίδα που ανασαίνει — για σκούρο φόντο." },
  { key: "ambient", label: "Απαλό φως", help: "Μπλε και κίτρινες ανταύγειες που κινούνται αργά." },
  { key: "rays", label: "Ακτίνες", help: "Κίτρινες ακτίνες που γυρίζουν αργά πίσω από το προϊόν." },
  { key: "sweep", label: "Λάμψη", help: "Μια λάμψη περνά κάθε λίγα δευτερόλεπτα." },
  { key: "zoom", label: "Αργό zoom", help: "Η εικόνα φόντου μεγαλώνει πολύ αργά. Θέλει εικόνα φόντου." },
];

export type PostStyle = "visual" | "podium" | "clean" | "band";
export const POST_STYLES: { key: PostStyle; label: string; help: string }[] = [
  { key: "visual", label: "Εικαστικό καμπάνιας", help: "Το προϊόν πάνω στο εικαστικό (εικόνα φόντου με το σήμα). Τιμή κάτω δεξιά." },
  { key: "podium", label: "Βάθρο", help: "Φωτεινό φόντο, προϊόν σε βάθρο, στρογγυλή τιμή, έως 4 χαρακτηριστικά με εικονίδιο. Στο «Φόντο» διάλεξε «Κίτρινο (για βάθρο)»· το σήμα μπαίνει πάνω αριστερά και το «Κείμενο» κάτω δεξιά (π.χ. «Σε 4 χρώματα»)." },
  { key: "clean", label: "Λευκή κάρτα", help: "Λευκό τετράγωνο με γραμμή στο χρώμα φόντου πάνω: το προϊόν μεγάλο, μάρκα και τίτλος κάτω αριστερά, τιμή κάτω δεξιά. Ταιριάζει με φωτογραφίες που έχουν λευκό φόντο." },
  { key: "band", label: "Ζώνη τιμής", help: "Το προϊόν πάνω στο χρώμα φόντου και από κάτω μια ζώνη στο χρώμα έμφασης με την τιμή μεγάλη. Για banners όπου η τιμή είναι το μήνυμα." },
];
/** Σχήμα πίσω από την τιμή στα τετράγωνα post (τα σχήματα των stickers), στο χρώμα έμφασης· «auto» = όπως ορίζει το στυλ. */
export type PriceShape = "auto" | "circle" | "burst" | "seal" | "hex" | "ornament";
export const PRICE_SHAPES: { key: PriceShape; label: string; help?: string }[] = [
  { key: "auto", label: "Απλή", help: "Όπως ορίζει το στυλ: σκέτη τιμή στο εικαστικό, δαχτυλίδι στο βάθρο." },
  { key: "circle", label: "Κύκλος" },
  { key: "burst", label: "Αστέρι", help: "Το κλασικό «σκάσιμο» των φυλλαδίων." },
  { key: "seal", label: "Σφραγίδα" },
  { key: "ornament", label: "Χριστουγεννιάτικη μπάλα", help: "Κόκκινη μπάλα δέντρου με την τιμή σε λευκά, μεγαλύτερα γράμματα. Έχει δικό της χρώμα, δεν ακολουθεί το χρώμα έμφασης." },
  { key: "hex", label: "Εξάγωνο" },
];
/** Κίνηση μέσα σε κάθε τετράγωνο post. Σβήνει μόνη της όταν ο επισκέπτης έχει ζητήσει λιγότερη κίνηση. */
export type TileAnim = "none" | "float" | "pulse" | "wiggle" | "shine";
export const TILE_ANIMS: { key: TileAnim; label: string; help?: string }[] = [
  { key: "none", label: "Χωρίς" },
  { key: "float", label: "Το προϊόν αιωρείται", help: "Το προϊόν ανεβοκατεβαίνει πολύ αργά." },
  { key: "pulse", label: "Η τιμή ανασαίνει", help: "Η τιμή μεγαλώνει και μικραίνει ελαφρά." },
  { key: "wiggle", label: "Η τιμή κουνιέται", help: "Η τιμή γέρνει δεξιά-αριστερά, σαν ταμπελάκι." },
  { key: "shine", label: "Λάμψη", help: "Μια λάμψη περνά πάνω από το τετράγωνο κάθε λίγα δευτερόλεπτα." },
];
export const PER_ROW = [2, 3, 4, 5, 6] as const;

export type StickerPos = "auto" | "tl" | "tr" | "ml" | "mr" | "bl" | "br";
export const STICKER_POSITIONS: { key: StickerPos; label: string; help?: string }[] = [
  { key: "auto", label: "Αυτόματα", help: "Η θέση που ταιριάζει στο στυλ, μακριά από τιμή και τίτλο." },
  { key: "tl", label: "Πάνω αριστερά" }, { key: "tr", label: "Πάνω δεξιά" }, { key: "ml", label: "Μέση αριστερά" }, { key: "mr", label: "Μέση δεξιά" }, { key: "bl", label: "Κάτω αριστερά" }, { key: "br", label: "Κάτω δεξιά" },
];

/**
 * Ελεύθερη θέση και μέγεθος ενός στοιχείου του banner (σύρσιμο / αλλαγή μεγέθους στον editor): το κέντρο του σε % του
 * πλαισίου μέσα στο οποίο ζει, και ο συντελεστής μεγέθους (1 = όπως το στυλ).
 */
export interface StickerTextStyle { color?: string; scale?: number; weight?: 700 | 800 | 900; upper?: boolean }
export function stickerTextStyle(v: unknown): StickerTextStyle | null {
  const s = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const o: StickerTextStyle = {
    ...(typeof s.color === "string" && /^#[0-9a-f]{6}$/i.test(s.color) ? { color: s.color.toLowerCase() } : {}),
    ...(typeof s.scale === "number" && s.scale >= 0.3 && s.scale < 1 ? { scale: Math.round(s.scale * 100) / 100 } : {}),
    ...(s.weight === 700 || s.weight === 800 || s.weight === 900 ? { weight: s.weight } : {}),
    ...(typeof s.upper === "boolean" ? { upper: s.upper } : {}),
  };
  return Object.keys(o).length ? o : null;
}
export interface BannerFree { x: number; y: number; s: number; /** μάρκα / όνομα προϊόντος: x, y = μετατόπιση από τη φυσική θέση σε cqw (% πλάτους κάρτας), όχι κέντρο σε % του κουτιού */ t?: 1; /** περιστροφή σε μοίρες (−180…180) */ r?: number; /** κίνηση του στοιχείου (κλειδί του ELEMENT_ANIMS)· χωρίς = ακίνητο */ a?: string }
/** Κινήσεις που μπορεί να πάρει ένα στοιχείο του banner· η τιμή είναι η δήλωση `animation` (keyframes του globals.css). */
export const ELEMENT_ANIMS: Record<string, { label: string; css: string }> = {
  float: { label: "Αιώρηση", css: "eu-float 4s ease-in-out infinite" },
  pulse: { label: "Παλμός", css: "eu-sticker-breathe 2.6s ease-in-out infinite" },
  wiggle: { label: "Κούνημα", css: "eu-sticker-wiggle 1.8s ease-in-out infinite" },
  bump: { label: "Αναπήδηση", css: "eu-sticker-bump 3s ease-in-out infinite" },
  heartbeat: { label: "Χτύπος καρδιάς", css: "eu-sticker-heartbeat 1.4s ease-in-out infinite" },
};
/** Ρυθμίσεις του πλαισίου της φωτογραφίας προϊόντος (ό,τι λείπει μένει όπως το ορίζει το στυλ). */
export interface BannerHolder { w?: number; h?: number; /** λευκό πλαίσιο πίσω από φωτογραφία που έχει ακόμη φόντο */ frame?: boolean; /** περιθώριο μέσα στο πλαίσιο, % */ pad?: number; /** η φωτογραφία γεμίζει το πλαίσιο (κόβονται οι άκρες) */ cover?: boolean }
export function bannerHolder(v: unknown): BannerHolder {
  const o = (v ?? {}) as BannerHolder, out: BannerHolder = {};
  const pct = (x: unknown, lo: number, hi: number) => (Number.isFinite(Number(x)) && x !== null && x !== "" ? Math.round(Math.min(hi, Math.max(lo, Number(x)))) : undefined);
  const w = pct(o.w, 15, 100), h = pct(o.h, 15, 95), pad = pct(o.pad, 0, 12);
  if (w !== undefined) out.w = w;
  if (h !== undefined) out.h = h;
  if (pad !== undefined) out.pad = pad;
  if (typeof o.frame === "boolean") out.frame = o.frame;
  if (o.cover === true) out.cover = true;
  return out;
}

/** Τα στοιχεία που μετακινούνται, με το όνομα που βλέπει ο χρήστης. */
export const BANNER_ELEMENTS: Record<string, string> = { sticker: "Sticker", logo: "Σήμα καμπάνιας", brand: "Μάρκα", title: "Τίτλος προϊόντος", image: "Φωτογραφία προϊόντος", price: "Τιμή", energy: "Ενεργειακή κλάση", kicker: "Μικρός τίτλος", body: "Κείμενο", text: "Κείμενα και κουμπί", products: "Προϊόντα" };
const r1 = (v: number) => Math.round(v * 10) / 10;
/** Μόνο γνωστά στοιχεία, με τιμές μέσα σε όρια (θέση σε % του κουτιού του στοιχείου, μέγεθος 0,3…3).
 * Κάθετα έως 1000 %: μάρκα και τίτλος ζουν σε χαμηλό κουτί στην κορυφή της κάρτας, άρα το κάτω μέρος της κάρτας είναι ~750 % του κουτιού τους. */
export function bannerFree(v: unknown): Record<string, BannerFree> {
  const out: Record<string, BannerFree> = {};
  for (const [k, f] of Object.entries((v ?? {}) as Record<string, Partial<BannerFree> | null>)) {
    if (!(k in BANNER_ELEMENTS) || !f || !Number.isFinite(f.x) || !Number.isFinite(f.y)) continue;
    out[k] = { x: r1(Math.min(250, Math.max(-150, f.x!))), y: r1(Math.min(1000, Math.max(-150, f.y!))), s: Math.round(Math.min(3, Math.max(0.3, Number(f.s) || 1)) * 100) / 100, ...(typeof f.a === "string" && f.a in ELEMENT_ANIMS ? { a: f.a } : {}), ...(f.t === 1 && (k === "brand" || k === "title") ? { t: 1 as const } : {}), ...(Number.isFinite(f.r) && Math.round(f.r!) ? { r: Math.min(180, Math.max(-180, Math.round(f.r!))) } : {}) };
  }
  return out;
}

/** Τα κείμενα του banner που παίρνουν δική τους τυπογραφία. */
export const TEXT_KEYS = ["kicker", "title", "body", "cta", "brand", "name", "price"] as const;
export type TextKey = (typeof TEXT_KEYS)[number];
export const TEXT_LABELS: Record<TextKey, string> = { kicker: "Υπέρτιτλος", title: "Τίτλος", body: "Κείμενο", cta: "Κουμπί", brand: "Μάρκα προϊόντος", name: "Όνομα προϊόντος", price: "Τιμή" };
/** Γραμματοσειρές που υπάρχουν σε κάθε συσκευή (δεν φορτώνεται τίποτα επιπλέον)· χωρίς επιλογή = η γραμματοσειρά του site. */
export const TEXT_FONTS = [{ key: "serif", label: "Με πατούρες (Georgia)", css: 'Georgia,"Times New Roman",serif' }, { key: "narrow", label: "Στενή έντονη (Impact)", css: 'Impact,"Arial Narrow",sans-serif' }, { key: "mono", label: "Γραφομηχανής", css: "ui-monospace,Menlo,Consolas,monospace" }] as const;
export const TEXT_WEIGHTS = [{ key: 400, label: "Κανονικά" }, { key: 500, label: "Μεσαία" }, { key: 600, label: "Ημίπαχα" }, { key: 700, label: "Παχιά" }, { key: 800, label: "Πολύ παχιά" }] as const;
/** σκιά γραμμάτων σε em, ώστε να ακολουθεί το μέγεθος */
export const TEXT_SHADOWS = { 1: "0 .06em .12em rgba(0,0,0,.35)", 2: "0 .08em .25em rgba(0,0,0,.55)", 3: "0 .1em .4em rgba(0,0,0,.8)" } as const;
/** Τυπογραφία ενός κειμένου· ό,τι λείπει μένει όπως το ορίζει το στυλ. Μέγεθος σε px (προεπιλογή) ή rem. */
export interface TextType { size?: number; unit?: "rem"; weight?: 400 | 500 | 600 | 700 | 800; /** διάκενο γραμμάτων, em */ ls?: number; /** διάστιχο */ lh?: number; shadow?: 1 | 2 | 3; upper?: true; font?: (typeof TEXT_FONTS)[number]["key"]; /** χρώμα γραμμάτων #rrggbb */ color?: string }
const lim = (v: unknown, lo: number, hi: number, step: number) => { const n = typeof v === "number" || (typeof v === "string" && v.trim() !== "") ? Number(v) : NaN; return Number.isFinite(n) ? Math.round(Math.min(hi, Math.max(lo, n)) / step) * step : undefined; };
const r2 = (n: number) => Math.round(n * 100) / 100;
export function textType(v: unknown): Partial<Record<TextKey, TextType>> | undefined {
  const out: Partial<Record<TextKey, TextType>> = {};
  for (const k of TEXT_KEYS) {
    const o = (v as Record<string, Partial<TextType> & { unit?: string }> | null)?.[k];
    if (!o || typeof o !== "object") continue;
    const t: TextType = {}, rem = o.unit === "rem";
    const size = rem ? lim(o.size, 0.5, 12, 0.01) : lim(o.size, 8, 200, 1), ls = lim(o.ls, -0.05, 0.4, 0.01), lh = lim(o.lh, 0.8, 2, 0.05);
    if (size !== undefined) { t.size = r2(size); if (rem) t.unit = "rem"; }
    if (TEXT_WEIGHTS.some((w) => w.key === o.weight)) t.weight = o.weight;
    if (ls !== undefined && r2(ls) !== 0) t.ls = r2(ls);
    if (lh !== undefined) t.lh = r2(lh);
    if (o.shadow === 1 || o.shadow === 2 || o.shadow === 3) t.shadow = o.shadow;
    if (o.upper === true) t.upper = true;
    if (TEXT_FONTS.some((f) => f.key === o.font)) t.font = o.font;
    if (typeof o.color === "string" && /^#[0-9a-f]{6}$/i.test(o.color)) t.color = o.color.toLowerCase();
    if (Object.keys(t).length) out[k] = t;
  }
  return Object.keys(out).length ? out : undefined;
}
/** Οι δηλώσεις CSS μιας τυπογραφίας (μέγεθος, βάρος και διάστιχο με !important: νικούν τις κλάσεις του στυλ). */
export const textTypeCss = (t: TextType): string => [
  t.size != null ? `font-size:${t.size}${t.unit ?? "px"} !important` : "", t.weight ? `font-weight:${t.weight} !important` : "", t.ls != null ? `letter-spacing:${t.ls}em` : "",
  t.lh != null ? `line-height:${t.lh} !important` : "", t.shadow ? `text-shadow:${TEXT_SHADOWS[t.shadow]}` : "", t.upper ? "text-transform:uppercase" : "",
  t.font ? `font-family:${TEXT_FONTS.find((f) => f.key === t.font)!.css} !important` : "", t.color ? `color:${t.color} !important` : "",
].filter(Boolean).join(";");

export const BANNER_DEVICES = ["desktop", "tablet", "mobile"] as const;
export type BannerDevice = (typeof BANNER_DEVICES)[number];
/** Συνολικό ύψος του banner σε px ανά συσκευή (80…1200)· ό,τι λείπει = το ύψος που βγάζει το περιεχόμενο. */
export function bannerHeight(v: unknown): Partial<Record<BannerDevice, number>> | undefined {
  const out: Partial<Record<BannerDevice, number>> = {};
  for (const k of BANNER_DEVICES) { const n = lim((v as Record<string, unknown> | null)?.[k], 80, 1200, 1); if (n !== undefined) out[k] = n; }
  return Object.keys(out).length ? out : undefined;
}
/**
 * CSS για τυπογραφία ανά κείμενο, ύψος ανά συσκευή και κρυμμένα στοιχεία. `§` = η κλάση του banner (τη βάζει ο DesignedBanner).
 * Με `device` (editor) ισχύει το ύψος εκείνης της συσκευής· χωρίς (site) το διαλέγει το πλάτος της οθόνης.
 */
export function bannerExtraCss(d: Pick<BannerDesign, "layout" | "type" | "height" | "hide">, device?: BannerDevice): string {
  const at = (k: string) => `§ [data-drag="${k}"],§ [data-t="${k}"]`;
  // λωρίδα: το ύψος όλου του banner· τετράγωνα: το ύψος κάθε τετραγώνου (το banner έχει και τίτλο, σειρές ή slider γύρω τους)
  const tall = (px: number) => (d.layout === "posts" ? `§ .eu-tile{aspect-ratio:auto;height:${px / 16}rem}` : `§{height:${px / 16}rem}§>[data-blocks]{min-height:0;height:100%}`);
  const hg = d.height ?? {}, MQ = { desktop: "(width >= 64rem)", tablet: "(48rem <= width < 64rem)", mobile: "(width < 48rem)" };
  return Object.entries(d.type ?? {}).map(([k, t]) => `${at(k)}{${textTypeCss(t)}}`).join("")
    + (device ? (hg[device] ? tall(hg[device]!) : "") : BANNER_DEVICES.map((k) => (hg[k] ? `@media ${MQ[k]}{${tall(hg[k]!)}}` : "")).join(""))
    + (d.hide ?? []).map((k) => `${at(k)}{display:none !important}`).join("");
}
/** Κλειδιά του BANNER_ELEMENTS που δεν αποδίδονται καθόλου. */
export function bannerHide(v: unknown): string[] | undefined {
  const out = Array.isArray(v) ? [...new Set(v.filter((k): k is string => typeof k === "string" && k in BANNER_ELEMENTS))] : [];
  return out.length ? out : undefined;
}

export interface BannerDesign {
  /** τυπογραφία ανά κείμενο (μέγεθος σε px ή rem, βάρος, διάκενο, διάστιχο, σκιά, κεφαλαία) */
  type?: Partial<Record<TextKey, TextType>>;
  /** συνολικό ύψος του banner σε px, ανά συσκευή· στα τετράγωνα post είναι το ύψος κάθε τετραγώνου */
  height?: Partial<Record<BannerDevice, number>>;
  /** στοιχεία που δεν φαίνονται (κλειδιά του BANNER_ELEMENTS) */
  hide?: string[];
  /** το κοινό σχέδιο (Banner Design) που ακολουθεί το banner: «d:<κλειδί>» δικό μας, «t:<κλειδί>» έτοιμο· κενό = δεν ακολουθεί κανένα */
  designKey?: string;
  /** «strip» = λωρίδα (κείμενο + προϊόντα)· «posts» = τετράγωνα post, ένα ανά προϊόν, στη μορφή των post της καμπάνιας */
  layout: "strip" | "posts";
  /** στυλ κάθε τετραγώνου: «visual» = πάνω στο εικαστικό της καμπάνιας· «podium» = φωτεινό φόντο, προϊόν σε βάθρο, στρογγυλή τιμή, χαρακτηριστικά με εικονίδιο */
  postStyle: PostStyle;
  /** σχήμα πίσω από την τιμή, στα τετράγωνα post */
  priceShape: PriceShape;
  /** κίνηση μέσα σε κάθε τετράγωνο post */
  tileAnim: TileAnim;
  /** τετράγωνα post ως slider: ένα προϊόν τη φορά, αλλάζει μόνο του με κίνηση (βέλη, τελείες, παύση όταν το δείχνει ο πελάτης) */
  slider: boolean;
  bg: { color: string; image: string | null; video: string | null; anim: BannerAnim; /** μεγέθυνση εικόνας/βίντεο φόντου σε % (κενό = 100): κόβει περίγραμμα ή κενό που έχει το ίδιο το εικαστικό στις άκρες */ zoom?: BgZoom; pos?: BgPos; /** πώς μπαίνει η εικόνα: κενό = γεμίζει και κόβει τις άκρες· «fill» = ολόκληρη, τεντωμένη στις διαστάσεις· «contain» = ολόκληρη με κενά */ fit?: BgFit; /** τετράγωνα post: «banner» = μία εικόνα πίσω από όλες τις κάρτες· κενό = μέσα σε κάθε κάρτα */ scope?: "banner" };
  /** sticker (κλειδί του /admin/stickers) πάνω στο banner — σε κάθε τετράγωνο post ή στη γωνία της λωρίδας */
  stickerKey: string | null;
  /** πού κάθεται το sticker: «auto» = η θέση του στυλ */
  stickerPos: StickerPos;
  /** κείμενο πάνω στο sticker σε αυτό το banner (έως 3 γραμμές)· κενό = το κείμενο που έχει το ίδιο το sticker */
  /** σχέδιο με κάρτες: τα στοιχεία που προσθέτεις (εικόνα, κείμενο, σχήμα…) μπαίνουν μέσα σε ΚΑΘΕ κάρτα αντί για μία φορά σε όλο το banner */
  canvasTile?: true;
  stickerText?: string[];
  /** γράμματα του sticker σε αυτό το banner: χρώμα, μέγεθος (0.3–1 του μέγιστου που χωρά), πάχος, κεφαλαία */
  stickerStyle?: StickerTextStyle;
  /** στοιχεία που ο διαχειριστής μετακίνησε ή άλλαξε μέγεθος στον editor (κλειδιά του BANNER_ELEMENTS)· κενό = οι θέσεις του στυλ */
  free?: Record<string, BannerFree>;
  /** το πλαίσιο της φωτογραφίας προϊόντος στα τετράγωνα post: πλάτος / ύψος σε % του τετραγώνου, λευκό φόντο, περιθώριο, γέμισμα· κενό = του στυλ */
  holder?: BannerHolder;
  /** ελεύθερα στοιχεία πάνω στο banner (εικόνες, κείμενα, κουμπιά, βίντεο), ίδια με τη «Σχεδίαση» των slides. Θέσεις σε % του banner· χωρίς stickers (το banner έχει δικό του sticker) */
  canvas?: HeroCanvasElement[];
  /** λωρίδα χωρίς τα προϊόντα της προσφοράς: μένει μόνο ό,τι σχεδίασες (φόντο, τίτλος, ελεύθερα στοιχεία) */
  noProducts?: boolean;
  /** σήμα καμπάνιας πάνω αριστερά (π.χ. το «Black Friday»), προαιρετικό */
  logo: string | null;
  /** χρώμα κειμένων: ανοιχτά (για σκούρο φόντο) ή σκούρα */
  ink: "light" | "dark";
  /** χρώμα τιμής και κουμπιού */
  accent: string;
  kicker: string;
  title: string;
  body: string;
  cta: string;
  products: {
    source: "none" | "manual" | "promotion";
    ids: string[];
    max: number;
    /** τετράγωνα post ανά σειρά σε φαρδιά οθόνη (2–6)· σε κινητό πάντα 2 */
    perRow: number;
    /** τετράγωνα post ανά σειρά σε κινητό: 1 (μεγάλα) ή 2 */
    perRowMobile?: 1 | 2;
    /** τετράγωνα post ανά σειρά σε tablet (1–4)· κενό = βγαίνει από το «ανά σειρά» του υπολογιστή */
    perRowTablet?: number;
    /** λέξη πάνω από την τιμή, π.χ. «ΜΟΝΟ» */
    priceLabel: string;
    showBrand: boolean;
    showEnergy: boolean;
    /** δεν χρησιμοποιείται πια: η διαγραμμένη τιμή φαίνεται πάντα όπου υπάρχει (μένει για τα αποθηκευμένα σχέδια) */
    showWas: boolean;
    /** φωτογραφία προϊόντος χωρίς φόντο (φτιάχνεται στην αποθήκευση)· false = η φωτογραφία του καταλόγου όπως είναι */
    cutout: boolean;
    /** κουκκίδες δίπλα στο προϊόν — μόνο όταν το banner δείχνει ένα προϊόν */
    bullets: string[];
  };
}
/** Ό,τι χρειάζεται το banner από ένα προϊόν του καταλόγου. */
/** Τίτλος προϊόντος «ΜΑΡΚΑ ΜΟΝΤΕΛΟ Είδος» → είδος και μοντέλο χωριστά, για το πλακίδιο· αν δεν χωρίζεται καθαρά, μένει ο τίτλος ως είδος. */
export function tileName(brand: string, title: string): { kind: string; model: string } {
  const rest = title.toLowerCase().startsWith(brand.toLowerCase() + " ") ? title.slice(brand.length + 1).trim() : title;
  const w = rest.split(/\s+/);
  const i = w.findIndex((x) => /[\u0370-\u03ff\u1f00-\u1fff]/.test(x));
  return i > 0 ? { kind: w.slice(i).join(" "), model: w.slice(0, i).join(" ") } : { kind: rest, model: "" };
}
export interface BannerProduct { id: string; brand: string; title: string; href: string; image: string | null; cutout: boolean; price: number; wasPrice: number | null; energy: EnergyClass | null }

export const MAX_BANNER_PRODUCTS = 12;
const HEX = /^#[0-9a-f]{6}$/i;
const URL_OK = /^(\/(?!\/)|https:\/\/)/;
/** πλάτος σχεδίασης (px) για τα γράμματα των ελεύθερων στοιχείων: γίνονται ποσοστό του πλάτους του banner */
export const BANNER_CANVAS_W = 1000;
/** πλάτος σχεδίασης μίας κάρτας (όσο η κάρτα του Banner Design), για τα στοιχεία που επαναλαμβάνονται σε κάθε κάρτα */
export const TILE_CANVAS_W = 416;
export const DESIGN_KEY = /^[dt]:[a-z0-9α-ω-]{1,60}$/;

export const BANNER_PRESETS: { key: string; label: string; apply: Pick<BannerDesign, "ink" | "accent"> & { bg: Pick<BannerDesign["bg"], "color" | "anim"> } }[] = [
  { key: "night", label: "Σκούρο με προβολέα", apply: { ink: "light", accent: "#22e06b", bg: { color: "#05060f", anim: "spotlight" } } },
  { key: "navy", label: "Μπλε Euronics", apply: { ink: "light", accent: "#f1c400", bg: { color: "#122a58", anim: "ambient" } } },
  { key: "yellow", label: "Κίτρινο με ακτίνες", apply: { ink: "dark", accent: "#122a58", bg: { color: "#f1c400", anim: "rays" } } },
  { key: "podium", label: "Κίτρινο (για βάθρο)", apply: { ink: "dark", accent: "#122a58", bg: { color: "#ffd400", anim: "none" } } },
  { key: "white", label: "Λευκό ήσυχο", apply: { ink: "dark", accent: "#d62828", bg: { color: "#ffffff", anim: "none" } } },
];

export const DEFAULT_BANNER_DESIGN: BannerDesign = {
  layout: "strip", postStyle: "visual", priceShape: "auto", tileAnim: "none", slider: false,
  bg: { color: "#122a58", image: null, video: null, anim: "ambient" },
  stickerKey: null, stickerPos: "auto", free: {}, holder: {}, logo: null, ink: "light", accent: "#f1c400",
  kicker: "", title: "Τίτλος banner", body: "", cta: "Δες τις προσφορές",
  products: { source: "none", ids: [], max: 2, perRow: 4, perRowMobile: 2, priceLabel: "ΜΟΝΟ", showBrand: true, showEnergy: true, showWas: true, cutout: true, bullets: [] },
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const url = (v: unknown) => { const s = str(v, 500); return s && URL_OK.test(s) ? s : null; };
const hex = (v: unknown, d: string) => (typeof v === "string" && HEX.test(v) ? v.toLowerCase() : d);

/** Ό,τι έρχεται από τον browser ή τη βάση → έγκυρο σχέδιο (ή null όταν δεν είναι σχέδιο). Δεν εμπιστεύεται τίποτα. */
export function normalizeBannerDesign(x: unknown): BannerDesign | null {
  if (!x || typeof x !== "object") return null;
  const d = x as Partial<BannerDesign>, bg = (d.bg ?? {}) as Partial<BannerDesign["bg"]>, p = (d.products ?? {}) as Partial<BannerDesign["products"]>, D = DEFAULT_BANNER_DESIGN;
  const source = p.source === "manual" || p.source === "promotion" ? p.source : "none";
  return {
    ...(typeof d.designKey === "string" && DESIGN_KEY.test(d.designKey) ? { designKey: d.designKey } : {}),
    layout: d.layout === "posts" ? "posts" : "strip",
    postStyle: POST_STYLES.some((x) => x.key === d.postStyle) ? d.postStyle! : "visual",
    priceShape: PRICE_SHAPES.some((x) => x.key === d.priceShape) ? d.priceShape! : "auto",
    tileAnim: TILE_ANIMS.some((x) => x.key === d.tileAnim) ? d.tileAnim! : "none",
    slider: d.slider === true,
    bg: { color: hex(bg.color, D.bg.color), image: url(bg.image), video: url(bg.video), anim: BANNER_ANIMS.some((a) => a.key === bg.anim) ? bg.anim! : "none", ...(bg.zoom !== 100 && BG_ZOOMS.includes(bg.zoom as BgZoom) ? { zoom: bg.zoom } : {}), ...(bg.pos && BG_POSITIONS.some((p) => p.key !== "center" && p.key === bg.pos) ? { pos: bg.pos } : {}), ...(bg.fit === "fill" || bg.fit === "contain" ? { fit: bg.fit } : {}), ...(bg.scope === "banner" ? { scope: "banner" as const } : {}) },
    stickerKey: typeof d.stickerKey === "string" && /^[a-z0-9-]{1,80}$/.test(d.stickerKey) ? d.stickerKey : null,
    stickerPos: STICKER_POSITIONS.some((x) => x.key === d.stickerPos) ? d.stickerPos! : "auto",
    ...(stickerTextStyle(d.stickerStyle) ? { stickerStyle: stickerTextStyle(d.stickerStyle)! } : {}),
    ...(d.canvasTile === true ? { canvasTile: true as const } : {}),
    ...(Array.isArray(d.stickerText) && d.stickerText.some((t) => typeof t === "string" && t.trim()) ? { stickerText: d.stickerText.slice(0, 3).map((t) => (typeof t === "string" ? t.slice(0, 40) : "")) } : {}),
    free: bannerFree(d.free), holder: bannerHolder(d.holder),
    ...(d.noProducts === true ? { noProducts: true } : {}),
    ...(() => { const type = textType(d.type), height = bannerHeight(d.height), hide = bannerHide(d.hide); return { ...(type ? { type } : {}), ...(height ? { height } : {}), ...(hide ? { hide } : {}) }; })(),
    ...(() => { const canvas = normalizeCanvas(d.canvas).filter((e) => e.kind !== "sticker"); return canvas.length ? { canvas } : {}; })(),
    logo: url(d.logo), ink: d.ink === "dark" ? "dark" : "light", accent: hex(d.accent, D.accent),
    kicker: str(d.kicker, 40), title: str(d.title, 80), body: str(d.body, 160), cta: str(d.cta, 30),
    products: {
      source, ids: source === "manual" && Array.isArray(p.ids) ? [...new Set(p.ids.filter((i): i is string => typeof i === "string"))].slice(0, MAX_BANNER_PRODUCTS) : [],
      max: Math.max(1, Math.min(MAX_BANNER_PRODUCTS, Number(p.max) || 2)), perRow: Math.max(2, Math.min(6, Math.round(Number(p.perRow)) || 4)), perRowMobile: Number(p.perRowMobile) === 1 ? 1 : 2, ...(Number(p.perRowTablet) >= 1 ? { perRowTablet: Math.min(4, Math.round(Number(p.perRowTablet))) } : {}), priceLabel: str(p.priceLabel, 12),
      showBrand: p.showBrand !== false, showEnergy: p.showEnergy !== false, showWas: p.showWas !== false, cutout: p.cutout !== false,
      bullets: Array.isArray(p.bullets) ? p.bullets.map((b) => str(b, 40)).filter(Boolean).slice(0, 5) : [],
    },
  };
}

/** Τι λείπει για να μπορεί να φανεί: χρειάζεται κάτι να δείξει (τίτλο, σήμα ή προϊόντα). */
export function bannerDesignIssue(d: BannerDesign, promotionId: string | null): string | null {
  if (d.layout === "posts" && d.products.source === "none") return "Τα τετράγωνα post θέλουν προϊόντα: διάλεξε προϊόντα ή προσφορά.";
  if (!d.title && !d.logo && d.products.source === "none") return "Γράψε τίτλο, βάλε σήμα καμπάνιας ή διάλεξε προϊόντα.";
  if (d.products.source === "manual" && !d.products.ids.length) return "Διάλεξε τουλάχιστον ένα προϊόν ή άλλαξε σε «Χωρίς προϊόντα».";
  if (d.products.source === "promotion" && !promotionId) return "Για «Προϊόντα της προσφοράς» διάλεξε προσφορά στο «Πού και πότε».";
  if (d.bg.anim === "zoom" && !d.bg.image) return "Το «Αργό zoom» θέλει εικόνα φόντου.";
  return null;
}

// Ένα έτοιμο σχέδιο ανά διάταξη, όχι ανά χρώμα: τα γραφικά (φόντο, χρώματα, σήμα, sticker) τα αλλάζει η καμπάνια.
/** Ό,τι κρατά ένα πρότυπο banner: η εμφάνιση (διάταξη, στυλ, χρώματα, κίνηση, πώς δείχνει τα προϊόντα) — όχι τα κείμενα, το σήμα και ποια προϊόντα. */
export type BannerTemplateLook = Pick<BannerDesign, "layout" | "postStyle" | "priceShape" | "tileAnim" | "slider" | "ink" | "accent" | "stickerKey" | "stickerPos"> & { bg: BannerDesign["bg"]; products: Pick<BannerDesign["products"], "max" | "perRow" | "priceLabel" | "showBrand" | "showEnergy" | "showWas" | "cutout"> };
export interface BannerTemplate { key: string; name: string; help?: string; look: BannerTemplateLook; builtIn?: boolean }

export const lookOf = (d: BannerDesign): BannerTemplateLook => ({
  layout: d.layout, postStyle: d.postStyle, priceShape: d.priceShape, tileAnim: d.tileAnim, slider: d.slider, ink: d.ink, accent: d.accent, stickerKey: d.stickerKey, stickerPos: d.stickerPos, bg: { ...d.bg },
  products: { max: d.products.max, perRow: d.products.perRow, priceLabel: d.products.priceLabel, showBrand: d.products.showBrand, showEnergy: d.products.showEnergy, showWas: d.products.showWas, cutout: d.products.cutout },
});
/** Εφαρμογή προτύπου: αλλάζει η εμφάνιση, μένουν τα κείμενα, το σήμα και η επιλογή προϊόντων του banner· πρότυπο χωρίς sticker αφήνει το sticker του banner. */
export const applyLook = (d: BannerDesign, look: BannerTemplateLook): BannerDesign => normalizeBannerDesign({ ...d, ...look, stickerKey: look.stickerKey ?? d.stickerKey, bg: { ...look.bg }, products: { ...d.products, ...look.products } })!;

const P = { priceLabel: "ΜΟΝΟ", showBrand: true, showEnergy: true, showWas: true, cutout: true };
export const BANNER_TEMPLATES: BannerTemplate[] = [
  { key: "slider-dark", builtIn: true, name: "Slider προϊόντων (σκούρο)", help: "Ένα προϊόν τη φορά πάνω σε σκούρο φόντο με προβολέα· αλλάζει μόνο του. Σε σελίδα προϊόντος και λίστες δείχνει προϊόντα της ίδιας κατηγορίας.",
    look: { layout: "posts", postStyle: "visual", priceShape: "auto", tileAnim: "shine", slider: true, ink: "light", accent: "#22e06b", stickerKey: null, stickerPos: "auto", bg: { color: "#05060f", image: null, video: null, anim: "spotlight" }, products: { ...P, max: 6, perRow: 4 } } },
  { key: "slider-podium", builtIn: true, name: "Slider σε βάθρο (κίτρινο)", help: "Όπως τα post των φυλλαδίων, ένα προϊόν τη φορά, με την τιμή σε αστέρι.",
    look: { layout: "posts", postStyle: "podium", priceShape: "burst", tileAnim: "none", slider: true, ink: "dark", accent: "#122a58", stickerKey: null, stickerPos: "auto", bg: { color: "#ffd400", image: null, video: null, anim: "none" }, products: { ...P, max: 6, perRow: 4 } } },
  { key: "podium-4", builtIn: true, name: "4 προϊόντα σε βάθρο", help: "Τέσσερα τετράγωνα δίπλα-δίπλα, κίτρινο φόντο, στρογγυλή τιμή.",
    look: { layout: "posts", postStyle: "podium", priceShape: "auto", tileAnim: "none", slider: false, ink: "dark", accent: "#122a58", stickerKey: null, stickerPos: "auto", bg: { color: "#ffd400", image: null, video: null, anim: "none" }, products: { ...P, max: 4, perRow: 4 } } },
  { key: "band-3", builtIn: true, name: "3 προϊόντα με ζώνη τιμής", help: "Η τιμή μεγάλη σε χρωματιστή ζώνη κάτω από κάθε προϊόν.",
    look: { layout: "posts", postStyle: "band", priceShape: "auto", tileAnim: "none", slider: false, ink: "light", accent: "#f1c400", stickerKey: null, stickerPos: "auto", bg: { color: "#122a58", image: null, video: null, anim: "none" }, products: { ...P, max: 3, perRow: 3 } } },
  { key: "strip-navy", builtIn: true, name: "Λωρίδα με κείμενο και προϊόντα", help: "Τίτλος και κουμπί αριστερά, προϊόντα σε πλαίσια δεξιά.",
    look: { layout: "strip", postStyle: "visual", priceShape: "auto", tileAnim: "none", slider: false, ink: "light", accent: "#f1c400", stickerKey: null, stickerPos: "auto", bg: { color: "#122a58", image: null, video: null, anim: "ambient" }, products: { ...P, max: 3, perRow: 4 } } },
  { key: "cards-white", builtIn: true, name: "Λευκές κάρτες", help: "Λευκές κάρτες με μεγάλη φωτογραφία και την τιμή κάτω δεξιά. Για κάθε μέρα και για φωτογραφίες με λευκό φόντο· το χρώμα της γραμμής και της τιμής το ορίζει η καμπάνια.",
    look: { layout: "posts", postStyle: "clean", priceShape: "auto", tileAnim: "none", slider: false, ink: "dark", accent: "#d62828", stickerKey: null, stickerPos: "auto", bg: { color: "#122a58", image: null, video: null, anim: "none" }, products: { ...P, priceLabel: "", max: 4, perRow: 4 } } },
  { key: "night-hex", builtIn: true, name: "Τετράγωνα πάνω σε εικαστικό", help: "Τρία προϊόντα πάνω στο φόντο της καμπάνιας, με την τιμή μέσα σε σχήμα. Βάζεις το εικαστικό και το σήμα της καμπάνιας και είναι έτοιμο.",
    look: { layout: "posts", postStyle: "visual", priceShape: "hex", tileAnim: "float", slider: false, ink: "light", accent: "#22e06b", stickerKey: null, stickerPos: "auto", bg: { color: "#05060f", image: null, video: null, anim: "spotlight" }, products: { ...P, max: 3, perRow: 3 } } },
];
