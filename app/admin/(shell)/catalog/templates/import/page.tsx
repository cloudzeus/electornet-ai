import Link from "next/link";
import { ArrowLeft, FileUp } from "lucide-react";
import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { itemWriteEnabled, webFlagWriteEnabled } from "@/lib/softone/item-write";
import { brandOptions, categoryOptions } from "@/lib/catalog/foreign-import/options";
import { recentForeignJobs } from "@/lib/catalog/foreign-import/server";
import { getSettings } from "@/lib/cms/settings-server";
import { ForeignImportWizard } from "@/components/admin/catalog/ForeignImportWizard";
import { getAi } from "@/lib/ai/openrouter";
import { hubFromParams } from "@/lib/catalog/import-hub/hub-file";

export const metadata = { title: "Εισαγωγή από άλλο Excel" };
export const dynamic = "force-dynamic";

/** Εισαγωγή προϊόντων από οποιοδήποτε excel/csv (τιμοκατάλογος προμηθευτή): 5 βήματα — αρχείο, στήλες (με ερωτήσεις για όσες δεν αναγνωρίστηκαν), τιμή & τιμές μάρκας/κατηγορίας, προεπισκόπηση και εκτέλεση σε παρτίδες, δημιουργία νέων ειδών & όσα λείπουν από το αρχείο. Γράφει μόνο κενά πεδία. */
export default async function ForeignImportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("catalog.products.write");
  const [brands, categories, writeOn, recent, settings, ai] = await Promise.all([brandOptions(), categoryOptions(), itemWriteEnabled(), recentForeignJobs(10), getSettings(), getAi()]);
  const sp = await searchParams;
  const hub = hubFromParams(sp);
  const draftId = typeof sp.draft === "string" && /^[a-z0-9]{10,40}$/i.test(sp.draft) ? sp.draft : null;
  // από τη σελίδα «Προμηθευτές»: ανοίγει κατευθείαν η προεπισκόπηση μιας αποθηκευμένης εισαγωγής
  const jobId = typeof sp.job === "string" && /^[a-z0-9]{10,40}$/i.test(sp.job) ? sp.job : null;
  return (
    <div className="grid gap-3 min-w-0">
      {/* μία γραμμή: ο χώρος πάει στις στήλες και στην προεπισκόπηση, οι οδηγίες είναι στη «Βοήθεια» */}
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
        <Link href="/admin/catalog/templates" className="inline-flex items-center gap-1 font-bold text-eu-blue text-[length:var(--fs-13)] hover:underline"><ArrowLeft className="size-4 self-center" aria-hidden /> Templates & excel</Link>
        <h2 className="m-0 inline-flex items-center gap-1.5 font-heading font-bold text-eu-ink text-[length:var(--fs-18)]"><FileUp className="size-4 self-center text-eu-blue" aria-hidden /> Εισαγωγή από άλλο Excel</h2>
        <p className="m-0 min-w-0 text-eu-ink-3 text-[length:var(--fs-12)]">Τιμοκατάλογος σε .xlsx ή .csv. Στα υπάρχοντα είδη συμπληρώνονται μόνο τα κενά· τα νέα δημιουργούνται στο τελευταίο βήμα.</p>
      </div>
      <ForeignImportWizard brands={brands.map(({ id, name, s1 }) => ({ id, name, s1 }))} categories={categories} writeOn={writeOn} canSync={can(user.permissions, "catalog.sync.run")} flagOn={webFlagWriteEnabled()} aiOn={!!ai} recent={recent} settings={settings} hub={hub} draftId={draftId} jobId={jobId} />
    </div>
  );
}
