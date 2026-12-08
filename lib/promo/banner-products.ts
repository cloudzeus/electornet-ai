import "server-only";
import { cutoutFor } from "@/lib/data/cutouts";
import { getProductsByIds } from "@/lib/data/repo";
import { db } from "@/lib/db";
import { swrMap } from "@/lib/cache/swr";
import { onCatalogReset } from "@/lib/data/db-catalog";
import type { StickerParams } from "@/lib/stickers/model";
import { bannerCutouts } from "./banner-cutouts";
import type { BannerDesign, BannerProduct } from "./banner-design";

/** Πού εμφανίζεται το banner: οι κατηγορίες της σελίδας από την πιο ειδική στην πιο γενική, και το προϊόν της σελίδας (δεν διαφημίζεται στον εαυτό του). */
export interface BannerScope { cats: (string | null | undefined)[]; exclude?: string | null }

/**
 * Τα προϊόντα ενός σχεδιασμένου banner, με τιμή και φωτογραφία ΤΩΡΑ: όσα διάλεξε ο διαχειριστής ή της προσφοράς του.
 * Με `scope` (λίστα κατηγορίας, σελίδα προϊόντος) ισχύει ιεραρχία: πρώτα τα προϊόντα του ίδιου τύπου, μετά της ίδιας υποκατηγορίας,
 * μετά της ίδιας κατηγορίας — από όλη την καμπάνια του banner, όχι μόνο από τη δική του προσφορά. Αν δεν ταιριάζει κανένα,
 * μένουν τα προϊόντα του banner όπως είναι. Έτσι το ίδιο banner δείχνει άλλο προϊόν σε κάθε σελίδα.
 */
