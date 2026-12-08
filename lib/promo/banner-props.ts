import { BANNER_ANIMS, BG_POSITIONS, BG_FITS, BG_ZOOMS, DEFAULT_BANNER_DESIGN, MAX_BANNER_PRODUCTS, PER_ROW, POST_STYLES, PRICE_SHAPES, STICKER_POSITIONS, TILE_ANIMS, normalizeBannerDesign, type BannerDesign, TEXT_KEYS, TEXT_LABELS, type TextType } from "./banner-design";

/**
 * Τα props ενός banner: κάθε ρύθμιση της εμφάνισής του με ένα όνομα («bg.color», «products.perRow»…), ώστε να
 * αντιγράφεται, να επικολλάται και να κληρονομείται σε τρία επίπεδα: Σχέδιο (κοινό, Banner Design) → Καμπάνια (η
 * εμφάνισή της) → Ζώνη (ό,τι αλλάζει μόνο εκεί). Το banner της ζώνης κρατά πάντα το τελικό αποτέλεσμα (AdPlacement.design),
 * άρα το site δεν ξέρει τίποτα για επίπεδα. Ποιο prop «ανήκει» πού βγαίνει από σύγκριση, δεν αποθηκεύεται:
 * τιμή ίδια με τη βάση (σχέδιο + καμπάνια) = κληρονομείται· διαφορετική = «Εδώ». Καθαρό αρχείο (χωρίς βάση).
 */
