import "server-only";
import { db } from "@/lib/db";
import { BANNER_TEMPLATES, DEFAULT_BANNER_DESIGN, applyLook, bannerTemplate, normalizeBannerDesign, type BannerDesign, type BannerProduct, type BannerTemplateLook } from "./banner-design";
import { CAMPAIGN_PATHS, cleanProps, libraryDesign, type BannerProps } from "./banner-props";
import { bannerProductsFresh } from "./banner-products";
import { shapesOf, type SlotShape } from "./place-core";

/**
 * Η βιβλιοθήκη του Banner Design. Τα σχέδια ζουν εκεί που ζούσαν τα «πρότυπα» του editor (CmsDocument «banner.templates»),
 * τώρα με ολόκληρο το σχέδιο (και κείμενα)· η εμφάνιση κάθε καμπάνιας στο «banner.campaign-look» (κλειδί = id καμπάνιας).
 * Κλειδί σχεδίου προς τα έξω: «d:<κλειδί>» δικό μας, «t:<κλειδί>» έτοιμο του κώδικα.
 */
export const TPL = "banner.templates", LOOK = "banner.campaign-look";
export interface LibraryDesign { key: string; name: string; help: string; builtIn: boolean; design: BannerDesign; /** σε ποιες ζώνες ταιριάζει («Βάλε banner» δείχνει μόνο όσα χωράνε) */ shapes: SlotShape[]; updatedAt: string | null }

/** Ό,τι είναι αποθηκευμένο → έγκυρο σχέδιο (παλιά πρότυπα έχουν μόνο «look»). */
export function designOfDoc(data: unknown): BannerDesign {
  const o = (data ?? {}) as { design?: unknown; look?: unknown };
  return libraryDesign(normalizeBannerDesign(o.design) ?? (o.look && typeof o.look === "object" ? applyLook(DEFAULT_BANNER_DESIGN, o.look as BannerTemplateLook) : DEFAULT_BANNER_DESIGN));
}
const BUILT_IN: LibraryDesign[] = BANNER_TEMPLATES.map((t) => ({ key: `t:${t.key}`, name: t.name, help: t.help ?? "", builtIn: true, design: libraryDesign(applyLook(DEFAULT_BANNER_DESIGN, t.look)), shapes: shapesOf(undefined), updatedAt: null }));

export async function loadDesigns(): Promise<LibraryDesign[]> {
  const rows = await db.cmsDocument.findMany({ where: { collection: TPL, locale: "el" }, orderBy: { updatedAt: "desc" }, select: { key: true, data: true, updatedAt: true } });
  return [...rows.map((r) => { const o = r.data as { name?: unknown; help?: unknown; shapes?: unknown }; return { shapes: shapesOf(o.shapes), key: `d:${r.key}`, name: typeof o.name === "string" ? o.name : r.key, help: typeof o.help === "string" ? o.help : "", builtIn: false, design: designOfDoc(r.data), updatedAt: r.updatedAt.toISOString() }; }), ...BUILT_IN];
}
export async function getDesign(key: string | null | undefined): Promise<LibraryDesign | null> {
  if (!key) return null;
  if (key.startsWith("t:")) { const t = bannerTemplate(key.slice(2)); return t ? BUILT_IN.find((x) => x.key === `t:${t.key}`) ?? null : null; }
  return (await loadDesigns()).find((x) => x.key === key) ?? null;
}

/** Η εμφάνιση κάθε καμπάνιας (μόνο τα props που ορίζει). */
export async function campaignLooks(ids?: string[]): Promise<Map<string, BannerProps>> {
  const rows = await db.cmsDocument.findMany({ where: { collection: LOOK, locale: "el", ...(ids ? { key: { in: ids } } : {}) }, select: { key: true, data: true } });
  return new Map(rows.map((r) => [r.key, cleanProps(r.data, CAMPAIGN_PATHS)]));
}
export const campaignLook = async (id: string | null | undefined): Promise<BannerProps> => (id ? (await campaignLooks([id])).get(id) ?? {} : {});