export async function bannerProductsFresh(d: BannerDesign, promotionId: string | null, scope?: BannerScope | string | null): Promise<BannerProduct[]> {
  const sc: BannerScope | null = typeof scope === "string" ? { cats: [scope] } : scope ?? null;
  const levels = (sc?.cats ?? []).filter((x): x is string => !!x);
  // Πλατύ banner με κάρτες που εναλλάσσονται: παίρνει περισσότερα προϊόντα της προσφοράς απ' όσα χωράνε μαζί (ως 9), για να έχει τι να αλλάξει.
  const cap = d.layout === "strip" && d.products.source === "promotion" && d.products.max > 1 ? Math.max(d.products.max, 9) : d.products.max;
  let ids: string[] = [];
  if (d.products.source === "manual") ids = d.products.ids;
  else if (d.products.source === "promotion" && promotionId) ids = await (await import("./landing")).promotionProductIds(promotionId, levels.length ? 500 : cap);
  if (levels.length && promotionId) {
    // μετρά όλη η καμπάνια: το banner μπορεί να ανήκει στην προσφορά «−15 %», αλλά οι σκούπες της καμπάνιας να είναι στο «−10 %» και το «−20 %»
    const camp = await db.promotion.findUnique({ where: { id: promotionId }, select: { campaignId: true } });
    const siblings = camp?.campaignId ? await db.promotion.findMany({ where: { campaignId: camp.campaignId, id: { not: promotionId } }, select: { id: true } }) : [];
    const { promotionProductIds } = await import("./landing");
    for (const s of siblings) ids = [...ids, ...(await promotionProductIds(s.id, 500))];
    ids = [...new Set(ids)];
  }
  if (sc?.exclude) ids = ids.filter((id) => id !== sc.exclude);
  if (ids.length && levels.length) {
    const rows = await db.product.findMany({ where: { id: { in: ids } }, select: { id: true, category: { select: { slug: true, parent: { select: { slug: true, parent: { select: { slug: true } } } } } } } });
    // βαθμός = η πιο ειδική κατηγορία της σελίδας που περιέχει το προϊόν (0 = ίδιος τύπος)
    const rank = new Map(rows.map((r) => { const chain = [r.category?.slug, r.category?.parent?.slug, r.category?.parent?.parent?.slug]; const k = levels.findIndex((l) => chain.includes(l)); return [r.id, k < 0 ? Infinity : k] as const; }));
    const hit = ids.filter((id) => (rank.get(id) ?? Infinity) !== Infinity);
    if (hit.length) {
      // Συνάφεια πάνω απ' όλα: όταν η καμπάνια έχει έστω ένα προϊόν της κατηγορίας, το banner δεν δείχνει ΠΟΤΕ άσχετα (φριτέζα σε σελίδα κλιματιστικού).
      ids = hit.sort((a, b) => rank.get(a)! - rank.get(b)!);
      // Slider που έμεινε με λίγα: συμπληρώνεται με άλλα προϊόντα της ΙΔΙΑΣ κατηγορίας που έχουν πραγματική έκπτωση τώρα (όποια προσφορά),
      // πρώτα του ίδιου τύπου, μετά της υποκατηγορίας, μετά της κατηγορίας — και από αυτά πρώτα η μεγαλύτερη έκπτωση.
      if (d.slider && ids.length < d.products.max) {
        const inLevels = { OR: [{ slug: { in: levels } }, { parent: { slug: { in: levels } } }, { parent: { parent: { slug: { in: levels } } } }] };
        const offers = await db.productOffer.findMany({ where: { productId: { notIn: [...ids, ...(sc?.exclude ? [sc.exclude] : [])] }, product: { active: true, price: { gt: 0 }, category: inLevels } }, select: { productId: true, price: true, listPrice: true, product: { select: { category: { select: { slug: true, parent: { select: { slug: true, parent: { select: { slug: true } } } } } } } } }, take: 300 });
        const extra = offers.filter((o) => Number(o.listPrice) > Number(o.price)).map((o) => { const c = o.product.category; const chain = [c?.slug, c?.parent?.slug, c?.parent?.parent?.slug]; const k = levels.findIndex((l) => chain.includes(l)); return { id: o.productId, k: k < 0 ? 99 : k, pct: 1 - Number(o.price) / Number(o.listPrice) }; }).sort((a, b) => a.k - b.k || b.pct - a.pct);
        ids = [...ids, ...extra.map((x) => x.id)];
      }
    }
  }
  if (!ids.length) return [];
  // Με «Αφαίρεση φόντου» και προϊόντα που διαλέγει μόνο του το banner («Της προσφοράς»): μπαίνουν ΜΟΝΟ όσα έχουν καθαρή φωτογραφία χωρίς φόντο.
  // Όσα το μοντέλο τα χαλάει (π.χ. λευκό πλυντήριο σε λευκό φόντο) μένουν εκτός, αντί να φανούν σε λευκό πλαίσιο δίπλα στα υπόλοιπα.
  // Προϊόντα που διάλεξε ο διαχειριστής με το χέρι δεν κόβονται ποτέ· ούτε όταν δεν θα έμενε κανένα.
  const auto = d.products.cutout && d.products.source === "promotion";
  const pool = await getProductsByIds(auto ? ids.slice(0, Math.max(cap * 3, 24)) : ids.slice(0, cap));
  const cuts = d.products.cutout ? await bannerCutouts(pool.map((p) => p.id)).catch(() => new Map<string, string>()) : new Map<string, string>();
  const clean = auto ? pool.filter((p) => cuts.has(p.id) || cutoutFor(p.image)) : pool;
  const list = (clean.length ? clean : pool).slice(0, cap);
  return list.filter((p) => p.price > 0).map((p) => {
    const cut = d.products.cutout ? cuts.get(p.id) ?? cutoutFor(p.image) : null;
    return { id: p.id, brand: p.brand, title: p.title, href: `/proion/${p.slug}`, image: cut ?? p.image, cutout: !!cut, price: p.price, wasPrice: p.wasPrice ?? null, energy: p.energy?.cls ?? null };
  });
}

/**
 * Το ίδιο για το site, από κοινή μνήμη 1′ (έως 5′ με ανανέωση στο παρασκήνιο): ίδιο banner στην ίδια σελίδα = ίδια προϊόντα για όλους.
 * Πριν, κάθε προβολή σελίδας έκανε ~10 ερωτήματα μόνο για τα banners (μέτρηση 14/11/2026: 12 από τα 16 της αρχικής) και το site
 * έπιανε ταβάνι στις ~6 σελίδες/″ περιμένοντας τη βάση. Κάθε αλλαγή καταλόγου ή προσφοράς (resetCatalogCache) τη σβήνει.
 * Η διαχείριση (προεπισκόπηση, ετοιμασία φωτογραφιών) καλεί το `bannerProductsFresh`.
 */
