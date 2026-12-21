import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, ChevronLeft } from "lucide-react";
import { Items } from "@/components/promitheftes/Items";
import { RequestBox } from "@/components/promitheftes/RequestBox";
import { Shell } from "@/components/promitheftes/Shell";
import { StatePill } from "@/components/promitheftes/StatePill";
import { ColleagueForm, MessageForm } from "@/components/promitheftes/Talk";
import { btn, Callout, Card, fmtDateTime, focusRing, PageHead } from "@/components/synergaton/ui";
import { fixText, SENDS_LABEL } from "@/lib/suppliers/core";
import { supplierItems } from "@/lib/suppliers/items";
import { photoCounts } from "@/lib/suppliers/photos";
import { goneCodes, portalRequest } from "@/lib/suppliers/portal";
import { longDay } from "@/lib/suppliers/requests";
import { requireSupplierUser, supplierBase } from "@/lib/suppliers/session";

export const metadata = { title: "Τι χρειαζόμαστε από εσάς" };
export const dynamic = "force-dynamic";

const h2 = "m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-18)]";

export default async function SupplierRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const [u, base, { id }] = await Promise.all([requireSupplierUser(), supplierBase(), params]);
  const r = await portalRequest(u, id);
  if (!r) notFound();
  // ο κατάλογός του δίπλα στο αίτημα: βλέπει ποιο προϊόν τι θέλει χωρίς να κατεβάσει το Excel
  const [photos, items, gone] = await Promise.all([photoCounts(r.id), supplierItems(r.supplier.s1Trdr), goneCodes(r.id)]);
  const sent = r.status === "submitted";
  const fix = fixText(r.status, r.askedAt, r.messages);
  return (
    <Shell on="aitimata">
      <div className="grid gap-2">
        <Link href={`${base || ""}/?ola=1`} className={`inline-flex min-h-11 items-center gap-1 justify-self-start rounded-lg font-bold text-eu-blue text-[length:var(--fs-15)] ${focusRing}`}><ChevronLeft className="size-4" aria-hidden />Όλα τα αιτήματα</Link>
        <PageHead title={r.status === "done" ? "Τα έχουμε όλα" : sent ? "Λάβαμε τα αρχεία σας" : "Τι χρειαζόμαστε από εσάς"} sub={`${r.supplier.name}, ${r.number}`} action={<StatePill status={r.status} dueAt={r.dueAt} />} />
      </div>
      {fix && <Callout tone="warn" title={`Χρειάζεται μία διόρθωση μέχρι ${longDay(r.dueAt)}`}><p className="whitespace-pre-wrap break-words">{fix}</p></Callout>}
      {sent && <Callout tone="good" title="Ευχαριστούμε, τα λάβαμε">Τα ελέγχουμε και θα σας γράψουμε αν λείπει κάτι. Έχετε κι άλλο αρχείο; Ανεβάστε το από κάτω και υποβάλετε ξανά.</Callout>}
      {r.message && r.canUpload && !sent && !fix && <Callout tone="info" title={r.owner ? `Μήνυμα από ${r.owner}` : "Μήνυμα από την Euronics"}><p className="whitespace-pre-wrap break-words">{r.message}</p></Callout>}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <RequestBox id={r.id} base={base} photos={photos} tests={r.tests.map((t) => ({ id: t.id, kind: t.kind, name: t.name, sheet: r.tests.filter((x) => x.name === t.name).length > 1 ? t.sheet : null, total: t.total, ready: t.ready, sent: (t.sentRows as number[]).length }))} needs={r.needs} canUpload={r.canUpload} sent={sent} fresh={r.fresh} files={r.files.map((f) => ({ id: f.id, kind: f.kind, name: f.name, size: f.size, url: f.url, byName: f.byName, rows: f.rows, mine: r.canRemove && !f.staffId }))} />
        <div className="grid gap-4">
          <Card className="grid gap-4 p-4 sm:p-4">
            <h2 className={h2}>Μηνύματα</h2>
            {r.messages.length > 0 && <ol className="m-0 grid list-none gap-3 p-0">{r.messages.map((m) => <li key={m.id} className={`max-w-[90%] rounded-2xl p-3 ${m.fromSupplier ? "justify-self-end bg-eu-chip" : "bg-eu-surface-2"}`}><p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]"><b className="text-eu-ink">{m.authorName}</b>, {fmtDateTime(m.createdAt)}</p><p className="m-0 mt-1 whitespace-pre-wrap break-words text-[length:var(--fs-16)]">{m.text}</p></li>)}</ol>}
            {r.status !== "done" ? <MessageForm id={r.id} /> : <p className="m-0 text-eu-ink-3 text-[length:var(--fs-15)]">Το αίτημα έκλεισε. Αν αλλάξει κάτι, απαντήστε στο τελευταίο μας email.</p>}
          </Card>
          <Card className="grid gap-3 p-4 sm:p-4">
            <h2 className={h2}>Ποιος στέλνει τι</h2>
            <ul className="m-0 grid list-none gap-2 p-0">{r.colleagues.map((c) => <li key={c.id} className="text-[length:var(--fs-15)]"><b className="break-all">{c.name ?? c.email}</b>: <span className="text-eu-ink-3">{SENDS_LABEL[c.sends]?.toLowerCase()}{c.active ? "" : ", περιμένει έγκριση"}</span></li>)}</ul>
            <ColleagueForm id={r.id} />
          </Card>
          <Card className="grid gap-3 p-4 sm:p-4">
            <h2 className={h2}>Στείλτε τα όπως σας βολεύει</h2>
            <p className="m-0 text-eu-ink-2 text-[length:var(--fs-15)]">Excel, XML, φάκελος με φωτογραφίες ή PIM. Ο οδηγός λέει τι να κάνετε σε κάθε περίπτωση.</p>
            <Link href={`${base}/odigos`} className={`${btn("secondary")} justify-self-start`}><BookOpen className="size-5" aria-hidden />Οδηγός αρχείων</Link>
          </Card>
        </div>
      </div>
      {items.total > 0 && <Items id={r.id} lines={items.lines.map((l) => ({ code: l.code, title: l.title, brand: l.brand, barcode: l.barcode, photos: l.photos, side: l.side, specs: l.specs, text: l.text }))} total={items.total} gone={gone} photosHref={`${base}/aitima/${r.id}/fotografies`} />}
    </Shell>
  );
}
