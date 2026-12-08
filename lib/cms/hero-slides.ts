import { strikePrice } from "@/lib/promo/strike";
import "server-only";
import { swr, swrMap } from "@/lib/cache/swr";
import { onCatalogReset } from "@/lib/data/db-catalog";
import { cache } from "react";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getProductsByIds } from "@/lib/data/repo";
import { cutoutFor } from "@/lib/data/cutouts";
import type { HeroSlide, Product } from "@/lib/data/types";
import { getServiceList } from "@/lib/services/catalog";
import { bannerSticker } from "@/lib/promo/banner-products";
import type { StickerParams } from "@/lib/stickers/model";
import { DEFAULT_FALLBACK_CATEGORY, DEFAULT_HERO_DOC, athensDay, dealFor, emptySlide, endOfAthensDay, ownSlides, patchSlideText, pickSlides, toHeroSlide, validateSlide, withArticle, type ArticleInfo, type HeroDealMedia, type HeroTileDesign, tileWithStickers, type HeroDoc, type HeroSlideDoc, type ProductInfo, type SlideIssue, type SlideText } from "./hero-slides-model";
import { categoryPosts, postsBySlugs, type BlogCard } from "@/lib/blog/store";

/**
 * Hero slides στη βάση: CmsDocument «hero.slides»/«home». `data` = πρόχειρο, `published` = ό,τι βλέπει ο πελάτης.
 * Χωρίς έγγραφο η βιτρίνα δείχνει το DEFAULT_HERO_DOC (χωρίς τα ληγμένα) και ο επεξεργαστής το φορτώνει ως πρόχειρο.
 */
const where = { collection_key_locale: { collection: "hero.slides", key: "home", locale: "el" } };
const asDoc = (j: Prisma.JsonValue | null | undefined): HeroDoc | null => (j && typeof j === "object" && !Array.isArray(j) && Array.isArray((j as { slides?: unknown }).slides) ? (j as unknown as HeroDoc) : null);

export async function getHeroAdminDoc() {
  const d = await db.cmsDocument.findUnique({ where });
  return { draft: asDoc(d?.data) ?? DEFAULT_HERO_DOC, published: asDoc(d?.published), publishedAt: d?.publishedAt ?? null };
}

export async function saveHeroDraft(doc: HeroDoc, by: string) {
  const data = doc as unknown as Prisma.InputJsonValue;
  return db.cmsDocument.upsert({ where, update: { data, updatedBy: by, version: { increment: 1 } }, create: { collection: "hero.slides", key: "home", locale: "el", data, updatedBy: by } });
}

export async function publishHero(by: string) {
  const d = await db.cmsDocument.findUnique({ where });
  if (!d) throw new Error("Δεν υπάρχει πρόχειρο.");
  const r = await db.cmsDocument.update({ where, data: { published: d.data as Prisma.InputJsonValue, publishedAt: new Date(), updatedBy: by } });
  publishedHero.reset(); heroDealShared.invalidate(); infoCache.resetAll();
  return r;
}

/**
 * Αλλαγή κειμένων ΕΝΟΣ slide κατευθείαν στο site: γράφεται και στο πρόχειρο και στη δημοσιευμένη έκδοση, ώστε να μη
 * δημοσιευτούν μαζί άλλες πρόχειρες αλλαγές του επεξεργαστή. Γυρίζει τα λάθη του τίτλου / κουμπιού· κενό = αποθηκεύτηκε.
 */
export async function patchHeroSlideLive(id: string, t: SlideText, by: string): Promise<SlideIssue[]> {
  const d = await getHeroAdminDoc();
  const published = d.published && patchSlideText(d.published, id, t);
  const slide = published?.slides.find((s) => s.id === id);
  if (!published || !slide) return [{ field: "title", message: "Το slide δεν υπάρχει στη δημοσιευμένη αρχική. Άνοιξε τα Hero slides." }];
  // μόνο ό,τι αλλάζει εδώ: λάθος εικόνας ή ημερομηνιών δεν πρέπει να μπλοκάρει τη διόρθωση ενός κειμένου
  const issues = validateSlide(slide).filter((i) => i.field === "title" || i.field === "primary");
  if (issues.length) return issues;
  await db.cmsDocument.update({ where, data: { data: patchSlideText(d.draft, id, t) as unknown as Prisma.InputJsonValue, published: published as unknown as Prisma.InputJsonValue, publishedAt: new Date(), updatedBy: by, version: { increment: 1 } } });
  publishedHero.reset();
  return [];
}

