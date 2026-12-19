import Link from "next/link";
import { CircleCheck, CircleDashed, Hourglass, Inbox, Plus, type LucideIcon } from "lucide-react";
import { Board } from "@/components/admin/promithies/Board";
import { Head, ModeBanner, small, Tabs, when } from "@/components/admin/promithies/ui";
import { btn, focusRing, Meter } from "@/components/synergaton/ui";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/guard";
import { loadBoard, loadProjectAsks, type BoardRow } from "@/lib/suppliers/board";
import { mailMode } from "@/lib/suppliers/mail";

export const metadata = { title: "Ποιος έστειλε · Προμήθειες" };
export const dynamic = "force-dynamic";

const VIEWS: { key: string; label: string; hint: string; icon: LucideIcon; tone: string; has: (r: BoardRow) => boolean }[] = [
  { key: "emas", label: "Περιμένουν εμάς", hint: "Έστειλαν, έγραψαν ή θέλουν τηλέφωνο", icon: Inbox, tone: "text-[#8a5a0f]", has: (r) => r.turn === "us" },
  { key: "kleista", label: "Δεν το άνοιξαν", hint: "Πήραν το email, δεν μπήκαν", icon: CircleDashed, tone: "text-eu-blue", has: (r) => r.turn === "supplier" && r.status === "sent" },
  { key: "arxeio", label: "Περιμένουμε αρχείο", hint: "Μπήκαν, δεν υπέβαλαν ακόμη", icon: Hourglass, tone: "text-eu-blue", has: (r) => r.turn === "supplier" && r.status !== "sent" },
  { key: "etoima", label: "Ολοκληρώθηκαν", hint: "Δεν θέλουν τίποτα", icon: CircleCheck, tone: "text-eu-green", has: (r) => r.status === "done" },
];

/** Πίνακας παρακολούθησης: ποιος έχει σειρά, πού σταματούν οι προμηθευτές, υπενθύμιση σε έναν ή πολλούς. */
export default async function SuppliersBoardPage({ searchParams }: { searchParams: Promise<{ view?: string; tab?: string }> }) {
  const user = await requirePermission("suppliers.read");
  const sp = await searchParams;
  const canWrite = can(user.permissions, "suppliers.write"), canSettings = can(user.permissions, "settings.read");
  const head = <Head title="Ποιος έστειλε" sub="Τι ζητήσαμε από κάθε προμηθευτή, ποιος απάντησε και ποιος έχει τώρα σειρά." action={canWrite && <Link href="/admin/promithies/neo" className={btn("brand")}><Plus className="size-5" aria-hidden />Νέο αίτημα</Link>} />;
  if (sp.tab === "erga") return <>{head}<Tabs on="erga" /><ProjectAsks /></>;

  const [rows, mode] = await Promise.all([loadBoard(), mailMode()]);
  const view = VIEWS.find((v) => v.key === sp.view);
  const shown = rows.filter((r) => (view ? view.has(r) : r.status !== "cancelled" && r.status !== "done")).sort((a, b) => Number(b.turn === "us") - Number(a.turn === "us") || a.dueAt.getTime() - b.dueAt.getTime());
  return (
    <div className="eu-dense grid min-w-0 content-start gap-4">
      {head}
      <ModeBanner mode={mode} canSettings={canSettings} />
      <Tabs on="katalogos" />
      {!rows.length ? <FirstTime canWrite={canWrite} /> : (
        <>
          <nav data-help="suppliers.views" aria-label="Προβολές" className="grid gap-3 @xl:grid-cols-2 @5xl:grid-cols-4">
            {VIEWS.map((v) => {
              const on = v.key === view?.key, n = rows.filter(v.has).length;
              return (
                <Link key={v.key} href={on ? "/admin/promithies" : `/admin/promithies?view=${v.key}`} aria-current={on ? "page" : undefined} className={`grid grid-cols-[auto_1fr] items-center gap-x-3 rounded-2xl border-2 bg-white p-4 transition-colors duration-150 hover:border-eu-blue ${focusRing} ${on ? "border-eu-blue" : "border-eu-line"}`}>
                  <span className="font-heading font-bold text-eu-ink text-[length:var(--fs-32)] leading-none tabular-nums">{n}</span>
                  <span className="min-w-0"><span className="flex items-center gap-1.5 font-bold text-eu-ink text-[length:var(--fs-15)]"><v.icon className={`size-4 shrink-0 ${v.tone}`} aria-hidden />{v.label}</span><span className={`block ${small}`}>{v.hint}</span></span>
                </Link>
              );
            })}
          </nav>
          <Funnel rows={rows} />
          {view && <p className={`m-0 ${small}`}>Βλέπεις μόνο «{view.label}». <Link href="/admin/promithies" className="font-bold text-eu-blue underline">Όλα τα ανοιχτά</Link></p>}
          <Board rows={shown} canWrite={canWrite} now={new Date().getTime()} />
        </>
      )}
    </div>
  );
}

