import Link from "next/link";
import { DeleteDesign } from "@/components/admin/promos/design/DeleteDesign";
import { ArrowRight, Eye, FolderKanban, LayoutTemplate, MapPin, MousePointerClick, Plus } from "lucide-react";
import { requirePermission } from "@/lib/rbac/guard";
import { PromoTabs } from "@/components/admin/promos/PromoTabs";
import { SLOTS } from "@/lib/promo/landing-blocks";
import { DEFAULT_BANNER_DESIGN, POST_STYLES, type BannerDesign } from "@/lib/promo/banner-design";
import { bannerProducts, bannerSticker } from "@/lib/promo/banner-products";
import { cmsDesignUses, designedPlacements, loadDesigns, sampleBannerProducts, type LibraryDesign } from "@/lib/promo/design-library";
import { BannerThumb } from "@/components/admin/promos/design/ui";
import { UnlinkedBanners, type LooseGroup } from "@/components/admin/promos/design/UnlinkedBanners";

export const metadata = { title: "Banner Design" };
export const dynamic = "force-dynamic";

const slotLabel = (k: string) => SLOTS.find((s) => s.key === k)?.label ?? k;
const STATUS: Record<string, string> = { active: "Ενεργό", paused: "Σε παύση", draft: "Πρόχειρο", scheduled: "Προγραμματισμένο", expired: "Έληξε" };
const nf = new Intl.NumberFormat("el-GR");
/** Το σχήμα ενός banner με λόγια — έτσι ομαδοποιούνται όσα δεν ακολουθούν σχέδιο. */
const shape = (d: BannerDesign) => (d.layout === "strip" ? "Λωρίδα με κείμενο και προϊόντα" : `${d.slider ? "Slider, ένα προϊόν τη φορά" : "Τετράγωνα"} · ${POST_STYLES.find((s) => s.key === d.postStyle)?.label ?? d.postStyle}`);
const STEPS = [
  { Icon: LayoutTemplate, title: "1. Σχέδιο", text: "Φτιάχνεις μία φορά το banner: σχήμα, χρώματα, κείμενα, πόσα ανά σειρά σε κάθε συσκευή." },
  { Icon: FolderKanban, title: "2. Καμπάνια", text: "Η καμπάνια ορίζει την εμφάνισή της (φόντο, χρώματα, sticker) για όλα τα banners της μαζί." },
  { Icon: MapPin, title: "3. Ζώνη", text: "Σε κάθε ζώνη αλλάζεις μόνο ό,τι διαφέρει εκεί, ή επικολλάς props που αντέγραψες." },
];

