import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { B2bSetPassword } from "@/components/epaggelmaties/B2bSetPassword";

export const metadata: Metadata = { title: "Ορισμός κωδικού" };
export const dynamic = "force-dynamic";

/** Ο σύνδεσμος της έγκρισης. Ίδιοι κανόνες με το `resetPassword`: επιβεβαιωμένος, αχρησιμοποίητος, σε ισχύ. */
export default async function B2bPasswordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const pr = await db.passwordReset.findUnique({ where: { token }, select: { email: true, usedAt: true, verifiedAt: true, expiresAt: true, customer: { select: { firstName: true } } } });
  const bad = !pr ? "Ο σύνδεσμος δεν είναι έγκυρος. Ίσως αντιγράφηκε μισός."
    : pr.usedAt ? "Ο σύνδεσμος έχει ήδη χρησιμοποιηθεί — ο κωδικός σου έχει οριστεί."
    : !pr.verifiedAt || pr.expiresAt < new Date() ? "Ο σύνδεσμος έληξε." : null;
  return (
    <div className="eu-container">
      <div className="eu-canvas eu-gutter py-10 max-w-[480px] grid gap-5">
        {bad ? (
          <>
            <h1 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-32)]">Ο σύνδεσμος δεν ισχύει</h1>
            <p role="alert" className="m-0 rounded-xl bg-eu-yellow/15 px-4 py-3 font-medium text-eu-yellow-ink text-[length:var(--fs-14)]">{bad}</p>
            <Link href="/ksexasa-kodiko" className="inline-flex w-fit items-center rounded-xl bg-eu-blue px-5 py-3 font-bold text-white text-[length:var(--fs-15)] hover:bg-eu-blue-dark">Στείλε μου νέο σύνδεσμο</Link>
          </>
        ) : (
          <>
            <div className="grid gap-2">
              <p className="m-0 font-bold uppercase tracking-[0.08em] text-eu-blue text-[length:var(--fs-12)]">Επαγγελματικός λογαριασμός</p>
              <h1 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-32)] leading-tight">Καλώς ήρθες, {pr!.customer.firstName}</h1>
              <p className="m-0 text-eu-ink-3 text-[length:var(--fs-15)]">Όρισε τον κωδικό σου. Λογαριασμός: <b className="break-all text-eu-ink">{pr!.email}</b>. Μπορείς αντί για κωδικό να συνδέεσαι με Microsoft ή Google, με το ίδιο email.</p>
            </div>
            <B2bSetPassword token={token} email={pr!.email} />
          </>
        )}
      </div>
    </div>
  );
}
