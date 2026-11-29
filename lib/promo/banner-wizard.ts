import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/rbac/audit";
import type { StickerParams } from "@/lib/stickers/model";
import { normalizeBannerDesign } from "./banner-design";
import { SITE_PAGES, VISUAL_KINDS, bannerCopy, swapVisuals, type LinkPage, type VisualSwap, type WizardData, type WizardScope, type WizardSource } from "./banner-wizard-core";
import { saveCampaign, setMembership } from "./campaigns";

const LIVE_AD = { status: { not: "archived" } } as const;
const PUBLISHED = ["scheduled", "live", "paused"];
const CLOSED = ["archived", "ended"];
const ORDER = [{ slot: "asc" }, { priority: "asc" }, { createdAt: "asc" }] satisfies Prisma.AdPlacementOrderByWithRelationInput[];
const json = (v: unknown) => (v == null ? Prisma.JsonNull : (v as Prisma.InputJsonValue));
const year = (d: Date | null) => Number((d ?? new Date()).toLocaleDateString("sv-SE", { timeZone: "Europe/Athens" }).slice(0, 4));
/** Τα banners μιας προσφοράς ή μιας καμπάνιας. */
const adsOf = (s: WizardScope) => ({ ...(s.kind === "campaign" ? { campaignId: s.id } : { promotionId: s.id }), ...LIVE_AD });
const thumb = (a: { id: string; slot: string; title: string; image: string | null; design: unknown }): WizardSource["ads"][number] => {
  const g = normalizeBannerDesign(a.design);
  return { id: a.id, slot: a.slot, title: a.title, color: g?.bg.color ?? null, image: g ? g.bg.image : a.image, designed: !!g, sticker: !!g?.stickerKey, products: !g || g.products.source === "none" ? 0 : g.products.source === "manual" ? g.products.ids.length : g.products.max };
};

/**
 * Από πού μπορεί να πάρει banners ο wizard: κάθε προσφορά και κάθε καμπάνια που έχει banners (και οι ληγμένες ή
 * αρχειοθετημένες: συνήθως αντιγράφεις την προηγούμενη). Πρώτα οι καμπάνιες, που μαζεύουν τα banners όλων των προσφορών τους.
 */
export async function wizardSources(exclude: WizardScope | null): Promise<WizardSource[]> {
  const own = exclude ? (exclude.kind === "campaign" ? "campaignId" : "promotionId") : null;
  // τα banners που έχει ήδη ο στόχος δεν μετρούν σε καμία πηγή (αλλιώς η προσφορά του θα πρότεινε τα δικά του)
  const ads = (await db.adPlacement.findMany({ where: LIVE_AD, orderBy: ORDER, take: 600, select: { id: true, slot: true, title: true, image: true, design: true, promotionId: true, campaignId: true } })).filter((a) => !(own && a[own] === exclude!.id));
  const ids = (k: "promotionId" | "campaignId") => [...new Set(ads.map((a) => a[k]).filter((x): x is string => !!x))].filter((id) => !(exclude && (k === "campaignId") === (exclude.kind === "campaign") && exclude.id === id));
  const [campaigns, promos] = await Promise.all([
    db.campaign.findMany({ where: { id: { in: ids("campaignId") }, code: { not: null } }, orderBy: { startsAt: "desc" }, select: { id: true, code: true, title: true, startsAt: true, endsAt: true } }),
    db.promotion.findMany({ where: { id: { in: ids("promotionId") } }, orderBy: { createdAt: "desc" }, select: { id: true, code: true, name: true, startsAt: true, endsAt: true } }),
  ]);
  return [
    ...campaigns.map((c) => ({ kind: "campaign" as const, id: c.id, code: c.code!, title: c.title, startsAt: c.startsAt.toISOString(), endsAt: c.endsAt.toISOString(), ads: ads.filter((a) => a.campaignId === c.id).map(thumb) })),
    ...promos.map((p) => ({ kind: "promotion" as const, id: p.id, code: p.code, title: p.name, startsAt: p.startsAt?.toISOString() ?? null, endsAt: p.endsAt?.toISOString() ?? null, ads: ads.filter((a) => a.promotionId === p.id).map(thumb) })),
  ];
}

/** Προτάσεις για τον σύνδεσμο ενός banner: οι βασικές σελίδες, οι κύριες κατηγορίες (/k/…) και οι δημοσιευμένες landing pages. */
export async function linkPages(): Promise<LinkPage[]> {
  const [cats, lands] = await Promise.all([
    db.category.findMany({ where: { depth: 0, active: true }, orderBy: { sortNo: "asc" }, select: { slug: true, name: true } }),
    db.landingPage.findMany({ where: { status: "published" }, orderBy: { updatedAt: "desc" }, take: 30, select: { slug: true, title: true } }),
  ]);
  return [...SITE_PAGES, ...cats.map((c) => ({ href: `/k/${c.slug}`, label: c.name, kind: "Κατηγορία" as const })), ...lands.map((l) => ({ href: `/prosfores/${l.slug}`, label: l.title, kind: "Landing page" as const }))];
}

