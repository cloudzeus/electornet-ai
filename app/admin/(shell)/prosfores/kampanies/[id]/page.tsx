import { notFound } from "next/navigation";
import { hasPermission, requirePermission } from "@/lib/rbac/guard";
import { NewsletterCreateButton } from "@/components/admin/promos/NewsletterEditor";
import { PromoTabs } from "@/components/admin/promos/PromoTabs";
import { CampaignWizard, type WizardCampaign } from "@/components/admin/promos/CampaignWizard";
import { BannerWizardButton } from "@/components/admin/promos/BannerWizard";
import { getCampaign } from "@/lib/promo/campaigns";
import { loadCampaignStatus } from "@/lib/promo/campaign-status";
import { CampaignStatus } from "@/components/admin/promos/CampaignStatus";
import Link from "next/link";
import { ChevronLeft, Palette, ImagePlus } from "lucide-react";
import { SLOTS } from "@/lib/promo/landing-blocks";
import { MECHANISM_LABEL, describePromo } from "@/lib/promo/catalog";
import { ruleScopes } from "@/lib/promo/campaign-core";
import { targetNames } from "@/lib/promo/admin";
import type { PromoReward, PromoRules } from "@/lib/promo/engine";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return { title: (await params).id === "new" ? "Νέα καμπάνια" : "Καμπάνια" };
}

/** yyyy-mm-dd σε ώρα Ελλάδας (για τα πεδία ημερομηνίας). */
const ymd = (d: Date | null | undefined) => (d ? d.toLocaleDateString("sv-SE", { timeZone: "Europe/Athens" }) : null);
const iso = (d: Date | null | undefined) => d?.toISOString() ?? null;
const slotLabel = (k: string) => SLOTS.find((s) => s.key === k)?.label ?? k;

/**
 * Καρτέλα καμπάνιας. Υπάρχουσα καμπάνια ανοίγει στην οθόνη κατάστασης (τι τρέχει, πού φαίνεται, τι θέλει ενέργεια)·
 * με `?step=` ανοίγει ο οδηγός 5 βημάτων για αλλαγή στοιχείων και περιεχομένων. Νέα καμπάνια = πάντα ο οδηγός.
 */
