import { strikePrice } from "@/lib/promo/strike";
import { pickDims } from "@/lib/catalog/dimensions";
import { maybeTickPromos } from "@/lib/promo/offers";
import { swrMap } from "@/lib/cache/swr";
import { productSections } from "@/lib/catalog/banner-extract";
import "server-only";
import type { Prisma } from "@prisma/client";
import { loadStickerCatalog, stickersOf } from "@/lib/stickers/server";
import { db } from "@/lib/db";
import type { EnergyClass, Product, Spec } from "./types";
import type { NavCategory } from "./nav";
import type { AttrFacet } from "./attributes";
import type { ListFilter, ListResult, SuggestResult } from "./repo";
import { hasEnergyLabel } from "@/lib/catalog/energy-types";
import { fitMatters } from "@/lib/catalog/fit-types";
import { specAttrs } from "@/lib/catalog/compare-specs";
import { buildVocab, expandWord, wordLevel, bestMatches, type Vocab } from "@/lib/catalog/search-fold";
import { IN_STOCK_MIN, defaultAvailability, toShopAvailability } from "@/lib/catalog/availability-core";

/**
 * Ο κατάλογος της βιτρίνας από τη βάση (προβολή του SoftOne): δέντρο κατηγοριών,
 * λίστες με φίλτρα, σελίδα προϊόντος, μάρκες, αναζήτηση.
 *
 * Δύο σταθεροί κανόνες, μέχρι να μάθουμε πού ζει η τιμή του site στο ERP:
 * - **Στις λίστες μπαίνουν μόνο προϊόντα με φωτογραφία.** Η σελίδα ενός προϊόντος χωρίς
 *   φωτογραφία ανοίγει κανονικά (π.χ. από αναζήτηση κωδικού), απλώς δεν «βγαίνει στη βιτρίνα».
 * - **Τιμή eshop και απόθεμα κεντρικής αποθήκης** έρχονται από το SoftOne (`MTREXTRA.NUM04`, `MTRBALSHEET`). Όσα προϊόντα
 *   δεν έχουν τιμή (~9 %) είναι `noPrice`: «Τιμή στο κατάστημα», χωρίς κουμπιά αγοράς.
 *
 * URL: /k/<master>/<main>/<τύπος>. Τα slugs είναι μοναδικά σε όλο το δέντρο, άρα κάθε
 * κατηγορία βρίσκεται και μόνη της — έτσι δουλεύουν και οι παλιοί σύνδεσμοι (`findCategoryPath`).
 */
const SHOWN: Prisma.MediaWhereInput = { kind: "image", hidden: false };
/** Προϊόντα του καταστήματος: όσα έρχονται από το SoftOne και όσα μπήκαν μόνο στο eshop (εισαγωγή excel). */
/** softone-set = τα «Set ειδών» του SoftOne ως προϊόντα (lib/softone/sets.ts → projectSetProducts) */
export const SHOP_SOURCES = ["softone", "import", "softone-set"];
/** Στις λίστες / αναζήτηση: όχι τα κύρια είδη που πωλούνται μόνο σε σετ (soldAlone = false) */
/** publishReady: ο έλεγχος πληρότητας (lib/catalog/publish-ready-server.ts) — true παντού όσο ο έλεγχος είναι κλειστός */
/** price > 0: χωρίς τιμή το προϊόν θα έδειχνε 0,00 € («δωρεάν») και δεν μπαίνει ούτε στο καλάθι (lib/cart/server.ts) */
/** «Άμεσα διαθέσιμα»: ό,τι δείχνει «Άμεσα» στη βιτρίνα (επιλυμένη διαθεσιμότητα)· πριν την πρώτη προβολή, το απόθεμα. */
const IN_STOCK_WHERE: Prisma.ProductWhereInput = { OR: [{ availState: { in: ["in-stock", "low"] } }, { availState: null, stock: { gte: IN_STOCK_MIN } }] };
export const LISTED: Prisma.ProductWhereInput = { source: { in: SHOP_SOURCES }, active: true, publishReady: true, soldAlone: true, price: { gt: 0 }, media: { some: SHOWN } };
const TTL = 5 * 60_000;

// ---------- Δέντρο ----------

/** `energy`: ο τύπος έχει ευρωπαϊκή ενεργειακή ετικέτα (για Master / Main: κάποιος απόγονός του έχει). */
export interface CatNode { id: string; slug: string; name: string; depth: number; parentId: string | null; count: number; energy: boolean; fit: boolean; children: CatNode[] }
/** `shopRoots` = `roots` + κατηγορίες μόνο του site (Refurbished) — για μενού και λίστες, όχι για κανόνες της διαχείρισης. */
interface Tree { roots: CatNode[]; shopRoots: CatNode[]; bySlug: Map<string, CatNode>; byId: Map<string, CatNode>; at: number }
let treeCache: Tree | null = null;