/** Το πρόχειρο γυρίζει στη δημοσιευμένη έκδοση. */
export async function revertHero(by: string): Promise<HeroDoc> {
  const d = await db.cmsDocument.findUnique({ where });
  const pub = asDoc(d?.published);
  if (!pub) throw new Error("Δεν υπάρχει δημοσιευμένη έκδοση.");
  await db.cmsDocument.update({ where, data: { data: pub as unknown as Prisma.InputJsonValue, updatedBy: by, version: { increment: 1 } } });
  return pub;
}

/** Τίτλος, τιμή και φωτογραφία των προϊόντων του hero — κοινή μνήμη 1′ (ήταν 3 ερωτήματα σε κάθε προβολή της αρχικής)· σβήνει με αλλαγή καταλόγου και δημοσίευση. */
const infoCache = swrMap<Record<string, ProductInfo>>(60_000, { maxStaleMs: 5 * 60_000, max: 50 });
onCatalogReset(infoCache.resetAll);
/** Νέα φωτογραφία χωρίς φόντο με το χέρι: να φανεί αμέσως στο hero, όχι σε 1′. */
export const resetHeroProducts = () => infoCache.resetAll();
export const productInfos = (ids: string[]): Promise<Record<string, ProductInfo>> => infoCache(ids.join(","), () => productInfosFresh(ids));
async function productInfosFresh(ids: string[]): Promise<Record<string, ProductInfo>> {
  if (!ids.length) return {};
  const ps = await getProductsByIds(ids).catch(() => []);
  // φωτογραφία χωρίς φόντο: όσες έφτιαξε η εφαρμογή (με τη δημοσίευση του hero ή για banners), αλλιώς οι έτοιμες του demo
  const cuts = await (await import("@/lib/promo/banner-cutouts")).bannerCutouts(ps.map((p) => p.id)).catch(() => new Map<string, string>());
  return Object.fromEntries(ps.map((p) => [p.id, { title: `${p.brand} ${p.title}`, slug: p.slug, cutout: cuts.get(p.id) ?? cutoutFor(p.image) ?? p.image ?? null, photo: p.image ?? null, price: p.noPrice || !p.price ? null : p.price, wasPrice: !p.noPrice && p.price && p.wasPrice && p.wasPrice > p.price ? p.wasPrice : null }]));
}

async function resolve(slides: HeroSlideDoc[]): Promise<HeroSlide[]> {
  const info = await productInfos([...new Set(slides.flatMap((s) => [s.productId, ...(s.canvas ?? []).flatMap((el) => el.productIds ?? [])]).filter((x): x is string => !!x))]);
  const arts = await articleInfos([...new Set(slides.map((s) => s.postSlug).filter((x): x is string => !!x))]);
  const keys = [...new Set(slides.flatMap((s) => (s.canvas ?? []).map((el) => el.stickerKey).filter((k): k is string => !!k)))];
  const stickerList = await Promise.all(keys.map(async (k) => [k, await bannerSticker(k)] as const));
  const stickers = Object.fromEntries(stickerList.filter(([, v]) => v !== null)) as Record<string, StickerParams>;
  return slides.flatMap((s) => {
    if (!s.postSlug) return [toHeroSlide(s, s.productId ? info[s.productId] ?? null : null, stickers, null, info)];
    // το άρθρο αποσύρθηκε ή σβήστηκε: το slide φεύγει αντί να βγει χωρίς τίτλο και φωτογραφία
    const a = arts[s.postSlug];
    if (!a) return [];
    const d = withArticle(s, a);
    return [toHeroSlide(d, d.productId ? info[d.productId] ?? null : null, stickers, a, info)];
  });
}

/** Το άρθρο όπως το χρειάζεται το hero. */
const asArticle = (p: BlogCard): ArticleInfo => ({ slug: p.slug, title: p.title, excerpt: p.excerpt ?? "", cover: p.cover, minutes: p.minutes, category: p.category?.name ?? null });
/** Τα άρθρα των slides «άρθρο» — μία ανάγνωση για όλα, κοινή μνήμη 2′ (το blog αλλάζει σπάνια). */
const articleCache = swrMap<Record<string, ArticleInfo>>(120_000, { maxStaleMs: 10 * 60_000, max: 20 });
const articleInfos = (slugs: string[]): Promise<Record<string, ArticleInfo>> =>
  slugs.length ? articleCache(slugs.join(","), async () => Object.fromEntries((await postsBySlugs(slugs).catch(() => [])).map((p) => [p.slug, asArticle(p)]))) : Promise.resolve({});

/** Το δημοσιευμένο έγγραφο (μία ανάγνωση ανά αίτημα). */
/** Τα δημοσιευμένα slides — σε κάθε επίσκεψη της αρχικής· κοινή μνήμη 15″ (έως 1′), μηδενίζεται με τη δημοσίευση. */
const publishedHero = swr(async (): Promise<HeroDoc | null> => {
  const d = await db.cmsDocument.findUnique({ where, select: { published: true } }).catch(() => null);
  return asDoc(d?.published);
}, 15_000, { maxStaleMs: 60_000 });
const getPublishedHeroDoc = cache(() => publishedHero());

