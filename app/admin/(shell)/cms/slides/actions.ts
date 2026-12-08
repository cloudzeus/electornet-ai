"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/rbac/guard";
import { audit } from "@/lib/rbac/audit";
import { db } from "@/lib/db";
import { cutoutFor } from "@/lib/data/cutouts";
import { normalizeDoc, validateDoc, type ArticleInfo, type HeroDoc, type ProductInfo, type SlideIssue, type SlideText } from "@/lib/cms/hero-slides-model";
import { invalidateHeroDeal, patchHeroSlideLive, publishHero, revertHero, saveHeroDraft } from "@/lib/cms/hero-slides";

const PERM = "cms.slides.write";
const ENTITY = "hero.slides/home";

export async function saveHeroAction(input: HeroDoc): Promise<{ doc: HeroDoc }> {
  const u = await requirePermission(PERM);
  const doc = normalizeDoc(input);
  await saveHeroDraft(doc, u.id);
  await audit(u.id, "cms.hero.save", "CmsDocument", ENTITY, null, { slides: doc.slides.length });
  return { doc };
}

export async function publishHeroAction(input: HeroDoc): Promise<{ ok: true; doc: HeroDoc; publishedAt: string } | { ok: false; issues: Record<string, SlideIssue[]> }> {
  const u = await requirePermission(PERM);
  const doc = normalizeDoc(input);
  const issues = validateDoc(doc);
  if (Object.keys(issues).length) return { ok: false, issues };
  await saveHeroDraft(doc, u.id);
  // τα προϊόντα των slides χωρίς φόντο (μία φορά ανά προϊόν· αν αποτύχει, το slide δείχνει την κανονική φωτογραφία)
  const { ensureBannerCutouts } = await import("@/lib/promo/banner-cutouts");
  await ensureBannerCutouts(doc.slides.map((s) => s.productId).filter((x): x is string => !!x), u.id).catch(() => null);
  const r = await publishHero(u.id);
  await audit(u.id, "cms.hero.publish", "CmsDocument", ENTITY, null, { slides: doc.slides.length });
  invalidateHeroDeal();
  revalidatePath("/");
  return { ok: true, doc, publishedAt: (r.publishedAt ?? new Date()).toISOString() };
}

/** Τα κείμενα ενός slide κατευθείαν στο site (οθόνη κατάστασης καμπάνιας): αλλάζει μόνο αυτό το slide. */
export async function saveSlideTextAction(id: string, t: SlideText): Promise<{ ok: boolean; error?: string }> {
  const u = await requirePermission(PERM);
  const issues = await patchHeroSlideLive(id, t, u.id);
  if (issues.length) return { ok: false, error: issues.map((i) => i.message).join(" ") };
  await audit(u.id, "cms.hero.slide-text", "CmsDocument", ENTITY, null, { id, ...t });
  revalidatePath("/");
  return { ok: true };
}

export async function revertHeroAction(): Promise<{ doc: HeroDoc }> {
  const u = await requirePermission(PERM);
  const doc = await revertHero(u.id);
  await audit(u.id, "cms.hero.revert", "CmsDocument", ENTITY);
  return { doc };
}

/** Μάρκα, όνομα και σημερινή τιμή ενός προϊόντος — για τα κείμενα «στοιχεία προϊόντος» πάνω στο slide. */
export async function heroProductFactsAction(id: string): Promise<{ brand: string; title: string; price: number | null } | null> {
  await requirePermission(PERM);
  const r = await db.product.findUnique({ where: { id }, select: { title: true, price: true, brand: { select: { name: true } } } });
  return r ? { brand: r.brand?.name ?? "", title: r.title, price: r.price ?? null } : null;
}

/** Οι προσφορές που έχουν δική τους λίστα προϊόντων — για την επιλογή «Από ποια λίστα» στην προσθήκη προϊόντος. */
export async function heroProductListsAction(): Promise<{ id: string; label: string; campaignId: string | null }[]> {
  await requirePermission(PERM);
  const rows = await db.promotion.findMany({ where: { status: { in: ["draft", "active", "scheduled", "paused", "pending"] }, targets: { some: { kind: "product", exclude: false } } }, orderBy: { updatedAt: "desc" }, take: 40, select: { id: true, code: true, name: true, campaignId: true, _count: { select: { targets: { where: { kind: "product", exclude: false } } } } } });
  return rows.map((r) => ({ id: r.id, label: `${r.name} · ${r._count.targets} προϊόντα (${r.code})`, campaignId: r.campaignId }));
}