/** Το δέντρο κατηγοριών με πλήθη — κοινό σε όλες τις σελίδες, στη μνήμη 5' με ανανέωση στο παρασκήνιο. */
export async function catalogTree(): Promise<Tree> {
  if (treeCache && Date.now() - treeCache.at < TTL) return treeCache;
  if (treeCache) { refreshTree().catch(() => null); return treeCache; }
  return refreshTree();
}
let treeLoading: Promise<Tree> | null = null;
const refreshTree = () => (treeLoading ??= buildTree().finally(() => { treeLoading = null; }));
async function buildTree(): Promise<Tree> {
  const [cats, counts] = await Promise.all([
    db.category.findMany({ where: { source: "softone", active: true }, orderBy: [{ depth: "asc" }, { sortNo: "asc" }], select: { id: true, slug: true, name: true, depth: true, parentId: true } }),
    db.product.groupBy({ by: ["categoryId"], where: LISTED, _count: { _all: true } }),
  ]);
  const direct = new Map(counts.map((c) => [c.categoryId, c._count._all]));
  const byId = new Map<string, CatNode>(cats.map((c) => [c.id, { ...c, count: direct.get(c.id) ?? 0, energy: c.depth === 2 && hasEnergyLabel(c.name), fit: false, children: [] }]));
  const names = (n: CatNode): string[] => { const up = n.parentId ? byId.get(n.parentId) : null; return [...(up ? names(up) : []), n.name]; };
  for (const n of byId.values()) if (n.depth === 2) n.fit = fitMatters(names(n));
  for (const n of [...byId.values()].sort((a, b) => b.depth - a.depth)) if (n.parentId) { const p = byId.get(n.parentId); if (p) { p.count += n.count; if (n.energy && n.count > 0) p.energy = true; if (n.fit && n.count > 0) p.fit = true; } }
  for (const n of byId.values()) if (n.parentId && n.count > 0) byId.get(n.parentId)?.children.push(n);
  const roots = [...byId.values()].filter((n) => n.depth === 0 && n.count > 0);
  // «Refurbished»: κατηγορία μόνο του site (όχι στο SoftOne), τελευταία στο μενού, με παιδιά όσες υποκατηγορίες έχουν refurbished προϊόντα.
  // Τα παιδιά μένουν στη θέση τους στο δέντρο· ο σύνδεσμος /k/refurbished/<παιδί> ανακατευθύνεται στη δική τους διαδρομή.
  // shortcut: τα βρίσκει από το όνομα («Refurbished»), αν αποκτήσουν σημαία στο ERP ας γίνει με αυτήν.
  const shopRoots = [...roots];
  const renew = [...byId.values()].filter((n) => n.depth > 0 && n.count > 0 && /refurbished/i.test(n.name) && !(n.parentId && /refurbished/i.test(byId.get(n.parentId)?.name ?? "")));
  if (renew.length) {
    const v: CatNode = { id: "site:refurbished", slug: "refurbished", name: "Refurbished", depth: 0, parentId: null, count: renew.reduce((a, n) => a + n.count, 0), energy: false, fit: false, children: renew };
    // 10η κατά τη σειρά του πελάτη: πριν από τη «Διάφορα» (μόνο η επέκταση εγγύησης), αλλιώς τελευταία
    const at = shopRoots.findIndex((r) => r.slug === "diafora");
    byId.set(v.id, v); if (at < 0) shopRoots.push(v); else shopRoots.splice(at, 0, v);
  }
  treeCache = { roots, shopRoots, byId, bySlug: new Map([...byId.values()].map((n) => [n.slug, n])), at: Date.now() };
  return treeCache;
}
/** Ονόματα των «Set ειδών» και των μελών τους → το κύριο είδος και το προϊόν-σετ (SET-<spcs>), για την αναζήτηση. 5′ στη μνήμη. */
let setIndex: { at: number; rows: { mtrl: string; set: string; text: string }[] } | null = null;
async function setSearchIndex() {
  if (setIndex && Date.now() - setIndex.at < TTL) return setIndex.rows;
  const sets = await db.s1Set.findMany({ where: { active: true }, select: { spcs: true, mtrl: true, name: true, code: true, lines: { select: { name: true, code: true, label: true } } } }).catch(() => []);
  const rows = sets.map((s) => ({ mtrl: String(s.mtrl), set: `SET-${s.spcs}`, text: norm([s.name, s.code, ...s.lines.flatMap((l) => [l.name, l.code ?? "", l.label ?? ""])].join(" ")) }));
  setIndex = { at: Date.now(), rows };
  return rows;
}
/** Οι λέξεις των τίτλων και των μαρκών όσων πωλούνται — από εδώ η αναζήτηση καταλαβαίνει greeklish, λέξεις χωρίς τόνους και ορθογραφικά. 5′ στη μνήμη. */
let vocabIndex: { at: number; words: Vocab[] } | null = null;
async function searchVocab() {
  if (vocabIndex && Date.now() - vocabIndex.at < TTL) return vocabIndex.words;
  const rows = await db.product.findMany({ where: LISTED, select: { title: true, brand: { select: { name: true } } } }).catch(() => []);
  vocabIndex = { at: Date.now(), words: buildVocab(rows.flatMap((r) => [r.title, r.brand.name])) };
  return vocabIndex.words;
}

/** Μετά από «Προβολή στο κατάστημα» ή ανέβασμα φωτογραφιών. */
const resetListeners = new Set<() => void>();
/** Κάτι που εξαρτάται από τον κατάλογο (π.χ. το mega menu) ενημερώνεται μαζί με το δέντρο. */
export const onCatalogReset = (fn: () => void) => { resetListeners.add(fn); };
/** Μετά από αλλαγή στον κατάλογο: το δέντρο (και ό,τι ακούει) γίνεται «παλιό» και ξαναχτίζεται στο παρασκήνιο. */
export const resetCatalogCache = () => { if (treeCache) treeCache = { ...treeCache, at: 0 }; productCache.resetAll(); listCache.resetAll(); relatedCache.resetAll(); brandsCache.invalidateAll(); for (const fn of resetListeners) fn(); };

export const dbEnabled = async () => (await catalogTree()).roots.length > 0;

export async function dbNavTree(): Promise<NavCategory[]> {
  const t = await catalogTree();
  return t.shopRoots.map((m) => ({ slug: m.slug, label: m.name, count: m.count, children: m.children.map((c) => ({ name: c.name, slug: c.slug })) }));
}

/** Η διαδρομή μιας κατηγορίας από τη ρίζα: [master, main?, τύπος?]. */
export async function categoryPath(slug: string): Promise<CatNode[] | null> {
  const t = await catalogTree();
  const out: CatNode[] = [];
  for (let n = t.bySlug.get(slug); n; n = n.parentId ? t.byId.get(n.parentId) : undefined) out.unshift(n);
  return out.length ? out : null;
}
export const hrefOf = (path: { slug: string }[]) => `/k/${path.map((p) => p.slug).join("/")}`;

