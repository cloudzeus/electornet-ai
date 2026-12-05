/**
 * Ψηφιακοί κατάλογοι (flipbook): το μοντέλο ενός τεύχους — σελίδες με φόντο, ελεύθερα στοιχεία και ζώνες
 * περιεχομένου. Μία μορφή, ένας renderer (lib/katalogos/render.tsx) για editor, δημόσια προβολή και PDF.
 * Συντεταγμένες: λογικά px πάνω σε σταθερό μέγεθος σελίδας (CATALOG_SIZES)· η κλίμακα είναι θέμα του καμβά.
 */

export const CATALOG_SIZES = {
  a4: { w: 794, h: 1123, label: "A4 κατακόρυφο" },
  a4l: { w: 1123, h: 794, label: "A4 οριζόντιο" },
  sq: { w: 940, h: 940, label: "Τετράγωνο" },
} as const;
export type CatalogSize = keyof typeof CATALOG_SIZES;

/** Φόντο σελίδας: χρώμα, διαβάθμιση (color→color2), εικόνα από τη βιβλιοθήκη media. */
export type CatBg = { color?: string; color2?: string; image?: string | null; fit?: "cover" | "contain"; posX?: number; posY?: number; opacity?: number };

export type ProductBit = "image" | "brand" | "title" | "sku" | "desc" | "price" | "was" | "discount" | "energy" | "availability" | "view" | "cart";
export const PRODUCT_BITS: { key: ProductBit; label: string }[] = [
  { key: "image", label: "Εικόνα" }, { key: "brand", label: "Μάρκα" }, { key: "title", label: "Όνομα" }, { key: "sku", label: "SKU" },
  { key: "desc", label: "Περιγραφή" }, { key: "price", label: "Τιμή" }, { key: "was", label: "Διαγραμμένη" }, { key: "discount", label: "Έκπτωση %" },
  { key: "energy", label: "Ενεργ. κλάση" }, { key: "availability", label: "Διαθεσιμότητα" }, { key: "view", label: "Κουμπί «Δες το»" }, { key: "cart", label: "Κουμπί καλαθιού" },
];
export const PRODUCT_BITS_DEFAULT: Partial<Record<ProductBit, boolean>> = { image: true, brand: true, title: true, price: true, was: true, discount: true, energy: true, cart: true };

export type Align = "left" | "center" | "right";

/** Component μέσα σε ζώνη (§7 της προδιαγραφής). */
export type ZoneItem =
  | { id: string; type: "heading"; level: 2 | 3 | 4 | 5 | 6; text: string; size?: number; weight?: number; color?: string; align?: Align; lh?: number; ls?: number }
  | { id: string; type: "text"; text: string; size?: number; weight?: number; color?: string; align?: Align; lh?: number }
  | { id: string; type: "image"; url: string; alt?: string; h?: number; fit?: "cover" | "contain"; radius?: number; href?: string; opacity?: number }
  | { id: string; type: "button"; kind?: "button" | "link"; label: string; href: string; color?: string; bg?: string; size?: number; radius?: number; align?: Align; newTab?: boolean }
  | { id: string; type: "product"; productId: string; layout?: "v" | "h"; show?: Partial<Record<ProductBit, boolean>>; priceSize?: "s" | "m" | "l" | "xl"; priceColor?: string; bg?: string; radius?: number; /** εναλλακτική φωτογραφία του ίδιου προϊόντος */ imageUrl?: string | null }
  | { id: string; type: "divider"; color?: string; thickness?: number }
  | { id: string; type: "spacer"; size?: number };

