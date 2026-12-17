import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ChevronDown, Mail, Phone } from "lucide-react";
import { Login } from "@/components/promitheftes/Login";
import { Shell } from "@/components/promitheftes/Shell";
import { Card, focusRing } from "@/components/synergaton/ui";
import { maskEmail } from "@/lib/auth/otp";
import { db } from "@/lib/db";
import { emailCtx } from "@/lib/email/layout";
import { mailMode } from "@/lib/suppliers/mail";
import { ownerName } from "@/lib/suppliers/requests";
import { getSupplierUser, supplierBase } from "@/lib/suppliers/session";
import { readLink } from "@/lib/suppliers/token";

export const metadata = { title: "Καλώς ήρθατε" };
export const dynamic = "force-dynamic";

const STEPS = [
  ["Μπαίνετε με τον κωδικό", "Τον διαβάζετε στο email σας και τον γράφετε εδώ. Η σελίδα σας ανοίγει αμέσως."],
  ["Βλέπετε τι θα μας βοηθούσε", "Είναι μια σύντομη λίστα για τα προϊόντα σας, με μια εξήγηση δίπλα σε κάθε σημείο."],
  ["Στέλνετε ό,τι έχετε έτοιμο", "Σας δείχνουμε πώς διαβάσαμε το αρχείο σας πριν μας το στείλετε. Αν δεν προλάβετε, συνεχίζετε μια άλλη μέρα από εκεί που μείνατε."],
];
const h2 = "m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-20)] leading-snug";
const link = `rounded font-bold text-eu-blue underline underline-offset-4 ${focusRing}`;

const Ask = ({ q, children }: { q: string; children: ReactNode }) => (
  <details className="group border-b border-eu-line last:border-b-0">
    <summary className={`flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-lg py-2 font-bold text-eu-ink text-[length:var(--fs-16)] [&::-webkit-details-marker]:hidden ${focusRing}`}>{q}<ChevronDown className="size-5 shrink-0 text-eu-blue transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" aria-hidden /></summary>
    <p className="m-0 max-w-[60ch] pb-4 text-eu-ink-2 text-[length:var(--fs-16)] leading-relaxed">{children}</p>
  </details>
);

