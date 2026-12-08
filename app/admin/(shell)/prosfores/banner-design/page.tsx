import Link from "next/link";
import { DeleteDesign } from "@/components/admin/promos/design/DeleteDesign";
import { ArrowRight, FolderKanban, LayoutTemplate, MapPin, Plus } from "lucide-react";
import { requirePermission } from "@/lib/rbac/guard";
import { PromoTabs } from "@/components/admin/promos/PromoTabs";
import { SLOTS } from "@/lib/promo/landing-blocks";
import { DEFAULT_BANNER_DESIGN, POST_STYLES, type BannerDesign } from "@/lib/promo/banner-design";
import { bannerProducts, bannerSticker } from "@/lib/promo/banner-products";
import { designedPlacements, loadDesigns, sampleBannerProducts, type LibraryDesign } from "@/lib/promo/design-library";
import { BannerThumb } from "@/components/admin/promos/design/ui";
import { UnlinkedBanners, type LooseGroup } from "@/components/admin/promos/design/UnlinkedBanners";

export const metadata = { title: "Banner Design" };
export const dynamic = "force-dynamic";

const slotLabel = (k: string) => SLOTS.find((s) => s.key === k)?.label ?? k;
/** Το σχήμα ενός banner με λόγια — έτσι ομαδοποιούνται όσα δεν ακολουθούν σχέδιο. */
const shape = (d: BannerDesign) => (d.layout === "strip" ? "Λωρίδα με κείμενο και προϊόντα" : `${d.slider ? "Slider, ένα προϊόν τη φορά" : "Τετράγωνα"} · ${POST_STYLES.find((s) => s.key === d.postStyle)?.label ?? d.postStyle}`);
const STEPS = [
  { Icon: LayoutTemplate, title: "1. Σχέδιο", text: "Φτιάχνεις μία φορά το banner: σχήμα, χρώματα, κείμενα, πόσα ανά σειρά σε κάθε συσκευή." },
  { Icon: FolderKanban, title: "2. Καμπάνια", text: "Η καμπάνια ορίζει την εμφάνισή της (φόντο, χρώματα, sticker) για όλα τα banners της μαζί." },
  { Icon: MapPin, title: "3. Ζώνη", text: "Σε κάθε ζώνη αλλάζεις μόνο ό,τι διαφέρει εκεί, ή επικολλάς props που αντέγραψες." },
];

export default async function BannerDesignPage() {
  await requirePermission("catalog.promos.write");
  const [designs, zones, sample] = await Promise.all([loadDesigns(), designedPlacements(), sampleBannerProducts({ ...DEFAULT_BANNER_DESIGN, products: { ...DEFAULT_BANNER_DESIGN.products, max: 9 } }).catch(() => [])]);
  const known = new Set(designs.map((d) => d.key));
  const used = new Map<string, number>();
  for (const z of zones) if (z.design.designKey && known.has(z.design.designKey)) used.set(z.design.designKey, (used.get(z.design.designKey) ?? 0) + 1);
  const loose = zones.filter((z) => !z.design.designKey || !known.has(z.design.designKey));
  const stickers = new Map(await Promise.all([...new Set([...designs.map((d) => d.design.stickerKey), ...loose.map((z) => z.design.stickerKey)].filter((k): k is string => !!k))].map(async (k) => [k, await bannerSticker(k).catch(() => null)] as const)));
  const groups = new Map<string, LooseGroup>();
  for (const z of loose) {
    const label = shape(z.design), g = groups.get(label) ?? { key: label, label, banners: [] };
    const own = await bannerProducts(z.design, z.promotionId).catch(() => []);
    g.banners.push({ id: z.id, title: z.title, slot: slotLabel(z.slot), campaign: z.campaign ? `${z.campaign.code ?? ""} ${z.campaign.title}`.trim() : null, status: z.status, design: z.design, products: own.length ? own : sample, sticker: (z.design.stickerKey && stickers.get(z.design.stickerKey)) || null });
    groups.set(label, g);
  }
  const card = (d: LibraryDesign) => { const n = used.get(d.key) ?? 0; return (
    <li key={d.key} className="min-w-0">
      {/* το banner έχει δικό του <a>, άρα η κάρτα δεν γίνεται η ίδια link: ο σύνδεσμος του ονόματος απλώνεται πάνω της */}
      <div className="group relative grid gap-2 h-full content-start rounded-2xl border border-eu-line bg-white p-2.5 hover:border-eu-blue hover:shadow-[var(--shadow-overlay)] transition-shadow focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-eu-blue">
        <BannerThumb d={d.design} products={sample} sticker={(d.design.stickerKey && stickers.get(d.design.stickerKey)) || null} />
        <span className="grid gap-0.5 px-1">
          <Link href={`/admin/prosfores/banner-design/${encodeURIComponent(d.key)}`} className="font-heading font-bold text-eu-ink text-[length:var(--fs-16)] leading-snug group-hover:text-eu-blue outline-none after:absolute after:inset-0 after:rounded-2xl">{d.name}</Link>
          {d.help && <span className="text-eu-ink-3 text-[length:var(--fs-13)] leading-snug line-clamp-2">{d.help}</span>}
        </span>
        <span className="flex flex-wrap items-center gap-1.5 px-1 pb-1 mt-auto">
          <span className={`rounded-full px-2 py-0.5 font-bold text-[length:var(--fs-12)] ${n ? "bg-eu-green/10 text-eu-green" : "bg-eu-surface-2 text-eu-muted"}`}>{n ? `Το ακολουθούν ${n} ${n === 1 ? "banner" : "banners"}` : "Δεν χρησιμοποιείται ακόμη"}</span>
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
        <h3 id="bd-ready" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-18)]">Έτοιμα σχέδια <span className="font-normal text-eu-muted text-[length:var(--fs-14)]">· {ready.length} προτάσεις για να ξεκινήσεις· δεν αλλάζουν</span></h3>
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