/**
 * Προεπιλεγμένη ζώνη: το άρθρο που παίρνει τη θέση της καμπάνιας όταν δεν τρέχει καμία. Πρώτα το άρθρο που διάλεξε ο
 * διαχειριστής· αν λείπει ή αποσύρθηκε, το νεότερο της κατηγορίας του (προεπιλογή «Οδηγοί αγοράς»).
 */
const fallbackShared = swrMap<ArticleInfo | null>(5 * 60_000, { maxStaleMs: 30 * 60_000, max: 10 });
async function fallbackArticleFresh(fb: HeroDoc["fallback"]): Promise<ArticleInfo | null> {
  if (fb?.postSlug) {
    const [p] = await postsBySlugs([fb.postSlug]).catch(() => []);
    if (p) return asArticle(p);
  }
  const { posts } = await categoryPosts(fb?.categorySlug || DEFAULT_FALLBACK_CATEGORY, 1).catch(() => ({ posts: [] as BlogCard[] }));
  return posts[0] ? asArticle(posts[0]) : null;
}
export const fallbackArticle = (fb: HeroDoc["fallback"]) => fallbackShared(`${fb?.postSlug ?? ""}|${fb?.categorySlug ?? ""}`, () => fallbackArticleFresh(fb));

/** Τα slides του hero για αυτό το αίτημα. Χωρίς ενεργή καμπάνια παίζει η προεπιλεγμένη ζώνη (άρθρο του blog). */
export const getLiveHeroSlides = cache(async (): Promise<HeroSlide[]> => {
  const doc = await getPublishedHeroDoc();
  const now = new Date();
  const own = await resolve(ownSlides(doc, now));
  if (own.length) return own;
  const a = await fallbackArticle(doc?.fallback).catch(() => null);
  // τελευταία γραμμή άμυνας (κενό blog): τα αρχικά slides του σχεδίου, ώστε να μη μείνει άδειο το hero
  if (!a) return resolve(pickSlides(doc, now));
  return [toHeroSlide(withArticle({ ...emptySlide(), id: "default-article", postSlug: a.slug }, a), null, undefined, a)];
});

/**
 * «Ο οδηγός της εβδομάδας» — το πλακίδιο που παίρνει τη θέση της «Προσφοράς ημέρας» όταν δεν τρέχει προσφορά, ώστε η
 * ζώνη να μην αδειάζει. Ποτέ το ίδιο άρθρο με το hero.
 */
export const getHeroGuide = cache(async (exclude?: string | null): Promise<ArticleInfo | null> => {
  const doc = await getPublishedHeroDoc();
  const { posts } = await categoryPosts(doc?.fallback?.categorySlug || DEFAULT_FALLBACK_CATEGORY, 4).catch(() => ({ posts: [] as BlogCard[] }));
  const p = posts.find((x) => x.slug !== exclude);
  return p ? asArticle(p) : null;
});

/** Τι παίζει σήμερα στο πάνω δεξιά πλακίδιο: προσφορά (προϊόν + λήξη), άρθρο του blog ή εικόνα/βίντεο. */
export type HeroDayContent = { kind: "deal"; product: Product; endsAt: string } | { kind: "article"; article: ArticleInfo } | { kind: "media"; media: HeroDealMedia } | { kind: "design"; design: HeroTileDesign };
/** σχεδιασμένο πλακίδιο με τα stickers του λυμένα (σχέδιο ανά κλειδί) */
async function resolveTile(d: HeroTileDesign): Promise<HeroTileDesign> {
  const keys = [...new Set(d.canvas.map((el) => el.stickerKey).filter((k): k is string => !!k))];
  const list = await Promise.all(keys.map(async (k) => [k, await bannerSticker(k).catch(() => null)] as const));
  return tileWithStickers(d, Object.fromEntries(list.filter(([, v]) => v !== null)) as Record<string, StickerParams>);
}

/**
 * «Προσφορά ημέρας»: ό,τι διάλεξε ο διαχειριστής για σήμερα (προϊόν, άρθρο ή μέσο)· χωρίς επιλογή — ή με άρθρο που
 * αποσύρθηκε — η μεγαλύτερη ΠΡΑΓΜΑΤΙΚΗ έκπτωση (ProductOffer, έναντι της χαμηλότερης τιμής 30 ημερών — Omnibus) σε
 * προϊόν με απόθεμα. Χωρίς τίποτα → null και το πλακίδιο δεν εμφανίζεται: ποτέ σταθερό ή επινοημένο προϊόν/τιμή.
 * Λήξη προσφοράς: τα μεσάνυχτα, ή νωρίτερα αν λήγει η προσφορά.
 */