export default async function SupplierLoginPage({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const [{ k }, base, user, mode, { phone, email }] = await Promise.all([searchParams, supplierBase(), getSupplierUser(), mailMode(), emailCtx()]);
  const invite = k ? await readLink(k) : null;
  const contact = invite ? await db.supplierContact.findFirst({ where: { id: invite.contactId, active: true }, select: { email: true, supplierId: true, supplier: { select: { name: true } } } }) : null;
  const next = invite ? `${base}/aitima/${invite.requestId}` : base || "/";
  // ήδη συνδεδεμένος: κατευθείαν στο αίτημα, εκτός αν ο σύνδεσμος είναι άλλου προμηθευτή
  if (user && (!contact || user.supplierIds.includes(contact.supplierId))) redirect(next);
  const request = contact && invite ? await db.supplierRequest.findFirst({ where: { id: invite.requestId, supplierId: contact.supplierId }, select: { ownerId: true } }) : null;
  const owner = request?.ownerId ? await ownerName(request) : null;
  return (
    <Shell on="eisodos">
      <div className="mx-auto grid w-full max-w-[40rem] items-start gap-x-14 gap-y-8 lg:max-w-none lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="grid gap-6">
          <div className="grid gap-3">
            <h1 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-36)] leading-tight">Καλώς ήρθατε</h1>
            <p className="m-0 max-w-[56ch] text-eu-ink-2 text-[length:var(--fs-17)] leading-relaxed">
              {contact ? <>Ετοιμάσαμε αυτή τη σελίδα για την εταιρεία <b className="text-eu-ink">{contact.supplier.name}</b>. Από εδώ μας στέλνετε στοιχεία για τα προϊόντα σας που πουλάμε ήδη και μας προτείνετε καινούργια, για τα καταστήματά μας και για το euronics.gr.</>
                : "Αυτή είναι η σελίδα για τους προμηθευτές μας. Από εδώ μας στέλνετε στοιχεία για τα προϊόντα σας που πουλάμε ήδη και μας προτείνετε καινούργια, για τα καταστήματά μας και για το euronics.gr."}
            </p>
          </div>
          <Card className="p-5 sm:p-7"><Login link={k ?? null} masked={contact ? maskEmail(contact.email) : null} next={next} test={!mode.live} /></Card>
        </div>
        <div className="grid gap-8">
          <section className="grid gap-4">
            <h2 className={h2}>Τι θα γίνει μετά</h2>
            <ol className="m-0 grid list-none gap-5 p-0">{STEPS.map(([title, text], i) => (
              <li key={title} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4">
                <span className="grid size-9 place-items-center rounded-full bg-eu-chip font-heading font-extrabold text-eu-blue text-[length:var(--fs-16)]" aria-hidden>{i + 1}</span>
                <div className="grid gap-1 pt-1"><b className="text-eu-ink text-[length:var(--fs-16)]">{title}</b><p className="m-0 max-w-[56ch] text-eu-ink-2 text-[length:var(--fs-16)] leading-relaxed">{text}</p></div>
              </li>
            ))}</ol>
          </section>
          <section className="grid gap-2">
            <h2 className={h2}>Αν έχετε κάποια απορία</h2>
            <div>
              <Ask q="Τι αρχείο πρέπει να έχω;">Όποιο έχετε ήδη: το Excel με τις τιμές σας, έναν κατάλογο σε PDF ή έναν φάκελο με φωτογραφίες. Αν δεν έχετε κάτι έτοιμο, θα βρείτε μέσα ένα Excel με τα προϊόντα σας ήδη γραμμένα και συμπληρώνετε μόνο ό,τι λείπει. Υπάρχει και ένας <Link href={`${base}/odigos`} className={link}>σύντομος οδηγός με εικόνες</Link>.</Ask>
              <Ask q="Μπορώ να προτείνω προϊόντα που δεν έχετε;">Ναι, και θα χαρούμε να τα δούμε. Στείλτε μας μια λίστα με κωδικό, όνομα και τιμή, ή τον κατάλογό σας όπως είναι. Θα τα εξετάσουμε για τα καταστήματά μας και για το euronics.gr.</Ask>
              <Ask q="Δεν είμαι εγώ ο αρμόδιος. Τι κάνω;">Κανένα πρόβλημα. Μπείτε μία φορά και δώστε μας το όνομα και το email του συναδέλφου σας, εκεί που γράφει «Ποιος στέλνει τι». Θα του στείλουμε δική του πρόσκληση.</Ask>
              <Ask q="Ποιος βλέπει τις τιμές που στέλνω;">Τις χονδρικές τιμές τις βλέπει μόνο το τμήμα αγορών της Euronics. Δεν εμφανίζονται πουθενά στο euronics.gr.</Ask>
              <Ask q="Κι αν κάνω κάποιο λάθος;">Δεν πειράζει. Βλέπετε πρώτα πώς διαβάσαμε το αρχείο σας και διορθώνετε ό,τι θέλετε. Τίποτα δεν αλλάζει στο euronics.gr πριν το ελέγξουμε κι εμείς.</Ask>
            </div>
          </section>
          <section className="grid gap-3 rounded-2xl bg-eu-chip p-5">
            <div className="grid gap-1"><h2 className={h2}>Προτιμάτε να μιλήσουμε;</h2><p className="m-0 text-eu-ink-2 text-[length:var(--fs-16)] leading-relaxed">{owner ? <>Την πρόσκληση σας την έστειλε: <b className="text-eu-ink">{owner}</b>. Τηλεφωνήστε μας ή γράψτε μας, θα χαρούμε να σας βοηθήσουμε.</> : "Τηλεφωνήστε μας ή γράψτε μας, θα χαρούμε να σας βοηθήσουμε."}</p></div>
            <div className="flex flex-wrap gap-x-6 gap-y-1">
              <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className={`inline-flex min-h-11 items-center gap-2 ${link}`}><Phone className="size-5" aria-hidden />{phone}</a>
              <a href={`mailto:${email}`} className={`inline-flex min-h-11 items-center gap-2 break-all ${link}`}><Mail className="size-5 shrink-0" aria-hidden />{email}</a>
            </div>
          </section>
        </div>
      </div>
    </Shell>
  );
}
