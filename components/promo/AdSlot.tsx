import Image from "@/components/ui/Image";
import { Pencil, Plus } from "lucide-react";
import { pickAd, pickAdById } from "@/lib/promo/landing";
import { MAX_BANNER_PRODUCTS, normalizeBannerDesign } from "@/lib/promo/banner-design";
import { bannerProducts, bannerProductsRotating, designSlotProducts, bannerSticker, type BannerScope } from "@/lib/promo/banner-products";
import { zonePreviewActive } from "@/lib/promo/zone-preview";
import { SLOTS } from "@/lib/promo/landing-blocks";
import { DesignedBanner } from "./DesignedBanner";
import { getDesign } from "@/lib/promo/design-library";

/** Σωσμένο σχέδιο του Banner Design κατευθείαν σε ζώνη σελίδας: όπως είναι, χωρίς τοποθέτηση (άρα χωρίς ημερομηνίες, προσφορά και μέτρηση κλικ). */
export async function DesignSlot({ designKey, bleed = false, perRow, perRowMobile, promotionId, rows }: { designKey?: string; bleed?: boolean; perRow?: number; perRowMobile?: 1 | 2; /** η προσφορά που δίνει τα προϊόντα· χωρίς αυτήν ισχύει η πηγή του σχεδίου */ promotionId?: string; /** γραμμές καρτών (1–3): κάρτες = στήλες × γραμμές */ rows?: number }) {
  const base = (await getDesign(designKey).catch(() => null))?.design;
  if (!base) return null;
  const cols = perRow ? Math.max(2, Math.min(6, perRow)) : base.products.perRow;
  const d = normalizeBannerDesign({ ...base, products: { ...base.products, perRow: cols, perRowMobile: perRowMobile ?? base.products.perRowMobile, ...(promotionId ? { source: "promotion", ids: [] } : {}), ...(rows ? { max: Math.min(MAX_BANNER_PRODUCTS, cols * Math.max(1, Math.min(3, rows))) } : {}) } }) ?? base;
  return <aside aria-label="Προωθητική ενέργεια"><DesignedBanner d={d} products={await designSlotProducts(d, promotionId ?? null)} shape="wide" sticker={await bannerSticker(d.stickerKey)} bleed={bleed} href={null} /></aside>;
}

/** Μόνο στην προεπισκόπηση ζωνών της διαχείρισης: σήμα πάνω σε άδεια θέση, με σύνδεσμο για νέο banner. */
function EmptyZonePreview({ slot }: { slot: string }) {
  const meta = SLOTS.find((s) => s.key === slot);
  return (
    <aside aria-label="Κενή διαφημιστική θέση (προεπισκόπηση)" className="relative">
      <a href={`/admin/prosfores/theseis/topothetisi?slot=${slot}`} target="_blank" rel="noopener" className="flex flex-col items-center justify-center gap-1 text-center min-h-24 rounded-2xl border-2 border-dashed border-eu-blue/50 bg-eu-blue/5 p-4 hover:bg-eu-blue/10">
        <span className="inline-flex items-center gap-1 font-bold text-eu-blue text-[length:var(--fs-14)]"><Plus className="size-4" aria-hidden />Κενή ζώνη: {meta?.label ?? slot}</span>
        <span className="text-eu-blue/70 text-[length:var(--fs-12)]">{meta?.size} · πάτα για νέο banner</span>
      </a>
    </aside>
  );
}

/**
 * Διαφημιστική θέση της βιτρίνας. Αν δεν υπάρχει ενεργό banner για το σημείο (ή η προσφορά του έληξε), δεν αποδίδει τίποτα —
 * εκτός αν είναι ενεργή η προεπισκόπηση ζωνών της διαχείρισης (cookie + δικαίωμα προσωπικού), οπότε δείχνει πού είναι η θέση.
 * Ο σύνδεσμος περνά από /api/ad/<id> για μέτρηση κλικ.
 */