/**
 * Οι προσφορές που μπορεί να πάρει μια νέα καμπάνια: όσες δεν ανήκουν ήδη σε καμπάνια και δεν έληξαν (οι πιο πρόσφατες
 * πρώτα). Όσες ανήκουν αλλού μένουν έξω, για να μη μετακινηθεί κατά λάθος η προσφορά μιας καμπάνιας που τρέχει.
 */
export async function wizardPromos(): Promise<{ id: string; label: string }[]> {
  const rows = await db.promotion.findMany({ where: { status: { notIn: CLOSED }, campaignId: null }, orderBy: { createdAt: "desc" }, take: 60, select: { id: true, name: true, code: true, status: true } });
  return rows.map((p) => ({ id: p.id, label: `${p.name} · ${p.code}${p.status === "draft" ? " · πρόχειρη" : ""}` }));
}

/**
 * Νέα πρόχειρη καμπάνια με στόχο, περιγραφή και budget της παλιάς. Οι κανόνες έκπτωσης δεν αντιγράφονται· αν δοθεί
 * `promotionId`, η προσφορά αυτή μπαίνει στη νέα καμπάνια (ώστε τα αντίγραφα των banners να δεθούν πάνω της).
 */
export async function copyCampaign(sourceId: string, d: { title: string; startsAt: string | null; endsAt: string | null; promotionId?: string | null }, staff: { id: string; canApprove: boolean }) {
  const src = await db.campaign.findUnique({ where: { id: sourceId }, select: { goal: true, brief: true, budgetEur: true } });
  if (!src) return { ok: false as const, errors: ["Η καμπάνια-πηγή δεν βρέθηκε."] };
  const r = await saveCampaign({ title: d.title, goal: src.goal as never, brief: src.brief ?? "", startsAt: d.startsAt, endsAt: d.endsAt, budgetEur: src.budgetEur == null ? null : Number(src.budgetEur) }, staff);
  // μόνο προσφορά που δεν ανήκει αλλού: η αντιγραφή δεν μετακινεί ποτέ την προσφορά άλλης καμπάνιας
  if (r.ok && d.promotionId && (await db.promotion.count({ where: { id: d.promotionId, campaignId: null, status: { notIn: CLOSED } } }))) await setMembership(r.id, "promotion", [d.promotionId], true, staff.id);
  return r;
}

/** Σε ποια προσφορά και ποια καμπάνια δένονται τα αντίγραφα, ή γιατί ο στόχος δεν δέχεται banners. */
async function targetLinks(t: WizardScope): Promise<{ promotionId: string | null; campaignId: string | null; dates: { startsAt?: Date; endsAt?: Date } } | string> {
  if (t.kind === "promotion") {
    const p = await db.promotion.findUnique({ where: { id: t.id }, select: { status: true, campaignId: true } });
    if (!p) return "Η προσφορά δεν βρέθηκε.";
    if (CLOSED.includes(p.status)) return "Η προσφορά έχει λήξει ή είναι στο αρχείο: δεν παίρνει νέα banners.";
    return { promotionId: t.id, campaignId: p.campaignId, dates: {} };
  }
  const c = await db.campaign.findUnique({ where: { id: t.id }, select: { status: true, startsAt: true, endsAt: true, promotions: { where: { status: { notIn: CLOSED } }, select: { id: true } } } });
  if (!c) return "Η καμπάνια δεν βρέθηκε.";
  if (CLOSED.includes(c.status)) return "Η καμπάνια έχει λήξει ή είναι στο αρχείο: δεν παίρνει νέα banners.";
  // σε δημοσιευμένη καμπάνια τα πρόχειρα παίρνουν τις ημερομηνίες της, όπως στην «Προσθήκη»· η προσφορά δένεται μόνο αν είναι μία
  return { promotionId: c.promotions.length === 1 ? c.promotions[0].id : null, campaignId: t.id, dates: PUBLISHED.includes(c.status) ? { startsAt: c.startsAt, endsAt: c.endsAt } : {} };
}