async function computeHeroDay(): Promise<HeroDayContent | null> {
  const now = new Date();
  const manual = dealFor(await getPublishedHeroDoc(), now);
  if (manual?.media?.url) return { kind: "media", media: manual.media };
  if (manual?.design) return { kind: "design", design: await resolveTile(manual.design) };
  if (manual?.postSlug) {
    const art = (await articleInfos([manual.postSlug]))[manual.postSlug];
    if (art) return { kind: "article", article: art };
    // το άρθρο αποσύρθηκε ή σβήστηκε → συνεχίζουμε στην αυτόματη προσφορά αντί για σπασμένο πλακίδιο
  }
  let id = manual?.productId ?? null;
  if (!id) {
    const offers = await db.productOffer.findMany({
      where: { OR: [{ endsAt: null }, { endsAt: { gt: now } }], product: { active: true, stock: { gt: 0 } } },
      select: { productId: true, price: true, listPrice: true, lowest30: true }, take: 1000,
    }).catch(() => []);
    let best = 0;
    for (const o of offers) {
      const price = Number(o.price), ref = strikePrice(price, Number(o.listPrice), o.lowest30 != null ? Number(o.lowest30) : null)?.was ?? 0;
      const pct = ref > 0 ? 1 - price / ref : 0;
      if (price > 0 && pct > best) { best = pct; id = o.productId; }
    }
  }
  if (!id) return null;
  const [p] = await getProductsByIds([id]).catch(() => []);
  if (!p || p.noPrice || !p.price) return null;
  const dayEnd = endOfAthensDay(athensDay(now));
  return { kind: "deal", product: p, endsAt: p.dealEndsAt && p.dealEndsAt < dayEnd ? p.dealEndsAt : dayEnd };
}
/** Ίδια για όλους τους επισκέπτες → κοινή μνήμη 1′ (έως 2′ με ανανέωση στο παρασκήνιο)· η δημοσίευση τη σημαδεύει «παλιά». */
const heroDealShared = swr(computeHeroDay, 60_000, { maxStaleMs: 120_000 });
export const invalidateHeroDeal = () => heroDealShared.invalidate();
export const getHeroDay = cache(() => heroDealShared());
/** Μόνο η προσφορά-προϊόν (π.χ. προτάσεις αναζήτησης, brand pages) — null όταν σήμερα παίζει άρθρο ή μέσο. */
export const getHeroDeal = cache(async (): Promise<{ product: Product; endsAt: string } | null> => {
  const d = await heroDealShared();
  return d?.kind === "deal" ? { product: d.product, endsAt: d.endsAt } : null;
});

/** Για τη διαχείριση της αρχικής: ποια είναι σήμερα η «Προσφορά ημέρας» και αν ορίστηκε χειροκίνητα ή αυτόματα. */
export async function heroDealInfo(): Promise<{ title: string; image: string | null; manual: boolean; price: number | null; wasPrice: number | null } | null> {
  const manual = !!dealFor(await getPublishedHeroDoc(), new Date())?.productId;
  const d = await getHeroDeal();
  return d ? { title: `${d.product.brand} ${d.product.title}`, image: d.product.image ?? null, manual, price: d.product.noPrice ? null : d.product.price ?? null, wasPrice: d.product.wasPrice ?? null } : null;
}

/** Οι υπηρεσίες του πλακιδίου, με τη σειρά που όρισε ο διαχειριστής (αλλιώς οι πρώτες 4). */
export const getHeroServices = cache(async (): Promise<{ title: string; blurb: string }[]> => {
  const chosen = (await getPublishedHeroDoc())?.services ?? [];
  const ALL_SERVICES = await getServiceList();
  const list = chosen.length ? chosen.map((slug) => ALL_SERVICES.find((x) => x.slug === slug)).filter((x): x is (typeof ALL_SERVICES)[number] => !!x) : ALL_SERVICES.slice(0, 4);
  return list.map((x) => ({ title: x.title, blurb: x.blurb }));
});

/** Κάτω δεξιά: το σχεδιασμένο πλακίδιο που παίρνει τη θέση της λίστας υπηρεσιών, αν υπάρχει. */
export const getHeroServicesDesign = cache(async (): Promise<HeroTileDesign | null> => {
  const d = (await getPublishedHeroDoc())?.servicesDesign;
  return d ? resolveTile(d) : null;
});

/** Όλες οι υπηρεσίες (για τον επεξεργαστή). */
export const allHeroServices = async () => (await getServiceList()).map((x) => ({ slug: x.slug, title: x.title, blurb: x.blurb }));