/** Μία χρήση σχεδίου σε ζώνη του CMS. `live` = είναι στο δημοσιευμένο, δηλαδή το βλέπει ο πελάτης τώρα. */
export interface CmsDesignUse { where: string; live: boolean; what: string | null }
/** Κάθε block που δείχνει σχέδιο, όπου κι αν είναι μέσα στο έγγραφο («designKey», ή «design» στη ζώνη «Προϊόντα προσφοράς»). */
function designBlocks(x: unknown, hit: (block: Record<string, unknown>, key: string) => void): void {
  if (Array.isArray(x)) { for (const v of x) designBlocks(v, hit); return; }
  if (!x || typeof x !== "object") return;
  const o = x as Record<string, unknown>;
  for (const f of ["designKey", "design"]) { const v = o[f]; if (typeof v === "string" && /^[dt]:/.test(v)) hit(o, v); }
  for (const v of Object.values(o)) designBlocks(v, hit);
}
/**
 * Πού αλλού ζει ένα σχέδιο εκτός από τα banners των θέσεων: στις ζώνες του CMS (αρχική, σελίδες μαρκών…).
 * Μία γραμμή ανά έγγραφο και σχέδιο: το ίδιο σχέδιο σε πρόχειρο και δημοσιευμένο δεν μετριέται δύο φορές.
 */
export async function cmsDesignUses(): Promise<Map<string, CmsDesignUse[]>> {
  const rows = await db.cmsDocument.findMany({ where: { OR: [{ collection: "home.layout" }, { collection: { startsWith: "brand." } }, { collection: { startsWith: "page." } }] }, select: { collection: true, key: true, data: true, published: true } }).catch(() => []);
  const out = new Map<string, CmsDesignUse[]>();
  for (const r of rows) {
    const where = r.collection === "home.layout" ? "Αρχική σελίδα" : `${r.collection} · ${r.key}`;
    const found = new Map<string, { live: boolean; what: string | null }>();
    for (const [src, live] of [[r.data, false], [r.published, true]] as const)
      designBlocks(src, (b, k) => {
        const what = [b.promotionName, b.campaignName, b.designTitle === b.title ? null : b.title].find((v) => typeof v === "string" && v) as string | undefined;
        const prev = found.get(k);
        found.set(k, { live: live || !!prev?.live, what: what ?? prev?.what ?? null });
      });
    for (const [k, v] of found) out.set(k, [...(out.get(k) ?? []), { where, ...v }]);
  }
  return out;
}

export interface ZoneRow { id: string; title: string; slot: string; status: string; impressions: number; clicks: number; promotionId: string | null; campaignId: string | null; campaign: { code: string | null; title: string } | null; design: BannerDesign }
/** Όλα τα σχεδιασμένα banners που δεν είναι στο αρχείο. */
export async function designedPlacements(where: { campaignId?: string } = {}): Promise<ZoneRow[]> {
  const rows = await db.adPlacement.findMany({ where: { status: { not: "archived" }, ...where }, orderBy: [{ slot: "asc" }, { priority: "asc" }], select: { id: true, title: true, slot: true, status: true, impressions: true, clicks: true, promotionId: true, campaignId: true, design: true, campaign: { select: { code: true, title: true } } } });
  return rows.flatMap((r) => { const design = normalizeBannerDesign(r.design); return design ? [{ ...r, design }] : []; });
}

/**
 * Δείγμα προϊόντων για προεπισκόπηση σχεδίου που δεν έχει δικά του: τα ακριβότερα προϊόντα που είναι τώρα σε προσφορά.
 * Μόνο στη διαχείριση — το site δεν τα δείχνει.
 */
export async function sampleBannerProducts(d: BannerDesign): Promise<BannerProduct[]> {
  const take = Math.max(4, Math.min(9, d.products.max));
  let rows = await db.productOffer.findMany({ where: { promotionId: { not: null } }, orderBy: { price: "desc" }, take, select: { productId: true } });
  // καμία προσφορά τώρα: δείγμα από τον κατάλογο, για να φαίνεται πώς θα δείχνει το banner (τα προϊόντα είναι μόνο ενδεικτικά)
  if (!rows.length) rows = (await db.product.findMany({ where: { active: true, price: { gte: 150, lte: 900 } }, orderBy: { price: "desc" }, take: take * 3, select: { id: true } })).map((p) => ({ productId: p.id }));
  return rows.length ? (await bannerProductsFresh({ ...d, products: { ...d.products, max: 12, source: "manual", ids: rows.map((r) => r.productId) } }, null)).filter((p) => p.image).slice(0, take) : [];
}
