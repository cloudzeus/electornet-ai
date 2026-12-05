"use server";

import { revalidatePath } from "next/cache";
import { hasPermission, requirePermission, requireStaff } from "@/lib/rbac/guard";
import { audit } from "@/lib/rbac/audit";
import { checkBlocks, type Issue } from "@/lib/cms/brand-store-check";
import { getHomeDoc, patchHomeSectionLive, publishHome, revertHome, saveHomeDraft } from "@/lib/cms/home-store";
import { normalizeHomeDoc, tickerItems, type HomeDoc, type TickerItem } from "@/lib/cms/home-sections";
import { homeHealth, type HomeHealth } from "@/lib/cms/home-health";
import { updatePlans } from "@/lib/cms/home-plans";

export async function saveHomeAction(doc: HomeDoc): Promise<{ ok: boolean; at?: string; message?: string }> {
  const user = await requirePermission("cms.zones.write");
  const r = await saveHomeDraft(normalizeHomeDoc(doc), user.id);
  return { ok: true, at: r.updatedAt.toISOString() };
}

export async function publishHomeAction(): Promise<{ ok: boolean; message: string; errors?: Issue[] }> {
  const user = await requirePermission("cms.zones.publish");
  const doc = await getHomeDoc();
  const { errors } = checkBlocks(doc.draft.blocks);
  if (errors.length) return { ok: false, message: "Διόρθωσε τα παρακάτω πριν τη δημοσίευση.", errors };
  await saveHomeDraft(doc.draft, user.id); // ώστε να υπάρχει πρόχειρο ακόμη κι αν δημοσιεύεται η προεπιλογή
  await publishHome(user.id);
  await updatePlans(user.id, (p) => (p.review ? { ...p, review: null } : p)).catch(() => null);
  await audit(user.id, "cms.home.publish", "CmsDocument", "home.layout/home", doc.published, doc.draft);
  revalidatePath("/");
  return { ok: true, message: "Δημοσιεύτηκε — οι επισκέπτες βλέπουν τώρα τη νέα αρχική." };
}

/** Τα μηνύματα της κυλιόμενης λωρίδας κατευθείαν στο site (οθόνη κατάστασης καμπάνιας): αλλάζει μόνο αυτά, όχι ό,τι άλλο πρόχειρο υπάρχει. */
export async function saveTickerLiveAction(items: TickerItem[]): Promise<{ ok: boolean; error?: string }> {
  const user = await requirePermission("cms.zones.publish");
  const clean = tickerItems(items).slice(0, 12).map((x) => ({ ...x, text: x.text.slice(0, 120) }));
  if (!clean.length) return { ok: false, error: "Γράψε τουλάχιστον ένα μήνυμα." };
  await patchHomeSectionLive("ticker", { items: clean }, user.id);
  await audit(user.id, "cms.home.ticker", "CmsDocument", "home.layout/home", null, { items: clean });
  revalidatePath("/");
  return { ok: true };
}

export async function revertHomeAction() {
  const user = await requirePermission("cms.zones.write");
  await revertHome(user.id);
  await audit(user.id, "cms.home.revert", "CmsDocument", "home.layout/home", null, null);
  return { ok: true, message: "Το πρόχειρο επέστρεψε στη δημοσιευμένη έκδοση." };
}

/* ---------------- υγεία, ιστορικό, σενάρια, έγκριση, σύνδεσμος προεπισκόπησης ---------------- */

/** Ποιες ενότητες βγαίνουν κενές τώρα + έλεγχοι πριν τη δημοσίευση (για το πρόχειρο που βλέπει ο editor). */
export async function homeHealthAction(doc: HomeDoc): Promise<HomeHealth> {
  await requirePermission("cms.zones.read");
  return homeHealth(normalizeHomeDoc(doc));
}

/**
 * Περιγραφή εικόνας (alt) με AI για μια καμπάνια κατασκευαστή. Δεν αποθηκεύει: ο editor τη βάζει στο πρόχειρο (αναιρείται με Ctrl/⌘ Z).
 * Η εικόνα διαβάζεται από το AI με τη δημόσια διεύθυνσή της· αρχείο του site (/img/…) πρέπει να υπάρχει ήδη στο live.
 */
export async function campaignAltAction(c: { image: string; brand?: string; title?: string }): Promise<{ ok: true; alt: string } | { ok: false; error: string }> {
  await requirePermission("cms.zones.write");
  const image = String(c.image ?? "");
  if (!/^(\/[^/]|https:\/\/)/.test(image)) return { ok: false, error: "Η καμπάνια δεν έχει εικόνα." };
  const { describeImage } = await import("@/lib/ai/tasks");
  const { SITE } = await import("@/lib/seo/product");
  const hint = [c.brand, c.title].map((x) => String(x ?? "").trim()).filter(Boolean).join(" · ").slice(0, 120);
  const d = await describeImage(image.startsWith("/") ? `${SITE}${image}` : image, `Εικόνα καμπάνιας κατασκευαστή${hint ? `: ${hint}` : ""}. Το alt να είναι ΜΙΑ σύντομη πρόταση, το πολύ 100 χαρακτήρες.`);
  if (!d) return { ok: false, error: "Το AI δεν απάντησε (κλειδί OpenRouter ή όριο κόστους). Γράψε την περιγραφή με το χέρι, μέσα στην καμπάνια." };
  // το πεδίο χωρά 120 χαρακτήρες· πιο μακριά απάντηση κόβεται σε ολόκληρη λέξη
  const alt = d.alt.length <= 120 ? d.alt : d.alt.slice(0, 120).replace(/\s+\S*$/, "").replace(/[\s,·:;–—-]+$/, "");
  return { ok: true, alt };
}

