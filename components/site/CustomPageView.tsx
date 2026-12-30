import { cache } from "react";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac/permissions";
import { blockActive } from "@/lib/cms/brand-store";
import { getPageDoc, getPublishedPage } from "@/lib/cms/custom-pages";
import type { CustomPage } from "@/lib/cms/custom-pages-core";
import { resolveBlocks } from "@/lib/cms/blocks-render";
import { EURONICS_THEME } from "@/lib/cms/info-pages";
import { RegionsView } from "./RegionsView";
import { ZonesPreviewBar } from "./PageZone";

const canEdit = cache(async () => { const user = (await auth())?.user; return !!user && can(user.permissions, "cms.pages.write"); });

/** Η σελίδα του διαχειριστή στο /<slug>: η δημοσιευμένη, ή το ΠΡΟΧΕΙΡΟ όταν προσωπικό με δικαίωμα ανοίγει ?preview=1. */
export const loadCustomPage = cache(async (slug: string, preview: boolean): Promise<CustomPage | null> => {
  if (preview && (await canEdit())) { const d = await getPageDoc(slug); if (d) return d.draft; }
  return getPublishedPage(slug);
});

/** Η σελίδα του διαχειριστή: οι περιοχές της (RegionsView) στα χρώματα της Euronics. `design` = ο καμβάς του editor, μόνο για προσωπικό. */
export async function CustomPageView({ page, preview, design: wantDesign = false }: { page: CustomPage; preview: boolean; design?: boolean }) {
  const design = wantDesign && preview && (await canEdit());
  const active = page.blocks.filter((b) => blockActive(b));
  const d = await resolveBlocks(active);
  return (
    <div className="eu-container">
      <ZonesPreviewBar preview={preview} />
      <h1 className="sr-only">{page.title}</h1>
      <RegionsView regions={page.regions} blocks={active} d={d} design={design} theme={EURONICS_THEME} brandName="Euronics" />
    </div>
  );
}
