import { headers } from "next/headers";
import Link from "next/link";
import { Send } from "lucide-react";
import { Refresh } from "@/components/admin/promithies/Refresh";
import { Suppliers } from "@/components/admin/promithies/Suppliers";
import { Head } from "@/components/admin/promithies/ui";
import { btn } from "@/components/synergaton/ui";
import { can } from "@/lib/rbac/permissions";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac/guard";
import { loadOverview } from "@/lib/suppliers/overview";
import { addDays, addWorkingDays, dayOf } from "@/lib/suppliers/core";

export const metadata = { title: "Προμηθευτές" };
export const dynamic = "force-dynamic";

/** Όλοι οι προμηθευτές σε μία λίστα, όπως κι αν μας στέλνουν: τι γίνεται τώρα, πού κολλάει, ποιο είναι το επόμενο βήμα. */
export default async function SuppliersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requirePermission("suppliers.read");
  // όλοι οι προμηθευτές, όχι μόνο όσοι φαίνονται στη λίστα: ένα αρχείο μπορεί να ανήκει και σε όποιον δεν έχει ακόμη προϊόντα
  const [sp, { rows, loose }, all, h] = await Promise.all([searchParams, loadOverview(can(user.permissions, "suppliers.prices")), db.supplier.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, code: true } }), headers()]);
  // ίδια προεπιλογή με το «Νέο αίτημα» (σε δύο εβδομάδες, πρώτη εργάσιμη): η προεπισκόπηση δείχνει ό,τι θα φύγει χωρίς αλλαγές
  const dueDay = addWorkingDays(addDays(dayOf(new Date()), 13), 1);
  const canWrite = can(user.permissions, "suppliers.write");
  return (
    <>
      <Head title="Προμηθευτές" sub="Κάθε προμηθευτής σε μία γραμμή: πώς μας στέλνει, τι του λείπει, πόσα προβλήματα έχει και ποιο είναι το επόμενο βήμα. Πάτα μια γραμμή για να δεις πού κολλάει η εισαγωγή του."
        action={canWrite && <Link href="/admin/promithies/neo" className={btn("primary")}><Send className="size-4" aria-hidden />Νέο αίτημα</Link>} />
      <Suppliers rows={rows} loose={loose} all={all} canWrite={canWrite} canImport={can(user.permissions, "catalog.products.write")} find={typeof sp.q === "string" ? sp.q.slice(0, 80) : ""} dueDay={dueDay} nonce={h.get("x-nonce") ?? undefined} />
      {canWrite && <Refresh />}
    </>
  );
}