export type PropValue = string | number | boolean | null | Record<string, unknown> | unknown[];
export type BannerProps = Record<string, PropValue>;
export type PropGroup = "look" | "text" | "layout";
export const PROP_GROUPS: { key: PropGroup; label: string; help: string }[] = [
  { key: "look", label: "Εμφάνιση", help: "Φόντο, χρώματα, σήμα και sticker." },
  { key: "text", label: "Κείμενα", help: "Υπέρτιτλος, τίτλος, κείμενο και κουμπί." },
  { key: "layout", label: "Σχήμα και διάταξη", help: "Λωρίδα ή τετράγωνα, πόσα ανά σειρά σε κάθε συσκευή, κίνηση." },
];
type Opt = { key: string | number | boolean | null; label: string; help?: string };
export interface PropSpec {
  path: string; label: string; group: PropGroup;
  /** «hidden» = ακολουθεί το σχέδιο αλλά ρυθμίζεται με σύρσιμο στον editor του banner, όχι από πεδίο */
  kind: "choice" | "color" | "text" | "image" | "sticker" | "toggle" | "number" | "hidden"
    /** «px» = αριθμός σε pixel, κενό = αυτόματο· «type» = τυπογραφία ενός κειμένου (TextType) */
    | "px" | "type";
  options?: Opt[]; max?: number; min?: number; help?: string;
  /** φαίνεται μόνο όταν έχει νόημα για το σχέδιο (π.χ. «ανά σειρά» μόνο στα τετράγωνα) */
  when?: (d: BannerDesign) => boolean;
  /** μπορεί να το ορίσει η εμφάνιση μιας καμπάνιας */
  campaign?: boolean;
}
const posts = (d: BannerDesign) => d.layout === "posts";
const grid = (d: BannerDesign) => d.layout === "posts" && !d.slider;
export const BANNER_PROPS: PropSpec[] = [
  { path: "bg.color", label: "Χρώμα φόντου", group: "look", kind: "color", campaign: true },
  { path: "bg.image", label: "Εικόνα φόντου", group: "look", kind: "image", campaign: true, help: "Το εικαστικό της καμπάνιας. Καλύπτει όλο το banner." },
  { path: "bg.pos", label: "Θέση εικόνας φόντου", group: "look", kind: "choice", options: BG_POSITIONS.map((p) => ({ key: p.key === "center" ? null : p.key, label: p.label })), when: (d) => !!d.bg.image, campaign: true },
  { path: "bg.fit", label: "Γέμισμα εικόνας φόντου", group: "look", kind: "choice", options: BG_FITS.map((f) => ({ key: f.key === "cover" ? null : f.key, label: f.label })), when: (d) => !!d.bg.image, campaign: true },
  { path: "bg.scope", label: "Εικόνα φόντου σε", group: "look", kind: "choice", options: [{ key: null, label: "Κάθε κάρτα" }, { key: "banner", label: "Όλο το banner" }], when: (d) => !!d.bg.image && d.layout === "posts", campaign: true },
  { path: "bg.zoom", label: "Μεγέθυνση εικόνας φόντου", group: "look", kind: "choice", options: BG_ZOOMS.map((z) => ({ key: z === 100 ? null : z, label: `${z} %` })), when: (d) => !!d.bg.image, campaign: true },
  { path: "bg.anim", label: "Κίνηση φόντου", group: "look", kind: "choice", options: BANNER_ANIMS, campaign: true },
  { path: "ink", label: "Χρώμα γραμμάτων", group: "look", kind: "choice", options: [{ key: "light", label: "Ανοιχτά", help: "Για σκούρο φόντο." }, { key: "dark", label: "Σκούρα", help: "Για φωτεινό φόντο." }], campaign: true },
  { path: "accent", label: "Χρώμα τιμής και κουμπιού", group: "look", kind: "color", campaign: true },
  { path: "logo", label: "Σήμα καμπάνιας", group: "look", kind: "image", campaign: true, help: "PNG με διαφάνεια, π.χ. το «Cyber Week»." },
  { path: "stickerKey", label: "Sticker", group: "look", kind: "sticker", campaign: true },
  { path: "stickerPos", label: "Θέση sticker", group: "look", kind: "choice", options: STICKER_POSITIONS, when: (d) => !!d.stickerKey },
  { path: "kicker", label: "Υπέρτιτλος", group: "text", kind: "text", max: 40, campaign: true, help: "Η μικρή γραμμή πάνω από τον τίτλο, π.χ. το όνομα της καμπάνιας." },
  { path: "title", label: "Τίτλος", group: "text", kind: "text", max: 80 },
  { path: "body", label: "Κείμενο", group: "text", kind: "text", max: 160 },
  { path: "cta", label: "Κουμπί", group: "text", kind: "text", max: 30 },
  { path: "products.priceLabel", label: "Λέξη πάνω από την τιμή", group: "text", kind: "text", max: 12, help: "Π.χ. «ΜΟΝΟ»." },
  ...TEXT_KEYS.map((k): PropSpec => ({ path: `type.${k}`, label: `Γράμματα · ${TEXT_LABELS[k]}`, group: "text", kind: "type", campaign: true })),
  { path: "layout", label: "Σχήμα", group: "layout", kind: "choice", options: [{ key: "strip", label: "Λωρίδα", help: "Κείμενο και κουμπί αριστερά, προϊόντα δεξιά." }, { key: "posts", label: "Τετράγωνα", help: "Ένα τετράγωνο ανά προϊόν, όπως τα post της καμπάνιας." }] },
  { path: "slider", label: "Πώς φαίνονται", group: "layout", kind: "choice", options: [{ key: false, label: "Όλα μαζί" }, { key: true, label: "Ένα τη φορά (slider)", help: "Αλλάζει μόνο του, με βέλη και τελείες." }], when: posts },
  { path: "postStyle", label: "Στυλ τετραγώνου", group: "layout", kind: "choice", options: POST_STYLES, when: posts },
  { path: "priceShape", label: "Σχήμα τιμής", group: "layout", kind: "choice", options: PRICE_SHAPES, when: posts },
  { path: "tileAnim", label: "Κίνηση τετραγώνου", group: "layout", kind: "choice", options: TILE_ANIMS, when: posts },
  ...([["desktop", "υπολογιστής"], ["tablet", "tablet"], ["mobile", "κινητό"]] as const).map(([k, l]): PropSpec => ({ path: `height.${k}`, label: `Ύψος banner · ${l}`, group: "layout", kind: "px", min: 80, max: 1200, help: k === "desktop" ? "Το συνολικό ύψος σε pixel. Κενό = όσο χρειάζεται το περιεχόμενο. Στα τετράγωνα είναι το ύψος κάθε τετραγώνου." : undefined })),
  { path: "products.max", label: "Πόσα προϊόντα φαίνονται", group: "layout", kind: "number", min: 1, max: MAX_BANNER_PRODUCTS },
  { path: "products.perRow", label: "Ανά σειρά · υπολογιστής", group: "layout", kind: "choice", options: PER_ROW.map((n) => ({ key: n, label: String(n) })), when: grid },
  { path: "products.perRowTablet", label: "Ανά σειρά · tablet", group: "layout", kind: "choice", options: [{ key: null, label: "Αυτόματα", help: "Βγαίνει από το «ανά σειρά» του υπολογιστή." }, ...[1, 2, 3, 4].map((n) => ({ key: n, label: String(n) }))], when: grid },
  { path: "products.perRowMobile", label: "Ανά σειρά · κινητό", group: "layout", kind: "choice", options: [{ key: 1, label: "1", help: "Μεγάλα τετράγωνα, ένα κάτω από το άλλο." }, { key: 2, label: "2" }], when: grid },
  { path: "products.showBrand", label: "Μάρκα προϊόντος", group: "layout", kind: "toggle" },
  { path: "products.showEnergy", label: "Ενεργειακή κλάση", group: "layout", kind: "toggle" },
  { path: "products.cutout", label: "Φωτογραφία χωρίς φόντο", group: "layout", kind: "toggle" },
  { path: "free", label: "Θέσεις στοιχείων (σύρσιμο)", group: "layout", kind: "hidden" },
  { path: "hide", label: "Κρυμμένα στοιχεία", group: "layout", kind: "hidden" },
  { path: "holder", label: "Πλαίσιο φωτογραφίας", group: "layout", kind: "hidden" },
  { path: "canvas", label: "Ελεύθερα στοιχεία", group: "layout", kind: "hidden" },
  { path: "noProducts", label: "Χωρίς προϊόντα (μόνο το σχέδιο)", group: "layout", kind: "toggle" },
];
const SPEC = new Map(BANNER_PROPS.map((s) => [s.path, s]));
export const propSpec = (path: string) => SPEC.get(path);
export const CAMPAIGN_PATHS = BANNER_PROPS.filter((s) => s.campaign).map((s) => s.path);

