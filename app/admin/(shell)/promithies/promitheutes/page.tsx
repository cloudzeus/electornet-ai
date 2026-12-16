import Link from "next/link";
import { Search } from "lucide-react";
import { Contacts } from "@/components/admin/promithies/Contacts";
import { Refresh } from "@/components/admin/promithies/Refresh";
import { field, Head, small } from "@/components/admin/promithies/ui";
import { btn, focusRing, Meter } from "@/components/synergaton/ui";
import { fold as plain } from "@/lib/data-import/fold";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/guard";
import { loadSuppliers, type SupplierRow } from "@/lib/suppliers/board";
import { OPEN, products, STATUS_LABEL } from "@/lib/suppliers/core";

export const metadata = { title: "Προμηθευτές & επαφές" };
export const dynamic = "force-dynamic";

const hasMail = (s: SupplierRow) => s.contacts.some((c) => c.active);
const waits = (s: SupplierRow) => s.contacts.some((c) => !c.active && c.source === "supplier");
const VIEWS: { key: string; label: string; has: (s: SupplierRow) => boolean }[] = [
  { key: "", label: "Με προϊόντα", has: (s) => !!s.gaps },
  { key: "xoris-email", label: "Χωρίς email", has: (s) => !!s.gaps && !hasMail(s) },
  { key: "egkrisi", label: "Νέα επαφή για έγκριση", has: waits },
  { key: "oloi", label: "Όλοι", has: () => true },
];

