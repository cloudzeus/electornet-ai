import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { CUSTOMER_STATUS_LABEL, isOpenRfp } from "@/lib/rfp/core";
import { NOT_B2B, requireB2b, SHOWN_TO_CUSTOMER } from "@/lib/rfp/store";
import { parseSpaces, totalUnits } from "@/lib/rfp/types";

export const metadata: Metadata = {
  title: "Τα αιτήματα προσφοράς μου",
  // Δεν ανακοινώθηκε ακόμη: καμία σύνδεση από το site, εκτός sitemap, εκτός μηχανών αναζήτησης.
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const dt = (d: Date) => d.toLocaleDateString("el-GR", { day: "numeric", month: "long", year: "numeric" });

export default async function ProsforesPage() {
  const me = await requireB2b();
  if (!me) return (
    <div className="eu-container"><div className="eu-canvas eu-gutter grid max-w-[38rem] gap-4 py-12">
      <h1 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-28)]">Προσφορές για επαγγελματίες</h1>
      <p className="m-0 text-eu-ink-3 text-[length:var(--fs-16)]">{NOT_B2B}</p>
      <Link href="/epaggelmaties" className="inline-flex min-h-11 w-fit items-center rounded-xl bg-eu-blue px-5 font-bold text-white text-[length:var(--fs-15)]">Λογαριασμός χονδρικής</Link>
    </div></div>
  );

  const rows = await db.rfp.findMany({
    where: { customerId: me.id, status: { not: "cancelled" } },
    orderBy: { createdAt: "desc" }, take: 50,
    select: { id: true, number: true, title: true, place: true, status: true, createdAt: true, submittedAt: true, spaces: true },
  });

  return (
    <div className="eu-container">
      <div className="eu-canvas eu-gutter grid max-w-[52rem] gap-5 py-10">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-28)]">Τα αιτήματά μου</h1>
          <Link href="/epaggelmaties/prosfora" className="ml-auto inline-flex min-h-11 items-center rounded-xl bg-eu-navy px-5 font-bold text-white text-[length:var(--fs-15)]">Νέο αίτημα</Link>
        </div>

        {rows.length === 0 ? (
          <p className="m-0 rounded-2xl border border-eu-line bg-white p-6 text-eu-ink-3 text-[length:var(--fs-16)]">
            Δεν έχετε στείλει ακόμη αίτημα. Περιγράψτε τι θέλετε να εξοπλίσετε και θα σας στείλουμε προσφορά με επιλογές σε 1–2 εργάσιμες.
          </p>
        ) : (
          <ul className="m-0 grid list-none gap-px overflow-hidden rounded-2xl border border-eu-line bg-eu-line-2 p-0">
            {rows.map((r) => {
              const units = totalUnits(parseSpaces(r.spaces));
              const ready = SHOWN_TO_CUSTOMER.includes(r.status);
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-white px-4 py-3">
                  <div className="min-w-0">
                    <p className="m-0 font-bold text-eu-ink text-[length:var(--fs-16)]">{r.title || "Αίτημα προσφοράς"}</p>
                    <p className="m-0 text-eu-muted text-[length:var(--fs-14)]">
                      {[r.status === "draft" ? "πρόχειρο" : r.number, r.place, `${units} τεμάχια`, dt(r.submittedAt ?? r.createdAt)].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <span className={`ml-auto font-bold text-[length:var(--fs-14)] ${ready ? "text-eu-green" : isOpenRfp(r.status) ? "text-eu-amber" : "text-eu-muted"}`}>
                    {CUSTOMER_STATUS_LABEL[r.status] ?? r.status}
                  </span>
                  {r.status === "draft" ? (
                    <Link href="/epaggelmaties/prosfora" className="inline-flex min-h-11 items-center font-bold text-eu-blue text-[length:var(--fs-15)] underline">Συνεχίστε</Link>
                  ) : ready ? (
                    <Link href={`/epaggelmaties/prosfores/${encodeURIComponent(r.number)}`} className="inline-flex min-h-11 items-center font-bold text-eu-blue text-[length:var(--fs-15)] underline">Δείτε την προσφορά</Link>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
