import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/rbac/guard";
import { ImportHub } from "@/components/admin/catalog/import-hub/ImportHub";

export const metadata = { title: "Κέντρο εισαγωγής" };
export const dynamic = "force-dynamic";

/** Κέντρο εισαγωγής: ένα σημείο για κάθε αρχείο — ανέβασμα, αυτόματη αναγνώριση, «Τι θέλεις να κάνεις», συνέχεια στον σωστό οδηγό. */
export default async function ImportHubPage() {
  await requirePermission("catalog.products.write");
  return (
    <div className="grid gap-4 min-w-0">
      <Link href="/admin/catalog/templates" className="inline-flex items-center gap-1 min-h-11 md:min-h-9 w-fit font-bold text-eu-blue text-[length:var(--fs-13)] hover:underline"><ArrowLeft className="size-4" aria-hidden /> Templates & excel</Link>
      <ImportHub />
    </div>
  );
}