export default async function CampaignPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ step?: string; wizard?: string }> }) {
  const user = await requirePermission("catalog.promos.write");
  const { id } = await params;
  const sp = await searchParams;
  const step = Math.max(0, Math.min(4, Number(sp.step) || 0));
  let campaign: WizardCampaign | null = null;
  // χωρίς ?step: η οθόνη κατάστασης (δικό της, ελαφρύτερο διάβασμα — ο οδηγός φορτώνει και ό,τι μπορεί να προστεθεί)
  if (id !== "new" && sp.step === undefined) {
    const data = await loadCampaignStatus(id);
    if (!data) notFound();
    return (
      <div className="@container grid gap-4 min-w-0">
        <PromoTabs active="campaigns" title={data.title} lead={`${data.code} · τι τρέχει, πού φαίνεται στο site και τι θέλει ενέργεια`}
          actions={(
            <span className="flex flex-wrap gap-2">
              <Link data-help="campaign.look" href={`/admin/prosfores/kampanies/${data.id}/emfanisi`} className="inline-flex items-center gap-1.5 rounded-full border border-eu-line bg-white px-3.5 min-h-10 font-bold text-eu-ink-2 text-[length:var(--fs-13)] hover:border-eu-navy hover:text-eu-navy"><Palette className="size-4" aria-hidden />Εμφάνιση καμπάνιας</Link>
              {!["ended", "archived"].includes(data.status) && <Link data-help="campaign.banner" href={`/admin/prosfores/theseis/topothetisi?campaign=${data.id}`} className="inline-flex items-center gap-1.5 rounded-full bg-eu-navy px-4 min-h-10 font-bold text-white text-[length:var(--fs-13)] hover:bg-eu-blue"><ImagePlus className="size-4" aria-hidden />Νέο banner</Link>}
              {!["ended", "archived"].includes(data.status) && <BannerWizardButton target={{ kind: "campaign", id: data.id, title: data.title, code: data.code, ads: data.banners.length }} defaultOpen={sp.wizard === "1"} />}
              {hasPermission(user, "marketing.newsletter.write") && <NewsletterCreateButton data-help="campaign.newsletter" kind="campaign" sourceId={data.id} />}
            </span>
          )} />
        <CampaignStatus data={data} />
      </div>
    );
  }
  if (id !== "new") {
    const c = await getCampaign(id);
    if (!c) notFound();
    // σε τι ισχύει κάθε κανόνας: ονόματα μόνο για κατηγορίες / μάρκες (τα προϊόντα μετριούνται)
    const scopes = ruleScopes(c.promotions.map((p) => ({ id: p.id, name: p.name, mechanism: p.mechanism, reward: p.reward as PromoReward, targets: p.targets })), await targetNames(c.promotions.flatMap((p) => p.targets.filter((t) => t.kind !== "product"))));
    campaign = {
      id: c.id, code: c.code, status: c.status, title: c.title, goal: c.goal as WizardCampaign["goal"], brief: c.brief ?? "", startsAt: ymd(c.startsAt)!, endsAt: ymd(c.endsAt)!,
      cartOpensAt: c.cartOpensAt ? c.cartOpensAt.toLocaleString("sv-SE", { timeZone: "Europe/Athens" }).slice(0, 16).replace(" ", "T") : null, cartMessage: c.cartMessage ?? "",
      budgetEur: c.budgetEur, spent: c.spent, budget: c.budget,
      promotions: c.promotions.map((p) => ({ id: p.id, code: p.code, name: p.name, status: p.status, mechanism: p.mechanism, startsAt: iso(p.startsAt), endsAt: iso(p.endsAt), usedCount: p.usedCount, coupons: p.coupons.map((x) => x.code), summary: describePromo({ mechanism: p.mechanism, reward: p.reward as PromoReward, rules: p.rules as PromoRules }), ...scopes[p.id] })),
      landings: c.landings.map((l) => ({ id: l.id, slug: l.slug, title: l.title, status: l.status, startsAt: iso(l.startsAt), endsAt: iso(l.endsAt) })),
      ads: c.ads.map((a) => ({ id: a.id, title: a.title, slot: slotLabel(a.slot), status: a.status, startsAt: iso(a.startsAt), endsAt: iso(a.endsAt), impressions: a.impressions, clicks: a.clicks })),
      available: {
        promotions: c.available.promotions.map((p) => ({ id: p.id, label: p.name, sub: `${p.code} · ${MECHANISM_LABEL[p.mechanism] ?? p.mechanism}`, status: p.status, campaignCode: p.campaignCode })),
        landings: c.available.landings.map((l) => ({ id: l.id, label: l.title, sub: `/prosfores/${l.slug}`, status: l.status, campaignCode: l.campaignCode })),
        ads: c.available.ads.map((a) => ({ id: a.id, label: a.title, sub: slotLabel(a.slot), status: a.status, campaignCode: a.campaignCode })),
      },
    };
  }
  return (
    <div className="@container grid gap-4 min-w-0">
      <PromoTabs active="campaigns" title={campaign ? campaign.title : "Νέα καμπάνια"} lead={campaign ? `${campaign.code} · φάκελος προσφορών, landing pages και banners` : "Ο οδηγός σε 5 βήματα: στόχος, budget, περιεχόμενα, προβολή, έλεγχος."}
        actions={campaign ? (
          <span className="flex flex-wrap gap-2">
            {!["ended", "archived"].includes(campaign.status) && <Link data-help="campaign.banner" href={`/admin/prosfores/theseis/topothetisi?campaign=${campaign.id}`} className="inline-flex items-center gap-1.5 rounded-full bg-eu-navy px-4 min-h-10 font-bold text-white text-[length:var(--fs-13)] hover:bg-eu-blue"><ImagePlus className="size-4" aria-hidden />Νέο banner</Link>}
            {!["ended", "archived"].includes(campaign.status) && <BannerWizardButton target={{ kind: "campaign", id: campaign.id, title: campaign.title, code: campaign.code, ads: campaign.ads.length }} defaultOpen={sp.wizard === "1"} />}
            {hasPermission(user, "marketing.newsletter.write") && <NewsletterCreateButton data-help="campaign.newsletter" kind="campaign" sourceId={campaign.id} />}
          </span>
        ) : undefined} />
      {campaign && <Link href={`/admin/prosfores/kampanies/${campaign.id}`} data-help="campaign.back" className="justify-self-start inline-flex items-center gap-0.5 min-h-9 font-bold text-eu-blue text-[length:var(--fs-13)] hover:underline"><ChevronLeft className="size-4" aria-hidden />Κατάσταση καμπάνιας</Link>}
      <CampaignWizard campaign={campaign} initialStep={campaign ? step : 0} />
    </div>
  );
}