/** Με `promotionId`: μόνο τα προϊόντα της λίστας αυτής της προσφοράς (χωρίς λέξη = όλη η λίστα). */
export async function searchHeroProductsAction(q: string, promotionId?: string | null): Promise<(ProductInfo & { id: string; sku: string })[]> {
  await requirePermission(PERM);
  const s = q.trim();
  if (s.length < 2 && !promotionId) return [];
  // shortcut: μόνο προϊόντα που μπήκαν ένα-ένα ή από Excel· προσφορά σε ολόκληρη κατηγορία/μάρκα δεν δίνει λίστα εδώ
  const ids = promotionId ? (await db.promotionTarget.findMany({ where: { kind: "product", exclude: false, promotionId }, select: { refId: true }, take: 500 })).map((t) => t.refId) : null;
  if (ids && !ids.length) return [];
  const rows = await db.product.findMany({
    where: { active: true, ...(ids ? { id: { in: ids } } : {}), ...(s.length >= 2 ? { OR: [{ title: { contains: s, mode: "insensitive" } }, { sku: { contains: s, mode: "insensitive" } }] } : {}) },
    take: ids ? 300 : 12, orderBy: { title: "asc" },
    select: { id: true, title: true, sku: true, slug: true, price: true, media: { where: { hidden: false, kind: "image" }, orderBy: { sortNo: "asc" }, take: 1, select: { url: true } } },
  });
  const cuts = await (await import("@/lib/promo/banner-cutouts")).bannerCutouts(rows.map((r) => r.id)).catch(() => new Map<string, string>());
  return rows.map((r) => ({ id: r.id, sku: r.sku, title: r.title, slug: r.slug, price: r.price ?? null, photo: r.media[0]?.url ?? null, cutout: cuts.get(r.id) ?? cutoutFor(r.media[0]?.url) ?? r.media[0]?.url ?? null }));
}

/** Αναζήτηση άρθρου του blog για slide «άρθρο» ή για την προεπιλεγμένη ζώνη — μόνο δημοσιευμένα. */
export async function searchHeroPostsAction(q: string): Promise<ArticleInfo[]> {
  await requirePermission(PERM);
  const t = q.trim();
  if (t.length < 2) return [];
  const rows = await db.blogPost.findMany({
    where: { status: "published", OR: [{ publishAt: null }, { publishAt: { lte: new Date() } }], title: { contains: t, mode: "insensitive" } },
    take: 12, orderBy: [{ sortNo: "asc" }, { publishAt: "desc" }],
    select: { slug: true, title: true, excerpt: true, cover: true, minutes: true, category: { select: { name: true } } },
  });
  return rows.map((r) => ({ slug: r.slug, title: r.title, excerpt: r.excerpt ?? "", cover: r.cover, minutes: r.minutes, category: r.category?.name ?? null }));
}

/** Ένα άρθρο με το slug του — για να δείξει ο επεξεργαστής τι είναι ήδη επιλεγμένο. */
export async function heroPostsBySlugAction(slugs: string[]): Promise<ArticleInfo[]> {
  await requirePermission(PERM);
  const list = slugs.filter(Boolean).slice(0, 20);
  if (!list.length) return [];
  const rows = await db.blogPost.findMany({ where: { slug: { in: list } }, select: { slug: true, title: true, excerpt: true, cover: true, minutes: true, category: { select: { name: true } } } });
  return rows.map((r) => ({ slug: r.slug, title: r.title, excerpt: r.excerpt ?? "", cover: r.cover, minutes: r.minutes, category: r.category?.name ?? null }));
}

/** Οι κατηγορίες του blog, για την προεπιλεγμένη ζώνη. */
export async function heroBlogCategoriesAction(): Promise<{ slug: string; name: string }[]> {
  await requirePermission(PERM);
  return db.blogCategory.findMany({ select: { slug: true, name: true }, orderBy: [{ sortNo: "asc" }, { name: "asc" }] });
}
