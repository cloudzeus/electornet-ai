import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Mail, Phone } from "lucide-react";
import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/rfp/core";
import { loadRfpCard } from "@/lib/rfp/store";
import { totalUnits } from "@/lib/rfp/types";
import { QuotePanel } from "@/components/admin/rfp/QuotePanel";
import { SupplierAsk } from "@/components/admin/rfp/SupplierAsk";
import { Owner } from "@/components/admin/rfp/Owner";
import { StatusMove } from "@/components/admin/rfp/StatusMove";

export const metadata = { title: "Αίτημα προσφοράς" };
export const dynamic = "force-dynamic";

const TONE: Record<string, string> = { warn: "bg-eu-amber/10 text-eu-amber", ok: "bg-eu-green/10 text-eu-green", mute: "bg-eu-surface text-eu-muted" };
const dt = (d: Date | null) => (d ? new Date(d).toLocaleString("el-GR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Athens" }) : "—");
const KIND: Record<string, string> = { hotel: "Ξενοδοχείο", food: "Εστίαση", office: "Γραφεία", retail: "Κατάστημα", other: "Άλλο" };

/**
 * Η καρτέλα ενός αιτήματος: αριστερά η ανάγκη όπως τη δήλωσε ο πελάτης, δεξιά η δουλειά — προσφορά με επιλογές
 * και αιτήματα τιμής σε προμηθευτές.
 */