/** Παλιοί σύνδεσμοι του demo (/k/eikona-ixos/tileoraseis) → η αντίστοιχη κατηγορία της βάσης, όπου υπάρχει. */
const LEGACY: Record<string, string> = {
  "eikona-ixos": "eikona-kai-ichos", klimatismos: "klimatismos-thermansi", frontida: "prosopiki-frontida", smartphones: "kinita-smartphones", laptops: "laptop-macbook", tablets: "tablets-ipad",
  plyntiria: "plyntiria-roychon", stegnotiria: "stegnotiria", koyzines: "koyzines", mikrokymata: "foyrnoi-mikrokymaton", "kafes-rofimata": "michanes-kafe-rofimaton", mageiriki: "syskeyes-mageirikis",
  sideroma: "syskeyes-sideromatos", gynaika: "gia-tin-gynaika", andras: "gia-ton-andra", paidi: "gia-to-paidi", "ygeia-eyexia": "ygeia-eyexia", akoystika: "akoystika-tilefonia", icheia: "ichos", othones: "othones-ypologiston",
  thermantika: "thermantika-somata", "iliakoi-thermosifones": "iliakoi-thermosifones", anemistires: "anemistires", perifereiaka: "perifereiaka-pc", ektyposi: "ektyposi-analosima", skeyi: "skeyi-mageirikis",
};
export async function findCategoryPath(segments: string[]): Promise<CatNode[] | null> {
  for (const s of [...segments].reverse()) for (const cand of [s, LEGACY[s]]) { if (!cand) continue; const p = await categoryPath(cand); if (p) return p; }
  return null;
}

// ---------- Προϊόν ----------

const PRODUCT_SELECT = {
  id: true, brandId: true, categoryId: true, sku: true, ean: true, slug: true, title: true, summary: true, description: true, highlights: true, updatedAt: true, price: true, stock: true, availLabel: true, availState: true,
  brand: { select: { name: true, slug: true } },
  category: { select: { slug: true, name: true, parent: { select: { slug: true, name: true, parent: { select: { slug: true, name: true } } } } } },
  media: { where: SHOWN, orderBy: { sortNo: "asc" as const }, select: { url: true } },
  energy: { select: { class: true, ficheUrl: true, labelUrl: true, eprelRegistrationNumber: true, eprel: { select: { annualKwh: true } } } },
  dimensions: { select: { source: true, w: true, h: true, d: true, rawKey: true } },
  // έτοιμη τιμή και tags προσφορών (lib/promo/offers) — διαβάζονται, δεν υπολογίζονται εδώ
  offer: { select: { price: true, listPrice: true, memberPrice: true, lowest30: true, endsAt: true, tags: true } },
  // ενημερωτικές ετικέτες (Νέο, Best Seller, Top Rated…) — lib/promo/tags
  tags: { select: { tag: { select: { slug: true, name: true, stickerKey: true } } } },
  // stickers που μπήκαν χειροκίνητα στο προϊόν (ημερομηνίες ελέγχονται στο lib/stickers/server)
  stickers: { select: { startsAt: true, endsAt: true, sort: true, sticker: { select: { key: true, params: true, active: true } } } },
} satisfies Prisma.ProductSelect;
type Row = Prisma.ProductGetPayload<{ select: typeof PRODUCT_SELECT }>;

/** Ημερομηνία παράδοσης σε `days` εργάσιμες από σήμερα (χωρίς Σαββατοκύριακα). */
function deliveryDate(days: number) { const d = new Date(); for (let left = days; left > 0; ) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) left--; } return d.toISOString().slice(0, 10); }

const ENERGY = new Set(["A", "B", "C", "D", "E", "F", "G", "A+", "A++", "A+++"]);

/** «Λόγος» = σύντομος τίτλος + πρόταση. Οι γραμμές-λίστες («ΑΛΛΑ ΧΑΡΑΚΤΗΡΙΣΤΙΚΑ: α, β, γ…») δεν είναι λόγοι — φαίνονται ως λίστες στην περιγραφή. */
const isReason = (h: string) => { const [label, ...rest] = h.split(":"); const v = rest.join(":"); return label !== label.toLocaleUpperCase("el-GR") && (v.match(/,/g)?.length ?? 0) < 3 && h.length <= 200; };

/** Η έτοιμη προσφορά του προϊόντος → πεδία της βιτρίνας. Η «παλιά τιμή» είναι η χαμηλότερη 30 ημερών (Omnibus)· όταν αυτή δεν είναι πάνω από την τιμή, η αρχική τιμή της προσφοράς (lib/promo/strike). */
function offerFields(r: Row): Partial<Product> {
  const o = r.offer;
  if (!o || (o.endsAt && o.endsAt < new Date())) return {}; // έληξε: αγνοείται αμέσως, πριν καν ξαναϋπολογιστεί
  const tags = (o.tags as unknown as { kind: string; label: string; giftTitle?: string }[]) ?? [];
  const out: Partial<Product> = { dealEndsAt: o.endsAt?.toISOString() };
  const price = Number(o.price), list = Number(o.listPrice);
  if (price < list) {
    out.price = price;
    const st = strikePrice(price, list, o.lowest30 != null ? Number(o.lowest30) : null);
    // η βιτρίνα δείχνει μόνο τη διαγραμμένη τιμή· η γραμμή «Χαμηλότερη τιμή 30 ημερών» αφαιρέθηκε με εντολή του πελάτη (24/11/26)
    if (st) { out.wasPrice = st.was; out.badge = { kind: "discount" }; }
  }
  if (o.memberPrice != null) out.memberPrice = Number(o.memberPrice);
  const extraTags: string[] = [];
  for (const t of tags) {
    if (t.kind === "qty" && /^\d\+\d$/.test(t.label) && !out.promo) out.promo = { kind: "bogo", label: t.label };
    else if (t.kind === "gift" && !out.promo) out.promo = { kind: "bundle", with: t.giftTitle ?? "δώρο", label: t.label };
    else if (t.kind !== "price" && t.kind !== "showcase") extraTags.push(t.label);
  }
  if (extraTags.length) out.promoTags = extraTags;
  return out;
}