/** Κάθε προμηθευτής: σε ποιον γράφουμε και τι λείπει από τα προϊόντα του. */
export default async function SuppliersPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string }> }) {
  const user = await requirePermission("suppliers.read");
  const [sp, rows] = await Promise.all([searchParams, loadSuppliers()]);
  const canWrite = can(user.permissions, "suppliers.write");
  const q = sp.q?.trim() ?? "", view = VIEWS.find((v) => v.key === (sp.view ?? "")) ?? VIEWS[0];
  const shown = q ? rows.filter((s) => plain(`${s.name} ${s.code} ${s.gaps?.brands.join(" ") ?? ""}`).includes(plain(q))) : rows.filter(view.has);
  const sell = rows.filter((s) => s.gaps), mailed = sell.filter(hasMail), sum = (x: SupplierRow[]) => x.reduce((n, s) => n + (s.gaps?.products ?? 0), 0);
  const total = sum(sell), reach = sum(mailed);
  return (
    <>
      <Head title="Προμηθευτές & επαφές" sub="Σε ποιον γράφουμε για κάθε προμηθευτή και τι λείπει από τα προϊόντα του στο eshop." action={canWrite && <Refresh />} />
      {total > 0 && (
        <section data-help="suppliers.reach" className="grid max-w-4xl gap-2 rounded-2xl border border-eu-line bg-white p-4">
          <p className="m-0 text-eu-ink text-[length:var(--fs-16)]"><b>Μπορούμε να γράψουμε σε {mailed.length} από τους {sell.length} προμηθευτές.</b> Δίνουν {reach.toLocaleString("el-GR")} από τα {total.toLocaleString("el-GR")} προϊόντα μας.</p>
          <Meter value={reach} max={total} tone="blue" label={`${reach} από ${total} προϊόντα έχουν προμηθευτή με email`} />
          {reach < total && <p className={`m-0 ${small}`}>Για τα υπόλοιπα {(total - reach).toLocaleString("el-GR")} λείπει email. Ξεκίνα από πάνω, με όσους δίνουν τα περισσότερα. <Link href="/admin/promithies/promitheutes?view=xoris-email" className="font-bold text-eu-blue underline">Δείξε μόνο αυτούς</Link></p>}
        </section>
      )}
      <div data-help="suppliers.filter" className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Προβολές" className="flex flex-wrap gap-1.5">{VIEWS.map((v) => { const on = !q && v === view; return <Link key={v.key} href={`/admin/promithies/promitheutes${v.key ? `?view=${v.key}` : ""}`} aria-current={on ? "page" : undefined} className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 font-bold text-[length:var(--fs-14)] ${focusRing} ${on ? "border-eu-navy bg-eu-navy text-white" : "border-eu-line bg-white text-eu-ink-2 hover:border-eu-blue"}`}>{v.label}<span className="tabular-nums opacity-80">{rows.filter(v.has).length}</span></Link>; })}</nav>
        <form action="/admin/promithies/promitheutes" className="relative w-full max-w-72"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-eu-muted" aria-hidden /><input type="search" name="q" defaultValue={q} placeholder="Προμηθευτής ή μάρκα" aria-label="Αναζήτηση προμηθευτή" className={`${field} pl-9`} /></form>
      </div>
      <ul data-help="suppliers.contacts" className="m-0 list-none divide-y divide-eu-line rounded-2xl border border-eu-line bg-white p-0">
        {shown.slice(0, 120).map((s) => (
          <li key={s.id} className="grid gap-x-6 gap-y-3 p-4 @4xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              <p className="m-0 font-bold text-eu-ink text-[length:var(--fs-16)]">{s.name}</p>
              <p className={`m-0 break-words ${small}`}>{s.gaps ? `${products(s.gaps.products)}${s.gaps.brands.length ? ` · ${s.gaps.brands.slice(0, 4).join(", ")}${s.gaps.brands.length > 4 ? "…" : ""}` : ""}` : "Κανένα ενεργό προϊόν"}</p>
              {s.phone && <a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`} className={`inline-flex min-h-9 items-center text-eu-blue text-[length:var(--fs-14)] ${focusRing}`}>{s.phone}</a>}
              <p className="m-0 mt-1 text-[length:var(--fs-14)]">{s.last ? <Link href={`/admin/promithies/${s.last.id}`} className="font-bold text-eu-blue underline">{s.last.number}: {STATUS_LABEL[s.last.status]?.toLowerCase()}</Link> : null}</p>
              {canWrite && hasMail(s) && !(s.last && OPEN.includes(s.last.status)) && <Link href={`/admin/promithies/neo?gia=${s.id}`} className={`${btn("ghost", "sm")} -ml-3.5`}>Ζήτα του αρχεία</Link>}
            </div>
            <Contacts supplierId={s.id} contacts={s.contacts} canWrite={canWrite} />
            {s.gaps ? <GapMeters g={s.gaps} /> : <span />}
          </li>
        ))}
        {!shown.length && <li className="p-6 text-eu-muted text-[length:var(--fs-15)]">{q ? "Κανένας προμηθευτής με αυτό το όνομα." : "Κανένας σε αυτή την προβολή."}</li>}
      </ul>
      {shown.length > 120 && <p className={`m-0 ${small}`}>Βλέπεις τους πρώτους 120 από {shown.length}. Χρησιμοποίησε την αναζήτηση.</p>}
    </>
  );
}

function GapMeters({ g }: { g: NonNullable<SupplierRow["gaps"]> }) {
  const rows = ([["Λίγες φωτογραφίες", g.fewPhotos], ["Μικρές φωτογραφίες", g.smallPhotos], ["Μικρή περιγραφή", g.weakText], ["Λίγα χαρακτηριστικά", g.fewSpecs]] as const).filter(([, n]) => n > 0);
  if (!rows.length) return <p className="m-0 font-bold text-eu-green text-[length:var(--fs-14)]">Τα προϊόντα του είναι πλήρη</p>;
  return <dl className="m-0 grid content-start gap-2">{rows.map(([label, n]) => <div key={label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-[length:var(--fs-14)]"><dt className="text-eu-ink-3">{label}</dt><dd className="m-0 font-bold text-eu-ink tabular-nums">{n} από {g.products}</dd><div className="col-span-2"><Meter size="sm" value={n} max={g.products} tone="blue" label={`${label}: ${n} από ${g.products}`} /></div></div>)}</dl>;
}
