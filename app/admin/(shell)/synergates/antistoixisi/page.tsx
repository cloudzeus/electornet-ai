import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { db } from "@/lib/db";
import { LinkDecision, MatchRunButton, type PendingLink } from "@/components/admin/partners/LinkDecision";
import { LiveStockGate } from "@/components/admin/partners/LiveStockGate";
import { AutoRestockControl } from "@/components/admin/partners/AutoRestockControl";
import { partnerReadiness } from "@/lib/partner-portal/stock-readiness";

export const metadata = { title: "Αντιστοίχιση κωδικών συνεργατών" };
export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = { auto: "αυτόματες", approved: "εγκεκριμένες", pending: "για έλεγχο", rejected: "εκτός καταλόγου" };

/** Ο κατάλογος του eshop (SoftOne) είναι ο κεντρικός πίνακας κωδικών· εδώ εγκρίνονται οι συσχετίσεις των συνεργατών. */
export default async function MatchingAdmin({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const user = await requirePermission("stores.partners.read");
  const canWrite = can(user.permissions, "stores.partners.write");
  const { p } = await searchParams;

  const [partners, counts] = await Promise.all([
    db.partner.findMany({ where: { connections: { some: {} } }, orderBy: { name: "asc" }, select: { id: true, name: true, code: true, liveStock: true, autoRestock: true } }),
    db.partnerProductLink.groupBy({ by: ["partnerId", "status"], _count: { _all: true } }),
  ]);
  const byPartner = new Map<string, Record<string, number>>();
  for (const c of counts) {
    const m = byPartner.get(c.partnerId) ?? {};
    m[c.status] = c._count._all;
    byPartner.set(c.partnerId, m);
  }
  const sorted = [...partners].sort((a, b) => (byPartner.get(b.id)?.pending ?? 0) - (byPartner.get(a.id)?.pending ?? 0));
  const sel = partners.find((x) => x.id === p) ?? sorted[0] ?? null;
  const selCounts = sel ? byPartner.get(sel.id) ?? {} : {};
  const avail = sel
    ? await db.storeAvailability.groupBy({ by: ["state"], where: { partnerId: sel.id }, _count: { _all: true } }).then((g) => ({
        products: g.reduce((a, x) => a + x._count._all, 0),
        out: g.find((x) => x.state === "out")?._count._all ?? 0,
      }))
    : { products: 0, out: 0 };
  const readiness = sel ? await partnerReadiness(sel.id) : null;
  const ruleCount = sel ? await db.restockRule.count({ where: { partnerId: sel.id, active: true } }) : 0;
  const pending: PendingLink[] = sel
    ? (await db.partnerProductLink.findMany({
        where: { partnerId: sel.id, status: "pending" },
        orderBy: [{ variantId: { sort: "desc", nulls: "last" } }, { createdAt: "asc" }],
        take: 200,
        select: { id: true, externalSku: true, ean: true, mpn: true, brand: true, title: true, variant: { select: { id: true, erpCode: true, product: { select: { title: true } } } } },
      })).map((l) => ({ id: l.id, externalSku: l.externalSku, ean: l.ean, mpn: l.mpn, brand: l.brand, title: l.title, suggestion: l.variant ? { variantId: l.variant.id, erpCode: l.variant.erpCode, title: l.variant.product.title } : null }))
    : [];

  return (
    <div className="grid gap-3 min-w-0">
      <Link href="/admin/synergates" className="inline-flex items-center gap-1 text-eu-blue font-bold text-[length:var(--fs-14)] hover:underline"><ChevronLeft className="size-4" aria-hidden /> Συνεργάτες</Link>
      <div className="min-w-0">
        <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-24)] leading-tight">Αντιστοίχιση κωδικών</h2>
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)] max-w-[75ch]">Ο κατάλογος του eshop (από το SoftOne) είναι ο κεντρικός πίνακας κωδικών. Η αντιστοίχιση δένει τους κωδικούς κάθε συνεργάτη με τα δικά μας προϊόντα: ό,τι ταιριάζει σίγουρα (EAN, κωδικός) περνά αυτόματα, τα υπόλοιπα εγκρίνονται εδώ. Χωρίς συσχέτιση, το απόθεμα του συνεργάτη δεν θα εμφανίζεται στο eshop.</p>
      </div>

      <nav data-help="match.partners" aria-label="Συνεργάτης" className="flex flex-wrap gap-2">
        {sorted.map((x) => {
          const on = sel?.id === x.id;
          const pend = byPartner.get(x.id)?.pending ?? 0;
          return (
            <Link key={x.id} href={`?p=${x.id}`} aria-current={on ? "page" : undefined} className={`inline-flex items-center gap-2 rounded-full px-3 min-h-11 text-[length:var(--fs-13)] font-bold border ${on ? "bg-eu-navy text-white border-eu-navy" : "border-eu-line text-eu-ink hover:border-eu-navy"}`}>
              {x.name}
              <span className={`rounded-full px-2 tabular-nums ${on ? "bg-white/20" : pend ? "bg-eu-yellow text-eu-navy" : "bg-eu-surface-2"}`}>{pend}</span>
            </Link>
          );
        })}
        {!sorted.length && <span className="text-eu-ink-3 text-[length:var(--fs-14)]">Κανένας συνεργάτης με σύνδεση αποθέματος.</span>}
      </nav>

      {sel && (
        <section data-help="match.run" className="rounded-xl border border-eu-line bg-white p-4 flex flex-wrap items-center justify-between gap-2">
          <p className="m-0 text-[length:var(--fs-14)]">
            <b>{sel.name}</b>
            <span className="text-eu-ink-3"> · {["auto", "approved", "pending", "rejected"].filter((s) => selCounts[s]).map((s) => `${selCounts[s]} ${STATUS_LABEL[s]}`).join(" · ") || "καμία συσχέτιση ακόμη — τρέξτε την αντιστοίχιση"}</span>
            {avail.products > 0 && <span className="block mt-1 text-eu-ink-3 text-[length:var(--fs-13)]">Διαθεσιμότητα στο eshop (σκιώδης, αόρατη στους πελάτες): {avail.products.toLocaleString("el-GR")} προϊόντα σε καταστήματα{avail.out ? ` · ${avail.out} εξαντλημένα` : ""}</span>}
          </p>
          {canWrite && <MatchRunButton partnerId={sel.id} />}
        </section>
      )}

      {sel && readiness && (
        <LiveStockGate
          partnerId={sel.id}
          live={sel.liveStock}
          canWrite={canWrite}
          r={{ matchPct: readiness.matchPct, matched: readiness.matched, resolvable: readiness.resolvable, lastSeen: readiness.lastSeen?.toISOString() ?? null, cleanStreak: readiness.cleanStreak, fails7d: readiness.fails7d, criteria: readiness.criteria, ready: readiness.ready }}
        />
      )}

      {sel && <AutoRestockControl partnerId={sel.id} mode={sel.autoRestock} rules={ruleCount} canWrite={canWrite} />}

      {sel && pending.length > 0 && (
        <section data-help="match.pending" className="rounded-xl border border-eu-line bg-white min-w-0" aria-label="Για έλεγχο">
          <h3 className="m-0 px-4 pt-3 pb-1 font-heading text-[length:var(--fs-16)]">Για έλεγχο ({(selCounts.pending ?? 0).toLocaleString("el-GR")})</h3>
          <ul className="m-0 p-0 list-none divide-y divide-eu-line">
            {pending.map((l) => <LinkDecision key={l.id} link={l} canWrite={canWrite} />)}
          </ul>
        </section>
      )}
      {sel && !pending.length && (selCounts.pending ?? 0) === 0 && (byPartner.get(sel.id) ? <p className="m-0 rounded-xl border border-eu-line bg-white p-4 text-eu-ink-3 text-[length:var(--fs-14)]">Τίποτα για έλεγχο — όλες οι συσχετίσεις έχουν κριθεί.</p> : null)}
    </div>
  );
}