/** «Νέο» γίνεται το γνωστό σήμα γωνίας (αν δεν υπάρχει έκπτωση)· οι υπόλοιπες φαίνονται ως ετικέτες. */
function infoTagFields(r: Row): Partial<Product> {
  if (!r.tags.length) return {};
  const out: Partial<Product> = { infoTags: r.tags.filter((t) => t.tag.slug !== "neo").map((t) => t.tag.name) };
  if (r.tags.some((t) => t.tag.slug === "neo") && !(r.offer && Number(r.offer.price) < Number(r.offer.listPrice))) out.badge = { kind: "new" };
  return out;
}

export function toProduct(r: Row, extra: { specs?: Spec[]; banners?: Product["banners"]; facts?: string[] } = {}): Product {
  const main = r.category.parent, master = main?.parent;
  // ίδια προτεραιότητα με το resolveDims: διαχειριστής → ERP → EPREL
  const d = pickDims(r.dimensions);
  const images = r.media.map((m) => m.url);
  return {
    id: r.id, sku: r.sku, ean: r.ean ?? undefined, slug: r.slug, brand: r.brand.name, brandSlug: r.brand.slug,
    // η βιτρίνα δείχνει τη μάρκα ξεχωριστά («BRANDT» πάνω από τον τίτλο, «{brand} {title}» στις επικεφαλίδες)
    title: r.title.toLocaleUpperCase("el-GR").startsWith(`${r.brand.name.toLocaleUpperCase("el-GR")} `) ? r.title.slice(r.brand.name.length + 1).trim() : r.title,
    category: (master ?? main ?? r.category).slug, subcategory: (main ?? r.category).slug,
    fit: fitMatters([master, main, r.category].filter(Boolean).map((c) => c!.name)),
    typeSlug: r.category.slug, path: [master, main, r.category].filter(Boolean).map((c) => ({ slug: c!.slug, name: c!.name })),
    image: images[0] ?? null, images,
    // Τιμή eshop με ΦΠΑ (MTREXTRA.NUM04)· όσα δεν έχουν (~9 %) μένουν «Τιμή στο κατάστημα»
    fromDb: true, price: r.price && r.price > 0 ? r.price : 0, noPrice: !(r.price && r.price > 0),
    dims: d ? { w: d.w, h: d.h, d: d.d, source: d.source === "eprel" ? "eprel" : "specs" } : undefined,
    // ενεργειακή πληροφόρηση μόνο σε τύπους που έχουν ευρωπαϊκή ετικέτα — αλλού, μια «κλάση Α» στην περιγραφή είναι θόρυβος
    energy: r.energy && ENERGY.has(r.energy.class) && hasEnergyLabel(r.category.name) ? { cls: r.energy.class as EnergyClass, fiche: r.energy.ficheUrl ?? r.energy.labelUrl ?? "", kwh: r.energy.eprel?.annualKwh ?? undefined, eprel: r.energy.eprelRegistrationNumber ?? undefined } : undefined,
    // Η φράση από τους κανόνες διαθεσιμότητας (lib/catalog/availability.ts)· πριν την πρώτη προβολή, η προεπιλογή τους
    availability: r.availLabel && r.availState ? toShopAvailability({ label: r.availLabel, state: r.availState }, deliveryDate(2))
      : toShopAvailability(defaultAvailability({ stock: r.stock, hasPrice: !!(r.price && r.price > 0) }), deliveryDate(2)),
    // «Τελευταία N» μόνο δίπλα σε «Άμεσα» (π.χ. φράση SoftOne)· με 1–5 τεμ. η βιτρίνα γράφει ήδη «σε 2-4 εργάσιμες»
    stockLeft: r.stock > 0 && r.stock <= 3 && (r.availState === "in-stock" || r.availState === "low") ? r.stock : undefined,
    description: [r.summary, r.description].filter(Boolean).join("\n\n") || undefined,
    highlights: (() => { const real = (Array.isArray(r.highlights) ? (r.highlights as string[]) : []).filter(isReason); const all = real.length >= 2 ? real : [...real, ...(extra.facts ?? [])]; return all.length ? all.slice(0, 4) : undefined; })(),
    specs: extra.specs, banners: extra.banners,
    ...offerFields(r),
    ...infoTagFields(r),
    stickers: stickersOf(r),
  };
}

/**
 * Σελίδα προϊόντος και λίστες: ίδιες για όλους τους επισκέπτες → κοινή μνήμη 1′ (έως 5′ με ανανέωση στο παρασκήνιο).
 * Κάθε αλλαγή καταλόγου (resetCatalogCache: διαχείριση, συγχρονισμός SoftOne, stickers, προσφορές) τις σβήνει — ό,τι
 * άλλαξε φαίνεται στο site με την επόμενη προβολή.
 * Πριν: 7–8 ερωτήματα σε κάθε προβολή, με τη βάση σε άλλο μηχάνημα και κοινή με άλλα projects.
 */
