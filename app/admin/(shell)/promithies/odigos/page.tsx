import { ExternalLink } from "lucide-react";
import { PrintButton } from "@/components/admin/PrintButton";
import { Head } from "@/components/admin/promithies/ui";
import { Guide } from "@/components/promitheftes/Guide";
import { btn } from "@/components/synergaton/ui";
import { requirePermission } from "@/lib/rbac/guard";
import { supplierUrl } from "@/lib/suppliers/url";

export const metadata = { title: "Οδηγός αρχείων · Προμήθειες" };

/** Ο ίδιος οδηγός που βλέπει ο προμηθευτής, για να τον έχεις μπροστά σου όταν σε ρωτήσει. */
export default async function SupplierGuideAdminPage() {
  await requirePermission("suppliers.read");
  const url = supplierUrl("/odigos");
  return (
    <>
      {/* συμμαζεμένη μόνο η κεφαλίδα: ο οδηγός από κάτω μένει ακριβώς όπως τον βλέπει ο προμηθευτής */}
      <div className="eu-dense grid min-w-0 content-start gap-4">
      <Head title="Οδηγός αρχείων" sub="Ακριβώς ό,τι βλέπει ο προμηθευτής. Άνοιξέ τον όταν σε ρωτήσει πώς να στείλει τα αρχεία του, ή στείλε του τον σύνδεσμο."
        action={<div data-help="suppliers.guide.share" className="flex flex-wrap gap-2"><a href={url} target="_blank" rel="noopener" className={btn("secondary")}><ExternalLink className="size-4" aria-hidden />Άνοιξε όπως ο προμηθευτής</a><PrintButton label="Εκτύπωση ή PDF" /></div>} />
      <p className="m-0 break-all font-mono text-eu-ink-2 text-[length:var(--fs-14)]">{url}</p>
      </div>
      <Guide />
    </>
  );
}
