import type { BrandBlock } from "./brand-store";

/**
 * Σελίδες που φτιάχνει ο διαχειριστής (Σελίδες → «Νέα σελίδα»), π.χ. /starlink. Η σελίδα είναι ΠΕΡΙΟΧΕΣ από πάνω προς τα
 * κάτω· κάθε περιοχή έχει 1–3 στήλες· κάθε στήλη είναι μια «ζώνη» με components (τα ίδια με τις υπόλοιπες σελίδες).
 * Ένα component ανήκει σε στήλη με το `zone` = «<id περιοχής>-<αριθμός στήλης>».
 */
export type RegionLayout = "1" | "1-1" | "2-1" | "1-2" | "1-1-1" | "1-1-1-1";
export const LAYOUTS: { key: RegionLayout; label: string; cols: number[] }[] = [
  { key: "1", label: "Μία στήλη", cols: [1] },
  { key: "1-1", label: "Δύο ίσες", cols: [1, 1] },
  { key: "2-1", label: "Μεγάλη και μικρή", cols: [2, 1] },
  { key: "1-2", label: "Μικρή και μεγάλη", cols: [1, 2] },
  { key: "1-1-1", label: "Τρεις στήλες", cols: [1, 1, 1] },
  { key: "1-1-1-1", label: "Τέσσερις στήλες", cols: [1, 1, 1, 1] },
];
/**
 * Πώς στέκεται μια περιοχή. Κάθε επιλογή που λείπει = η πρώτη της λίστας της (η συνηθισμένη), ώστε να μη γράφεται τίποτα περιττό.
 * valign: οι στήλες μεταξύ τους κάθετα · gap: απόσταση στηλών · pad: αέρας πάνω-κάτω · bg: φόντο · mobile: τι γίνεται στο κινητό.
 */
export const REGION_LOOK = {
  valign: [{ v: "top", t: "Πάνω" }, { v: "center", t: "Κέντρο" }, { v: "bottom", t: "Κάτω" }, { v: "stretch", t: "Ίδιο ύψος" }],
  gap: [{ v: "m", t: "Κανονική" }, { v: "s", t: "Μικρή" }, { v: "l", t: "Μεγάλη" }],
  pad: [{ v: "m", t: "Κανονική" }, { v: "s", t: "Μικρή" }, { v: "l", t: "Μεγάλη" }],
  bg: [{ v: "none", t: "Λευκό" }, { v: "grey", t: "Γκρι" }, { v: "blue", t: "Γαλάζιο" }, { v: "yellow", t: "Κίτρινο" }],
  // «δίπλα-δίπλα και στο κινητό» δεν υπάρχει επίτηδες: σε 360 px ό,τι δεν χωρά βγάζει οριζόντια κύλιση
  mobile: [{ v: "stack", t: "Η μία κάτω από την άλλη" }, { v: "reverse", t: "Πρώτα η τελευταία στήλη" }],
} as const;
export type RegionLook = { [K in keyof typeof REGION_LOOK]?: (typeof REGION_LOOK)[K][number]["v"] };
/**
 * `fixed` = σταθερό κομμάτι του είδους της σελίδας (π.χ. το hero μιας μάρκας): το ζωγραφίζει η ίδια η σελίδα, δεν δέχεται
 * components και δεν σβήνεται· μετακινείται όμως όπως κάθε περιοχή. Οι δικές σου σελίδες δεν έχουν τέτοια.
 */
export type Region = { id: string; name: string; layout: RegionLayout; fixed?: string } & RegionLook;
export type PageMeta = { title: string; description?: string; regions: Region[] };
export type CustomPage = PageMeta & { blocks: BrandBlock[] };

