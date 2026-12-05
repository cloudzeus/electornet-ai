/**
 * Εμφάνιση των blocks του newsletter: χρώματα (βασικά της Euronics + ελεύθερο hex), γραμματοσειρές που
 * έχουν ελληνικά, κενά και σε ποιες συσκευές φαίνεται ένα block. Καθαρή λογική (τη χρησιμοποιεί και ο client).
 */

export type Align = "left" | "center" | "right";
export type Show = "all" | "desktop" | "mobile";
export type BlockStyle = {
  /** φόντο του block (hex) */
  bg?: string;
  /** χρώμα κειμένου (hex)· χωρίς τιμή: σκούρο, ή λευκό πάνω σε σκούρο φόντο */
  color?: string;
  /** χρώμα κουμπιών / τιμών (hex)· χωρίς τιμή: κίτρινο Euronics */
  accent?: string;
  font?: string;
  align?: Align;
  padTop?: number;
  padBottom?: number;
  show?: Show;
  /** μέγεθος τίτλου */
  size?: "L" | "M";
  /** εικόνα φόντου της ζώνης (JPG/PNG έτοιμο για email)· στο Outlook των Windows φαίνεται μόνο το `bg` */
  bgImage?: string;
  bgMode?: BgMode;
  bgPos?: BgPos;
  /** εσωτερικό περιθώριο αριστερά/δεξιά (μέσα στο φόντο)· χωρίς τιμή 36 */
  padX?: number;
  /** εξωτερικό περιθώριο (έξω από το φόντο, λευκό της κάρτας) */
  mTop?: number;
  mBottom?: number;
  mX?: number;
  /** χρώμα του εξωτερικού περιθωρίου· χωρίς τιμή το ίδιο με το φόντο της ζώνης */
  mBg?: string;
  /** γωνίες κουμπιών (px)· χωρίς τιμή «χάπι» */
  btnRadius?: number;
} & Partial<Record<`${Role}Size`, number> & Record<`${Role}Weight`, Weight> & Record<`${Role}Spacing`, number> & Record<`${Role}Line`, number>>;

/** Τα κομμάτια κειμένου μιας ζώνης που παίρνουν δικό τους μέγεθος και πάχος. */
export type Role = "title" | "text" | "price" | "btn";
export type Weight = 400 | 600 | 700 | 800;
export const WEIGHTS: { key: Weight; label: string }[] = [
  { key: 400, label: "Κανονικά" },
  { key: 600, label: "Μεσαία" },
  { key: 700, label: "Έντονα" },
  { key: 800, label: "Πολύ έντονα" },
];
export const SIZE_MIN = 10, SIZE_MAX = 56;
/** Απόσταση γραμμάτων σε px (βήμα 0,5). */
export const SPACING_MIN = -2, SPACING_MAX = 12;
/** Διάστιχο (πολλαπλάσιο του μεγέθους, βήμα 0,05). */
export const LINE_MIN = 0.8, LINE_MAX = 2.5;
/** Γωνίες κουμπιού, με τη σειρά του επιλογέα· 999 = «χάπι» (η προεπιλογή). */
export const BTN_RADII: { key: number; label: string }[] = [
  { key: 0, label: "Ίσιες" },
  { key: 4, label: "Λίγο" },
  { key: 10, label: "Πολύ" },
  { key: 999, label: "Χάπι" },
];
type RoleDef = { role: Role; label: string; size: number; weight: Weight; line: number; spacing?: number };
const BTN: RoleDef = { role: "btn", label: "Κουμπί", size: 16, weight: 800, line: 1.2 };
/** Ποια κομμάτια κειμένου έχει κάθε ζώνη και οι προεπιλογές τους (ίδιες με την παλιά εμφάνιση). */
export function textRoles(type: string, s?: BlockStyle): RoleDef[] {
  const m = s?.size === "M";
  switch (type) {
    case "hero": return [{ role: "title", label: "Τίτλος", size: m ? 22 : 28, weight: 800, line: 1.2 }, { role: "text", label: "Υπότιτλος", size: 16, weight: 400, line: 1.55 }];
    case "heading": return [{ role: "title", label: "Τίτλος", size: m ? 20 : 26, weight: 800, line: 1.25 }];
    case "text": return [{ role: "text", label: "Κείμενο", size: 16, weight: 400, line: 1.55 }];
    case "cta": return [BTN];
    case "split": return [{ role: "title", label: "Τίτλος", size: 20, weight: 800, line: 1.25 }, { role: "text", label: "Κείμενο", size: 15, weight: 400, line: 1.55 }, BTN];
    case "products": return [{ role: "title", label: "Όνομα προϊόντος", size: 15, weight: 700, line: 1.3 }, { role: "text", label: "Μάρκα", size: 14, weight: 700, line: 1.35 }, { role: "price", label: "Τιμή", size: 17, weight: 800, line: 1.35 }, BTN];
    case "coupon": return [{ role: "title", label: "Κωδικός", size: 28, weight: 800, spacing: 4, line: 1.35 }, { role: "text", label: "Κείμενο", size: 15, weight: 400, line: 1.5 }];
    case "ermis": return [{ role: "text", label: "Κείμενο", size: 15, weight: 400, line: 1.55 }];
    default: return [];
  }
}
/** Μέγεθος και πάχος ενός κομματιού: ό,τι όρισε ο χρήστης, αλλιώς η προεπιλογή της ζώνης. */
export function typo(type: string, s: BlockStyle | undefined, role: Role): { size: number; weight: Weight; line: number; spacing: number } {
  const d: Omit<RoleDef, "role" | "label"> = textRoles(type, s).find((r) => r.role === role) ?? { size: 16, weight: 400, line: 1.5 };
  return { size: s?.[`${role}Size`] ?? d.size, weight: s?.[`${role}Weight`] ?? d.weight, line: s?.[`${role}Line`] ?? d.line, spacing: s?.[`${role}Spacing`] ?? d.spacing ?? 0 };
}
export type BgMode = "cover" | "contain" | "repeat" | "repeat-x";
export type BgPos = "top" | "center" | "bottom";
/** Τρόποι εικόνας φόντου, με τη σειρά του επιλογέα. */
export const BG_MODES: { key: BgMode; label: string; help: string }[] = [
  { key: "cover", label: "Γέμισμα", help: "Η εικόνα καλύπτει όλη τη ζώνη· οι άκρες μπορεί να κοπούν" },
  { key: "contain", label: "Ολόκληρη", help: "Φαίνεται όλη η εικόνα· τα κενά παίρνουν το χρώμα φόντου" },
  { key: "repeat", label: "Επανάληψη", help: "Μοτίβο που επαναλαμβάνεται παντού (π.χ. υφή)" },
  { key: "repeat-x", label: "Επανάληψη οριζόντια", help: "Λωρίδα που επαναλαμβάνεται μόνο στο πλάτος" },
];
/** CSS της εικόνας φόντου για inline style (χωρίς το χρώμα). */
export function bgCss(s: BlockStyle, src: string): string {
  const mode = s.bgMode ?? "cover", pos = s.bgPos ?? "center";
  const size = mode === "cover" ? "cover" : mode === "contain" ? "contain" : "auto";
  const repeat = mode === "repeat" ? "repeat" : mode === "repeat-x" ? "repeat-x" : "no-repeat";
  return `background-image:url('${src.replace(/['"()\\\s]/g, encodeURIComponent)}');background-size:${size};background-repeat:${repeat};background-position:center ${pos}`;
}

