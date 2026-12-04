import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { ImportHub } from "@/components/admin/catalog/import-hub/ImportHub";
import { RunHistory } from "@/components/admin/catalog/import-hub/RunHistory";
import { recentRuns } from "@/lib/catalog/import-hub/history";
import { itemWriteEnabled } from "@/lib/softone/item-write";
import { DraftList } from "@/components/admin/catalog/import-hub/DraftList";
import { listDrafts } from "@/lib/catalog/import-hub/drafts";
import { importRunWrites, undoImportRun } from "./actions";

export const metadata = { title: "Κέντρο εισαγωγής" };
export const dynamic = "force-dynamic";

/** Κέντρο εισαγωγής: ένα σημείο για κάθε αρχείο — ανέβασμα, αυτόματη αναγνώριση, «Τι θέλεις να κάνεις», συνέχεια στον σωστό οδηγό· από κάτω το ιστορικό εκτελέσεων με «Επαναφορά». */
export default async function ImportHubPage() {
  const user = await requirePermission("catalog.products.write");
  const [history, writeOn, drafts] = await Promise.all([recentRuns(20).catch((e) => { console.error("[import-history]", e); return { enabled: true, runs: [], failed: true }; }), itemWriteEnabled(), listDrafts().catch((e) => { console.error("[import-drafts]", e); return []; })]);
  const syncOk = can(user.permissions, "catalog.sync.run");
  const cantWhy = !syncOk ? "Για «Επαναφορά» χρειάζεται και το δικαίωμα «Εκτέλεση συγχρονισμού ERP»." : !writeOn ? "Η «Επαναφορά» γράφει στο SoftOne: ανοίγει όταν είναι ανοιχτές οι «Αλλαγές προϊόντων προς SoftOne» (Ρυθμίσεις → SoftOne)." : undefined;
  return (
    <div className="grid gap-4 min-w-0">
      <Link href="/admin/catalog/templates" className="inline-flex items-center gap-1 min-h-11 md:min-h-9 w-fit font-bold text-eu-blue text-[length:var(--fs-13)] hover:underline"><ArrowLeft className="size-4" aria-hidden /> Templates & excel</Link>
      <ImportHub />
      <DraftList drafts={drafts} now={new Date().toISOString()} />
      <RunHistory enabled={history.enabled} failed={"failed" in history} runs={history.runs} canUndo={syncOk && writeOn} cantWhy={cantWhy} actions={{ loadWrites: importRunWrites, undo: undoImportRun }} />
    </div>
  );
}