export const colsOf = (r: Region) => (r.fixed ? [1] : LAYOUTS.find((l) => l.key === r.layout)?.cols ?? [1]);
export const zoneKey = (regionId: string, col: number) => `${regionId}-${col}`;
export const zonesOf = (regions: Region[]) => regions.flatMap((r) => (r.fixed ? [] : colsOf(r).map((_, c) => zoneKey(r.id, c))));
const regionOf = (regions: Region[], zone: string) => regions.find((r) => r.id === zone.slice(0, zone.lastIndexOf("-")));
export function zoneLabel(regions: Region[], zone: string) {
  const r = regionOf(regions, zone);
  if (!r) return zone;
  return colsOf(r).length > 1 ? `${r.name} · στήλη ${Number(zone.slice(zone.lastIndexOf("-") + 1)) + 1}` : r.name;
}
export const newRegion = (name: string, layout: RegionLayout = "1"): Region => ({ id: `r${Math.random().toString(36).slice(2, 9)}`, name, layout });

/** Κάθε component σε στήλη που υπάρχει: αν η περιοχή του έχασε στήλες πάει στην τελευταία της· αν χάθηκε η περιοχή, φεύγει. */
export function fitBlocks(regions: Region[], blocks: BrandBlock[]): BrandBlock[] {
  const ok = new Set(zonesOf(regions));
  return blocks.flatMap((b) => {
    if (b.zone && ok.has(b.zone)) return [b];
    const r = b.zone ? regionOf(regions, b.zone) : undefined;
    return r && !r.fixed ? [{ ...b, zone: zoneKey(r.id, colsOf(r).length - 1) }] : [];
  });
}

/**
 * Καθαρές περιοχές από ό,τι ήρθε από τον browser: έγκυρη διάταξη, μοναδικά id χωρίς παύλα, όνομα έως 60 χαρακτήρες.
 * `fixed` = τα σταθερά κομμάτια του είδους της σελίδας (κλειδί → όνομα): το καθένα μένει ακριβώς μία φορά· όποιο λείπει μπαίνει στο τέλος.
 */
export function cleanRegions(input: unknown, fixed: Record<string, string> = {}): Region[] {
  const seen = new Set<string>();
  const part = (k: string): Region => ({ id: k, name: fixed[k], layout: "1", fixed: k });
  const list = (Array.isArray(input) ? input : []).flatMap((x, i) => {
    const f = (x as Partial<Region> | null)?.fixed;
    if (typeof f === "string") { if (!(f in fixed) || seen.has(f)) return []; seen.add(f); return [part(f)]; }
    const r = x as Partial<Region> | null;
    const id = typeof r?.id === "string" && /^[a-z0-9]{2,16}$/.test(r.id) && !seen.has(r.id) && !(r.id in fixed) ? r.id : null;
    if (!id) return [];
    seen.add(id);
    // από τις επιλογές εμφάνισης μένει μόνο ό,τι είναι έγκυρο και διαφέρει από το συνηθισμένο
    const look = Object.fromEntries((Object.keys(REGION_LOOK) as (keyof typeof REGION_LOOK)[]).flatMap((k) => (REGION_LOOK[k].slice(1).some((o) => o.v === r?.[k]) ? [[k, r![k]]] : []))) as RegionLook;
    return [{ id, name: (typeof r?.name === "string" ? r.name.trim().slice(0, 60) : "") || `Περιοχή ${i + 1}`, layout: LAYOUTS.some((l) => l.key === r?.layout) ? r!.layout! : "1", ...look }];
  }).slice(0, 30);
  return [...list, ...Object.keys(fixed).filter((k) => !seen.has(k)).map(part)];
}

/**
 * Διευθύνσεις της ρίζας που έχουν ήδη σελίδα ή φάκελο αρχείων (ο έλεγχος custom-pages-core.test.ts αποτυγχάνει αν προστεθεί
 * φάκελος στο app/ ή στο public/ και λείπει από εδώ), μαζί με τα κλειδιά των Ζωνών σελίδων.
 */
