import { db } from "@/lib/db";
import { PromoTabs } from "../PromoTabs";
import { BannerPicker, type PickCampaign } from "./BannerPicker";
import { BannerStudio } from "./BannerStudio";
import { loadBannerEditor } from "@/app/admin/(shell)/prosfores/theseis/editor-data";
import { ZoneBoard, ZONE_PAGES, pageOfSlot, type ZoneCurrent } from "./ZoneBoard";
import { adTier } from "@/lib/promo/ad-order";
import { DEFAULT_BANNER_DESIGN, normalizeBannerDesign } from "@/lib/promo/banner-design";
import { bannerProducts, bannerSticker } from "@/lib/promo/banner-products";
import { campaignLooks, loadDesigns, sampleBannerProducts } from "@/lib/promo/design-library";
import { promotionLive } from "@/lib/promo/landing";
import { SLOTS } from "@/lib/promo/landing-blocks";
import { openPromoWhere } from "@/lib/promo/open";
import { designFits } from "@/lib/promo/place-core";
import { dateRange, zoneBoard, type BoardAd } from "@/lib/promo/zone-board";

const SHOWN = ["now", "rotating"];

/** Η οθόνη «Ζώνες» χωρίς τον έλεγχο δικαιώματος (τον κάνει η σελίδα). */
export async function ZonesScreen({ q }: { q: { slot?: string; add?: string; campaign?: string; edit?: string } }) {
  const slot = SLOTS.some((s) => s.key === q.slot) ? q.slot! : "home-strip";
  const slots = pageOfSlot(slot).parts.flatMap((p) => (typeof p === "string" ? [] : [p.slot]));
  const now = new Date();

  const rows = await db.adPlacement.findMany({ where: { slot: { in: slots }, status: { not: "archived" } }, include: { campaign: { select: { title: true } } } });
  const promoIds = [...new Set(rows.flatMap((r) => (r.promotionId ? [r.promotionId] : [])))];
  const promos = new Map((promoIds.length ? await db.promotion.findMany({ where: { id: { in: promoIds } }, select: { id: true, status: true, held: true, startsAt: true, endsAt: true } }) : []).map((p) => [p.id, p]));
  const ads: BoardAd[] = rows.map((r) => ({
    id: r.id, slot: r.slot, title: r.title, status: r.status as BoardAd["status"], startsAt: r.startsAt?.toISOString() ?? null, endsAt: r.endsAt?.toISOString() ?? null, priority: r.priority,
    campaignId: r.campaignId, promotionId: r.promotionId, promotionLive: r.promotionId ? promotionLive(promos.get(r.promotionId) ?? null, now) : true, designed: !!normalizeBannerDesign(r.design), campaign: r.campaign,
  }));
  const boards = Object.fromEntries(slots.map((s) => [s, zoneBoard(ads, s, now)]));
  const shown = boards[slot].filter((r) => SHOWN.includes(r.state));

  // ό,τι βλέπει ο επισκέπτης τώρα στη ζώνη: το ίδιο component με το site
  let current: ZoneCurrent = null;
  const top = shown[0] && rows.find((r) => r.id === shown[0].ad.id);
  if (top) {
    const d = normalizeBannerDesign(top.design);
    if (d) {
      const own = await bannerProducts(d, top.promotionId).catch(() => []);
      current = { design: d, products: own.length || d.products.source === "none" ? own : await sampleBannerProducts(d).catch(() => []), sticker: await bannerSticker(d.stickerKey).catch(() => null) };
    } else if (top.image) current = { image: top.image };
  }

  const picker = q.add === "1" ? await pickerData(slot, now) : null;
  // «Επεξεργασία»: ο editor ανοίγει σε παράθυρο πάνω από τις ζώνες· άγνωστο id = απλώς δεν ανοίγει
  const studio = q.edit ? await loadBannerEditor(q.edit, { slot }) : null;
  const tierOf = (id: string) => adTier(ads.find((a) => a.id === id)!);

  return (
    <div className="grid gap-3 min-w-0">
      <PromoTabs help="ads" active="ads" title="Ζώνες" lead={`Οι σταθερές θέσεις banner του site, ανά σελίδα (${ZONE_PAGES.length} σελίδες). Διάλεξε ζώνη για να δεις τι φαίνεται τώρα και βάλε banner από έτοιμο σχέδιο ή εικόνα.`} />
      <ZoneBoard slot={slot} boards={boards} current={current} />
      {studio && <BannerStudio key={q.edit} closeHref={`/admin/prosfores/theseis?slot=${slot}`} {...studio} />}
      {picker && !studio && (
        <BannerPicker key={slot} slot={slot} closeHref={`/admin/prosfores/theseis?slot=${slot}`} campaignId={q.campaign ?? null} {...picker}
          zone={{
            campaignLive: shown.filter((r) => tierOf(r.ad.id) === "campaign").map((r) => r.ad.title),
            permanentLive: boards[slot].filter((r) => r.ad.status === "active" && tierOf(r.ad.id) === "permanent").map((r) => r.ad.title),
            hasPermanent: boards[slot].some((r) => r.ad.status === "active" && tierOf(r.ad.id) === "permanent"),
            designKeys: rows.filter((r) => r.slot === slot && shown.some((x) => x.ad.id === r.id)).flatMap((r) => { const k = normalizeBannerDesign(r.design)?.designKey; return k ? [k] : []; }),
          }} />
      )}
    </div>
  );
}

/** Ό,τι χρειάζεται το παράθυρο «Βάλε banner»: φορτώνεται μόνο όταν ανοίγει. */
async function pickerData(slot: string, now: Date) {
  const day = (d: Date) => new Intl.DateTimeFormat("el-GR", { day: "numeric", month: "short", timeZone: "Europe/Athens" }).format(d).replace(".", "");
  const [lib, camps, sample] = await Promise.all([
    loadDesigns(),
    db.campaign.findMany({ where: { code: { not: null }, status: { notIn: ["archived", "ended"] }, endsAt: { gt: now } }, orderBy: { startsAt: "asc" }, select: { id: true, title: true, status: true, startsAt: true, endsAt: true, promotions: { where: openPromoWhere(), orderBy: { createdAt: "asc" }, select: { id: true, name: true, code: true } } } }),
    sampleBannerProducts(DEFAULT_BANNER_DESIGN).catch(() => []),
  ]);
  const looks = await campaignLooks(camps.map((c) => c.id));
  const keys = [...new Set(lib.flatMap((d) => (d.design.stickerKey ? [d.design.stickerKey] : [])))];
  const stickers = Object.fromEntries(await Promise.all(keys.map(async (k) => [k, await bannerSticker(k).catch(() => null)] as const)));
  const campaigns: PickCampaign[] = camps.map((c) => ({
    id: c.id, title: c.title, range: dateRange(c.startsAt.toISOString(), c.endsAt.toISOString()), lastDay: day(c.endsAt), published: ["scheduled", "live"].includes(c.status), started: c.startsAt <= now,
    promos: c.promotions.map((p) => ({ id: p.id, label: p.code ? `${p.code} · ${p.name}` : p.name })), look: looks.get(c.id) ?? {},
  }));
  return { designs: lib.map((d) => ({ key: d.key, name: d.name, design: d.design, fits: designFits(d, slot) })), campaigns, sample, stickers };
}
