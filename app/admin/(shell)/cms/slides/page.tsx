import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { allHeroServices, getHeroAdminDoc, heroDealInfo, productInfos } from "@/lib/cms/hero-slides";
import { getSettings } from "@/lib/cms/settings-server";
import { db } from "@/lib/db";
import { HeroSlidesEditor } from "./HeroSlidesEditor";

export const metadata = { title: "Hero slides" };
export const dynamic = "force-dynamic";

/** Τα slides του hero της αρχικής: πρόχειρο → δημοσίευση, ημερομηνίες ανά slide, ζωντανή προεπισκόπηση (υπολογιστής / κινητό). */
export default async function HeroSlidesPage({ searchParams }: { searchParams: Promise<{ section?: string }> }) {
  const user = await requirePermission("cms.slides.write");
  const doc = await getHeroAdminDoc();
  const ids = [...new Set([...doc.draft.slides.map((s) => s.productId), ...doc.draft.slides.flatMap((s) => (s.canvas ?? []).flatMap((el) => [...(el.productIds ?? []), el.productId])), ...(doc.draft.deals ?? []).map((d) => d.productId)].filter((x): x is string => !!x))];
  const [products, settings, services, autoToday, camps] = await Promise.all([productInfos(ids), getSettings(), allHeroServices(), heroDealInfo(), db.campaign.findMany({ where: { status: { not: "archived" } }, orderBy: { startsAt: "desc" }, take: 40, select: { id: true, code: true, title: true, startsAt: true, endsAt: true } })]);
  // ημέρες Αθήνας (ΕΕΕΕ-ΜΜ-ΗΗ), όπως τα «Από / Έως» ενός slide
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Athens" });
  const campaigns = camps.map((c) => ({ id: c.id, label: `${c.code ?? ""} ${c.title}`.trim(), from: ymd.format(c.startsAt), to: ymd.format(c.endsAt) }));
  const section = (await searchParams).section;
  return <HeroSlidesEditor campaigns={campaigns} initial={doc.draft} published={doc.published} publishedAt={doc.publishedAt?.toISOString() ?? null} products={products} settings={settings} canUpload={can(user.permissions, "cms.media.write")} services={services} initialSection={section === "deal" || section === "services" ? section : undefined} autoToday={autoToday} />;
}
