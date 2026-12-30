import { getWellnessDoc } from "@/lib/wellness/store";
import { Files } from "lucide-react";
import { requirePermission } from "@/lib/rbac/guard";
import { db } from "@/lib/db";
import { INFO_PAGES } from "@/lib/cms/info-pages";
import { listZonesDocs } from "@/lib/cms/page-zones";
import { listPageDocs } from "@/lib/cms/custom-pages";
import { listStoreDocs } from "@/lib/cms/brand-stores";
import { getHomeDoc } from "@/lib/cms/home-store";
import { checkBlocks } from "@/lib/cms/brand-store-check";
import { PagesList, type PageRow } from "@/components/admin/cms/PagesList";

export const metadata = { title: "Σελίδες" };
export const dynamic = "force-dynamic";

const stable = (v: unknown): string => (Array.isArray(v) ? `[${v.map(stable).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v as object).filter((k) => (v as Record<string, unknown>)[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(",")}}` : JSON.stringify(v));
const day = (d: Date | null | undefined) => d?.toLocaleDateString("el-GR", { day: "numeric", month: "short" }) ?? null;
/** Κατάσταση από πρόχειρο και δημοσιευμένο: ίδιος κανόνας για κάθε είδος σελίδας. */
const state = (draft: unknown, published: unknown, at: Date | null | undefined): Pick<PageRow, "status" | "at" | "needs"> => {
  if (!published) return { status: "draft", at: day(at) };
  return stable(draft) === stable(published) ? { status: "ok", at: day(at) } : { status: "pend", at: day(at), needs: `Αλλαγές από ${day(at)} που δεν έχουν βγει στο site` };
};

/**
 * «Σελίδες»: κάθε σελίδα του site που αλλάζει ο διαχειριστής, σε μία λίστα — αρχική, αυτόνομες (δικές του), σελίδες
 * προσφορών, σελίδες μαρκών και οι πληροφοριακές με ζώνες. Κάθε γραμμή ανοίγει στον δικό της editor. Εδώ φτιάχνεται και
 * η νέα αυτόνομη σελίδα. Μόνο αναγνώσεις· ένα είδος που αποτύχει να διαβαστεί δεν ρίχνει τη λίστα.
 */
export default async function PagesPage() {
  await requirePermission("cms.pages.write");
  const now = new Date();
  const [home, custom, zones, stores, wellness, landings] = await Promise.all([
    getHomeDoc().catch(() => null),
    listPageDocs().catch(() => []),
    listZonesDocs().catch(() => []),
    listStoreDocs().catch(() => []),
    getWellnessDoc().catch(() => null),
    db.landingPage.findMany({ where: { status: { not: "archived" } }, orderBy: { updatedAt: "desc" }, select: { id: true, slug: true, title: true, status: true, updatedAt: true, promotionId: true } }).catch(() => []),
  ]);
  const promoIds = [...new Set(landings.flatMap((l) => l.promotionId ?? []))];
  const promos = new Map((promoIds.length ? await db.promotion.findMany({ where: { id: { in: promoIds } }, select: { id: true, endsAt: true } }).catch(() => []) : []).map((p) => [p.id, p]));
  const zoneDoc = new Map(zones.map((d) => [d.key, d]));

  const rows: PageRow[] = [
    ...(home ? [{ key: "home", name: "Αρχική σελίδα", path: "/", type: "home" as const, edit: "/admin/cms/home", ...state(home.draft, home.published, home.updatedAt) }] : []),
    ...custom.map((d) => {
      const errors = checkBlocks(d.draft.blocks).errors.length;
      const s = state(d.draft, d.published, d.updatedAt);
      return { key: `c-${d.slug}`, name: d.draft.title || d.slug, path: `/${d.slug}`, type: "landing" as const, edit: `/admin/cms/pages/${d.slug}`, ...s, ...(errors ? { needs: errors === 1 ? "1 σημείο θέλει διόρθωση πριν βγει" : `${errors} σημεία θέλουν διόρθωση πριν βγουν`, bad: s.status !== "draft" } : {}) };
    }),
    ...landings.map((l) => {
      const ends = l.promotionId ? promos.get(l.promotionId)?.endsAt : null;
      const over = l.status === "published" && !!ends && ends < now;
      return { key: `l-${l.id}`, name: l.title, path: `/prosfores/${l.slug}`, type: "promo" as const, edit: `/admin/prosfores/selides/${l.id}`, status: l.status === "published" ? ("ok" as const) : ("draft" as const), at: day(l.updatedAt), ...(over ? { needs: `Η προσφορά της έληξε ${day(ends)} και η σελίδα είναι ακόμη δημοσιευμένη`, bad: true } : {}) };
    }),
    ...stores.map((d) => ({ key: `b-${d.slug}`, name: d.draft?.name ?? d.slug, path: `/brands/${d.slug}`, type: "brand" as const, edit: `/admin/cms/brand-stores/${encodeURIComponent(d.slug)}`, ...state(d.draft, d.published, d.updatedAt) })),
    // πληροφοριακές: η σελίδα υπάρχει πάντα στο site· «αλλαγές» = οι ζώνες της έχουν πρόχειρο που δεν έχει βγει
    ...INFO_PAGES.map((p) => {
      // το Wellness έχει δικό του έγγραφο και editor (περιοχές όπως οι υπόλοιπες σελίδες), όχι ζώνες
      if (p.key === "wellness") return { key: `i-${p.key}`, name: p.title, path: p.path, type: "info" as const, edit: "/admin/wellness", ...(wellness?.draft && wellness.updatedAt ? state(wellness.draft, wellness.published, wellness.updatedAt) : { status: "ok" as const, at: null }) };
      const d = zoneDoc.get(p.key);
      const s = d && (d.published || d.draft.length) ? state(d.draft, d.published ?? [], d.updatedAt) : { status: "ok" as const, at: null };
      return { key: `i-${p.key}`, name: p.title, path: p.path, type: "info" as const, edit: `/admin/cms/pages/${p.key}`, ...s };
    }),
  ];

  return (
    <div className="grid gap-3 min-w-0">
      <header className="grid gap-1">
        <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-20)] inline-flex items-center gap-2"><Files className="size-5 text-eu-blue" aria-hidden /> Σελίδες</h2>
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)] max-w-[90ch]">Κάθε σελίδα του καταστήματος που αλλάζεις εσύ, με το αν φαίνεται στο site και αν θέλει κάτι. Με «Νέα σελίδα» φτιάχνεις σελίδα με δική της διεύθυνση και περιοχές που στήνεις εσύ.</p>
      </header>
      <PagesList rows={rows} />
    </div>
  );
}
