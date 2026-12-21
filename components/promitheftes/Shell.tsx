import Link from "next/link";
import type { ReactNode } from "react";
import { BookOpen, ListChecks, LogIn, LogOut } from "lucide-react";
import { logout } from "@/app/promitheftes/actions";
import { focusRing } from "@/components/synergaton/ui";
import Image from "@/components/ui/Image";
import { getSupplierUser, supplierBase } from "@/lib/suppliers/session";

/** Επάνω μπάρα και περιεχόμενο. Ο οδηγός ανοίγει και χωρίς είσοδο, γι’ αυτό ο χρήστης είναι προαιρετικός. */
export async function Shell({ on, children }: { on: "aitimata" | "odigos" | "eisodos"; children: ReactNode }) {
  const [u, base] = await Promise.all([getSupplierUser(), supplierBase()]);
  const item = (active: boolean) => `inline-flex min-h-11 items-center gap-2 rounded-full px-3 font-bold text-[length:var(--fs-14)] sm:px-4 ${focusRing} ${active ? "bg-white text-eu-navy" : "text-white hover:bg-white/10"}`;
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">Μετάβαση στο περιεχόμενο</a>
      <header className="bg-eu-navy text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <Link href={base || "/"} className={`flex min-h-11 items-center gap-3 rounded-lg ${focusRing}`}>
            <Image src="/design/logo-on-blue.svg" alt="euronics" width={116} height={30} className="h-7 w-auto" />
            {u && <span className="max-w-[46vw] truncate border-l border-white/25 pl-3 text-eu-on-dark text-[length:var(--fs-14)]">{u.suppliers.map((s) => s.name).join(", ")}</span>}
          </Link>
          <nav aria-label="Μενού" className="flex flex-wrap items-center gap-1">
            {u && <Link href={base || "/"} aria-current={on === "aitimata" ? "page" : undefined} className={item(on === "aitimata")}><ListChecks className="size-4" aria-hidden />Αιτήματα</Link>}
            <Link href={`${base}/odigos`} aria-current={on === "odigos" ? "page" : undefined} className={item(on === "odigos")}><BookOpen className="size-4" aria-hidden />Οδηγός</Link>
            {u ? <form action={logout}><button type="submit" className={`${item(false)} cursor-pointer`}><LogOut className="size-4" aria-hidden />Έξοδος</button></form> : on !== "eisodos" && <Link href={`${base}/eisodos`} className={item(false)}><LogIn className="size-4" aria-hidden />Είσοδος</Link>}
          </nav>
        </div>
      </header>
      <main id="main" className="eu-portal mx-auto grid max-w-6xl gap-5 px-4 py-5 sm:px-6 sm:py-7">{children}</main>
    </>
  );
}