const productCache = swrMap<Product | null>(60_000, { maxStaleMs: 5 * 60_000, max: 600 });
const listCache = swrMap<ListResult>(60_000, { maxStaleMs: 5 * 60_000, max: 400 });
export const dbProductBySlug = (slug: string): Promise<Product | null> => productCache(slug, () => productBySlugFresh(slug));
export const dbListProducts = (f: ListFilter & { l3?: string }): Promise<ListResult> => {
  maybeTickPromos(); // έναρξη / λήξη προσφορών στην ώρα τους, στο παρασκήνιο (το πολύ μία φορά το λεπτό)
  return listCache(JSON.stringify(f), () => listProductsFresh(f));
};
async function productBySlugFresh(slug: string): Promise<Product | null> {
  await loadStickerCatalog();
  maybeTickPromos(); // έναρξη / λήξη προσφορών στην ώρα τους, στο παρασκήνιο (το πολύ μία φορά το λεπτό)
  const r = await db.product.findFirst({ where: { slug, source: { in: SHOP_SOURCES }, active: true, publishReady: true, price: { gt: 0 } }, select: {
    ...PRODUCT_SELECT, specs: { orderBy: [{ sortNo: "asc" }], select: { groupName: true, key: true, value: true } },
    facetValues: { where: { source: { in: ["spec", "title"] } }, orderBy: { facet: { sortNo: "asc" } }, take: 8, select: { value: true, facet: { select: { label: true } } } },
  } });
  if (!r) return null;
  const [banners, sections, videos] = await Promise.all([
    db.media.findMany({ where: { productId: r.id, kind: "banner", hidden: false }, orderBy: { sortNo: "asc" }, select: { url: true, width: true, height: true, alt: true, blur: true } }),
    productSections(r.id),
    db.media.findMany({ where: { productId: r.id, kind: "video", hidden: false }, orderBy: { sortNo: "asc" }, select: { url: true, thumbUrl: true, width: true, height: true, alt: true } }),
  ]);
  // Όταν η περιγραφή δεν δίνει «λόγους»: πρώτα ό,τι πείθει (κλάση, κατανάλωση, θόρυβος, χωρητικότητα από την ενεργειακή ετικέτα),
  // μετά τα γνωρίσματα του τύπου από τα φίλτρα του ERP. Οι διαστάσεις δεν είναι λόγος αγοράς — έχουν το δικό τους σημείο.
  const label = (k: string) => k.replace(/\s*\([^)]*\)/, "");
  const fromLabel = r.specs.filter((s) => s.groupName === "Από την ενεργειακή ετικέτα").map((s) => `${s.key}: ${s.value}`);
  const fromFacets = r.facetValues.filter((v) => v.value !== "Όχι" && !/πλατοσ|υψοσ|βαθο|διαστασ/.test(v.facet.label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase())).map((v) => (v.value === "Ναι" ? v.facet.label : `${label(v.facet.label)}: ${v.value}`));
  const seen = new Set<string>();
  const facts = [...(r.energy && hasEnergyLabel(r.category.name) ? [`Ενεργειακή κλάση ${r.energy.class}`] : []), ...fromLabel, ...fromFacets].filter((f) => { const k = f.split(":")[0].toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  // Η γραμμή διαστάσεων της περιγραφής δείχνεται ομογενοποιημένη (εκ., Π × Υ × Β) — όχι «1,86 x 59,5 x 65» ή «600x600x850» όπως τα έγραψε ο προμηθευτής
  const erpDim = r.dimensions.find((x) => x.source === "s1-desc"), el = (n: number) => n.toLocaleString("el-GR");
  const axis: [RegExp, number][] = erpDim ? [[/^πλατοσ/, erpDim.w], [/^υψοσ/, erpDim.h], [/^βαθοσ/, erpDim.d]] : [];
  const specs = r.specs.map((s) => {
    if (erpDim && s.key === erpDim.rawKey) return { group: s.groupName, key: "Διαστάσεις (Π × Υ × Β)", value: `${el(erpDim.w)} × ${el(erpDim.h)} × ${el(erpDim.d)} εκ.` };
    const one = erpDim?.rawKey === "Πλάτος / Ύψος / Βάθος" ? axis.find(([re]) => re.test(norm(s.key))) : undefined;
    return one ? { group: s.groupName, key: s.key, value: `${el(one[1])} εκ.` } : { group: s.groupName, key: s.key, value: s.value };
  });
  return withAttrs({ ...toProduct(r, { specs, banners, facts }), sections, videos: videos.length ? videos.map((v) => ({ url: v.url, poster: v.thumbUrl, width: v.width, height: v.height, title: v.alt })) : undefined }, await attrsFor([r.id]));
}
/** Τα χαρακτηριστικά του τύπου με τις τιμές κάθε προϊόντος, στη σειρά που τα έχει το ERP — η βάση κάθε σύγκρισης. */
async function attrsFor(ids: string[]): Promise<Map<string, NonNullable<Product["attrs"]>>> {
  const out = new Map<string, NonNullable<Product["attrs"]>>();
  if (!ids.length) return out;
  const rows = await db.productFacetValue.findMany({ where: { productId: { in: ids } }, orderBy: [{ facet: { sortNo: "asc" } }, { value: "asc" }], select: { productId: true, value: true, facet: { select: { label: true } } } });
  for (const r of rows) {
    const key = r.facet.label.replace(/\s*\([^)]*\)/, "").trim(), list = out.get(r.productId) ?? [];
    const e = list.find((a) => a.key === key);
    if (e) e.value += `, ${r.value}`; else list.push({ key, value: r.value, group: "Χαρακτηριστικά" }); // πολλαπλές τιμές (συνδεσιμότητα) σε μία γραμμή
    out.set(r.productId, list);
  }
  return out;
}
const withAttrs = (p: Product, a: Map<string, NonNullable<Product["attrs"]>>): Product => ({
  ...p,
  // πρώτα τα φίλτρα του τύπου· όπου το ERP έχει λίγα (ακουστικά: μόνο «Εταιρία»), συμπληρώνει η περιγραφή με ενιαία ονόματα
  attrs: [...(p.energy ? [{ key: "Ενεργειακή κλάση", value: p.energy.cls as string, group: "Απόδοση" }] : []), ...(a.get(p.id) ?? []), ...specAttrs(p.specs ?? [], a.get(p.id) ?? []), ...(p.dims ? [{ key: "Διαστάσεις (Π × Υ × Β)", value: `${[p.dims.w, p.dims.h, p.dims.d].map((n) => n.toLocaleString("el-GR")).join(" × ")} εκ.`, group: "Διαστάσεις" }] : [])],
});

