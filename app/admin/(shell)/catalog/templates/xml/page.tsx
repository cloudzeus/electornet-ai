import Link from "next/link";
import { ArrowLeft, FileCode2 } from "lucide-react";
import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { db } from "@/lib/db";
import { itemWriteEnabled } from "@/lib/softone/item-write";
import { brandOptions, categoryOptions, markOptions, unitOptions } from "@/lib/catalog/foreign-import/options";
import { NO_GROUP_HINT } from "@/lib/catalog/foreign-import/plan-core";
import { supplierCards } from "@/lib/catalog/xml-import/suppliers";
import { getSettings } from "@/lib/cms/settings-server";
import { hasPrices } from "@/lib/suppliers/core";
import { XmlImportWizard } from "@/components/admin/catalog/xml/XmlImportWizard";

export const metadata = { title: "XML προμηθευτές" };
export const dynamic = "force-dynamic";

/**
 * Μαζική εισαγωγή προϊόντων από XML feed προμηθευτή: προμηθευτής → feed → αντιστοίχιση σε χωριστά βήματα (στήλες,
 * μάρκες, κατηγορίες, χαρακτηριστικά, τιμές & ERP — με προτάσεις AI μόνο για τα αβέβαια) → λίστα ελέγχου και εισαγωγή. Στα υπάρχοντα είδη συμπληρώνονται ΜΟΝΟ τα κενά· τα νέα είδη πάνε
 * για έγκριση. Οι φωτογραφίες κατεβαίνουν και ανεβαίνουν στη βιβλιοθήκη με τη σειρά που ορίζει ο χρήστης.
 */
export default async function XmlImportPage({ searchParams }: { searchParams: Promise<{ dokimi?: string | string[] }> }) {
  const user = await requirePermission("catalog.products.write"), { dokimi } = await searchParams;
  // «Ρύθμισε μόνιμη ανάγνωση» από τη Διαχείριση Προμηθειών: η διεύθυνση διαβάζεται από τη βάση, ποτέ από το link
  const test = typeof dokimi === "string" && can(user.permissions, "suppliers.read") ? await db.supplierTest.findUnique({ where: { id: dokimi }, select: { url: true, kind: true, request: { select: { supplier: { select: { id: true, name: true } } } } } }) : null, from = test?.url && (!hasPrices(test.kind) || can(user.permissions, "suppliers.prices")) ? { supplierId: test.request.supplier.id, url: test.url, name: test.request.supplier.name } : null;
  const [cards, brands, categories, units, marks, writeOn, settings] = await Promise.all([
    supplierCards(from?.name ?? ""),
    brandOptions(),
    categoryOptions(),
    unitOptions(),
    markOptions(),
    itemWriteEnabled(),
    getSettings(),
  ]);
  return (
    <div className="grid gap-4 min-w-0">
      <div className="grid gap-1">
        <Link href="/admin/catalog/templates" className="inline-flex items-center gap-1 min-h-11 md:min-h-9 w-fit font-bold text-eu-blue text-[length:var(--fs-13)] hover:underline"><ArrowLeft className="size-4" aria-hidden /> Templates &amp; excel</Link>
        <div className="font-extrabold text-eu-blue text-[length:var(--fs-13)] tracking-wide uppercase inline-flex items-center gap-1.5"><FileCode2 className="size-4" aria-hidden /> Κατάλογος</div>
        <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-24)]">XML προμηθευτές</h2>
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] max-w-[70ch]">Διάλεξε προμηθευτή, δώσε τη διεύθυνση του XML feed του και φόρτωσε όλα τα προϊόντα του σε μια λίστα ελέγχου. Η αντιστοίχιση των πεδίων προτείνεται αυτόματα και αποθηκεύεται, ώστε το επόμενο τρέξιμο να είναι ένα πάτημα. Στα υπάρχοντα είδη συμπληρώνονται μόνο τα κενά· τα νέα πάνε στη λίστα «Νέα είδη» για έγκριση.</p>
      </div>
      <XmlImportWizard
        start={from ?? undefined}
        suppliers={cards}
        brands={brands.map(({ id, name, s1 }) => ({ id, name, s1 }))}
        categories={categories.map(({ id, path, group }) => ({ id, name: path, ...(group ? {} : { hint: NO_GROUP_HINT }) }))}
        units={units.map(({ id, name }) => ({ id, name }))}
        marks={marks.map(({ id, name }) => ({ id, name }))}
        writeOn={writeOn}
        settings={settings}
        canErp={can(user.permissions, "catalog.sync.run")}
      />
    </div>
  );
}