/* ---------------- φωτογραφίες προϊόντων χωρίς φόντο («Προσφορές της εβδομάδας» με σχέδιο banner) ---------------- */

/** Το παράθυρο «Αφαίρεση φόντου» ανοίγει από τις Ζώνες αρχικής, τον editor banner των Προσφορών και τα slides του hero: αρκεί ένα από τα τρία δικαιώματα. */
async function cutoutUser() {
  const user = await requireStaff();
  return hasPermission(user, "catalog.promos.write") || hasPermission(user, "cms.slides.write") ? user : requirePermission("cms.zones.write");
}

/** Ποια από τα προϊόντα έχουν ήδη φωτογραφία χωρίς φόντο (id → URL). */
export async function productCutoutsAction(ids: string[]): Promise<Record<string, string>> {
  await requirePermission("cms.zones.read");
  const { bannerCutouts } = await import("@/lib/promo/banner-cutouts");
  return Object.fromEntries(await bannerCutouts([...new Set(ids)].slice(0, 24)));
}

/**
 * Όλα τα προϊόντα που συμμετέχουν σε μια ζώνη με σχέδιο banner, με το αν έχουν φωτογραφία χωρίς φόντο:
 * όσα τσέκαρε ο διαχειριστής, αλλιώς όλα τα προϊόντα της προσφοράς (η ζώνη τα εναλλάσσει), ή — για τις «Προσφορές της
 * εβδομάδας» με αυτόματη πηγή ή προσφορά — όσα δείχνει τώρα η ενότητα.
 */
export async function zoneCutoutRowsAction(input: { productIds?: string[]; promotionId?: string; deals?: import("@/lib/cms/home-deals").DealsProps }): Promise<{ rows: import("@/lib/promo/cutout-rows").CutRow[]; capped: boolean }> {
  await requirePermission("cms.zones.read");
  const { cutoutRows, CUT_LIST_MAX } = await import("@/lib/promo/cutout-rows");
  if (input.productIds?.length) return cutoutRows(input.productIds);
  if (input.deals) return cutoutRows((await (await import("@/lib/cms/home-deals")).homeDeals(input.deals)).products.map((p) => p.id));
  if (!input.promotionId) return { rows: [], capped: false };
  return cutoutRows(await (await import("@/lib/promo/landing")).promotionProductIds(input.promotionId, CUT_LIST_MAX + 1));
}

/** Αφαίρεση φόντου σε έως 6 προϊόντα τη φορά (~2″ το καθένα)· όσα δεν βγουν καθαρά μένουν με τη φωτογραφία του καταλόγου. */
export async function zoneCutoutsNowAction(ids: string[]): Promise<{ made: number; failed: number }> {
  const user = await cutoutUser();
  const { ensureBannerCutouts } = await import("@/lib/promo/banner-cutouts");
  const r = await ensureBannerCutouts([...new Set(ids)].slice(0, 6), user.id);
  if (r.made) {
    await audit(user.id, "catalog.product.cutout.batch", "Product", null, null, { made: r.made, failed: r.failed.length });
    (await import("@/lib/promo/landing")).invalidateAds();
    (await import("@/lib/promo/banner-products")).resetBannerProducts();
    (await import("@/lib/cms/hero-slides")).resetHeroProducts();
    revalidatePath("/");
  }
  return { made: r.made, failed: r.failed.length };
}

/** Προεπισκόπηση της φωτογραφίας χωρίς φόντο ενός προϊόντος. Τίποτα δεν αποθηκεύεται. `clean` = false: ίσως σβήστηκε και μέρος του προϊόντος. */
export async function cutoutPreviewAction(productId: string): Promise<{ ok: true; src: string; clean: boolean; original: string | null } | { ok: false; error: string }> {
  await cutoutUser();
  try {
    const { manualCutout } = await import("@/lib/promo/banner-cutouts");
    const c = await manualCutout(productId);
    const sharp = (await import("sharp")).default;
    const small = await sharp(c.png).resize(640, 640, { fit: "inside" }).webp({ quality: 82 }).toBuffer();
    return { ok: true, src: `data:image/webp;base64,${small.toString("base64")}`, clean: c.clean, original: c.original };
  } catch (e) { return { ok: false, error: `Η αφαίρεση φόντου δεν έγινε${e instanceof Error ? ` (${e.message})` : ""}.` }; }
}

/** Επιβεβαίωση (`keep`): η φωτογραφία χωρίς φόντο αποθηκεύεται και τη δείχνουν τα banners. Αλλιώς καταργείται και το προϊόν γυρίζει στο λευκό πλαίσιο. */
export async function cutoutDecideAction(productId: string, keep: boolean): Promise<{ ok: true; url: string | null } | { ok: false; error: string }> {
  const user = await cutoutUser();
  try {
    const m = await import("@/lib/promo/banner-cutouts");
    const url = keep ? await m.saveManualCutout(productId, user.id) : (await m.removeCutout(productId), null);
    await audit(user.id, keep ? "catalog.product.cutout.save" : "catalog.product.cutout.remove", "Product", productId, null, { url });
    (await import("@/lib/promo/landing")).invalidateAds();
    (await import("@/lib/promo/banner-products")).resetBannerProducts();
    (await import("@/lib/cms/hero-slides")).resetHeroProducts();
    revalidatePath("/");
    return { ok: true, url };
  } catch (e) { return { ok: false, error: `Η αποθήκευση δεν έγινε${e instanceof Error ? ` (${e.message})` : ""}. Δοκίμασε ξανά.` }; }
}