export default async function RfpCardPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("rfp.read");
  const { id } = await params;
  const data = await loadRfpCard(id);
  if (!data) notFound();
  const { rfp, spaces, lines, suppliers, owner } = data;
  const canWrite = can(user.permissions, "rfp.write");
  const c = rfp.customer;
  const who = c.company || `${c.firstName} ${c.lastName}`.trim();
  const tl = Array.isArray(rfp.timeline) ? (rfp.timeline as { at: string; status: string; note?: string; by?: string }[]) : [];
  const box = "grid content-start gap-2 rounded-2xl border border-eu-line bg-white p-4";

  return (
    <>
      <div className="grid gap-2">
        <Link href="/admin/rfp" className="inline-flex min-h-11 w-fit items-center gap-1.5 font-bold text-eu-blue text-[length:var(--fs-14)]"><ArrowLeft className="size-4" aria-hidden /> Αιτήματα προσφοράς</Link>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-28)]">{who}</h2>
          <span className={`rounded-full px-3 py-1 font-bold text-[length:var(--fs-14)] ${TONE[STATUS_TONE[rfp.status] ?? "mute"]}`}>{STATUS_LABEL[rfp.status] ?? rfp.status}</span>
          <span className="rounded-full bg-eu-surface px-3 py-1 font-bold text-eu-ink-2 text-[length:var(--fs-14)]">{KIND[rfp.projectKind] ?? rfp.projectKind}</span>
          {canWrite && <Owner id={rfp.id} owner={owner?.name ?? null} mine={rfp.ownerId === user.id} />}
        </div>
        <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">
          <span className="font-mono">{rfp.number}</span>{c.vatNumber ? ` · ΑΦΜ ${c.vatNumber}` : ""} · {totalUnits(spaces).toLocaleString("el-GR")} τεμάχια σε {spaces.length} χώρους · στάλθηκε {dt(rfp.submittedAt ?? rfp.createdAt)}
          {rfp.quotedAt ? ` · προσφορά ${dt(rfp.quotedAt)}` : ""}{rfp.seenAt ? ` · ο πελάτης την είδε ${dt(rfp.seenAt)}` : ""}
        </p>
        {canWrite && <StatusMove id={rfp.id} status={rfp.status} />}
      </div>

      <div className="grid items-start gap-4 @4xl:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="grid gap-4">
          <section data-help="need" className={box}>
            <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Η ανάγκη</h3>
            {spaces.map((s) => (
              <div key={s.id} className="grid gap-1 border-t border-eu-line-2 pt-2 first:border-0 first:pt-0">
                <p className="m-0 font-bold text-eu-ink text-[length:var(--fs-15)]">{s.name}{s.qty > 1 ? ` ×${s.qty}` : ""}</p>
                {Object.keys(s.facts).length > 0 && <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">{Object.entries(s.facts).map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>}
                <ul className="m-0 grid list-none gap-0.5 p-0 pl-3 text-eu-ink-2 text-[length:var(--fs-14)]">
                  {s.items.map((it) => (
                    <li key={it.id}>
                      {it.title}{it.qty > 1 ? ` ×${it.qty}` : ""}
                      {it.derived && <span className="ml-1 text-eu-blue">{it.derived}</span>}
                      {Object.values(it.answers).length > 0 && <span className="ml-1 text-eu-muted text-[length:var(--fs-13)]">{Object.values(it.answers).join(" · ")}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {rfp.note && <p className="m-0 border-t border-eu-line-2 pt-2 text-eu-ink-2 text-[length:var(--fs-14)]">«{rfp.note}»</p>}
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-eu-line-2 pt-2 text-[length:var(--fs-14)]">
              <dt className="text-eu-muted">Πότε</dt><dd className="m-0 text-eu-ink-2">{rfp.wantedBy ? new Date(rfp.wantedBy).toLocaleDateString("el-GR", { month: "long", year: "numeric" }) : "—"}</dd>
              <dt className="text-eu-muted">Τοποθέτηση</dt><dd className="m-0 text-eu-ink-2">{rfp.installation ?? "—"}</dd>
              <dt className="text-eu-muted">Προϋπολογισμός</dt><dd className="m-0 text-eu-ink-2">{rfp.budget ? `${Number(rfp.budget).toLocaleString("el-GR")} €` : "—"}</dd>
              <dt className="text-eu-muted">Τόπος</dt><dd className="m-0 text-eu-ink-2">{rfp.place ?? "—"}</dd>
            </dl>
          </section>

          <section data-help="customer" className={box}>
            <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Ο πελάτης</h3>
            <p className="m-0 text-eu-ink-2 text-[length:var(--fs-14)]">{`${c.firstName} ${c.lastName}`.trim()}{c.doy ? ` · ΔΟΥ ${c.doy}` : ""}</p>
            {c.email && <a href={`mailto:${c.email}`} className="inline-flex min-h-11 items-center gap-1.5 text-eu-blue text-[length:var(--fs-14)]"><Mail className="size-4" aria-hidden />{c.email}</a>}
            {(c.mobile || c.phone) && <a href={`tel:${c.mobile ?? c.phone}`} className="inline-flex min-h-11 items-center gap-1.5 text-eu-blue text-[length:var(--fs-14)]"><Phone className="size-4" aria-hidden />{c.mobile ?? c.phone}</a>}
            <Link href={`/admin/customers/${c.id}`} className="inline-flex min-h-11 items-center font-bold text-eu-blue text-[length:var(--fs-14)] underline">Καρτέλα πελάτη</Link>
          </section>

          <section data-help="timeline" className={box}>
            <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Πορεία</h3>
            <ul className="m-0 grid list-none gap-1 p-0 text-[length:var(--fs-13)]">
              {tl.length === 0 && <li className="text-eu-muted">—</li>}
              {[...tl].reverse().map((e, i) => (
                <li key={i} className="text-eu-ink-2">
                  <span className="text-eu-muted">{dt(new Date(e.at))}</span> · {STATUS_LABEL[e.status] ?? e.status}{e.note ? ` — ${e.note}` : ""}{e.by ? ` (${e.by})` : ""}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="grid gap-4">
          <QuotePanel id={rfp.id} lines={lines} canWrite={canWrite} sent={!!rfp.quotedAt} />
          <SupplierAsk id={rfp.id} suppliers={suppliers} asks={rfp.asks} lines={lines.map((l) => ({ dbId: l.dbId, label: l.label, qty: l.qty }))} canWrite={canWrite} />
        </div>
      </div>
    </>
  );
}
