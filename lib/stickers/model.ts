/**
 * Sticker designer model. `StickerParams` is what the CMS stores (JSON) and
 * what <StickerSvg> renders — the same renderer runs in the admin designer,
 * the storefront product card and the export (SVG/PNG to the media library).
 */
export type StickerShape = "circle" | "burst" | "seal" | "badge" | "pill" | "ribbon" | "tag" | "hex" | "art";
export type StickerIcon = "none" | "gift" | "percent" | "star" | "zap" | "trophy" | "tag" | "heart" | "truck";
export type StickerPosition = "tl" | "tr" | "bl" | "br" | "center";
export type StickerAnimation = "none" | "shimmer" | "breathe" | "wiggle" | "bump";

export interface StickerLine {
  text: string;
  /** 0 = auto-fit· ό,τι κι αν δοθεί, ποτέ μεγαλύτερο από όσο χωρά στο sticker */
  size: number;
  /** μέγεθος γραμμάτων ως ποσοστό του μέγιστου που χωρά (0.3–1, προεπιλογή 1) */
  scale?: number;
  weight: 700 | 800 | 900;
  upper: boolean;
  spacing: number;
}

export interface StickerParams {
  shape: StickerShape;
  /** rendered width on the product card, px */
  size: number;
  fill: string;
  fill2: string | null;
  color: string;
  border: string | null;
  borderWidth: number;
  shadow: boolean;
  rotate: number;
  /** burst points (12–28) / seal scallops (10–24) */
  points: number;
  lines: StickerLine[];
  icon: StickerIcon;
  position: StickerPosition;
  /** ελεύθερη θέση στη φωτογραφία της κάρτας, % (0 = αριστερά / πάνω, 100 = δεξιά / κάτω) — υπερισχύει της `position` */
  x?: number;
  y?: number;
  animation: StickerAnimation;
  /** shape «art»: vector σχήμα της βιβλιοθήκης ή SVG που ανέβηκε (καθαρισμένο) — το κείμενο μπαίνει στην περιοχή `art.text` */
  art?: import("./art").StickerArt | null;
}

export const BRAND_COLORS: { label: string; value: string }[] = [
  { label: "Navy", value: "#122A58" },
  { label: "Blue", value: "#1D428A" },
  { label: "Yellow", value: "#F1C400" },
  { label: "Red (εκπτώσεις)", value: "#D62828" },
  { label: "Green", value: "#1E7B3C" },
  { label: "White", value: "#FFFFFF" },
  { label: "Ink", value: "#1A1A1A" },
];

const line = (text: string, o: Partial<StickerLine> = {}): StickerLine => ({ text, size: 0, weight: 800, upper: false, spacing: 0, ...o });

export const DEFAULT_STICKER: StickerParams = {
  shape: "burst",
  size: 96,
  fill: "#F1C400",
  fill2: null,
  color: "#122A58",
  border: null,
  borderWidth: 0,
  shadow: true,
  rotate: -8,
  points: 20,
  lines: [line("1+1", { weight: 900 }), line("δώρο", { weight: 700 })],
  icon: "none",
  position: "br",
  animation: "shimmer",
};

