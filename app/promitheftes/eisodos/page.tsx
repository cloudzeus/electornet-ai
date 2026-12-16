import Link from "next/link";
import { redirect } from "next/navigation";
import { BookOpen, FileSpreadsheet, Images, ListChecks, Lock } from "lucide-react";
import { Login } from "@/components/promitheftes/Login";
import { focusRing } from "@/components/synergaton/ui";
import Image from "@/components/ui/Image";
import { maskEmail } from "@/lib/auth/otp";
import { db } from "@/lib/db";
import { mailMode } from "@/lib/suppliers/mail";
import { getSupplierUser, supplierBase } from "@/lib/suppliers/session";
import { readLink } from "@/lib/suppliers/token";

export const metadata = { title: "Είσοδος" };
export const dynamic = "force-dynamic";

const GAINS = [[FileSpreadsheet, "Ανεβάζετε το Excel που έχετε ήδη, με τις δικές σας στήλες"], [Images, "Στέλνετε φωτογραφίες σε ZIP ή με σύνδεσμο"], [ListChecks, "Βλέπετε σε ποια προϊόντα σας λείπει κάτι"], [Lock, "Οι χονδρικές τιμές φαίνονται μόνο στο τμήμα αγορών"]] as const;

export default async function SupplierLoginPage({ searchParams }: { searchParams: Promise<{ k?: string }> }) {
  const [{ k }, base, user, mode] = await Promise.all([searchParams, supplierBase(), getSupplierUser(), mailMode()]);
  const link = k ? await readLink(k) : null;
  const contact = link ? await db.supplierContact.findFirst({ where: { id: link.contactId, active: true }, select: { email: true, supplierId: true, supplier: { select: { name: true } } } }) : null;
  const next = link ? `${base}/aitima/${link.requestId}` : base || "/";
  // ήδη συνδεδεμένος: κατευθείαν στο αίτημα, εκτός αν ο σύνδεσμος είναι άλλου προμηθευτή
  if (user && (!contact || user.supplierIds.includes(contact.supplierId))) redirect(next);
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="flex flex-col gap-8 bg-eu-navy px-5 py-6 text-white sm:px-10 sm:py-10 lg:justify-between lg:py-14">
        <Image src="/design/logo-on-blue.svg" alt="euronics" width={132} height={34} className="h-8 w-auto self-start" />
        <div className="grid max-w-[34rem] gap-4">
          <p className="m-0 text-balance font-heading font-extrabold text-[length:var(--fs-36)] leading-[1.1]">{contact ? `Τα προϊόντα σας, ${contact.supplier.name}, στο euronics.gr` : "Τα προϊόντα σας στο euronics.gr"}</p>
          <p className="m-0 text-eu-on-dark text-[length:var(--fs-17)] leading-relaxed">Εδώ στέλνετε τιμοκαταλόγους, φωτογραφίες και στοιχεία προϊόντων στην Euronics.</p>
          <ul className="m-0 mt-2 hidden list-none gap-3 p-0 sm:grid">{GAINS.map(([Icon, text]) => <li key={text} className="flex items-center gap-3 text-[length:var(--fs-16)]"><Icon className="size-5 shrink-0 text-eu-yellow" aria-hidden />{text}</li>)}</ul>
        </div>
        <Link href={`${base}/odigos`} className={`inline-flex min-h-11 items-center gap-2 self-start rounded-lg font-bold text-eu-yellow underline-offset-4 text-[length:var(--fs-16)] hover:underline ${focusRing}`}><BookOpen className="size-5" aria-hidden />Οδηγός αρχείων</Link>
      </aside>
      <main id="main" className="flex items-start justify-center bg-white px-4 py-8 sm:px-8 sm:py-12 lg:items-center"><div className="w-full max-w-[26rem]"><Login link={k ?? null} masked={contact ? maskEmail(contact.email) : null} next={next} test={!mode.live} /></div></main>
    </div>
  );
}
