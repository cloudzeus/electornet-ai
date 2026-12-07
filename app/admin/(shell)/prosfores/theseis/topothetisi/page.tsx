import { requirePermission } from "@/lib/rbac/guard";
import { db } from "@/lib/db";
import { openPromoWhere } from "@/lib/promo/open";
import { DEFAULT_BANNER_DESIGN, normalizeBannerDesign } from "@/lib/promo/banner-design";
import { bannerSticker } from "@/lib/promo/banner-products";
import { campaignLook, loadDesigns, sampleBannerProducts } from "@/lib/promo/design-library";
import { campaignOptions } from "@/lib/promo/campaigns";
import Link from "next/link";
import { PromoTabs } from "@/components/admin/promos/PromoTabs";
import { BannerPlace, type SlotNow } from "@/components/admin/promos/BannerPlace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Τοποθέτηση banner" };

/** ανά θέση: τι φαίνεται σήμερα, τι έρχεται μετά (ενεργό με μελλοντική έναρξη) και η μικρότερη προτεραιότητα. Παλιά, σε παύση και πρόχειρα δεν μετράνε. */
function slotsNow(used: { slot: string; title: string; status: string; startsAt: Date | null; endsAt: Date | null; priority: number }[]) {
  const now = Date.now(), slots: Record<string, SlotNow> = {};
  for (const r of used) {
    const z = (slots[r.slot] ??= { now: null, next: null, top: r.priority });
    if (r.status !== "active" || (r.endsAt && +r.endsAt <= now)) continue;
    if (!r.startsAt || +r.startsAt <= now) z.now ??= { title: r.title, endsAt: r.endsAt?.toISOString() ?? null };
    else if (!z.next || +r.startsAt < +new Date(z.next.startsAt)) z.next = { title: r.title, startsAt: r.startsAt.toISOString() };
  }
  return slots;
}

/** Ο απλός δρόμος: διαλέγεις ένα σωσμένο banner (Banner Design) και τις θέσεις του. Με ?campaign=<id> παίρνει προσφορά, ημερομηνίες και εμφάνιση από την καμπάνια. */
export default async function PlacePage({ searchParams }: { searchParams: Promise<{ slot?: string; design?: string; campaign?: string }> }) {
  await requirePermission("catalog.promos.write");
  const sp = await searchParams;
  const camp = sp.campaign ? await db.campaign.findUnique({ where: { id: sp.campaign }, select: { id: true, code: true, title: true, startsAt: true, endsAt: true, promotions: { where: openPromoWhere(), orderBy: { createdAt: "desc" }, select: { id: true, name: true, code: true } }, landings: { where: { status: { not: "archived" } }, select: { id: true, title: true }, take: 1 } } }) : null;
  const [camps, oldRows, designs, look, promos, used, sample] = await Promise.all([
    campaignOptions(),
    // παλιά banners (και σε παύση / ληγμένα): ξαναχρησιμοποιούνται όπως είναι, με νέα στοιχεία
    db.adPlacement.findMany({ where: { status: { not: "archived" } }, orderBy: { updatedAt: "desc" }, take: 60, select: { id: true, title: true, design: true } }),
    loadDesigns(), campaignLook(camp?.id),
    camp ? camp.promotions : db.promotion.findMany({ where: openPromoWhere(), orderBy: { createdAt: "desc" }, select: { id: true, name: true, code: true } }),
    db.adPlacement.findMany({ where: { status: { not: "archived" } }, orderBy: [{ slot: "asc" }, { priority: "asc" }], select: { slot: true, title: true, status: true, startsAt: true, endsAt: true, priority: true } }),
    sampleBannerProducts(DEFAULT_BANNER_DESIGN).catch(() => []),
  ]);
  const slots = slotsNow(used);
  const old = oldRows.flatMap((r) => { const d = normalizeBannerDesign(r.design); return d ? [{ key: `ad:${r.id}`, name: r.title, design: d }] : []; }).slice(0, 24);
  const stickers = Object.fromEntries(await Promise.all([...new Set([...designs, ...old].map((d) => d.design.stickerKey).filter((k): k is string => !!k))].map(async (k) => [k, await bannerSticker(k).catch(() => null)] as const)));
  return (
    <div className="@container grid gap-4 min-w-0">
      <PromoTabs active="ads" title="Τοποθέτηση banner" lead={camp ? `${camp.code ?? ""} ${camp.title} · ανέβασε μια εικόνα ή διάλεξε σωσμένο banner, και πού θα φανεί` : "Ανέβασε μια έτοιμη εικόνα ή διάλεξε ένα σωσμένο banner, και πού θα φανεί."} />
      {/* για ποια καμπάνια: δένει το banner μαζί της (προσφορές, ημερομηνίες, χρώματα). Σύνδεσμοι, ώστε η σελίδα να ξαναφορτώνει τα δικά της δεδομένα. */}
      <nav data-help="place.campaign" aria-label="Καμπάνια" className="flex flex-wrap items-center gap-2 text-[length:var(--fs-13)]">
        <span className="font-bold text-eu-ink">Για καμπάνια:</span>
        {[{ id: "", label: "Καμία" }, ...camps].map((c) => {
          const q = new URLSearchParams({ ...(sp.slot ? { slot: sp.slot } : {}), ...(sp.design ? { design: sp.design } : {}), ...(c.id ? { campaign: c.id } : {}) }).toString();
          const on = (camp?.id ?? "") === c.id;
          return <Link key={c.id} href={`/admin/prosfores/theseis/topothetisi${q ? `?${q}` : ""}`} aria-current={on ? "true" : undefined} className={`inline-flex items-center rounded-full border px-3 min-h-9 font-bold ${on ? "border-eu-navy bg-eu-navy text-white" : "border-eu-line text-eu-ink-2 hover:bg-eu-surface"}`}>{c.label}</Link>;
        })}
      </nav>
      <BannerPlace key={camp?.id ?? "none"}
        designs={designs.map((d) => ({ key: d.key, name: d.name, design: d.design }))} old={old} stickers={stickers} sample={sample} look={look}
        promos={promos.map((p) => ({ id: p.id, label: `${p.name} · ${p.code}` }))}
        slots={slots}
        campaign={camp ? { id: camp.id, title: camp.title, startsAt: camp.startsAt.toISOString(), endsAt: camp.endsAt.toISOString(), landing: camp.landings[0] ?? null } : null}
        initial={{ slot: sp.slot ?? null, design: sp.design ?? null }}
      />
    </div>
  );
}