const bannerCache = swrMap<BannerProduct[]>(60_000, { maxStaleMs: 5 * 60_000, max: 3000 });
onCatalogReset(bannerCache.resetAll);
/** Νέα φωτογραφία χωρίς φόντο με το χέρι: να φανεί αμέσως, όχι σε 1′. */
export const resetBannerProducts = () => bannerCache.resetAll();
export const bannerProducts = (d: BannerDesign, promotionId: string | null, scope?: BannerScope | string | null): Promise<BannerProduct[]> =>
  bannerCache(JSON.stringify([d.layout, d.slider, d.products, promotionId, scope ?? null]), () => bannerProductsFresh(d, promotionId, scope));

/**
 * Όλα τα προϊόντα που ΜΠΟΡΕΙ να δείξει ένα banner (για να ετοιμαστούν οι φωτογραφίες τους χωρίς φόντο στην αποθήκευση):
 * όσα διάλεξε ο διαχειριστής, ή — με πηγή «Της προσφοράς» — τα προϊόντα όλης της καμπάνιας, γιατί σε κάθε κατηγορία δείχνει άλλα.
 */
export async function bannerCandidateIds(d: BannerDesign, promotionId: string | null, limit = 40): Promise<string[]> {
  if (d.products.source === "manual") return d.products.ids;
  if (d.products.source !== "promotion" || !promotionId) return [];
  const { promotionProductIds } = await import("./landing");
  const camp = await db.promotion.findUnique({ where: { id: promotionId }, select: { campaignId: true } });
  const promos = camp?.campaignId ? (await db.promotion.findMany({ where: { campaignId: camp.campaignId }, select: { id: true } })).map((x) => x.id) : [promotionId];
  const ids = new Set<string>();
  for (const id of [promotionId, ...promos]) for (const x of await promotionProductIds(id, 500)) ids.add(x);
  return [...ids].slice(0, limit);
}

/**
 * Προϊόντα που αλλάζουν σε κάθε άνοιγμα της σελίδας: όταν το banner δείχνει τετράγωνα (όχι slider) και έχει περισσότερα προϊόντα
 * απ' όσα χωράνε (διαλεγμένα με το χέρι ή της προσφοράς), παίρνει μια τυχαία επιλογή τους αντί για πάντα τα πρώτα.
 * Η δεξαμενή (έως 24) έρχεται από την κοινή μνήμη· τυχαία είναι μόνο η επιλογή, άρα δεν κοστίζει ερωτήματα.
 */
export async function bannerProductsRotating(d: BannerDesign, promotionId: string | null, scope?: BannerScope | string | null): Promise<BannerProduct[]> {
  if (d.layout !== "posts" || d.slider || d.products.source === "none") return bannerProducts(d, promotionId, scope);
  const pool = await bannerProducts({ ...d, products: { ...d.products, max: Math.min(24, Math.max(d.products.max * 4, 12)) } }, promotionId, scope);
  if (pool.length <= d.products.max) return pool;
  const mix = [...pool];
  for (let i = mix.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [mix[i], mix[j]] = [mix[j], mix[i]]; }
  return mix.slice(0, d.products.max);
}

/**
 * Προϊόντα για σχέδιο που μπήκε κατευθείαν σε ζώνη (χωρίς ημερομηνίες): της προσφοράς όπως ισχύει τώρα· αν η προσφορά δεν έχει
 * ξεκινήσει ακόμη (καμία τιμή σε ισχύ), τα προϊόντα που έχει στη λίστα της, με τις τωρινές τιμές καταλόγου.
 */
export async function designSlotProducts(d: BannerDesign, promotionId: string | null): Promise<BannerProduct[]> {
  const live = await bannerProducts(d, promotionId).catch(() => []);
  if (live.length || !promotionId) return live;
  const ids = (await db.promotionTarget.findMany({ where: { promotionId, kind: "product", exclude: false }, select: { refId: true }, take: d.products.max }).catch(() => [])).map((t) => t.refId);
  return ids.length ? bannerProducts({ ...d, products: { ...d.products, source: "manual", ids } }, null).catch(() => []) : [];
}

/** Το sticker ενός σχεδιασμένου banner (μόνο ενεργό) — τα στοιχεία σχεδίασής του για το StickerSvg. */
const stickerCache = swrMap<StickerParams | null>(60_000, { maxStaleMs: 5 * 60_000 });
onCatalogReset(stickerCache.resetAll);
export async function bannerSticker(key: string | null): Promise<StickerParams | null> {
  if (!key) return null;
  return stickerCache(key, async () => {
    const row = await db.sticker.findFirst({ where: { key, active: true }, select: { params: true } }).catch(() => null);
    return (row?.params as unknown as StickerParams | undefined) ?? null;
  });
}