export default async function BannerDesignPage() {
  await requirePermission("catalog.promos.write");
  const [designs, zones, inCms, sample] = await Promise.all([loadDesigns(), designedPlacements(), cmsDesignUses(), sampleBannerProducts({ ...DEFAULT_BANNER_DESIGN, products: { ...DEFAULT_BANNER_DESIGN.products, max: 9 } }).catch(() => [])]);
  const known = new Set(designs.map((d) => d.key));
  /** Πού φαίνεται κάθε σχέδιο, με λόγια: banners των θέσεων και ζώνες του CMS, μαζί με τα κλικ τους. */
  const uses = new Map<string, { state: string; live: boolean; where: string; campaign: string | null }[]>();
  const stats = new Map<string, { impressions: number; clicks: number }>();
  const addUse = (k: string, u: { state: string; live: boolean; where: string; campaign: string | null }) => uses.set(k, [...(uses.get(k) ?? []), u]);
  for (const z of zones) {
    const k = z.design.designKey;
    if (!k || !known.has(k)) continue;
    addUse(k, { state: STATUS[z.status] ?? z.status, live: z.status === "active", where: `${slotLabel(z.slot)} · ${z.title}`, campaign: z.campaign ? `${z.campaign.code ?? ""} ${z.campaign.title}`.trim() : null });
    const t = stats.get(k) ?? { impressions: 0, clicks: 0 };
    stats.set(k, { impressions: t.impressions + z.impressions, clicks: t.clicks + z.clicks });
  }
  for (const [k, list] of inCms) if (known.has(k)) for (const u of list) addUse(k, { state: u.live ? "Δημοσιευμένο" : "Πρόχειρο", live: u.live, where: u.where, campaign: u.what });
  const loose = zones.filter((z) => !z.design.designKey || !known.has(z.design.designKey));
  const stickers = new Map(await Promise.all([...new Set([...designs.map((d) => d.design.stickerKey), ...loose.map((z) => z.design.stickerKey)].filter((k): k is string => !!k))].map(async (k) => [k, await bannerSticker(k).catch(() => null)] as const)));
  const groups = new Map<string, LooseGroup>();
  for (const z of loose) {
    const label = shape(z.design), g = groups.get(label) ?? { key: label, label, banners: [] };
    const own = await bannerProducts(z.design, z.promotionId).catch(() => []);
    g.banners.push({ id: z.id, title: z.title, slot: slotLabel(z.slot), campaign: z.campaign ? `${z.campaign.code ?? ""} ${z.campaign.title}`.trim() : null, status: z.status, design: z.design, products: own.length ? own : sample, sticker: (z.design.stickerKey && stickers.get(z.design.stickerKey)) || null });
    groups.set(label, g);
  }
  const card = (d: LibraryDesign) => { const rows = uses.get(d.key) ?? [], n = rows.length, st = stats.get(d.key); return (
    <li key={d.key} className="min-w-0">
      {/* το banner έχει δικό του <a>, άρα η κάρτα δεν γίνεται η ίδια link: ο σύνδεσμος του ονόματος απλώνεται πάνω της */}
      <div className="group relative grid gap-2 h-full content-start rounded-2xl border border-eu-line bg-white p-2.5 hover:border-eu-blue hover:shadow-[var(--shadow-overlay)] transition-shadow focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-eu-blue">
        <BannerThumb d={d.design} products={sample} sticker={(d.design.stickerKey && stickers.get(d.design.stickerKey)) || null} />
        <span className="grid gap-0.5 px-1">
          <Link href={`/admin/prosfores/banner-design/${encodeURIComponent(d.key)}`} className="font-heading font-bold text-eu-ink text-[length:var(--fs-16)] leading-snug group-hover:text-eu-blue outline-none after:absolute after:inset-0 after:rounded-2xl">{d.name}</Link>
          {d.help && <span className="text-eu-ink-3 text-[length:var(--fs-13)] leading-snug line-clamp-2">{d.help}</span>}
        </span>
        {n > 0 && (
          /* πριν σβήσεις ένα σχέδιο πρέπει να βλέπεις πού ζει: κατάσταση, θέση ή ζώνη, καμπάνια */
          <ul className="m-0 mt-auto grid gap-1 p-0 px-1 list-none">
            {rows.map((r, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-1.5 text-[length:var(--fs-12)] leading-snug">
                <b className={r.live ? "text-eu-green" : "text-eu-muted"}>{r.state}</b>
                <span className="text-eu-ink-2">{r.where}</span>
                {r.campaign && <span className="rounded bg-eu-chip px-1.5 font-bold text-eu-navy">{r.campaign}</span>}
              </li>
            ))}
            {st && (st.impressions > 0 || st.clicks > 0) && (
              <li className="flex flex-wrap items-center gap-x-3 pt-0.5 text-eu-ink-3 text-[length:var(--fs-12)]">
                <span className="inline-flex items-center gap-1"><Eye className="size-3.5" aria-hidden />{nf.format(st.impressions)} εμφανίσεις</span>
                <span className="inline-flex items-center gap-1"><MousePointerClick className="size-3.5" aria-hidden />{nf.format(st.clicks)} κλικ</span>
                {st.impressions > 0 && <span>CTR {(st.clicks / st.impressions * 100).toFixed(1).replace(".", ",")} %</span>}
              </li>
            )}
          </ul>
        )}
        <span className={`flex flex-wrap items-center gap-1.5 px-1 pb-1${n > 0 ? "" : " mt-auto"}`}>
          {n > 0
            ? <span className="rounded-full bg-eu-green/10 px-2 py-0.5 font-bold text-eu-green text-[length:var(--fs-12)]">Σε χρήση · {n} {n === 1 ? "σημείο" : "σημεία"}</span>
            : <span className="rounded-full bg-eu-surface-2 px-2 py-0.5 font-bold text-eu-muted text-[length:var(--fs-12)]">Δεν χρησιμοποιείται ακόμη</span>}
          {d.builtIn && <span className="rounded-full bg-eu-chip px-2 py-0.5 font-bold text-eu-navy text-[length:var(--fs-12)]">Έτοιμο</span>}
          {!d.builtIn && <span className="ml-auto"><DeleteDesign designKey={d.key} name={d.name} used={n} /></span>}
          <span className={`${d.builtIn ? "ml-auto " : ""}inline-flex items-center gap-0.5 font-bold text-eu-blue text-[length:var(--fs-13)]`}>Άνοιγμα<ArrowRight className="size-4" aria-hidden /></span>
        </span>
      </div>
    </li>
  ); };
  const mine = designs.filter((d) => !d.builtIn), ready = designs.filter((d) => d.builtIn);
  const grid = "m-0 p-0 list-none grid gap-3 @3xl:grid-cols-2 @6xl:grid-cols-3";
  return (
    <div className="@container grid gap-5 min-w-0">
      <PromoTabs active="design" title="Banner Design" lead="Τα σχέδια των banners, κοινά για όλες τις καμπάνιες. Φτιάχνεις ένα σχέδιο μία φορά και το βάζεις σε όσες ζώνες θέλεις· όταν το αλλάξεις, αλλάζουν και οι ζώνες που το ακολουθούν."
        actions={<Link data-help="bd.new" href="/admin/prosfores/banner-design/new" className="inline-flex items-center gap-1.5 rounded-full bg-eu-navy px-4 min-h-10 font-bold text-white text-[length:var(--fs-13)] hover:bg-eu-blue"><Plus className="size-4" aria-hidden />Νέο σχέδιο</Link>} />
      <ol data-help="bd.how" className="m-0 p-0 list-none grid gap-2 @3xl:grid-cols-3">
        {STEPS.map((s) => <li key={s.title} className="flex items-start gap-3 rounded-2xl bg-eu-chip px-3.5 py-3"><s.Icon className="mt-0.5 size-5 shrink-0 text-eu-navy" aria-hidden /><span className="grid gap-0.5"><b className="text-eu-navy text-[length:var(--fs-15)]">{s.title}</b><span className="text-eu-ink-2 text-[length:var(--fs-13)] leading-snug">{s.text}</span></span></li>)}
      </ol>
      <section data-help="bd.mine" aria-labelledby="bd-mine" className="grid gap-2.5">
        <h3 id="bd-mine" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-18)]">Τα σχέδιά μας <span className="font-normal text-eu-muted text-[length:var(--fs-14)]">· {mine.length}</span></h3>
        {mine.length ? <ul className={grid}>{mine.map(card)}</ul> : (
          <p className="m-0 flex flex-wrap items-center gap-3 rounded-2xl border-2 border-dashed border-eu-line bg-white px-4 py-5 text-eu-ink-2 text-[length:var(--fs-15)]">Δεν έχουμε ακόμη δικό μας σχέδιο. Ξεκίνα από ένα έτοιμο πιο κάτω ή κάνε σχέδιο ένα από τα σημερινά banners.
            <Link href="/admin/prosfores/banner-design/new" className="inline-flex items-center gap-1.5 rounded-full border border-eu-navy px-3.5 min-h-10 font-bold text-eu-navy text-[length:var(--fs-13)] hover:bg-eu-chip"><Plus className="size-4" aria-hidden />Νέο σχέδιο</Link></p>
        )}
      </section>
      <section data-help="bd.ready" aria-labelledby="bd-ready" className="grid gap-2.5">
        <h3 id="bd-ready" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-18)]">Έτοιμα σχέδια <span className="font-normal text-eu-muted text-[length:var(--fs-14)]">· {ready.length} βασικά σχήματα· τα χρώματα, τα κείμενα και τα προϊόντα τα ορίζεις στη ζώνη</span></h3>
        <ul className={grid}>{ready.map(card)}</ul>
      </section>
      {groups.size > 0 && (
        /* κλειστό: είναι τα παλιά banners των καμπανιών, όχι προτάσεις· ανοίγει μόνο όποιος θέλει να τα δέσει με σχέδιο */
        <details data-help="bd.loose" className="rounded-2xl border border-eu-line bg-white px-4 py-3">
          <summary className="cursor-pointer font-bold text-eu-ink-2 text-[length:var(--fs-14)]">Παλιά banners που δεν ακολουθούν σχέδιο · {loose.length}</summary>
          <div className="grid gap-2.5 pt-3">
            <p className="m-0 max-w-[90ch] text-eu-ink-3 text-[length:var(--fs-14)] leading-snug">Δεν είναι προτάσεις σχεδίων: είναι banners παλιών καμπανιών που φτιάχτηκαν το καθένα χωριστά. Άνοιξέ τα μόνο αν θέλεις να δέσεις μια ομάδα με ένα σχέδιο, ώστε να αλλάζουν μαζί.</p>
            <UnlinkedBanners groups={[...groups.values()]} designs={designs.map((d) => ({ key: d.key, name: d.builtIn ? `${d.name} (έτοιμο)` : d.name }))} />
          </div>
        </details>
      )}
    </div>
  );
}