export async function dbProductsByIds(ids: string[]): Promise<Product[]> {
  await loadStickerCatalog();
  if (!ids.length) return [];
  const rows = await db.product.findMany({ where: { id: { in: ids }, source: { in: SHOP_SOURCES } }, select: { ...PRODUCT_SELECT, specs: { orderBy: { sortNo: "asc" }, take: 160, select: { groupName: true, key: true, value: true } } } });
  const a = await attrsFor(rows.map((r) => r.id));
  return rows.map((r) => withAttrs(toProduct(r, { specs: r.specs.map((s) => ({ group: s.groupName, key: s.key, value: s.value })) }), a));
}
const relatedCache = swrMap<Product[]>(60_000, { maxStaleMs: 5 * 60_000, max: 600 });
/** «Παρόμοια» μιας σελίδας προϊόντος — ίδια για όλους, στη μνήμη του καταλόγου. */
export const dbRelated = (p: Product, limit = 8): Promise<Product[]> => relatedCache(`${p.id}:${limit}`, () => relatedFresh(p, limit));
async function relatedFresh(p: Product, limit = 8): Promise<Product[]> {
  await loadStickerCatalog();
  if (!p.typeSlug) return [];
  // Ευρεία δεξαμενή, με προτεραιότητα σε όσα έχουν τεκμηριωμένα χαρακτηριστικά: «παρόμοιο» που δεν έχει τίποτα να συγκριθεί δεν βοηθά
  const rows = await db.product.findMany({ where: { ...LISTED, id: { not: p.id }, category: { slug: p.typeSlug } }, orderBy: [{ specs: { _count: "desc" } }, { stock: "desc" }, { updatedAt: "desc" }], take: limit * 6, select: { ...PRODUCT_SELECT, specs: { orderBy: { sortNo: "asc" }, take: 40, select: { groupName: true, key: true, value: true } } } });
  const a = await attrsFor(rows.map((r) => r.id));
  const mine = new Set((p.attrs ?? []).map((x) => x.key));
  const pool = rows.map((r) => withAttrs(toProduct(r, { specs: r.specs.map((s) => ({ group: s.groupName, key: s.key, value: s.value })) }), a))
    .map((x, i) => ({ x, i, shared: (x.attrs ?? []).filter((y) => mine.has(y.key)).length }))
    .sort((m, n) => n.shared - m.shared || m.i - n.i).map((m) => m.x);
  // πρώτα της ίδιας μάρκας, μετά οι υπόλοιπες — ποτέ όλη η σειρά από έναν κατασκευαστή
  return [...pool.filter((x) => x.brandSlug === p.brandSlug).slice(0, Math.ceil(limit / 2)), ...pool.filter((x) => x.brandSlug !== p.brandSlug)].slice(0, limit);
}

// ---------- Λίστες ----------

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const smart = (a: string, b: string) => { const na = parseFloat(a.replace(/\./g, "").replace(",", ".")), nb = parseFloat(b.replace(/\./g, "").replace(",", ".")); return !isNaN(na) && !isNaN(nb) ? na - nb : a.localeCompare(b, "el"); };

/** Όλοι οι απόγονοι-τύποι μιας κατηγορίας (τα προϊόντα κρέμονται μόνο από τύπους). */
function leafIds(n: CatNode): string[] { return n.children.length ? n.children.flatMap(leafIds) : [n.id]; }

