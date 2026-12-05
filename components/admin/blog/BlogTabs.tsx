import Link from "next/link";
import { FolderTree, LayoutTemplate, Newspaper, UserRound } from "lucide-react";

const TABS = [
  { key: "posts", href: "/admin/blog", label: "Άρθρα", icon: Newspaper },
  { key: "cats", href: "/admin/blog/katigories", label: "Κατηγορίες", icon: FolderTree },
  { key: "authors", href: "/admin/blog/syggrafeis", label: "Συγγραφείς", icon: UserRound },
] as const;

/** Κοινή κεφαλίδα των σελίδων του Blog: τίτλος, εξήγηση και οι τρεις ενότητες. */
export function BlogTabs({ current, title, lead, action }: { current: (typeof TABS)[number]["key"]; title: string; lead: string; action?: React.ReactNode }) {
  return (
    <header className="grid gap-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1 min-w-0">
          <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-20)]">{title}</h2>
          <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)] max-w-[80ch]">{lead}</p>
        </div>
        {action}
      </div>
      <nav aria-label="Ενότητες blog" className="flex flex-wrap items-center gap-1 border-b border-eu-line">
        {TABS.map((t) => (
          <Link key={t.key} href={t.href} aria-current={t.key === current ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 px-3 min-h-10 -mb-px border-b-2 font-bold text-[length:var(--fs-14)] ${t.key === current ? "border-eu-navy text-eu-navy" : "border-transparent text-eu-ink-3 hover:text-eu-navy"}`}>
            <t.icon className="size-4" aria-hidden />{t.label}
          </Link>
        ))}
        <span className="ml-auto flex items-center gap-1 pb-1">
          <Link href="/admin/cms/pages/blog" className="inline-flex items-center gap-1.5 rounded-full px-3 min-h-8 font-bold text-eu-blue text-[length:var(--fs-13)] hover:bg-eu-chip"><LayoutTemplate className="size-4" aria-hidden />Ζώνες λίστας</Link>
          <Link href="/admin/cms/pages/blog-arthro" className="inline-flex items-center gap-1.5 rounded-full px-3 min-h-8 font-bold text-eu-blue text-[length:var(--fs-13)] hover:bg-eu-chip"><LayoutTemplate className="size-4" aria-hidden />Ζώνες άρθρου</Link>
        </span>
      </nav>
    </header>
  );
}
