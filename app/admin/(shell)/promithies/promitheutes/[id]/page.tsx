import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Folder } from "@/components/admin/promithies/Folder";
import { focusRing } from "@/components/synergaton/ui";
import { UserError } from "@/lib/catalog/foreign-import/core";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/guard";
import { loadFolder } from "@/lib/suppliers/folder";

export const metadata = { title: "Φάκελος προμηθευτή" };
export const dynamic = "force-dynamic";

/**
 * **Ο φάκελος ενός προμηθευτή.** Ό,τι μας στέλνει μπαίνει εδώ μέσα — αρχεία, XML, PIM — και γίνεται μία λίστα
 * προϊόντων που δεν σβήνεται. Ο χειριστής διορθώνει επί τόπου και πατά ένα κουμπί· τα υπόλοιπα τον περιμένουν.
 */
export default async function SupplierFolderPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("suppliers.read");
  const { id } = await params;
  const data = await loadFolder(id).catch((e) => { if (e instanceof UserError) return null; throw e; });
  if (!data) notFound();
  return (
    <div className="eu-dense grid min-w-0 content-start gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Link href="/admin/promithies/promitheutes" className={`inline-flex items-center gap-1 text-eu-ink-3 text-[length:var(--fs-11)] ${focusRing}`}><ChevronLeft className="size-3.5" aria-hidden />Όλοι οι προμηθευτές</Link>
          <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-24)]">{data.supplier.name}</h2>
          <p className="m-0 mt-1 max-w-[80ch] text-eu-ink-3 text-[length:var(--fs-13)]">Ένας φάκελος ανά προμηθευτή. Τα αρχεία μπαίνουν μέσα του — η λίστα των προϊόντων μένει. Ό,τι διορθώνεις μένει διορθωμένο, ό,τι στέλνεις φεύγει από τα εκκρεμή και τα υπόλοιπα σε περιμένουν εδώ.</p>
        </div>
      </div>
      <Folder data={data} canWrite={can(user.permissions, "catalog.products.write")} />
    </div>
  );
}
