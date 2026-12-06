"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calculator, HeartPulse, Leaf } from "lucide-react";

const items = [
  { href: "/wellness", label: "Αρχική", icon: Leaf },
  { href: "/wellness/ypologistes", label: "Υπολογιστές", icon: Calculator },
  { href: "/logariasmos/my-wellness", label: "My Wellness", icon: HeartPulse },
];

/** Υπομενού της ενότητας Wellness, κάτω από τα breadcrumbs. */
export function WellnessNav() {
  const path = usePathname();
  return (
    <nav aria-label="Euronics Wellness" className="flex flex-wrap gap-2">
      {items.map((it) => {
        const on = it.href === "/wellness" ? path === it.href : path.startsWith(it.href);
        const Icon = it.icon;
        return (
          <Link key={it.href} href={it.href} aria-current={on ? "page" : undefined}
            className={`inline-flex items-center gap-2 rounded-full px-4 min-h-11 font-bold text-[length:var(--fs-14)] ${on ? "bg-[var(--wl-deep)] text-white" : "bg-white text-[var(--wl-ink-2)] border border-[var(--wl-sand-2)] hover:border-[var(--wl-green)]"}`}>
            <Icon className="size-4" aria-hidden /> {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
