import Link from "next/link";
import { Search } from "lucide-react";
import { requirePermission } from "@/lib/rbac/guard";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/rfp/core";
import { eur } from "@/lib/rfp/quote";
import { isView, loadRfpQueue, PER_PAGE, VIEWS, type RfpRow, type View } from "@/lib/rfp/queue";

export const metadata = { title: "Αιτήματα προσφοράς" };
export const dynamic = "force-dynamic";

type SP = { view?: string; q?: string; owner?: string; page?: string };

const TONE: Record<string, string> = { warn: "bg-eu-amber/10 text-eu-amber", ok: "bg-eu-green/10 text-eu-green", mute: "bg-eu-surface text-eu-muted" };
const ago = (d: Date) => {
  const h = Math.round((Date.now() - d.getTime()) / 3600000);
  return h < 1 ? "μόλις τώρα" : h < 24 ? `πριν ${h} ώρ.` : `πριν ${Math.round(h / 24)} ημ.`;
};

/**
 * Η ουρά των αιτημάτων προσφοράς: ένας πίνακας με σειρά προτεραιότητας (νεότερο πρώτα), χωρίς πλακέτες
 * μετρητών. Κάθε γραμμή ανοίγει την καρτέλα, όπου φτιάχνεται η προσφορά και ζητιούνται τιμές προμηθευτών.
 */