/** Ίδια τιμή; (αντικείμενα με κλειδιά σε όποια σειρά) */
const canon = (v: unknown) => JSON.stringify(v ?? null, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as object).sort(([a], [b]) => a.localeCompare(b))) : x));
export const sameValue = (a: unknown, b: unknown) => canon(a) === canon(b);

export function getProp(d: BannerDesign, path: string): PropValue {
  const [a, b] = path.split(".");
  const o = d as unknown as Record<string, Record<string, PropValue> | PropValue>;
  const v = b ? (o[a] as Record<string, PropValue> | undefined)?.[b] : (o[a] as PropValue);
  return v === undefined ? null : v;
}
/** Βάζει props πάνω σε ένα σχέδιο. Άγνωστα ονόματα αγνοούνται και κάθε τιμή περνά από τον έλεγχο του σχεδίου. */
export function applyProps(d: BannerDesign, props: BannerProps): BannerDesign {
  const o = { ...d, bg: { ...d.bg }, products: { ...d.products }, type: { ...d.type }, height: { ...d.height } } as unknown as Record<string, Record<string, PropValue> | PropValue>;
  for (const [path, v] of Object.entries(props)) {
    if (!SPEC.has(path)) continue;
    const [a, b] = path.split(".");
    if (b) (o[a] as Record<string, PropValue>)[b] = v; else o[a] = v;
  }
  return normalizeBannerDesign(o)!;
}
export const propsOf = (d: BannerDesign, paths: string[] = BANNER_PROPS.map((s) => s.path)): BannerProps => Object.fromEntries(paths.filter((p) => SPEC.has(p)).map((p) => [p, getProp(d, p)]));
/** Ό,τι ήρθε απ' έξω (επικόλληση, βάση) → μόνο γνωστά props με έγκυρες τιμές. */
export function cleanProps(x: unknown, allow?: string[]): BannerProps {
  if (!x || typeof x !== "object" || Array.isArray(x)) return {};
  const keys = Object.keys(x).filter((p) => SPEC.has(p) && (!allow || allow.includes(p)));
  return propsOf(applyProps(DEFAULT_BANNER_DESIGN, x as BannerProps), keys);
}

/** Η βάση μιας ζώνης: το σχέδιό της με την εμφάνιση της καμπάνιας από πάνω. */
export const baseProps = (design: BannerDesign, look: BannerProps = {}): BannerProps => ({ ...propsOf(design), ...look });
export type PropOrigin = "design" | "campaign" | "here";
export const ORIGIN_LABEL: Record<PropOrigin, string> = { design: "Σχέδιο", campaign: "Καμπάνια", here: "Εδώ" };
export const propOrigin = (current: BannerDesign, base: BannerProps, look: BannerProps, path: string): PropOrigin =>
  !sameValue(getProp(current, path), base[path]) ? "here" : path in look ? "campaign" : "design";

export interface PropChange { path: string; label: string; from: string; to: string; /** «change» = η ζώνη το παίρνει· «own» = το έχει αλλάξει η ίδια, μένει· «campaign» = το ορίζει η καμπάνια, μένει */ kind: "change" | "own" | "campaign" }
/**
 * Η βάση άλλαξε (σώθηκε το σχέδιο ή η εμφάνιση της καμπάνιας): η ζώνη παίρνει κάθε νέα τιμή, εκτός από όσα props έχει
 * αλλάξει η ίδια (η τιμή της διέφερε ήδη από την παλιά βάση). `also` = props του σχεδίου που άλλαξαν αλλά τα ορίζει η καμπάνια.
 */
export function rebase(current: BannerDesign, oldBase: BannerProps, newBase: BannerProps, also: BannerProps = {}): { design: BannerDesign; rows: PropChange[] } {
  const take: BannerProps = {}, rows: PropChange[] = [];
  for (const s of BANNER_PROPS) {
    const p = s.path, cur = getProp(current, p);
    if (sameValue(oldBase[p], newBase[p])) { if (p in also && !sameValue(also[p], cur)) rows.push({ path: p, label: s.label, from: showProp(p, cur), to: showProp(p, also[p]), kind: "campaign" }); continue; }
    if (sameValue(cur, newBase[p])) continue;
    const own = !sameValue(cur, oldBase[p]);
    if (!own) take[p] = newBase[p];
    rows.push({ path: p, label: s.label, from: showProp(p, cur), to: showProp(p, newBase[p]), kind: own ? "own" : "change" });
  }
  return { design: Object.keys(take).length ? applyProps(current, take) : current, rows };
}