async function listProductsFresh(f: ListFilter & { l3?: string }): Promise<ListResult> {
  await loadStickerCatalog();
  const t = await catalogTree();
  const node = t.bySlug.get(f.l3 ?? f.l2 ?? f.l1 ?? "") ?? null;
  const scope: Prisma.ProductWhereInput = { ...LISTED, ...(node ? { categoryId: { in: leafIds(node) } } : {}) };
  const words = f.q ? norm(f.q).split(/\s+/).filter((w) => w.length >= 2) : [];
  // Ο τίτλος στη βάση έχει τόνους· η αναζήτηση εδώ είναι απλό «περιέχει» ανά λέξη (η σημασιολογική ζει στον Ερμή).
  // Κάθε λέξη: τίτλος, κωδικός, μοντέλο, EAN, μάρκα — ή το όνομα του «Set ειδών» στο SoftOne / των μελών του
  // (π.χ. «MX1-EF» υπάρχει μόνο στο όνομα του set «Midea MX1-EF-09RD1 SOLUNAR», όχι στον τίτλο του προϊόντος).
  const qWords = (f.q ?? "").trim().split(/\s+/).filter((w) => w.length >= 2);
  const [sets, vocab] = qWords.length ? await Promise.all([setSearchIndex(), searchVocab()]) : [[], []];
  const text: Prisma.ProductWhereInput = words.length ? { AND: qWords.map((w) => {
    const viaSet = sets.filter((s) => s.text.includes(norm(w))).flatMap((s) => [s.mtrl, s.set]);
    // η λέξη όπως γράφτηκε, και όσες λέξεις του καταλόγου εννοεί («plyntirio», «πληντυριο» → «Πλυντήριο»)
    const meant = expandWord(w, vocab).filter((x) => x.toLowerCase() !== w.toLowerCase());
    return { OR: [{ title: { contains: w, mode: "insensitive" as const } }, ...meant.flatMap((x) => [{ title: { contains: x, mode: "insensitive" as const } }, { brand: { name: { contains: x, mode: "insensitive" as const } } }]), { sku: { contains: w, mode: "insensitive" as const } }, { modelCode: { contains: w, mode: "insensitive" as const } }, { ean: { contains: w } }, { brand: { name: { contains: w, mode: "insensitive" as const } } }, ...(viaSet.length ? [{ erpCode: { in: viaSet } }] : [])] };
  }) } : {};
  const base: Prisma.ProductWhereInput = { AND: [scope, text] };

  // Φίλτρα χαρακτηριστικών: τα ορίζει το ERP ανά τύπο. Σε ενδιάμεση κατηγορία («Για τον άνδρα») ενώνονται τα φίλτρα των τύπων της
  // που έχουν το ίδιο όνομα (π.χ. «Χρώμα» σε ξυριστικές και κουρευτικές) — στην κορυφαία κατηγορία όχι, γιατί οι τύποι είναι άσχετοι μεταξύ τους.
  const rawDefs = node && node.depth >= 1 ? await db.facet.findMany({ where: { categoryId: { in: leafIds(node) }, source: "softone", key: { startsWith: "s1:" }, valueCount: { gte: 1 } }, orderBy: { sortNo: "asc" }, select: { id: true, label: true, productCount: true, valueCount: true, kind: true } }) : [];
  const byLabel = new Map<string, { label: string; ids: string[]; productCount: number; valueCount: number; kind: string }>();
  for (const d of rawDefs) { const g = byLabel.get(d.label); if (g) { g.ids.push(d.id); g.productCount += d.productCount; g.valueCount = Math.max(g.valueCount, d.valueCount); } else byLabel.set(d.label, { label: d.label, ids: [d.id], productCount: d.productCount, valueCount: d.valueCount, kind: d.kind }); }
  const facetDefs = [...byLabel.values()];
  // Συμμετέχει ό,τι έχει τιμή σε ≥20% των προϊόντων του τύπου. Με μία μόνο τιμή μένει μόνο το «έχει / δεν έχει» (Smart TV, Ιονιστής, Πυρόλυση):
  // εκεί η μία τιμή «Ναι» είναι χρήσιμο φίλτρο, αρκεί να μην το έχουν όλα.
  const usable = facetDefs.filter((d) => node && d.productCount / Math.max(1, node.count) >= 0.2 && (d.valueCount >= 2 || (d.kind === "boolean" && d.productCount < node.count)));
  const attrWhere: Prisma.ProductWhereInput[] = [];
  for (const [label, values] of Object.entries(f.attrs ?? {})) {
    const def = usable.find((d) => d.label === label); if (!def || !values.length) continue;
    attrWhere.push({ facetValues: { some: { facetId: { in: def.ids }, value: { in: values } } } });
  }
  for (const [label, [lo, hi]] of Object.entries(f.ranges ?? {})) {
    const def = usable.find((d) => d.label === label); if (!def) continue;
    attrWhere.push({ facetValues: { some: { facetId: { in: def.ids }, num: { ...(lo != null ? { gte: lo } : {}), ...(hi != null ? { lte: hi } : {}) } } } });
  }
  // Το φίλτρο ενεργειακής κλάσης υπάρχει μόνο όπου υπάρχει ενεργειακή ετικέτα, και μετρά μόνο τέτοιους τύπους
  const labelled = [...t.byId.values()].filter((n) => n.depth === 2 && n.energy && (!node || leafIds(node).includes(n.id))).map((n) => n.id);
  const priceWhere: Prisma.ProductWhereInput[] = [...(f.minPrice != null ? [{ price: { gte: f.minPrice } }] : []), ...(f.maxPrice != null ? [{ price: { lte: f.maxPrice } }] : []), ...(f.avail === "in-stock" ? [IN_STOCK_WHERE] : [])];
  const where: Prisma.ProductWhereInput = { AND: [base, ...priceWhere, ...(f.brand?.length ? [{ brand: { slug: { in: f.brand } } }] : []), ...(f.energy?.length && labelled.length ? [{ categoryId: { in: labelled }, energy: { class: { in: f.energy } } }] : []), ...attrWhere] };

  const perPage = f.perPage ?? 24, page = Math.max(1, f.page ?? 1);
  // «Προτεινόμενα»: πρώτα η διαθεσιμότητα που βλέπει ο πελάτης, μετά το απόθεμα, μετά η τιμή
  // shortcut: τα availState μπαίνουν σε σειρά αλφαβητικά (in-stock < low < order < unavailable) — αν προστεθεί νέα κατάσταση εκτός σειράς, θέλει ρητή αντιστοίχιση
  const byAvail: Prisma.ProductOrderByWithRelationInput[] = [{ availState: { sort: "asc", nulls: "last" } }, { stock: "desc" }];
  const orderBy: Prisma.ProductOrderByWithRelationInput[] = f.sort === "price-asc" ? [{ price: { sort: "asc", nulls: "last" } }, { id: "asc" }] : f.sort === "price-desc" ? [{ price: { sort: "desc", nulls: "last" } }, { id: "asc" }] : f.sort === "newest" ? [{ createdAt: "desc" }, { id: "asc" }] : [...byAvail, { price: { sort: "desc", nulls: "last" } }, { id: "asc" }];
  const [rows, total, brandCounts, energyCounts, facetCounts, range] = await Promise.all([
    db.product.findMany({ where, orderBy, skip: (page - 1) * perPage, take: perPage, select: PRODUCT_SELECT }),
    db.product.count({ where }),
    db.product.groupBy({ by: ["brandId"], where: base, _count: { _all: true } }),
    labelled.length ? db.energyLabel.groupBy({ by: ["class"], where: { product: { AND: [base, { categoryId: { in: labelled } }] } }, _count: { _all: true } }) : Promise.resolve([]),
    usable.length ? db.productFacetValue.groupBy({ by: ["facetId", "value"], where: { facetId: { in: usable.flatMap((d) => d.ids) }, product: base }, _count: { _all: true } }) : Promise.resolve([]),
    db.product.aggregate({ where: { AND: [base, { price: { gt: 0 } }] }, _min: { price: true }, _max: { price: true } }),
  ]);
  const brandRows = await db.brand.findMany({ where: { id: { in: brandCounts.map((b) => b.brandId) } }, select: { id: true, slug: true, name: true } });
  const brandBy = new Map(brandRows.map((b) => [b.id, b]));
  // Λίστα τιμών έως 40· πάνω από 40 αριθμητικές τιμές (βάθος, θόρυβος) γίνονται μπάρα «από – έως»· «Ναι/Όχι» γίνεται ένα κουτάκι.
  const YES = /^(ναι|yes)$/i, YESNO = /^(ναι|yes|όχι|οχι|no)$/i;
  const attributes: AttrFacet[] = [];
  for (const d of usable) {
    const merged = new Map<string, number>();
    for (const c of facetCounts) if (d.ids.includes(c.facetId)) merged.set(c.value, (merged.get(c.value) ?? 0) + c._count._all);
    const values = [...merged].map(([value, count]) => ({ value, count })).sort((a, b) => smart(a.value, b.value));
    const yes = values.find((v) => YES.test(v.value.trim()));
    if (yes && values.every((v) => YESNO.test(v.value.trim()))) { if (!node || yes.count < node.count) attributes.push({ key: d.label, group: "Δυνατότητες", values, toggle: yes }); continue; }
    if (values.length >= 2 && values.length <= 40) { attributes.push({ key: d.label, group: "Χαρακτηριστικά", values }); continue; }
    if (values.length > 40) {
      const [agg, sample] = await Promise.all([
        db.productFacetValue.aggregate({ where: { facetId: { in: d.ids }, num: { not: null }, product: base }, _min: { num: true }, _max: { num: true }, _count: { _all: true } }),
        db.productFacetValue.findFirst({ where: { facetId: { in: d.ids }, num: { not: null } }, select: { value: true } }),
      ]);
      const all = values.reduce((n, v) => n + v.count, 0);
      if (agg._min.num != null && agg._max.num != null && agg._max.num > agg._min.num && agg._count._all >= all * 0.9)
        attributes.push({ key: d.label, group: "Χαρακτηριστικά", values: [], range: { min: agg._min.num, max: agg._max.num, unit: (sample?.value.replace(/^[\s\d.,-]+/, "") ?? "").trim().slice(0, 8) } });
    }
  }

  return {
    items: rows.map((r) => toProduct(r)), total, page, pages: Math.max(1, Math.ceil(total / perPage)),
    brands: brandCounts.map((b) => ({ slug: brandBy.get(b.brandId)?.slug ?? "", name: brandBy.get(b.brandId)?.name ?? "", count: b._count._all })).filter((b) => b.slug).sort((a, b) => b.count - a.count),
    energies: energyCounts.filter((e) => ENERGY.has(e.class)).map((e) => ({ cls: e.class, count: e._count._all })).sort((a, b) => a.cls.localeCompare(b.cls)),
    priceRange: [Math.floor(range._min.price ?? 0), Math.ceil(range._max.price ?? 0)], attributes, noSale: true,
    categories: node ? [] : t.shopRoots.map((m) => ({ slug: m.slug, label: m.name, count: m.count })),
  };
}

