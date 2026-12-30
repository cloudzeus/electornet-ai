import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { db } from "@/lib/db";
import { legacyTarget } from "@/lib/seo/legacy-urls";
import { CustomPageView, loadCustomPage } from "@/components/site/CustomPageView";

type Props = { params: Promise<{ legacy: string }>; searchParams: Promise<{ preview?: string; design?: string }> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const preview = (await searchParams).preview === "1";
  const page = await loadCustomPage((await params).legacy, preview);
  if (!page) return {};
  // το πρόχειρο δεν μπαίνει ποτέ σε μηχανή αναζήτησης
  return { title: page.title, description: page.description, ...(preview ? { robots: { index: false, follow: false } } : {}) };
}

/**
 * Ένα τμήμα στη ρίζα του site. Πρώτα οι σελίδες που έφτιαξε ο διαχειριστής (Σελίδες → «Νέα σελίδα», π.χ. /starlink)·
 * μετά οι διευθύνσεις του παλιού site: μόνιμη ανακατεύθυνση στη νέα σελίδα, ώστε τα αποτελέσματα της Google να μη βγάζουν
 * 404 και η κατάταξη να περάσει στο νέο URL. Οι κανονικές διαδρομές (/proion, /k, …) προηγούνται· ό,τι άλλο μένει 404.
 */
export default async function RootSegment({ params, searchParams }: Props) {
  const slug = (await params).legacy;
  const q = await searchParams;
  const preview = q.preview === "1";
  const page = await loadCustomPage(slug, preview);
  if (page) return <CustomPageView page={page} preview={preview} design={q.design === "1"} />;
  const hit = legacyTarget(slug);
  if (!hit) notFound();
  if ("path" in hit) permanentRedirect(hit.path);
  const p = await db.product.findUnique({ where: { erpCode: hit.erpCode }, select: { slug: true } });
  if (!p) notFound();
  permanentRedirect(`/proion/${encodeURIComponent(p.slug)}`);
}