/** Ready-made brand templates — starting points in the designer. */
export const STICKER_PRESETS: { key: string; name: string; params: StickerParams }[] = [
  { key: "bogo", name: "1+1 δώρο", params: { ...DEFAULT_STICKER } },
  { key: "discount", name: "Έκπτωση −20%", params: { ...DEFAULT_STICKER, shape: "circle", fill: "#D62828", color: "#FFFFFF", rotate: -6, lines: [line("−20%", { weight: 900 }), line("έως 31/10", { weight: 700 })], animation: "breathe" } },
  { key: "gift", name: "Δώρο μαζί", params: { ...DEFAULT_STICKER, shape: "ribbon", size: 150, fill: "#F1C400", color: "#122A58", rotate: 0, position: "tr", icon: "gift", lines: [line("Δώρο μαζί", { weight: 800 })], animation: "shimmer" } },
  { key: "new", name: "Νέο", params: { ...DEFAULT_STICKER, shape: "badge", size: 72, fill: "#122A58", color: "#FFFFFF", rotate: 0, position: "tl", lines: [line("Νέο", { weight: 800, upper: true, spacing: 1 })], animation: "none", shadow: false } },
  { key: "contest", name: "Διαγωνισμός", params: { ...DEFAULT_STICKER, shape: "pill", size: 150, fill: "#122A58", color: "#F1C400", rotate: 0, position: "tl", icon: "star", lines: [line("Διαγωνισμός", { weight: 800 })], animation: "shimmer", shadow: true } },
  { key: "cashback", name: "Cashback", params: { ...DEFAULT_STICKER, shape: "seal", fill: "#1E7B3C", color: "#FFFFFF", rotate: 6, points: 16, lines: [line("−50 €", { weight: 900 }), line("cashback", { weight: 700 })], animation: "bump" } },
  { key: "pick", name: "Επιλογή καταστήματος", params: { ...DEFAULT_STICKER, shape: "tag", size: 160, fill: "#122A58", color: "#FFFFFF", rotate: -4, position: "bl", icon: "heart", lines: [line("Επιλογή", { weight: 800 }), line("καταστήματος", { weight: 700 })], animation: "none" } },
  { key: "flash", name: "Flash deal", params: { ...DEFAULT_STICKER, shape: "hex", fill: "#1D428A", fill2: "#122A58", color: "#F1C400", border: "#F1C400", borderWidth: 4, rotate: 0, icon: "zap", lines: [line("Flash", { weight: 900, upper: true, spacing: 1 }), line("48 ώρες", { weight: 700 })], animation: "breathe" } },
];

/** Το ίδιο sticker με άλλο κείμενο ή/και άλλα γράμματα πάνω του (ανά banner)· κάθε γραμμή κρατά το στυλ της αντίστοιχης γραμμής του sticker. */
export function withStickerText(p: StickerParams, texts?: string[] | null, st?: { color?: string; scale?: number; weight?: 700 | 800 | 900; upper?: boolean } | null): StickerParams {
  const own = texts?.some((t) => t.trim());
  if (!own && !st) return p;
  const lines = (own ? texts!.map((t, i) => ({ ...(p.lines[i] ?? p.lines[0] ?? line("")), text: t })) : p.lines)
    .map((l) => ({ ...l, ...(st?.scale ? { scale: st.scale, size: 0 } : {}), ...(st?.weight ? { weight: st.weight } : {}), ...(st?.upper != null ? { upper: st.upper } : {}) }));
  return { ...p, lines, color: st?.color ?? p.color };
}

export const stickerKeyFromName = (name: string) => name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

/** Sticker από έτοιμο συνδυασμό της βιβλιοθήκης σχημάτων. */
export function paramsFromArt(preset: import("./art").ArtPreset): StickerParams {
  const wide = preset.art.w / preset.art.h > 1.6;
  const tall = preset.art.h > preset.art.w * 1.08;
  return {
    ...DEFAULT_STICKER, shape: "art", art: preset.art, size: wide ? 150 : tall ? Math.round((110 * preset.art.w) / preset.art.h) : 104, rotate: wide ? 0 : -6, position: wide ? "tl" : "br",
    fill: preset.palette.fill, fill2: preset.palette.fill2, border: preset.palette.accent, borderWidth: 0, color: preset.palette.color, shadow: true,
    lines: preset.lines.filter((t): t is string => !!t).map((t, i) => line(t, { weight: i === 0 ? 900 : 700 })), icon: "none", animation: "none",
  };
}

const PRESET_XY: Record<StickerPosition, [number, number]> = { tl: [0, 0], tr: [100, 0], bl: [0, 100], br: [100, 100], center: [50, 50] };
/** Η θέση του sticker σε % (από τις ελεύθερες συντεταγμένες ή από τη γωνία). */
export const stickerXY = (p: Pick<StickerParams, "position" | "x" | "y">): [number, number] => (p.x != null && p.y != null ? [p.x, p.y] : PRESET_XY[p.position] ?? [100, 100]);
export const presetXY = (pos: StickerPosition) => PRESET_XY[pos];