// ---------- Μάρκες ----------

/** Μάρκες με πλήθη (σελίδα Μάρκες, μενού) — ίδιες για όλους, στη μνήμη του καταλόγου 5′. */
const brandsCache = swrMap<Awaited<ReturnType<typeof brandsFresh>>>(5 * 60_000, { maxStaleMs: 30 * 60_000, max: 1 });
export const dbBrands = () => brandsCache("all", brandsFresh);
async function brandsFresh() {
  const counts = await db.product.groupBy({ by: ["brandId"], where: LISTED, _count: { _all: true } });
  const rows = await db.brand.findMany({ where: { id: { in: counts.map((c) => c.brandId) } }, select: { id: true, slug: true, name: true, logo: true, logoCdn: true, logoStatus: true } });
  const n = new Map(counts.map((c) => [c.brandId, c._count._all]));
  // «Άγνωστος» είναι ο κατασκευαστής-γέμισμα του ERP, όχι μάρκα
  return rows.filter((b) => !/^αγνωστ/i.test(b.name.normalize("NFD").replace(/[\u0300-\u036f]/g, ""))).map((b) => ({ slug: b.slug, name: b.name, count: n.get(b.id) ?? 0, logo: b.logo ?? (b.logoStatus === "approved" ? b.logoCdn ?? undefined : undefined) })).sort((a, b) => a.name.localeCompare(b.name, "el"));
}

// ---------- Προτάσεις αναζήτησης ----------

export async function dbSuggest(q: string, cat: string | undefined, rest: Pick<SuggestResult, "guides" | "popular" | "promo">): Promise<SuggestResult> {
  const t = await catalogTree();
  const r = await dbListProducts({ q, l1: cat && cat !== "all" ? cat : undefined, perPage: 6 });
  const words = norm(q).split(/\s+/).filter((w) => w.length >= 2);
  const hit = (name: string) => words.every((w) => wordLevel(w, name) < 9);
  const categories: SuggestResult["categories"] = [];
  for (const n of bestMatches(words, [...t.byId.values()].filter((x) => x.count > 0), (x) => x.name)) { const p = (await categoryPath(n.slug))!; categories.push({ name: n.name, parent: p.length > 1 ? p[p.length - 2].name : undefined, href: hrefOf(p), count: n.count }); }
  return {
    q, total: r.total,
    products: r.items.map((p) => ({ id: p.id, slug: p.slug, brand: p.brand, title: p.title, price: p.price, noPrice: p.noPrice, image: p.image, avail: p.availability.kind, path: p.path?.[p.path.length - 1]?.name ?? "" })),
    categories: categories.sort((a, b) => b.count - a.count).slice(0, 5), brands: r.brands.filter((b) => hit(b.name)).slice(0, 5).concat(r.brands.filter((b) => !hit(b.name)).slice(0, 3)).slice(0, 5),
    ...rest,
  };
}