export const RESERVED = new Set([
  "anazitisi", "aporrito", "blog", "brands", "checkout", "cms", "cookies", "diagrafi-dedomenon", "eg", "eggrafi", "eisodos", "entopismos", "epaggelmaties", "epikoinonia", "epistrofes",
  "etaireia", "k", "kalathi", "kartes-dorou", "katalogos", "katastimata", "ksexasa-kodiko", "lista", "logariasmos", "newsletter", "odigos-agoras", "oikonomika-stoixeia", "oroi-chrisis",
  "proion", "proionta", "prosfores", "prosvasimotita", "renew", "sygkrisi", "syndesi", "syxnes-erotiseis", "tropoi-apostolis", "tropoi-pliromis", "wellness", "ypiresies",
  "admin", "api", "feed", "katalogos-print", "promitheftes", "protasi", "synergaton", "design", "fonts", "img", "vendor", "video", "blog-arthro", "nea", "odigoi", "media", "static", "sitemap", "robots",
]);
/** null = η διεύθυνση είναι εντάξει· αλλιώς τι να διορθώσει ο χρήστης. */
export function slugProblem(slug: string): string | null {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length < 2 || slug.length > 60) return "Η διεύθυνση θέλει 2 έως 60 λατινικά γράμματα, αριθμούς ή παύλες, π.χ. starlink.";
  if (RESERVED.has(slug)) return `Το /${slug} είναι ήδη σελίδα του site. Διάλεξε άλλη διεύθυνση.`;
  return null;
}
/** Τίτλος μιας στήλης μέσα στην περιοχή της (ο χάρτης του editor δείχνει ήδη το όνομα της περιοχής από πάνω). */
export function zoneHead(regions: Region[], zone: string) {
  const r = regionOf(regions, zone);
  const cols = r ? colsOf(r) : [1], c = Number(zone.slice(zone.lastIndexOf("-") + 1));
  if (cols.length === 1) return "Components";
  // «μεγάλη/μικρή» μόνο όταν οι στήλες δεν είναι ίσες
  return `Στήλη ${c + 1} από ${cols.length}${cols.some((w) => w !== cols[0]) ? ` · ${cols[c] > 1 ? "μεγάλη" : "μικρή"}` : ""}`;
}

/**
 * Γράψιμο πάνω στη σελίδα: σε ποιο πεδίο ενός component ανήκει το κείμενο που βλέπει ο χρήστης στον καμβά. `part` = ποια
 * παράγραφος, όταν το πεδίο έχει πολλές (χωρίζονται με κενή γραμμή). Δουλεύει για κάθε είδος component χωρίς να το ξέρει.
 */
export type TextSpot = { path: (string | number)[]; part?: number };
const flat = (x: string) => x.replace(/\s+/g, " ").trim();
const paras = (x: string) => x.split(/\n{2,}/);
const NOT_TEXT = new Set(["id", "type", "zone", "href", "src", "image", "imageMobile", "poster", "icon", "look"]);
export function findText(block: unknown, shown: string): TextSpot | null {
  const want = flat(shown);
  if (want.length < 1) return null;
  let part: TextSpot | null = null;
  const walk = (v: unknown, path: (string | number)[]): TextSpot | null => {
    if (typeof v === "string") {
      if (flat(v) === want) return { path };
      const k = paras(v).findIndex((x) => flat(x) === want);
      if (k >= 0) part ??= { path, part: k };
      return null;
    }
    if (!v || typeof v !== "object") return null;
    for (const [k, x] of Array.isArray(v) ? v.entries() : Object.entries(v)) {
      if (typeof k === "string" && NOT_TEXT.has(k)) continue;
      const hit = walk(x, [...path, k]);
      if (hit) return hit;
    }
    return null;
  };
  return walk(block, []) ?? part;
}
export function setText<T>(block: T, spot: TextSpot, value: string): T {
  const put = (v: unknown, path: (string | number)[]): unknown => {
    if (!path.length) {
      if (spot.part == null || typeof v !== "string") return flat(value);
      const l = paras(v); l[spot.part] = value.trim(); return l.join("\n\n");
    }
    const [k, ...rest] = path;
    if (Array.isArray(v)) return v.map((x, i) => (i === k ? put(x, rest) : x));
    return { ...(v as object), [k]: put((v as Record<string, unknown>)[k as string], rest) };
  };
  return put(block, spot.path) as T;
}
