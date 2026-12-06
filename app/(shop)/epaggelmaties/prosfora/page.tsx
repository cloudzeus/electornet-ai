import type { Metadata } from "next";
import Link from "next/link";
import { RfpBuilder, type RfpView } from "@/components/rfp/RfpBuilder";
import { askNext, NOT_B2B, openDraft, requireB2b } from "@/lib/rfp/store";
import { parseSpaces } from "@/lib/rfp/types";

export const metadata: Metadata = {
  title: "Ζητήστε προσφορά για την επιχείρησή σας",
  description: "Περιγράψτε τι θέλετε να εξοπλίσετε και πάρτε προσφορά με επιλογές σε 1–2 εργάσιμες.",
  // Δεν ανακοινώθηκε ακόμη: καμία σύνδεση από το site, εκτός sitemap, εκτός μηχανών αναζήτησης.
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function ProsforaPage() {
  const me = await requireB2b();
  if (!me) return (
    <div className="eu-container">
      <div className="eu-canvas eu-gutter grid max-w-[38rem] gap-4 py-12">
        <h1 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-28)]">Προσφορά για επαγγελματίες</h1>
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-16)]">{NOT_B2B}</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/epaggelmaties" className="inline-flex min-h-11 items-center rounded-xl bg-eu-blue px-5 font-bold text-white text-[length:var(--fs-15)]">Λογαριασμός χονδρικής</Link>
          <Link href="/eisodos" className="inline-flex min-h-11 items-center font-medium text-eu-blue text-[length:var(--fs-15)] underline">Σύνδεση</Link>
        </div>
      </div>
    </div>
  );

  const r = await openDraft(me.id);
  const next = r ? await askNext(r) : { question: null, answered: 0, total: 0 };
  const rfp: RfpView | null = r && {
    id: r.id, number: r.number, status: r.status, projectKind: r.projectKind, title: r.title, place: r.place,
    note: r.note, wantedBy: r.wantedBy?.toISOString() ?? null, installation: r.installation,
    budget: r.budget?.toString() ?? null, spaces: parseSpaces(r.spaces), updatedAt: r.updatedAt.toISOString(),
  };

  return (
    <div className="eu-container">
      <div className="eu-canvas eu-gutter py-8">
        <RfpBuilder initial={{ rfp, question: next.question, answered: next.answered, total: next.total }} />
      </div>
    </div>
  );
}