/** Τα βασικά χρώματα της Euronics (ίδια με το email design system), με τη σειρά που φαίνονται στον επιλογέα. */
export const PALETTE: { hex: string; name: string }[] = [
  { hex: "#122A58", name: "Μπλε Euronics" },
  { hex: "#1D428A", name: "Μπλε" },
  { hex: "#F1C400", name: "Κίτρινο Euronics" },
  { hex: "#D62828", name: "Κόκκινο προσφοράς" },
  { hex: "#1E7B3C", name: "Πράσινο" },
  { hex: "#1A1A1A", name: "Μαύρο κειμένου" },
  { hex: "#4D4D4D", name: "Γκρι κειμένου" },
  { hex: "#F5F6F9", name: "Ανοιχτό γκρι" },
  { hex: "#FFFFFF", name: "Λευκό" },
];

/**
 * Γραματοσειρές με ελληνικά. `google`: κατεβαίνει από Google Fonts — φαίνεται σε Apple Mail, iPhone, Samsung Mail·
 * Gmail και Outlook δείχνουν την `fallback`. Οι υπόλοιπες υπάρχουν σε κάθε υπολογιστή και κινητό.
 */
export const FONTS: Record<string, { label: string; stack: string; google?: string; fallback?: string }> = {
  manrope: { label: "Manrope · Euronics", stack: "Manrope, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif", google: "Manrope:wght@400;600;700;800", fallback: "Arial" },
  "noto-sans": { label: "Noto Sans", stack: "'Noto Sans', Arial, Helvetica, sans-serif", google: "Noto+Sans:wght@400;600;700;800", fallback: "Arial" },
  "noto-serif": { label: "Noto Serif", stack: "'Noto Serif', Georgia, 'Times New Roman', serif", google: "Noto+Serif:wght@400;600;700;800", fallback: "Georgia" },
  "roboto-condensed": { label: "Roboto Condensed", stack: "'Roboto Condensed', 'Arial Narrow', Arial, sans-serif", google: "Roboto+Condensed:wght@400;600;700;800", fallback: "Arial Narrow" },
  comfortaa: { label: "Comfortaa", stack: "Comfortaa, 'Trebuchet MS', Arial, sans-serif", google: "Comfortaa:wght@400;600;700", fallback: "Trebuchet MS" },
  arial: { label: "Arial", stack: "Arial, Helvetica, sans-serif" },
  verdana: { label: "Verdana", stack: "Verdana, Geneva, sans-serif" },
  tahoma: { label: "Tahoma", stack: "Tahoma, Verdana, sans-serif" },
  trebuchet: { label: "Trebuchet MS", stack: "'Trebuchet MS', Tahoma, sans-serif" },
  georgia: { label: "Georgia", stack: "Georgia, 'Times New Roman', serif" },
  times: { label: "Times New Roman", stack: "'Times New Roman', Times, serif" },
};
export const DEFAULT_FONT = "manrope";
export const fontStack = (key?: string) => (FONTS[key ?? ""] ?? FONTS[DEFAULT_FONT]).stack;
/** Οι γραμματοσειρές Google που χρειάζεται το email (για το <link> στο <head>). */
export const googleFonts = (keys: (string | undefined)[]) => [...new Set(keys.map((k) => FONTS[k ?? DEFAULT_FONT]?.google).filter((g): g is string => !!g))];

