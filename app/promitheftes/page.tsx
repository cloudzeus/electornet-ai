import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Inbox } from "lucide-react";
import { Shell } from "@/components/promitheftes/Shell";
import { StatePill } from "@/components/promitheftes/StatePill";
import { Card, Empty, focusRing, PageHead } from "@/components/synergaton/ui";
import { KIND_LABEL, turnOf, type Need } from "@/lib/suppliers/core";
import { portalRequests } from "@/lib/suppliers/portal";
import { longDay } from "@/lib/suppliers/requests";
import { requireSupplierUser, supplierBase } from "@/lib/suppliers/session";

export const metadata = { title: "Αιτήματα" };
export const dynamic = "force-dynamic";

/** Με ένα μόνο ανοιχτό αίτημα ανοίγει κατευθείαν εκείνο. */
export default async function SupplierHome({ searchParams }: { searchParams: Promise<{ ola?: string }> }) {
  const [u, base, sp] = await Promise.all([requireSupplierUser(), supplierBase(), searchParams]);
  const rows = await portalRequests(u);
  const open = rows.filter((r) => turnOf(r.status) !== "none");
  if (open.length === 1 && rows.length === 1 && !sp.ola) redirect(`${base}/aitima/${open[0].id}`);
  return (
    <Shell on="aitimata">
      <PageHead title="Τι σας έχουμε ζητήσει" sub={open.length ? "Ανοίξτε ένα αίτημα για να ανεβάσετε αρχεία." : "Δεν περιμένουμε κάτι από εσάς αυτή τη στιγμή."} />
      {rows.length ? (
        <Card as="div"><ul className="m-0 list-none divide-y divide-eu-line p-0">{rows.map((r) => (
          <li key={r.id}><Link href={`${base}/aitima/${r.id}`} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 p-4 hover:bg-eu-surface sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:p-5 ${focusRing}`}>
            <span className="min-w-0"><b className="block text-eu-ink text-[length:var(--fs-17)]">{(r.needs as unknown as Need[]).map((n) => KIND_LABEL[n.kind]).join(", ")}</b><span className="text-eu-ink-3 text-[length:var(--fs-14)]">{u.suppliers.length > 1 ? `${r.supplier.name}, ` : ""}{r.number}{turnOf(r.status) !== "none" ? `, μέχρι ${longDay(r.dueAt)}` : ""}</span></span>
            <span className="col-start-1 row-start-2 sm:col-start-2 sm:row-start-1"><StatePill status={r.status} dueAt={r.dueAt} /></span><ChevronRight className="size-5 text-eu-muted" aria-hidden />
          </Link></li>
        ))}</ul></Card>
      ) : <Card><Empty icon={Inbox} title="Κανένα αίτημα">Όταν χρειαστούμε κάτι, θα λάβετε email με σύνδεσμο.</Empty></Card>}
    </Shell>
  );
}
