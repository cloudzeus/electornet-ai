import Link from "next/link";
import { Boxes, PackagePlus, Search } from "lucide-react";
import { db } from "@/lib/db";
import { requirePortalUser, portalBase } from "@/lib/partner-portal/session";
import { connTypeInfo } from "@/lib/partner-portal/connection-types";
import { engine, engineConfigured, type StockPage } from "@/lib/b2b-engine/client";
import { modeOf, OPEN_RESTOCK, restockStatusOf } from "@/lib/partner-portal/restock-model";
import { StockRefill, type RefillItem } from "@/components/synergaton/StockRefill";
import { ago, Badge, btn, Callout, Card, CardHead, Empty, PageHead } from "@/components/synergaton/ui";

export const metadata = { title: "Το απόθεμά σας" };

const PAGE = 50;
const LOW = 2;

function Stat({ label, value, tone }: { label: string; value: string; tone?: "bad" | "warn" }) {
  return (
    <div className="rounded-2xl border border-eu-line bg-white px-4 py-3 grid gap-0.5">
      <span className="text-eu-ink-3 text-[length:var(--fs-13)]">{label}</span>
      <b className={`tabular-nums text-[length:var(--fs-22)] font-heading ${tone === "bad" ? "text-[#b3261e]" : tone === "warn" ? "text-[#8a5a00]" : ""}`}>{value}</b>
    </div>
  );
}

