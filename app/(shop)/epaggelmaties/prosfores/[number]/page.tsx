import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CUSTOMER_STATUS_LABEL } from "@/lib/rfp/core";
import { eur, VAT_PERCENT } from "@/lib/rfp/quote";
import { customerQuote, NOT_B2B, requireB2b } from "@/lib/rfp/store";
import { AskChanges, QuoteLines } from "@/components/rfp/QuoteLines";

export const metadata: Metadata = {
  title: "Η προσφορά σας",
  // Δεν ανακοινώθηκε ακόμη: καμία σύνδεση από το site, εκτός sitemap, εκτός μηχανών αναζήτησης.
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/** Ισχύς: ό,τι όρισε ο χειριστής, αλλιώς 30 ημέρες από την αποστολή. */
const VALID_DAYS = 30;
const DEFAULT_TERMS = "Οι τιμές είναι χωρίς ΦΠΑ και ισχύουν για το σύνολο των ποσοτήτων της προσφοράς. Η διαθεσιμότητα επιβεβαιώνεται με την παραγγελία. Η παράδοση και η τοποθέτηση συμφωνούνται γραπτώς πριν από την αποστολή.";
const dt = (d: Date) => d.toLocaleDateString("el-GR", { day: "numeric", month: "long", year: "numeric" });

export default async function ProsforaPage({ params }: { params: Promise<{ number: string }> }) {
  const me = await requireB2b();
  if (!me) return (
    <div className="eu-container"><div className="eu-canvas eu-gutter grid max-w-[38rem] gap-4 py-12">
      <h1 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-28)]">Η προσφορά σας</h1>
      <p className="m-0 text-eu-ink-3 text-[length:var(--fs-16)]">{NOT_B2B}</p>
      <Link href="/eisodos" className="inline-flex min-h-11 w-fit items-center rounded-xl bg-eu-blue px-5 font-bold text-white text-[length:var(--fs-15)]">Σύνδεση</Link>
    </div></div>
  );

  const number = decodeURIComponent((await params).number);
  const q = await customerQuote(number, me.id);
  if (!q) notFound();
  const { rfp, lines, totals } = q;
  const until = rfp.validUntil ?? new Date((rfp.quotedAt ?? rfp.updatedAt).getTime() + VALID_DAYS * 86400000);
  const expired = until.getTime() < Date.now();
  const open = rfp.status === "quoted" && !expired;

  return (
    <div className="eu-container">
      <style>{"@media print{header,footer,[data-noprint]{display:none!important}.eu-canvas{padding:0!important}}"}</style>
      <div className="eu-canvas eu-gutter grid max-w-[60rem] gap-5 py-10">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-28)]">Προσφορά {rfp.number}</h1>
          {rfp.title && <span className="text-eu-ink-3 text-[length:var(--fs-17)]">{rfp.title}</span>}
          <span className="ml-auto font-bold text-eu-muted text-[length:var(--fs-15)]">{CUSTOMER_STATUS_LABEL[rfp.status] ?? rfp.status}</span>
        </div>
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-15)]">
          {expired ? <strong className="text-eu-amber">Η ισχύς της προσφοράς έληξε στις {dt(until)} — τηλεφωνήστε μας για ανανέωση.</strong> : <>Ισχύει έως <strong>{dt(until)}</strong>. Όλες οι τιμές είναι <strong>χωρίς ΦΠΑ</strong>.</>}
        </p>

        <QuoteLines number={rfp.number} lines={lines} open={open} />

        <section className="grid gap-1 rounded-2xl border border-eu-line bg-white p-4">
          {totals.list > totals.net && (
            <p className="m-0 flex flex-wrap justify-between gap-2 text-eu-muted text-[length:var(--fs-15)] tabular-nums">
              <span>Λιανική των ίδιων ειδών</span><span className="line-through">{eur(totals.list)}</span>
            </p>
          )}
          <p className="m-0 flex flex-wrap justify-between gap-2 text-eu-ink text-[length:var(--fs-17)] tabular-nums">
            <span>Σύνολο χωρίς ΦΠΑ</span><strong>{eur(totals.net)}</strong>
          </p>
          <p className="m-0 flex flex-wrap justify-between gap-2 text-eu-muted text-[length:var(--fs-15)] tabular-nums">
            <span>ΦΠΑ {VAT_PERCENT}%</span><span>{eur(totals.vat)}</span>
          </p>
          <p className="m-0 flex flex-wrap justify-between gap-2 border-t border-eu-line pt-2 font-extrabold text-eu-ink text-[length:var(--fs-20)] tabular-nums">
            <span>Τελικό σύνολο</span><span>{eur(totals.gross)}</span>
          </p>
          {totals.pending > 0 && (
            <p className="m-0 pt-1 text-eu-muted text-[length:var(--fs-14)]">
              Σε {totals.pending} {totals.pending === 1 ? "γραμμή" : "γραμμές"} δεν έχετε διαλέξει ακόμη — το σύνολο υπολογίζεται με την πρώτη επιλογή.
            </p>
          )}
        </section>

        {open && <AskChanges number={rfp.number} />}

        <section className="grid gap-2 rounded-2xl border border-eu-line bg-eu-surface p-4">
          <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-17)]">Τι περιμένουμε από εσάς</h2>
          <ul className="m-0 grid list-disc gap-1 pl-5 text-eu-ink-3 text-[length:var(--fs-15)]">
            <li>Να διαλέξετε μία επιλογή σε κάθε γραμμή ή να μας γράψετε τι θέλετε διαφορετικά.</li>
            <li>Τα στοιχεία τιμολόγησης και τη διεύθυνση παράδοσης, όπως θέλετε να εκδοθεί το παραστατικό.</li>
            <li>Πρόσβαση στον χώρο και έτοιμες παροχές (ρεύμα, νερό, αποχέτευση) την ημέρα της τοποθέτησης.</li>
          </ul>
        </section>

        <section className="grid gap-2">
          <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Όροι</h2>
          <p className="m-0 whitespace-pre-line text-eu-muted text-[length:var(--fs-14)]">{rfp.terms || DEFAULT_TERMS}</p>
        </section>

        <p className="m-0" data-noprint>
          <Link href="/epaggelmaties/prosfores" className="font-medium text-eu-blue text-[length:var(--fs-15)] underline">Όλα τα αιτήματά μου</Link>
        </p>
      </div>
    </div>
  );
}