/** Ελεύθερο στοιχείο πάνω στη σελίδα. Η σειρά στον πίνακα els = σειρά επιπέδων (τελευταίο = πιο μπροστά). */
export type CatElBase = {
  id: string; x: number; y: number; w: number; h: number; rot?: number; opacity?: number; locked?: boolean;
  /** κοινά εφέ εμφάνισης: 0=καμία σκιά, 1=απαλή, 2=μέτρια, 3=έντονη */
  shadow?: 0 | 1 | 2 | 3; borderColor?: string | null; borderW?: number;
};
export type CatEl = CatElBase & (
  | { type: "image"; url: string; alt?: string; fit?: "cover" | "contain"; radius?: number; href?: string; flip?: boolean }
  | { type: "shape"; shape: "rect" | "circle" | "line"; fill: string; radius?: number }
  | { type: "text"; text: string; size: number; weight?: number; color?: string; align?: Align; lh?: number; ls?: number; bg?: string; pad?: number; radius?: number }
  | { type: "zone"; bg?: string; image?: string | null; radius?: number; border?: string | null; pad?: number; gap?: number; layout?: "v" | "h" | "grid"; cols?: number; items: ZoneItem[] }
);
export type CatZone = Extract<CatEl, { type: "zone" }>;

export type CatPage = { id: string; name?: string; bg: CatBg; els: CatEl[] };

export type CatalogDoc = {
  key: string;
  title: string;
  description?: string;
  /** εικόνα-μικρογραφία για τη λίστα· κενό = μικρογραφία της 1ης σελίδας */
  cover?: string | null;
  size: CatalogSize;
  validFrom?: string | null;
  validTo?: string | null;
  archived?: boolean;
  /** το PDF της τελευταίας δημοσίευσης (φτιάχνεται στη δημοσίευση, όχι σε κάθε λήψη) */
  pdf?: { url: string; at: string } | null;
  pages: CatPage[];
};

export const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const newPage = (name?: string): CatPage => ({ id: uid(), ...(name ? { name } : {}), bg: { color: "#ffffff" }, els: [] });

export function newCatalogDoc(key: string, title: string): CatalogDoc {
  const { w, h } = CATALOG_SIZES.a4;
  const cover: CatPage = {
    id: uid(), name: "Εξώφυλλο",
    bg: { color: "#122a58", color2: "#1d428a" },
    els: [
      { id: uid(), type: "text", text: title, x: Math.round(w * 0.08), y: Math.round(h * 0.32), w: Math.round(w * 0.84), h: 150, size: 64, weight: 800, color: "#ffffff", align: "left", lh: 1.05 },
      { id: uid(), type: "text", text: "euronics.gr", x: Math.round(w * 0.08), y: h - 110, w: 300, h: 40, size: 22, weight: 800, color: "#ffffff" },
    ],
  };
  return { key, title, size: "a4", pages: [cover, newPage(), { ...newPage("Οπισθόφυλλο"), bg: { color: "#122a58" } }] };
}

/** Σελίδες με όνομα θέσης: Εξώφυλλο / 1…Ν / Οπισθόφυλλο. */
export const pageLabel = (i: number, total: number) => (i === 0 ? "Εξώφυλλο" : i === total - 1 && total > 1 ? "Οπισθόφ." : String(i));

export function productIdsOf(doc: CatalogDoc): string[] {
  const ids = new Set<string>();
  for (const p of doc.pages) for (const el of p.els) if (el.type === "zone") for (const it of el.items) if (it.type === "product" && it.productId) ids.add(it.productId);
  return [...ids];
}

/** Σύνδεσμοι μόνο μέσα στο site ή https — τίποτα εκτελέσιμο (javascript: κ.λπ.). */
export const safeHref = (v: unknown): string => {
  const s = typeof v === "string" ? v.trim() : "";
  return /^(\/(?!\/)|https?:\/\/)/.test(s) ? s.slice(0, 500) : "";
};

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const color = (v: unknown, d?: string) => (typeof v === "string" && HEX.test(v.trim()) ? v.trim().toLowerCase() : d);
const num = (v: unknown, min: number, max: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n * 100) / 100)) : d; };
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/**
 * Καθάρισμα πριν την αποθήκευση: κρατά μόνο γνωστά πεδία, κόβει χρώματα/αριθμούς/συνδέσμους σε ασφαλή όρια.
 * Γράφουν μόνο διαχειριστές, αλλά το έγγραφο καταλήγει σε δημόσιο HTML — τα όρια μπαίνουν εδώ, μία φορά.
 */