export default async function RfpQueuePage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("rfp.read");
  const sp = await searchParams;
  const view: View = isView(sp.view) ? sp.view : "open";
  const page = Math.max(1, Number(sp.page) || 1);
  const data = await loadRfpQueue({ view, q: sp.q?.trim() || undefined, owner: sp.owner || undefined, page });
  const qs = (patch: Partial<SP>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ view, q: sp.q, owner: sp.owner, ...patch })) if (v && !(k === "view" && v === "open")) p.set(k, String(v));
    const s = p.toString();
    return `/admin/rfp${s ? `?${s}` : ""}`;
  };
  const pages = Math.max(1, Math.ceil(data.total / PER_PAGE));
  const field = "rounded-lg border border-eu-line bg-white px-3 min-h-11 text-[length:var(--fs-14)] w-full";
  const label = "grid gap-1 text-[length:var(--fs-13)] font-bold text-eu-ink-2";

  return (
    <>
      <div>
        <div className="font-extrabold text-eu-blue text-[length:var(--fs-13)] tracking-wide uppercase">Πωλήσεις & πελάτες</div>
        <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-28)]">Αιτήματα προσφοράς</h2>
        <p className="m-0 mt-1 max-w-[80ch] text-eu-ink-3 text-[length:var(--fs-15)]">
          Τι ζητούν οι επαγγελματίες πελάτες, με τη σειρά που ήρθε. Άνοιξε ένα αίτημα για να φτιάξεις την προσφορά, να ζητήσεις τιμή από προμηθευτή και να τη στείλεις.
        </p>
      </div>

      <nav data-help="views" aria-label="Προβολές" className="flex flex-wrap gap-1.5">
        {VIEWS.map((v) => {
          const on = v.key === view;
          return (
            <Link key={v.key} href={qs({ view: v.key, page: undefined })} aria-current={on ? "page" : undefined}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 font-bold text-[length:var(--fs-14)] ${on ? "border-eu-navy bg-eu-navy text-white" : "border-eu-line bg-white text-eu-ink-2 hover:border-eu-blue"}`}>
              {v.label}
              <span className={`rounded-full px-1.5 text-[length:var(--fs-13)] tabular-nums ${on ? "bg-white/20" : "bg-eu-surface"}`}>{data.count[v.key].toLocaleString("el-GR")}</span>
            </Link>
          );
        })}
      </nav>

      <form data-help="filters" method="get" action="/admin/rfp" className="grid grid-cols-1 items-end gap-3 rounded-2xl border border-eu-line bg-white p-3 @xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
        {view !== "open" && <input type="hidden" name="view" value={view} />}
        <label className={label}>
          Αναζήτηση
          <span className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-eu-muted" aria-hidden />
            <input name="q" defaultValue={sp.q ?? ""} placeholder="ΠΡ-…, επωνυμία, ΑΦΜ, email, τόπος" className={`${field} pl-9`} />
          </span>
        </label>
        <label className={label}>
          Χειριστής
          <select name="owner" defaultValue={sp.owner ?? ""} className={field}>
            <option value="">Όλοι</option>
            <option value="none">Χωρίς χειριστή</option>
            {data.owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
        <div className="flex gap-2">
          <button type="submit" className="min-h-11 rounded-full bg-eu-navy px-5 font-bold text-white text-[length:var(--fs-14)]">Εφαρμογή</button>
          {(sp.q || sp.owner) && <Link href={qs({ q: undefined, owner: undefined, page: undefined })} className="inline-flex min-h-11 items-center rounded-full border border-eu-line px-4 font-bold text-eu-ink-2 text-[length:var(--fs-14)]">Καθαρισμός</Link>}
        </div>
      </form>

      <section data-help="list" aria-label="Αιτήματα" className="overflow-hidden rounded-2xl border border-eu-line bg-white">
        <div className="hidden grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_140px_minmax(0,1fr)_150px] gap-3 bg-eu-surface px-4 py-2 font-bold text-eu-muted text-[length:var(--fs-13)] @5xl:grid">
          <span>Πελάτης / έργο</span><span>Τι ζητά</span><span>Εκτίμηση</span><span>Κατάσταση</span><span>Χειριστής</span>
        </div>
        <ul className="m-0 list-none divide-y divide-eu-line p-0">
          {data.rows.map((r) => <Row key={r.id} r={r} />)}
          {!data.rows.length && <li className="p-6 text-eu-muted text-[length:var(--fs-15)]">Κανένα αίτημα σε αυτή την προβολή.</li>}
        </ul>
      </section>

      {pages > 1 && (
        <nav aria-label="Σελίδες" className="flex flex-wrap items-center gap-2 text-[length:var(--fs-14)]">
          {page > 1 && <Link href={qs({ page: String(page - 1) })} className="inline-flex min-h-11 items-center rounded-full border border-eu-line px-4 font-bold">← Προηγούμενη</Link>}
          <span className="text-eu-muted">Σελίδα {page} από {pages} · {data.total.toLocaleString("el-GR")} αιτήματα</span>
          {page < pages && <Link href={qs({ page: String(page + 1) })} className="inline-flex min-h-11 items-center rounded-full border border-eu-line px-4 font-bold">Επόμενη →</Link>}
        </nav>
      )}
    </>
  );
}

function Row({ r }: { r: RfpRow }) {
  const who = r.customer.company || `${r.customer.firstName} ${r.customer.lastName}`.trim() || "—";
  return (
    <li>
      <Link href={`/admin/rfp/${r.id}`} className="grid grid-cols-1 gap-x-3 gap-y-1 px-4 py-3 text-[length:var(--fs-14)] hover:bg-eu-surface/60 @md:grid-cols-2 @5xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1.4fr)_140px_minmax(0,1fr)_150px]">
        <span className="min-w-0">
          <span className="font-bold text-eu-ink">{who}</span>
          {r.title && <span className="block truncate text-eu-ink-2">{r.title}{r.place ? ` · ${r.place}` : ""}</span>}
          <span className="block text-eu-muted text-[length:var(--fs-13)]">
            <span className="font-mono">{r.number}</span> · {ago(r.submittedAt ?? r.createdAt)}{!r.seen && r.open ? " · αδιάβαστο" : ""}
          </span>
        </span>
        <span className="min-w-0 text-eu-ink-2">
          {r.units.toLocaleString("el-GR")} τεμάχια σε {r.spaces} {r.spaces === 1 ? "χώρο" : "χώρους"}
          {r.status === "needs-info" && <span className="block font-bold text-eu-amber text-[length:var(--fs-13)]">λείπουν στοιχεία</span>}
          {r.asks > 0 && <span className="block text-eu-muted text-[length:var(--fs-13)]">{r.asks} {r.asks === 1 ? "αίτημα" : "αιτήματα"} σε προμηθευτές</span>}
        </span>
        <span className="min-w-0 font-mono tabular-nums text-eu-ink">
          {r.estimate > 0 ? eur(r.estimate) : <span className="text-eu-muted">—</span>}
          <span className="block font-sans text-eu-muted text-[length:var(--fs-13)]">εκτίμηση λιανικής</span>
        </span>
        <span className="min-w-0">
          <span className={`inline-block rounded-full px-2.5 py-0.5 font-bold text-[length:var(--fs-13)] ${TONE[STATUS_TONE[r.status] ?? "mute"]}`}>{STATUS_LABEL[r.status] ?? r.status}</span>
          {r.quoteLines > 0 && <span className="block text-eu-muted text-[length:var(--fs-13)]">{r.quoteLines} γραμμές προσφοράς</span>}
        </span>
        <span className="min-w-0 text-eu-ink-2">{r.owner ?? <span className="text-eu-muted">Χωρίς χειριστή</span>}</span>
      </Link>
    </li>
  );
}
