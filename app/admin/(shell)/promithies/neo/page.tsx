import { headers } from "next/headers";
import { NewRequest, type Pick } from "@/components/admin/promithies/NewRequest";
import { Head, ModeBanner } from "@/components/admin/promithies/ui";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/guard";
import { loadSuppliers } from "@/lib/suppliers/board";
import { addDays, addWorkingDays, dayOf, OPEN } from "@/lib/suppliers/core";
import { mailMode } from "@/lib/suppliers/mail";

export const metadata = { title: "Νέο αίτημα · Προμήθειες" };
export const dynamic = "force-dynamic";

/** Νέο αίτημα: τι ζητάμε, σε ποιους, και το email όπως θα το δει ο καθένας. */
export default async function NewSupplierRequestPage({ searchParams }: { searchParams: Promise<{ gia?: string }> }) {
  const user = await requirePermission("suppliers.write");
  const [{ gia }, rows, mode, h] = await Promise.all([searchParams, loadSuppliers(), mailMode(), headers()]);
  const suppliers: Pick[] = rows.filter((s) => s.gaps || s.contacts.some((c) => c.active)).map((s) => ({
    id: s.id, name: s.name, brands: s.gaps?.brands ?? [], gaps: s.gaps, emails: s.contacts.filter((c) => c.active).map((c) => c.email), open: s.last && OPEN.includes(s.last.status) ? { id: s.last.id, number: s.last.number } : null,
  }));
  const today = dayOf(new Date());
  return (
    <>
      <Head title="Νέο αίτημα" sub="Ένα email στον κάθε προμηθευτή, με τους δικούς του αριθμούς. Δεν του ζητάμε ό,τι έχουμε ήδη." />
      <ModeBanner mode={mode} canSettings={can(user.permissions, "settings.read")} />
      <NewRequest suppliers={suppliers} minDay={addDays(today, 1)} startDay={addWorkingDays(today, 7)} startPick={suppliers.some((s) => s.id === gia) ? gia! : null} nonce={h.get("x-nonce") ?? undefined} live={mode.live} testEmail={mode.testEmail} reminders={mode.reminders} />
    </>
  );
}
