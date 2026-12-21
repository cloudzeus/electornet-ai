import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, FileImage } from "lucide-react";
import { PhotoBoard } from "@/components/promitheftes/PhotoBoard";
import { Shell } from "@/components/promitheftes/Shell";
import { Badge, Card, focusRing, PageHead } from "@/components/synergaton/ui";
import { photosText } from "@/lib/suppliers/core";
import { portalPhotos } from "@/lib/suppliers/photos";
import { requireSupplierUser, supplierBase } from "@/lib/suppliers/session";

export const metadata = { title: "Φωτογραφίες" };
export const dynamic = "force-dynamic";

export default async function SupplierPhotosPage({ params }: { params: Promise<{ id: string }> }) {
  const [u, base, { id }] = await Promise.all([requireSupplierUser(), supplierBase(), params]);
  const v = await portalPhotos(u, id);
  if (!v) notFound();
  const waiting = v.ask.length + v.groups.flatMap((g) => g.photos).filter((p) => p.status === "new").length;
  return (
    <Shell on="aitimata">
      <div className="grid gap-2">
        <Link href={`${base}/aitima/${id}`} className={`inline-flex min-h-11 items-center gap-1 justify-self-start rounded-lg font-bold text-eu-blue text-[length:var(--fs-15)] ${focusRing}`}><ChevronLeft className="size-4" aria-hidden />Στο αίτημα {v.number}</Link>
        <PageHead title="Φωτογραφίες" sub="Ανεβάστε έναν ολόκληρο φάκελο. Βρίσκουμε μόνοι μας σε ποιο προϊόν πάει η καθεμία, από το barcode ή το μοντέλο στο όνομα του αρχείου." action={waiting ? <Badge>{photosText(waiting)} χωρίς υποβολή</Badge> : v.groups.length ? <Badge tone="good">Στάλθηκαν</Badge> : undefined} />
      </div>
      <PhotoBoard id={id} v={v} names={
        <Card className="grid gap-3 p-4 sm:p-4">
          <h2 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-18)]">Πώς να τις ονομάσετε</h2>
          <p className="m-0 text-eu-ink-2 text-[length:var(--fs-15)]">Barcode ή μοντέλο, κάτω παύλα και αριθμός. Η πρώτη είναι η κύρια.</p>
          <ul className="m-0 grid list-none gap-2 p-0">{["WM8014_1.jpg", "5200000000016_2.jpg"].map((x) => <li key={x} className="flex items-center gap-2 rounded-lg bg-eu-surface px-3 py-2 font-mono text-eu-ink text-[length:var(--fs-14)]"><FileImage className="size-4 shrink-0 text-eu-blue" aria-hidden />{x}</li>)}</ul>
          <p className="m-0 text-eu-ink-3 text-[length:var(--fs-15)]">Μετρά και το όνομα του φακέλου. Αν έχετε άλλα ονόματα, ανεβάστε τις έτσι: θα σας ρωτήσουμε για όσες δεν αναγνωρίσουμε.</p>
        </Card>
      } />
    </Shell>
  );
}