/** Αντίγραφα banners στις ίδιες ζώνες, ως πρόχειρα της προσφοράς ή της καμπάνιας `target`. */
export async function copyBanners(target: WizardScope, adIds: string[], staffId: string): Promise<{ ok: true; made: number } | { ok: false; error: string }> {
  const link = await targetLinks(target);
  if (typeof link === "string") return { ok: false, error: link };
  const key = target.kind === "campaign" ? "campaignId" : "promotionId";
  // όχι τα δικά της: το σκέτο `not` θα άφηνε έξω και όσα δεν έχουν καθόλου προσφορά / καμπάνια
  const src = await db.adPlacement.findMany({ where: { id: { in: adIds.slice(0, 60) }, ...LIVE_AD, OR: [{ [key]: null }, { [key]: { not: target.id } }] }, orderBy: ORDER });
  if (!src.length) return { ok: false, error: "Δεν διάλεξες banners." };
  const made = await db.$transaction(src.map((s) => { const { design, ...c } = bannerCopy(s, link.promotionId); return db.adPlacement.create({ data: { ...c, ...link.dates, design: json(design), audience: json(s.audience), campaignId: link.campaignId, createdById: staffId } }); }));
  await Promise.all(made.map((row, i) => audit(staffId, "ad.create", "AdPlacement", row.id, null, { copiedFrom: src[i].id, [key]: target.id, slot: row.slot })));
  return { ok: true, made: made.length };
}

/** Ό,τι χρειάζεται ο wizard για μια προσφορά ή καμπάνια: τα banners της, οι προσφορές και οι landing pages που μπορούν να πάρουν. */
export async function wizardData(scope: WizardScope): Promise<WizardData | null> {
  const promoSel = { id: true, name: true, code: true } as const, landSel = { id: true, title: true, slug: true } as const;
  let target: WizardData["target"], promos: { id: string; name: string; code: string }[], landings: { id: string; title: string; slug: string }[];
  if (scope.kind === "promotion") {
    const p = await db.promotion.findUnique({ where: { id: scope.id }, select: { ...promoSel, startsAt: true } });
    if (!p) return null;
    target = { ...scope, code: p.code, title: p.name, year: year(p.startsAt) };
    promos = [p];
    landings = await db.landingPage.findMany({ where: { status: { not: "archived" } }, orderBy: { updatedAt: "desc" }, take: 100, select: landSel });
  } else {
    const c = await db.campaign.findUnique({ where: { id: scope.id }, select: { code: true, title: true, startsAt: true, promotions: { where: { status: { notIn: CLOSED } }, orderBy: { createdAt: "asc" }, select: promoSel }, landings: { where: { status: { not: "archived" } }, select: landSel } } });
    if (!c?.code) return null;
    target = { ...scope, code: c.code, title: c.title, year: year(c.startsAt) };
    promos = c.promotions; landings = c.landings;
  }
  const rows = await db.adPlacement.findMany({ where: adsOf(scope), orderBy: ORDER });
  const banners = rows.map((r) => ({ id: r.id, slot: r.slot, title: r.title, image: r.image, imageMobile: r.imageMobile, alt: r.alt, href: r.href, promotionId: r.promotionId, landingId: r.landingId, status: r.status as "draft", startsAt: r.startsAt?.toISOString() ?? null, endsAt: r.endsAt?.toISOString() ?? null, priority: r.priority, categories: (r.audience as { categories?: string[] } | null)?.categories ?? [], design: normalizeBannerDesign(r.design) }));
  const keys = [...new Set(banners.map((b) => b.design?.stickerKey).filter((k): k is string => !!k))];
  const stickers = keys.length ? await db.sticker.findMany({ where: { key: { in: keys } }, select: { key: true, params: true } }) : [];
  return {
    target, banners,
    promos: promos.map((p) => ({ id: p.id, label: `${p.name} · ${p.code}` })),
    landings: landings.map((l) => ({ id: l.id, label: `${l.title} · /prosfores/${l.slug}` })),
    stickers: Object.fromEntries(stickers.map((s) => [s.key, s.params as unknown as StickerParams])),
  };
}

/** «Εικαστικά»: η ίδια αλλαγή (sticker, φόντο, σήμα, χρώμα) σε όλα τα σχεδιασμένα banners της προσφοράς ή της καμπάνιας. */
export async function applyVisuals(scope: WizardScope, swaps: VisualSwap[], staffId: string): Promise<{ changed: number }> {
  const clean = swaps.slice(0, 40).filter((s) => VISUAL_KINDS.includes(s.kind) && typeof s.from === "string" && (s.to === null || typeof s.to === "string"));
  if (!clean.length) return { changed: 0 };
  const ads = await db.adPlacement.findMany({ where: adsOf(scope), select: { id: true, design: true } });
  let changed = 0;
  for (const a of ads) {
    const before = normalizeBannerDesign(a.design);
    const after = before && normalizeBannerDesign(swapVisuals(before, clean));
    if (!before || !after || JSON.stringify(before) === JSON.stringify(after)) continue;
    await db.adPlacement.update({ where: { id: a.id }, data: { design: after as unknown as Prisma.InputJsonValue } });
    await audit(staffId, "ad.update", "AdPlacement", a.id, { stickerKey: before.stickerKey, bg: before.bg, logo: before.logo }, { stickerKey: after.stickerKey, bg: after.bg, logo: after.logo });
    changed++;
  }
  return { changed };
}