export default async function StockOverviewPage({ searchParams }: { searchParams: Promise<{ q?: string; o?: string; c?: string }> }) {
  const u = await requirePortalUser();
  const base = await portalBase();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const offset = Math.max(0, Number(sp.o) || 0);

  const head = <PageHead eyebrow="Απόθεμα" title="Το απόθεμά σας" sub="Η εικόνα που έχει η Euronics για το απόθεμά σας, όπως τη διαβάσαμε από τη σύνδεσή σας." />;
  if (!engineConfigured()) return <div className="grid gap-5">{head}<Callout tone="warn" title="Η μηχανή αποθέματος δεν είναι ρυθμισμένη σε αυτό το περιβάλλον" /></div>;

  const conns = await db.partnerConnection.findMany({ where: { partnerId: u.partner.id }, orderBy: [{ active: "desc" }, { lastOkAt: { sort: "desc", nulls: "last" } }] });
  let conn = conns.find((x) => x.id === sp.c) ?? null;
  let stock: { ok: true; data: StockPage } | { ok: false; error: string } | null = null;
  if (conn) {
    stock = await engine.stock(conn.id, { q, limit: PAGE, offset });
  } else {
    for (const x of conns) {
      const s = await engine.stock(x.id, { q, limit: PAGE, offset });
      if (s.ok && s.data.totals.products > 0) { conn = x; stock = s; break; }
      if (s.ok && !stock) { conn = x; stock = s; } // κράτα την πρώτη που απαντά, μήπως δεν έχει καμία δεδομένα
    }
  }
  if (!conn || !stock) {
    return (
      <div className="grid gap-5">{head}
        {conns.length > 0
          ? <Callout tone="bad" title="Δεν υπάρχει επικοινωνία με τη μηχανή αποθέματος">Δοκιμάστε ξανά σε λίγο.</Callout>
          : <Empty icon={Boxes} title="Δεν υπάρχει ακόμη σύνδεση αποθέματος">Μόλις συνδέσετε το απόθεμά σας, θα βλέπετε εδώ τι έχει διαβάσει η Euronics.</Empty>}
      </div>
    );
  }
  if (!stock.ok) return <div className="grid gap-5">{head}<Callout tone="bad" title="Δεν υπάρχει επικοινωνία με τη μηχανή αποθέματος">{stock.error}</Callout></div>;

  const { rows, matched, totals } = stock.data;
  const stores = await db.store.findMany({ where: { partnerId: u.partner.id }, select: { id: true, name: true, city: true } });
  const storeName = new Map(stores.map((s) => [s.id, s.name]));
  const info = connTypeInfo(conn.type);

  // Αναπλήρωση (manual τρόπος): τα λίγα/εξαντλημένα, αντιστοιχισμένα στον κατάλογο της Euronics
  let refill: { items: RefillItem[]; unmatched: number; open: { id: string; number: string; statusLabel: string; statusTone: "good" | "bad" | "warn" | "info" | "neutral"; canCancel: boolean; canConfirm: boolean } | null } | null = null;
  if (conn.type === "manual" && totals.products > 0) {
    const lowRes = await engine.stock(conn.id, { limit: 200 }); // ταξινομημένα με τα μηδενικά πρώτα
    const low = lowRes.ok ? lowRes.data.rows.filter((r) => r.qty <= LOW) : [];
    const skus = [...new Set(low.map((r) => r.externalSku))];
    const eans = [...new Set(low.map((r) => r.ean).filter((x): x is string => !!x))];
    // πρώτα οι εγκεκριμένες συσχετίσεις (PartnerProductLink), μετά ζωντανό ταίριασμα EAN/κωδικού για ό,τι δεν έχει κριθεί
    const [links, byCode, byEan] = await Promise.all([
      skus.length ? db.partnerProductLink.findMany({ where: { partnerId: u.partner.id, externalSku: { in: skus }, status: { in: ["auto", "approved", "rejected"] } }, select: { externalSku: true, status: true, variant: { select: { id: true, erpCode: true, product: { select: { title: true } } } } } }) : [],
      skus.length ? db.variant.findMany({ where: { erpCode: { in: skus } }, select: { id: true, erpCode: true, product: { select: { title: true } } } }) : [],
      eans.length ? db.product.findMany({ where: { ean: { in: eans } }, select: { ean: true, title: true, variants: { select: { id: true, erpCode: true } } } }) : [],
    ]);
    const linkMap = new Map(links.map((l) => [l.externalSku, l]));
    const codeMap = new Map(byCode.map((v) => [v.erpCode, { variantId: v.id, erpCode: v.erpCode, title: v.product.title }]));
    const eanMap = new Map(byEan.filter((p) => p.variants.length === 1).map((p) => [p.ean!, { variantId: p.variants[0].id, erpCode: p.variants[0].erpCode, title: p.title }]));
    const items: RefillItem[] = [];
    const seen = new Set<string>();
    let unmatched = 0;
    for (const r of low) {
      const link = linkMap.get(r.externalSku);
      if (link?.status === "rejected") continue; // κρίθηκε «δεν υπάρχει στον κατάλογο»
      const m = link?.variant
        ? { variantId: link.variant.id, erpCode: link.variant.erpCode, title: link.variant.product.title }
        : codeMap.get(r.externalSku) ?? (r.ean ? eanMap.get(r.ean) : undefined);
      if (!m) { unmatched++; continue; }
      if (seen.has(m.variantId)) continue;
      seen.add(m.variantId);
      items.push({ ...m, stockQty: r.qty, suggested: Math.max(1, LOW - r.qty) });
    }
    const o = await db.partnerRestock.findFirst({ where: { partnerId: u.partner.id, orderId: null, status: { in: OPEN_RESTOCK } }, select: { id: true, number: true, status: true, shipMode: true, approvedMode: true } });
    const st = o ? restockStatusOf(o.status, modeOf(o)) : null;
    refill = { items, unmatched, open: o && st ? { id: o.id, number: o.number, statusLabel: st.label, statusTone: st.tone, canCancel: o.status === "requested", canConfirm: o.status === "proposed" } : null };
  }

  return (
    <div className="grid gap-5 min-w-0">
      {head}
      {conns.length > 1 && (
        <p className="m-0 flex flex-wrap items-center gap-2 text-[length:var(--fs-13)] text-eu-ink-3">
          Σύνδεση:
          {conns.map((x) => {
            const on = x.id === conn!.id;
            return <Link key={x.id} href={`${base}/apothema?c=${x.id}`} aria-current={on ? "true" : undefined} className={`rounded-full border px-3 py-1.5 min-h-8 inline-flex items-center ${on ? "border-eu-navy bg-eu-chip font-bold text-eu-ink" : "border-eu-line bg-white hover:border-eu-navy"}`}>{x.label ?? connTypeInfo(x.type)?.title ?? x.type}</Link>;
          })}
        </p>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" data-help="portal.stock-summary">
        <Stat label="Προϊόντα" value={totals.products.toLocaleString("el-GR")} />
        <Stat label="Εξαντλημένα" value={totals.zero.toLocaleString("el-GR")} tone={totals.zero > 0 ? "bad" : undefined} />
        <Stat label={`Λίγο απόθεμα (1–${LOW})`} value={totals.low.toLocaleString("el-GR")} tone={totals.low > 0 ? "warn" : undefined} />
        <Stat label="Τελευταία ενημέρωση" value={totals.lastSeen ? ago(totals.lastSeen) : "—"} />
      </div>

      {refill && (
        <Card data-help="portal.stock-refill">
          <CardHead icon={PackagePlus} title="Αναπλήρωση από την Euronics" sub="Πριν στείλετε αίτημα, δείτε τι τελειώνει: τα εξαντλημένα και τα λίγα είναι ήδη επιλεγμένα." />
          <div className="px-4 sm:px-5 pb-4 grid gap-3">
            {refill.items.length === 0 && !refill.open
              ? <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{totals.zero + totals.low === 0 ? "Όλα τα προϊόντα σας έχουν αρκετό απόθεμα — δεν χρειάζεται αναπλήρωση." : "Τα προϊόντα που τελειώνουν δεν αντιστοιχίζονται ακόμη στον κατάλογο της Euronics (κωδικός ή EAN). Στείλτε αίτημα από μια παραγγελία σας, ή μιλήστε μαζί μας."}</p>
              : <StockRefill items={refill.items} open={refill.open} />}
            {refill.items.length > 0 && refill.unmatched > 0 && <p className="m-0 text-eu-ink-3 text-[length:var(--fs-12)]">{refill.unmatched} προϊόντα που τελειώνουν δεν αντιστοιχίζονται ακόμη στον κατάλογο της Euronics και δεν φαίνονται εδώ.</p>}
          </div>
        </Card>
      )}

      <Card data-help="portal.stock-list">
        <CardHead
          icon={Boxes}
          title="Προϊόντα"
          sub={<>Όπως τα διαβάσαμε από τη σύνδεση «{conn.label ?? info?.title ?? conn.type}».</>}
          action={
            <form action={`${base}/apothema`} className="flex gap-2 items-center">
              {conns.length > 1 && <input type="hidden" name="c" value={conn.id} />}
              <input name="q" defaultValue={q} placeholder="Κωδικός, EAN ή όνομα" aria-label="Αναζήτηση προϊόντος" className="min-h-11 w-44 sm:w-56 rounded-full border-2 border-eu-line bg-white px-4 text-[length:var(--fs-14)] outline-none focus:border-eu-blue" />
              <button type="submit" className={btn("secondary", "sm")}><Search className="size-4" aria-hidden /> Αναζήτηση</button>
            </form>
          }
        />
        {rows.length === 0 ? (
          <p className="m-0 px-4 sm:px-5 pb-4 text-eu-ink-3 text-[length:var(--fs-14)]">{q ? <>Τίποτα για «{q}». <Link href={`${base}/apothema${conns.length > 1 ? `?c=${conn.id}` : ""}`} className="font-bold text-eu-blue hover:underline">Καθαρισμός</Link></> : "Δεν έχουμε διαβάσει ακόμη προϊόντα από αυτή τη σύνδεση."}</p>
        ) : (
          <ul className="m-0 p-0 list-none divide-y divide-eu-line">
            {rows.map((r) => (
              <li key={`${r.externalSku}|${r.locationRef}`} className="px-4 sm:px-5 py-2.5 grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-center text-[length:var(--fs-14)]">
                <span className="min-w-0">
                  <b className="block break-words">{r.title ?? r.externalSku}</b>
                  <span className="text-eu-ink-3 text-[length:var(--fs-12)]">Κωδ. {r.externalSku}{r.ean ? ` · EAN ${r.ean}` : ""}{r.storeId ? ` · ${storeName.get(r.storeId) ?? "κατάστημα"}` : ""}</span>
                </span>
                <span className="text-right tabular-nums">
                  {r.qty === 0 ? <Badge tone="bad">Εξαντλημένο</Badge> : r.qty <= LOW ? <Badge tone="warn">{r.qty} τεμ.</Badge> : <Badge tone="neutral" icon={false}>{r.qty.toLocaleString("el-GR")} τεμ.</Badge>}
                </span>
              </li>
            ))}
          </ul>
        )}
        {matched > PAGE && (
          <p className="m-0 px-4 sm:px-5 py-3 border-t border-eu-line flex items-center justify-between gap-2 text-[length:var(--fs-13)] text-eu-ink-3">
            <span>{offset + 1}–{Math.min(offset + PAGE, matched)} από {matched.toLocaleString("el-GR")}</span>
            <span className="flex gap-2">
              {offset > 0 && <Link href={`${base}/apothema?${new URLSearchParams({ ...(q ? { q } : {}), ...(conns.length > 1 ? { c: conn.id } : {}), o: String(Math.max(0, offset - PAGE)) })}`} className="font-bold text-eu-blue hover:underline">Προηγούμενα</Link>}
              {offset + PAGE < matched && <Link href={`${base}/apothema?${new URLSearchParams({ ...(q ? { q } : {}), ...(conns.length > 1 ? { c: conn.id } : {}), o: String(offset + PAGE) })}`} className="font-bold text-eu-blue hover:underline">Επόμενα</Link>}
            </span>
          </p>
        )}
      </Card>
    </div>
  );
}
