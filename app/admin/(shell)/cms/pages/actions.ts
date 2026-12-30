"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/rbac/guard";
import { audit } from "@/lib/rbac/audit";
import type { BrandBlock } from "@/lib/cms/brand-store";
import { checkBlocks, type Issue } from "@/lib/cms/brand-store-check";
import { infoPage } from "@/lib/cms/info-pages";
import { getZonesDoc, publishZones, revertZones, saveZonesDraft } from "@/lib/cms/page-zones";
import { cleanRegions, fitBlocks, slugProblem, type CustomPage, type PageMeta } from "@/lib/cms/custom-pages-core";
import { createPage, deletePage, getPageDoc, PAGES_COLLECTION, resetPublishedPages, savePageDraft, unpublishPage } from "@/lib/cms/custom-pages";
import { legacyTarget } from "@/lib/seo/legacy-urls";
import { newBlock } from "@/lib/cms/blocks-catalog";

const PERM = "cms.pages.write";
const cleanMeta = (m: PageMeta | undefined) => ({ title: String(m?.title ?? "").trim().slice(0, 120), description: String(m?.description ?? "").trim().slice(0, 300) || undefined, regions: cleanRegions(m?.regions) });

/** meta: μόνο για σελίδα του διαχειριστή (όχι πληροφοριακή) — τίτλος, περιγραφή και περιοχές αποθηκεύονται μαζί με τα components. */
export async function saveZonesAction(key: string, blocks: BrandBlock[], meta?: PageMeta): Promise<{ ok: boolean; at?: string; message?: string }> {
  const user = await requirePermission(PERM);
  const page = infoPage(key);
  if (!Array.isArray(blocks)) return { ok: false, message: "Άγνωστη σελίδα." };
  if (!page) {
    if (!meta || !(await getPageDoc(key))) return { ok: false, message: "Άγνωστη σελίδα." };
    const m = cleanMeta(meta);
    if (!m.regions.length) return { ok: false, message: "Η σελίδα θέλει τουλάχιστον μία περιοχή." };
    const r = await savePageDraft(key, { ...m, blocks: fitBlocks(m.regions, blocks) }, user.id);
    return { ok: true, at: r.updatedAt.toISOString() };
  }
  // κάθε component σε ζώνη που υπάρχει στη σελίδα
  const fixed = blocks.map((b) => ((page.zones as string[]).includes(b.zone ?? "") ? b : { ...b, zone: page.zones[0] }));
  const r = await saveZonesDraft(key, fixed, user.id);
  return { ok: true, at: r.updatedAt.toISOString() };
}

export async function publishZonesAction(key: string): Promise<{ ok: boolean; message: string; errors?: Issue[] }> {
  const user = await requirePermission(PERM);
  const page = infoPage(key);
  if (!page) {
    const d = await getPageDoc(key);
    if (!d) return { ok: false, message: "Δεν υπάρχει πρόχειρο." };
    const { errors } = checkBlocks(d.draft.blocks);
    if (!d.draft.title) errors.unshift({ where: "Σελίδα", msg: "Γράψε τίτλο σελίδας." });
    if (!d.draft.blocks.some((b) => b.enabled !== false)) errors.unshift({ where: "Σελίδα", msg: "Η σελίδα δεν δείχνει τίποτα: βάλε ή εμφάνισε τουλάχιστον ένα component." });
    if (errors.length) return { ok: false, message: "Διόρθωσε τα παρακάτω πριν τη δημοσίευση.", errors };
    await publishZones(key, user.id, PAGES_COLLECTION);
    resetPublishedPages();
    await audit(user.id, "cms.page.publish", "CmsDocument", `page.custom/${key}`, d.published, d.draft);
    revalidatePath(`/${key}`);
    return { ok: true, message: `Δημοσιεύτηκε — η σελίδα φαίνεται τώρα στο /${key}.` };
  }
  const doc = await getZonesDoc(key);
  if (!doc) return { ok: false, message: "Δεν υπάρχει πρόχειρο." };
  const { errors } = checkBlocks(doc.draft);
  if (errors.length) return { ok: false, message: "Διόρθωσε τα παρακάτω πριν τη δημοσίευση.", errors };
  await publishZones(key, user.id);
  await audit(user.id, "cms.pagezones.publish", "CmsDocument", `page.zones/${key}`, doc.published, doc.draft);
  revalidatePath(page.path);
  return { ok: true, message: `Δημοσιεύτηκε — οι επισκέπτες βλέπουν τώρα τις ζώνες στο ${page.path}.` };
}