export const isHex = (s: unknown): s is string => typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s);
const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
/** Λόγος αντίθεσης WCAG (1–21). Για κανονικό κείμενο θέλει τουλάχιστον 4,5. */
export function contrast(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
/** Σκούρο φόντο = το λευκό κείμενο διαβάζεται (≥ 4,5). */
export const isDark = (bg: string) => isHex(bg) && contrast(bg, "#FFFFFF") >= 4.5;
/** Κείμενο πάνω σε κουμπί: λευκό σε σκούρο, μπλε Euronics σε ανοιχτό (όπως το κίτρινο κουμπί). */
export const labelOn = (bg: string) => (isDark(bg) ? "#FFFFFF" : "#122A58");

const ALIGN = new Set<Align>(["left", "center", "right"]);
const SHOW = new Set<Show>(["all", "desktop", "mobile"]);
const px = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(64, Math.round(v / 4) * 4)) : undefined);

/** Ό,τι ήρθε από τον client → μόνο γνωστά κλειδιά με έγκυρες τιμές· κενό αντικείμενο → undefined. */
export function cleanStyle(raw: unknown): BlockStyle | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const o = raw as Record<string, unknown>;
  const s: BlockStyle = {};
  if (isHex(o.bg)) s.bg = o.bg.toUpperCase();
  if (isHex(o.color)) s.color = o.color.toUpperCase();
  if (isHex(o.accent)) s.accent = o.accent.toUpperCase();
  if (typeof o.font === "string" && FONTS[o.font]) s.font = o.font;
  if (ALIGN.has(o.align as Align)) s.align = o.align as Align;
  const t = px(o.padTop), b = px(o.padBottom);
  if (t !== undefined) s.padTop = t;
  if (b !== undefined) s.padBottom = b;
  if (SHOW.has(o.show as Show) && o.show !== "all") s.show = o.show as Show;
  if (o.size === "L" || o.size === "M") s.size = o.size;
  for (const k of ["padX", "mTop", "mBottom", "mX"] as const) { const v = px(o[k]); if (v !== undefined) s[k] = v; }
  for (const r of ["title", "text", "price", "btn"] as const) {
    const z = o[`${r}Size`], w = o[`${r}Weight`];
    if (typeof z === "number" && Number.isFinite(z)) s[`${r}Size`] = Math.max(SIZE_MIN, Math.min(SIZE_MAX, Math.round(z)));
    if (WEIGHTS.some((x) => x.key === w)) s[`${r}Weight`] = w as Weight;
    const lh = o[`${r}Line`];
    if (typeof lh === "number" && Number.isFinite(lh)) s[`${r}Line`] = Math.max(LINE_MIN, Math.min(LINE_MAX, Math.round(lh * 20) / 20));
    const ls = o[`${r}Spacing`];
    if (typeof ls === "number" && Number.isFinite(ls)) s[`${r}Spacing`] = Math.max(SPACING_MIN, Math.min(SPACING_MAX, Math.round(ls * 2) / 2));
  }
  if (isHex(o.mBg)) s.mBg = o.mBg.toUpperCase();
  if (BTN_RADII.some((r) => r.key === o.btnRadius) && o.btnRadius !== 999) s.btnRadius = o.btnRadius as number;
  if (typeof o.bgImage === "string" && o.bgImage.trim()) {
    s.bgImage = o.bgImage.trim();
    if (["cover", "contain", "repeat", "repeat-x"].includes(o.bgMode as string) && o.bgMode !== "cover") s.bgMode = o.bgMode as BgMode;
    if ((o.bgPos === "top" || o.bgPos === "bottom")) s.bgPos = o.bgPos;
  }
  return Object.keys(s).length ? s : undefined;
}