/** Η τιμή ενός prop όπως τη διαβάζει άνθρωπος (πίνακες «τώρα → μετά»). */
export function showProp(path: string, v: PropValue | undefined): string {
  const s = SPEC.get(path);
  if (!s) return String(v ?? "");
  if (s.kind === "hidden") return v && Object.keys(v as object).length ? "προσαρμοσμένο" : "του στυλ";
  if (s.kind === "px") return v ? `${v} px` : "αυτόματο";
  if (s.kind === "type") { const t = (v ?? {}) as TextType; return Object.keys(t).length ? [t.size != null ? `${t.size} ${t.unit ?? "px"}` : "", t.weight ? `βάρος ${t.weight}` : "", t.lh != null ? `διάστιχο ${t.lh}` : "", t.ls != null ? `διάκενο ${Math.round(t.ls * 100)} %` : "", t.shadow ? "σκιά" : "", t.upper ? "κεφαλαία" : ""].filter(Boolean).join(", ") : "του στυλ"; }
  if (s.kind === "toggle") return v ? "Ναι" : "Όχι";
  if (s.options) return s.options.find((o) => o.key === (v ?? null))?.label ?? String(v ?? "");
  if (s.kind === "image") return v ? String(v).split("/").pop()!.slice(-28) : "χωρίς εικόνα";
  if (s.kind === "sticker") return v ? String(v) : "χωρίς sticker";
  if (s.kind === "text") return v ? `«${v}»` : "κενό";
  return String(v ?? "");
}

/** Τα props σε κείμενο για αντιγραφή («Αντιγραφή props») — το ίδιο κείμενο δέχεται η «Επικόλληση props». */
export const encodeProps = (props: BannerProps) => JSON.stringify({ euronicsBanner: 1, props }, null, 1);
export function parseProps(text: string): { ok: true; props: BannerProps } | { ok: false; error: string } {
  let x: unknown;
  try { x = JSON.parse(text.trim()); } catch { return { ok: false, error: "Αυτό δεν είναι props banner. Πάτησε «Αντιγραφή props» σε ένα σχέδιο ή banner και επικόλλησε εδώ ό,τι αντέγραψες." }; }
  const o = x as { euronicsBanner?: unknown; props?: unknown; layout?: unknown; bg?: unknown } | null;
  // δεκτό και ολόκληρο σχέδιο banner (π.χ. από παλιότερη εξαγωγή)
  const props = o && typeof o === "object" && o.layout && o.bg ? propsOf(normalizeBannerDesign(o)!) : cleanProps(o && typeof o === "object" && "props" in o ? o.props : o);
  return Object.keys(props).length ? { ok: true, props } : { ok: false, error: "Δεν βρέθηκε κανένα γνωστό prop στο κείμενο που επικόλλησες." };
}
/** Τι θα άλλαζε αν έμπαιναν αυτά τα props στο banner (μόνο όσα διαφέρουν). */
export const diffProps = (current: BannerDesign, props: BannerProps): PropChange[] =>
  BANNER_PROPS.filter((s) => s.path in props && !sameValue(getProp(current, s.path), props[s.path])).map((s) => ({ path: s.path, label: s.label, from: showProp(s.path, getProp(current, s.path)), to: showProp(s.path, props[s.path]), kind: "change" as const }));

/** Το σχέδιο όπως μπαίνει στη βιβλιοθήκη: χωρίς επιλογή προϊόντων και χωρίς δεσμό (αυτά ανήκουν στο banner της ζώνης). */
/** Το ίδιο banner χωρίς δεσμό με σχέδιο. */
export const withoutDesign = (d: BannerDesign): BannerDesign => { const n = { ...d }; delete n.designKey; return n; };
export const libraryDesign = (d: BannerDesign): BannerDesign => ({ ...withoutDesign(d), products: { ...d.products, source: "none", ids: [], bullets: [] } });
/** Νέο banner ζώνης από σχέδιο: όλη η εμφάνιση του σχεδίου, με την εμφάνιση της καμπάνιας, δεμένο με το σχέδιο. */
export const zoneFromDesign = (key: string, design: BannerDesign, look: BannerProps = {}, source: BannerDesign["products"]["source"] = "none"): BannerDesign =>
  ({ ...applyProps({ ...design, products: { ...design.products, source, ids: [], bullets: [] } }, look), designKey: key });