/** Πόσοι φτάνουν σε κάθε βήμα, και σε ποιο χάνονται οι περισσότεροι. */
function Funnel({ rows }: { rows: BoardRow[] }) {
  const since = new Date().getTime() - 90 * 864e5;
  const sent = rows.filter((r) => r.sentAt && r.status !== "cancelled" && r.sentAt.getTime() > since);
  if (sent.length < 3) return null; // με ένα-δύο αιτήματα ο πίνακας λέει τα ίδια
  const steps = [
    { label: "Πήραν το αίτημα", n: sent.length, lost: "" },
    { label: "Μπήκαν στη σελίδα", n: sent.filter((r) => r.openedAt || r.submittedAt).length, lost: "δεν ανοίγουν το αίτημα. Δες αν το email πάει στον σωστό άνθρωπο." },
    { label: "Υπέβαλαν", n: sent.filter((r) => r.submittedAt).length, lost: "μπαίνουν και δεν στέλνουν αρχείο. Ένα μήνυμα ή ένα τηλεφώνημα βοηθά περισσότερο από υπενθύμιση." },
    { label: "Ολοκληρώθηκαν", n: sent.filter((r) => r.status === "done").length, lost: "έχουν στείλει και περιμένουν εμάς." },
  ];
  const drops = steps.slice(1).map((s, i) => ({ ...s, drop: steps[i].n - s.n })).sort((a, b) => b.drop - a.drop);
  return (
    <section data-help="suppliers.funnel" className="grid gap-3 rounded-2xl border border-eu-line bg-white p-4">
      <div><h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-17)]">Πού σταματούν οι προμηθευτές</h3>
        <p className={`m-0 ${small}`}>{drops[0].drop > 0 ? `Οι περισσότεροι (${drops[0].drop}) ${drops[0].lost}` : "Κανείς δεν έμεινε πίσω."} Αιτήματα των τελευταίων 90 ημερών.</p></div>
      <dl className="m-0 grid max-w-3xl gap-2">
        {steps.map((s) => (
          <div key={s.label} className="grid grid-cols-[10rem_minmax(0,1fr)_6rem] items-center gap-3 text-[length:var(--fs-14)]">
            <dt className="text-eu-ink-2">{s.label}</dt>
            <dd className="m-0"><Meter value={s.n} max={sent.length} tone="blue" label={`${s.label}: ${s.n} από ${sent.length}`} /></dd>
            <dd className="m-0 font-bold text-eu-ink tabular-nums">{s.n} <span className="font-normal text-eu-muted">({Math.round((s.n / sent.length) * 100)}%)</span></dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function FirstTime({ canWrite }: { canWrite: boolean }) {
  const steps = [["Διαλέγεις τι χρειάζεσαι", "Τιμοκατάλογο, φωτογραφίες ή στοιχεία. Το σύστημα ξέρει τι λείπει από κάθε προμηθευτή."], ["Φεύγει email στον καθέναν", "Με τους δικούς του αριθμούς και σύνδεσμο για τη σελίδα του."], ["Βλέπεις ποιος έστειλε", "Όποιος αργεί παίρνει υπενθύμιση. Όποιος δεν απαντά, σου λέμε να τον πάρεις τηλέφωνο."]];
  return (
    <section className="grid gap-5 rounded-2xl border border-eu-line bg-white p-6">
      <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-20)]">Δεν έχει σταλεί ακόμη αίτημα</h3>
      <ol className="m-0 grid list-none gap-4 p-0 @3xl:grid-cols-3">{steps.map(([t, d], i) => <li key={t} className="grid grid-cols-[auto_1fr] gap-3"><span className="grid size-9 place-items-center rounded-full bg-eu-chip font-bold text-eu-blue text-[length:var(--fs-15)]">{i + 1}</span><span><b className="block text-eu-ink text-[length:var(--fs-15)]">{t}</b><span className={small}>{d}</span></span></li>)}</ol>
      {canWrite && <div><Link href="/admin/promithies/neo" className={btn("primary")}>Στείλε το πρώτο αίτημα</Link></div>}
    </section>
  );
}

const ASK: Record<string, string> = { sent: "Περιμένουμε τιμή", replied: "Απάντησε", declined: "Αρνήθηκε", expired: "Δεν απάντησε" };
async function ProjectAsks() {
  const asks = await loadProjectAsks();
  return (
    <section data-help="suppliers.projects" className="grid gap-3">
      <p className={`m-0 max-w-[72ch] ${small}`}>Τιμές που ζητήθηκαν για συγκεκριμένα έργα επαγγελματιών. Στέλνονται και απαντιούνται από την καρτέλα του έργου, εδώ τις βλέπεις μαζί.</p>
      <ul className="m-0 list-none divide-y divide-eu-line overflow-hidden rounded-2xl border border-eu-line bg-white p-0">
        {asks.map((a) => (
          <li key={a.id}><Link href={`/admin/rfp/${a.rfp.id}`} className={`grid gap-x-4 gap-y-1 px-4 py-3 text-[length:var(--fs-14)] hover:bg-eu-surface @3xl:grid-cols-[minmax(0,1.4fr)_9rem_minmax(0,1fr)_10rem] ${focusRing}`}>
            <span className="font-bold text-eu-ink">{a.toName}</span><span className="font-mono text-eu-ink-2">{a.rfp.number}</span><span className={a.status === "sent" ? "font-bold text-[#8a5a0f]" : "text-eu-ink-2"}>{ASK[a.status] ?? a.status}{Array.isArray(a.lines) ? ` · ${a.lines.length} είδη` : ""}</span><span className="text-eu-muted">{when(a.repliedAt ?? a.sentAt)}</span>
          </Link></li>
        ))}
        {!asks.length && <li className="p-6 text-eu-muted text-[length:var(--fs-15)]">Δεν έχει ζητηθεί ακόμη τιμή για έργο.</li>}
      </ul>
    </section>
  );
}