export async function revertZonesAction(key: string) {
  const user = await requirePermission(PERM);
  await revertZones(key, user.id, infoPage(key) ? undefined : PAGES_COLLECTION);
  await audit(user.id, "cms.pagezones.revert", "CmsDocument", `${infoPage(key) ? "page.zones" : "page.custom"}/${key}`, null, null);
  return { ok: true, message: "Το πρόχειρο επέστρεψε στη δημοσιευμένη έκδοση." };
}

/** Νέα σελίδα του διαχειριστή στο /<slug>, ως πρόχειρο (δεν φαίνεται στο site μέχρι τη «Δημοσίευση»). */
export async function createPageAction(slug: string, page: CustomPage): Promise<{ ok: boolean; message?: string; slug?: string }> {
  const user = await requirePermission(PERM);
  const s = String(slug ?? "").trim();
  const problem = slugProblem(s) ?? (legacyTarget(s) ? `Το /${s} είναι διεύθυνση του παλιού site και οδηγεί αλλού. Διάλεξε άλλη.` : null);
  if (problem) return { ok: false, message: problem };
  const m = cleanMeta(page);
  if (!m.title) return { ok: false, message: "Γράψε όνομα σελίδας." };
  if (!m.regions.length) return { ok: false, message: "Η σελίδα θέλει τουλάχιστον μία περιοχή." };
  try {
    await createPage(s, { ...m, blocks: fitBlocks(m.regions, Array.isArray(page?.blocks) ? page.blocks : []) }, user.id);
  } catch {
    return { ok: false, message: `Υπάρχει ήδη σελίδα στο /${s}. Άνοιξέ τη από τη λίστα ή διάλεξε άλλη διεύθυνση.` };
  }
  await audit(user.id, "cms.page.create", "CmsDocument", `page.custom/${s}`, null, { title: m.title });
  return { ok: true, slug: s };
}

/** Η σελίδα φεύγει από το site (404)· το πρόχειρο μένει για να ξαναβγεί αργότερα. */
export async function unpublishPageAction(slug: string) {
  const user = await requirePermission(PERM);
  const d = await getPageDoc(slug);
  if (!d?.published) return { ok: false, message: "Η σελίδα δεν είναι στο site." };
  await unpublishPage(slug, user.id);
  resetPublishedPages();
  await audit(user.id, "cms.page.unpublish", "CmsDocument", `page.custom/${slug}`, d.published, null);
  revalidatePath(`/${slug}`);
  return { ok: true, message: "Η σελίδα αποσύρθηκε από το site. Το πρόχειρο έμεινε." };
}

/** Οριστική διαγραφή — μόνο όσο η σελίδα ΔΕΝ είναι στο site (πρώτα «Απόσυρση»). */
export async function deletePageAction(slug: string) {
  const user = await requirePermission(PERM);
  const d = await getPageDoc(slug);
  if (!d) return { ok: false, message: "Η σελίδα δεν υπάρχει." };
  if (d.published) return { ok: false, message: "Η σελίδα είναι στο site. Απόσυρέ τη πρώτα." };
  await deletePage(slug);
  await audit(user.id, "cms.page.delete", "CmsDocument", `page.custom/${slug}`, d.draft, null);
  return { ok: true, message: "Η σελίδα διαγράφηκε." };
}

/** Αντίγραφο σελίδας σε νέα διεύθυνση: ίδιες περιοχές και components με το ΠΡΟΧΕΙΡΟ της αρχικής. Φτιάχνεται πρόχειρη, δεν δημοσιεύεται. */
export async function duplicatePageAction(from: string, slug: string, title: string): Promise<{ ok: boolean; message?: string; slug?: string }> {
  await requirePermission(PERM);
  const src = await getPageDoc(String(from ?? ""));
  if (!src) return { ok: false, message: "Η σελίδα που αντιγράφεις δεν βρέθηκε." };
  // νέα id στα components: το αντίγραφο δεν μοιράζεται τίποτα με το πρωτότυπο
  return createPageAction(slug, { ...src.draft, title, blocks: src.draft.blocks.map((b) => ({ ...b, id: newBlock(b.type, "Euronics").id })) });
}
