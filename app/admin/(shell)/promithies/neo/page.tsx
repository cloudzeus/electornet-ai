import { headers } from "next/headers";
import { NewRequest, type Due, type Pick } from "@/components/admin/promithies/NewRequest";
import { Head } from "@/components/admin/promithies/ui";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/guard";
import { loadSuppliers } from "@/lib/suppliers/board";
import { addDays, addWorkingDays, dayOf, OPEN } from "@/lib/suppliers/core";
import { mailMode } from "@/lib/suppliers/mail";
import { dueDate, longDay } from "@/lib/suppliers/requests";

export const metadata = { title: "Νέο αίτημα · Προμήθειες" };
export const dynamic = "force-dynamic";

/** Νέο αίτημα: διαλέγεις μόνο σε ποιον. Τι ζητάμε και μέχρι πότε είναι ήδη συμπληρωμένα και φαίνονται πριν φύγει. */
export default async function NewSupplierRequestPage({ searchParams }: { searchParams: Promise<{ gia?: string }> }) {
  const user = await requirePermission("suppliers.write");
  const [{ gia }, rows, mode, h] = await Promise.all([searchParams, loadSuppliers(), mailMode(), headers()]);
  const suppliers: Pick[] = rows.filter((s) => s.gaps || s.via !== "xlsx" || s.contacts.some((c) => c.active)).map((s) => ({
    id: s.id, name: s.name, brands: s.gaps?.brands ?? [], gaps: s.gaps, gapCount: s.gaps?.any ?? 0, via: s.via, feedItems: s.feedItems,
    contacts: s.contacts.filter((c) => c.active).map((c) => ({ name: c.name, email: c.email, sends: c.sends, active: true })),
    open: s.last && OPEN.includes(s.last.status) ? { id: s.last.id, number: s.last.number } : null,
  })).sort((a, b) => b.gapCount - a.gapCount || a.name.localeCompare(b.name, "el"));
  const today = dayOf(new Date());
  // η πρώτη εργάσιμη από τότε και μετά: «σε μία εβδομάδα» δεν πέφτει ποτέ σε αργία
  const days: Due[] = ([["Σε μία εβδομάδα", 7], ["Σε δύο εβδομάδες", 14], ["Σε έναν μήνα", 30]] as const).map(([label, n]) => { const day = addWorkingDays(addDays(today, n - 1), 1); return { day, label, text: longDay(dueDate(day)) }; });
  return (
    <>
      <Head title="Νέο αίτημα" sub="Διάλεξε προμηθευτή. Τα υπόλοιπα είναι έτοιμα και τα βλέπεις δεξιά πριν φύγει οτιδήποτε." />
      <NewRequest suppliers={suppliers} days={days} startPick={suppliers.some((s) => s.id === gia) ? gia! : null} nonce={h.get("x-nonce") ?? undefined} live={mode.live} testEmail={mode.testEmail} reminders={mode.reminders} canSettings={can(user.permissions, "settings.read")} />
    </>
  );
}
