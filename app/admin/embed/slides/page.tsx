import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { allHeroServices, getHeroAdminDoc, heroDealInfo, productInfos } from "@/lib/cms/hero-slides";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/cms/settings-server";
import { HeroSlidesEditor } from "@/app/admin/(shell)/cms/slides/HeroSlidesEditor";

export const metadata = { title: "Hero slides" };
export const dynamic = "force-dynamic";

/** Hero slides μέσα στις Ζώνες αρχικής (πλαϊνό πάνελ): ίδιος editor με τη σελίδα Hero slides, χωρίς το πλαίσιο της διαχείρισης. */
export default async function HeroSlidesEmbed() {
  const user = await requirePermission("cms.slides.write");
  const doc = await getHeroAdminDoc();
  // ίδια δεδομένα με τη σελίδα Hero slides (προϊόντα των sliders, καμπάνιες, αυτόματη προσφορά ημέρας)
  const ids = [...new Set([...doc.draft.slides.map((s) => s.productId), ...doc.draft.slides.flatMap((s) => (s.canvas ?? []).flatMap((el) => el.productIds ?? [])), ...(doc.draft.deals ?? []).map((d) => d.productId)].filter((x): x is string => !!x))];
  const [products, settings, services, autoToday, camps] = await Promise.all([productInfos(ids), getSettings(), allHeroServices(), heroDealInfo(), db.campaign.findMany({ where: { status: { not: "archived" } }, orderBy: { startsAt: "desc" }, take: 40, select: { id: true, code: true, title: true, startsAt: true, endsAt: true } })]);
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Athens" });
  const campaigns = camps.map((c) => ({ id: c.id, label: `${c.code ?? ""} ${c.title}`.trim(), from: ymd.format(c.startsAt), to: ymd.format(c.endsAt) }));
  return <HeroSlidesEditor campaigns={campaigns} autoToday={autoToday} initial={doc.draft} embedded published={doc.published} publishedAt={doc.publishedAt?.toISOString() ?? null} products={products} settings={settings} canUpload={can(user.permissions, "cms.media.write")} services={services} />;
}
