import "server-only";
import { cutoutFor } from "@/lib/data/cutouts";
import { getProductsByIds } from "@/lib/data/repo";
import { bannerCutouts } from "./banner-cutouts";

/** Ένα προϊόν στη λίστα «Φωτογραφίες χωρίς φόντο» της διαχείρισης. */
export interface CutRow { id: string; title: string; /** φωτογραφία καταλόγου */ photo: string | null; /** φωτογραφία χωρίς φόντο που ισχύει (null = μπαίνει σε λευκό πλαίσιο) */ cutout: string | null }
export const CUT_LIST_MAX = 200;

/** Τα προϊόντα με τη σειρά που δόθηκαν, με το αν έχουν φωτογραφία χωρίς φόντο. Όσα δεν υπάρχουν πια στον κατάλογο παραλείπονται. */
export async function cutoutRows(ids: string[]): Promise<{ rows: CutRow[]; capped: boolean }> {
  const all = [...new Set(ids)], use = all.slice(0, CUT_LIST_MAX);
  if (!use.length) return { rows: [], capped: false };
  const [list, cuts] = await Promise.all([getProductsByIds(use), bannerCutouts(use)]);
  const by = new Map(list.map((p) => [p.id, p]));
  const rows = use.flatMap((id) => { const p = by.get(id); return p ? [{ id, title: `${p.brand} ${p.title}`, photo: p.image ?? null, cutout: cuts.get(id) ?? cutoutFor(p.image) ?? null }] : []; });
  return { rows, capped: all.length > CUT_LIST_MAX };
}