export function normalizeDoc(x: unknown): CatalogDoc | null {
  if (!x || typeof x !== "object") return null;
  const d = x as Record<string, unknown>;
  const key = str(d.key, 80).trim();
  const title = str(d.title, 160).trim();
  if (!key || !title || !Array.isArray(d.pages)) return null;
  const size: CatalogSize = typeof d.size === "string" && d.size in CATALOG_SIZES ? (d.size as CatalogSize) : "a4";
  const S = CATALOG_SIZES[size];
  const iso = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);
  const bg = (b: unknown): CatBg => {
    const o = (b && typeof b === "object" ? b : {}) as Record<string, unknown>;
    return {
      color: color(o.color, "#ffffff"),
      ...(color(o.color2) ? { color2: color(o.color2) } : {}),
      ...(typeof o.image === "string" && o.image ? { image: str(o.image, 600), fit: o.fit === "contain" ? "contain" as const : "cover" as const, posX: num(o.posX, 0, 100, 50), posY: num(o.posY, 0, 100, 50), opacity: num(o.opacity, 0.05, 1, 1) } : {}),
    };
  };
  const zItem = (r: unknown): ZoneItem | null => {
    if (!r || typeof r !== "object") return null;
    const o = r as Record<string, unknown>;
    const id = str(o.id, 40) || uid();
    const align = o.align === "center" || o.align === "right" ? o.align : undefined;
    switch (o.type) {
      case "heading": return { id, type: "heading", level: [2, 3, 4, 5, 6].includes(Number(o.level)) ? (Number(o.level) as 2) : 3, text: str(o.text, 400), size: num(o.size, 10, 120, 28), weight: num(o.weight, 300, 900, 800), ...(color(o.color) ? { color: color(o.color) } : {}), ...(align ? { align } : {}), lh: num(o.lh, 0.8, 3, 1.15), ls: num(o.ls, -5, 20, 0) };
      case "text": return { id, type: "text", text: str(o.text, 4000), size: num(o.size, 8, 60, 14), weight: num(o.weight, 300, 900, 400), ...(color(o.color) ? { color: color(o.color) } : {}), ...(align ? { align } : {}), lh: num(o.lh, 0.8, 3, 1.45) };
      case "image": return typeof o.url === "string" && o.url ? { id, type: "image", url: str(o.url, 600), alt: str(o.alt, 300), h: num(o.h, 20, S.h, 160), fit: o.fit === "cover" ? "cover" : "contain", radius: num(o.radius, 0, 200, 0), ...(safeHref(o.href) ? { href: safeHref(o.href) } : {}), opacity: num(o.opacity, 0.05, 1, 1) } : null;
      case "button": return { id, type: "button", kind: o.kind === "link" ? "link" : "button", label: str(o.label, 120) || "Κουμπί", href: safeHref(o.href), color: color(o.color, "#122a58"), bg: color(o.bg, "#f1c400"), size: num(o.size, 8, 40, 14), radius: num(o.radius, 0, 99, 10), ...(align ? { align } : {}), ...(o.newTab ? { newTab: true } : {}) };
      case "product": return typeof o.productId === "string" && o.productId ? {
        id, type: "product", productId: str(o.productId, 60), layout: o.layout === "h" ? "h" : "v",
        show: Object.fromEntries(PRODUCT_BITS.filter((b) => { const s = (o.show ?? {}) as Record<string, unknown>; return b.key in s ? !!s[b.key] : !!PRODUCT_BITS_DEFAULT[b.key]; }).map((b) => [b.key, true])),
        priceSize: o.priceSize === "s" || o.priceSize === "l" || o.priceSize === "xl" ? o.priceSize : "m",
        priceColor: color(o.priceColor, "#122a58"), bg: color(o.bg, "#ffffff"), radius: num(o.radius, 0, 60, 10),
        ...(typeof o.imageUrl === "string" && o.imageUrl ? { imageUrl: str(o.imageUrl, 600) } : {}),
      } : null;
      case "divider": return { id, type: "divider", color: color(o.color, "#e2e2e2"), thickness: num(o.thickness, 1, 20, 1) };
      case "spacer": return { id, type: "spacer", size: num(o.size, 2, 400, 16) };
      default: return null;
    }
  };
  const el = (r: unknown): CatEl | null => {
    if (!r || typeof r !== "object") return null;
    const o = r as Record<string, unknown>;
    const base: CatElBase = {
      id: str(o.id, 40) || uid(),
      x: num(o.x, -S.w, S.w * 2, 40), y: num(o.y, -S.h, S.h * 2, 40),
      w: num(o.w, 8, S.w * 2, 200), h: num(o.h, 8, S.h * 2, 100),
      ...(num(o.rot, -180, 180, 0) ? { rot: num(o.rot, -180, 180, 0) } : {}),
      ...(num(o.opacity, 0.05, 1, 1) !== 1 ? { opacity: num(o.opacity, 0.05, 1, 1) } : {}),
      ...(o.locked ? { locked: true } : {}),
      ...(num(o.shadow, 0, 3, 0) ? { shadow: num(o.shadow, 0, 3, 0) as 1 } : {}),
      ...(color(o.borderColor) ? { borderColor: color(o.borderColor), borderW: num(o.borderW, 1, 20, 2) } : {}),
    };
    const align = o.align === "center" || o.align === "right" ? o.align : undefined;
    switch (o.type) {
      case "image": return typeof o.url === "string" && o.url ? { ...base, type: "image", url: str(o.url, 600), alt: str(o.alt, 300), fit: o.fit === "cover" ? "cover" : "contain", radius: num(o.radius, 0, 300, 0), ...(safeHref(o.href) ? { href: safeHref(o.href) } : {}), ...(o.flip ? { flip: true } : {}) } : null;
      case "shape": return { ...base, type: "shape", shape: o.shape === "circle" ? "circle" : o.shape === "line" ? "line" : "rect", fill: color(o.fill, "#1d428a")!, radius: num(o.radius, 0, 300, 0) };
      case "text": return { ...base, type: "text", text: str(o.text, 2000), size: num(o.size, 8, 200, 24), weight: num(o.weight, 300, 900, 700), ...(color(o.color) ? { color: color(o.color) } : {}), ...(align ? { align } : {}), lh: num(o.lh, 0.8, 3, 1.15), ls: num(o.ls, -5, 20, 0), ...(color(o.bg) ? { bg: color(o.bg) } : {}), pad: num(o.pad, 0, 120, 0), radius: num(o.radius, 0, 120, 0) };
      case "zone": return {
        ...base, type: "zone",
        ...(color(o.bg) ? { bg: color(o.bg) } : {}),
        ...(typeof o.image === "string" && o.image ? { image: str(o.image, 600) } : {}),
        radius: num(o.radius, 0, 120, 12), ...(color(o.border) ? { border: color(o.border) } : {}),
        pad: num(o.pad, 0, 120, 14), gap: num(o.gap, 0, 80, 12),
        layout: o.layout === "h" ? "h" : o.layout === "grid" ? "grid" : "v",
        cols: num(o.cols, 1, 6, 2),
        items: (Array.isArray(o.items) ? o.items : []).map(zItem).filter((x): x is ZoneItem => !!x).slice(0, 60),
      };
      default: return null;
    }
  };
  const pages: CatPage[] = (d.pages as unknown[]).slice(0, 120).map((p) => {
    const o = (p && typeof p === "object" ? p : {}) as Record<string, unknown>;
    return { id: str(o.id, 40) || uid(), ...(str(o.name, 60).trim() ? { name: str(o.name, 60).trim() } : {}), bg: bg(o.bg), els: (Array.isArray(o.els) ? o.els : []).map(el).filter((x): x is CatEl => !!x).slice(0, 120) };
  });
  if (!pages.length) pages.push(newPage());
  const pdf = d.pdf && typeof d.pdf === "object" && typeof (d.pdf as Record<string, unknown>).url === "string" ? { url: str((d.pdf as Record<string, unknown>).url, 600), at: iso((d.pdf as Record<string, unknown>).at) ?? new Date().toISOString() } : null;
  return {
    key, title, description: str(d.description, 500), cover: typeof d.cover === "string" && d.cover ? str(d.cover, 600) : null,
    size, validFrom: iso(d.validFrom), validTo: iso(d.validTo), ...(d.archived ? { archived: true } : {}), pdf, pages,
  };
}