/** count=false: δεύτερο αντίγραφο της ίδιας θέσης (π.χ. άλλη διάταξη για κινητό) — δεν μετρά δεύτερη εμφάνιση. */
export async function AdSlot({ slot, id, category, productsIn, className = "", inner, count = true, bleed = false, perRow, perRowMobile, rotate = true }: { /** κλάσεις για εσωτερικό περίβλημα (π.χ. όταν το ίδιο το στοιχείο έχει φόντο σε όλο το πλάτος) */ inner?: string; /** τετράγωνα ανά σειρά σε αυτό το σημείο (υπερισχύουν του banner) */ perRow?: number; perRowMobile?: 1 | 2; /** τα προϊόντα αλλάζουν σε κάθε άνοιγμα της σελίδας, όταν το banner έχει περισσότερα απ' όσα δείχνει */ rotate?: boolean; slot: string; id?: string; category?: string | null; /** κατηγορίες της σελίδας (ειδική → γενική) και το προϊόν της: τα προϊόντα του banner ακολουθούν αυτή την ιεραρχία */ productsIn?: BannerScope | string | null; className?: string; count?: boolean; /** σε όλο το πλάτος της οθόνης, χωρίς στρογγυλές γωνίες (π.χ. header καμπάνιας) */ bleed?: boolean }) {
  const preview = await zonePreviewActive();
  const ad = await (id ? pickAdById(id, { count }) : pickAd(slot, { category, count, distinct: true })).catch(() => null);
  if (!ad) return preview ? <EmptyZonePreview slot={slot} /> : null;
  // σχεδιασμένο banner: φόντο/κίνηση/κείμενα από το σχέδιο, προϊόντα με την τωρινή τιμή τους
  const base = normalizeBannerDesign(ad.design);
  const design = base && (perRow || perRowMobile) ? { ...base, products: { ...base.products, perRow: perRow ? Math.max(2, Math.min(6, perRow)) : base.products.perRow, perRowMobile: perRowMobile ?? base.products.perRowMobile } } : base;
  if (!design && !ad.image) return preview ? <EmptyZonePreview slot={slot} /> : null;
  const img = design ? <DesignedBanner d={design} products={await (rotate ? bannerProductsRotating : bannerProducts)(design, ad.promotionId, productsIn).catch(() => [])} shape={ad.slot === "info-aside" ? "square" : "wide"} sticker={await bannerSticker(design.stickerKey)} bleed={bleed} href={ad.href ? `/api/ad/${ad.id}` : null} /> : (
    <picture className="block">
      {ad.imageMobile && <source media="(max-width: 767px)" srcSet={ad.imageMobile} />}
      <Image src={ad.image!} alt={ad.alt ?? ad.title} width={1600} height={slot === "pdp-below-buybox" ? 600 : slot === "info-aside" ? 1600 : 300} sizes="(max-width: 1280px) 100vw, 1280px" className={`w-full h-auto ${bleed ? "" : "rounded-2xl"}`} unoptimized={ad.image!.startsWith("http")} />
    </picture>
  );
  return (
    <aside aria-label="Προωθητική ενέργεια" className={`${preview ? "relative" : ""} ${className}`}>
      {preview && <a href={`/admin/prosfores/theseis/${ad.id}`} target="_blank" rel="noopener" title={`Επεξεργασία: ${SLOTS.find((s) => s.key === slot)?.label ?? slot}`} className="absolute z-20 top-2 left-2 inline-flex items-center gap-1 rounded-full bg-eu-blue text-white font-bold text-[11px] px-2 py-1 shadow-[var(--shadow-overlay)] hover:bg-eu-blue-dark"><Pencil className="size-3" aria-hidden />{slot}</a>}
      <div className={inner}>{ad.href && design?.layout !== "posts" ? <a href={`/api/ad/${ad.id}`} aria-label={design ? ad.alt ?? ad.title : undefined} className={`block ${bleed ? "" : "rounded-2xl"} focus-visible:outline-2 focus-visible:outline-eu-blue`}>{img}</a> : img}</div>
    </aside>
  );
}
