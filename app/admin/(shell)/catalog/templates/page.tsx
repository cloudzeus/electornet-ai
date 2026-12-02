import Link from "next/link";
import { ArrowRight, Boxes, ChevronRight, FileCode2, FileSpreadsheet, FileUp, Inbox, PackagePlus, Percent, PowerOff } from "lucide-react";
import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { db } from "@/lib/db";
import { itemWriteEnabled, webFlagWriteEnabled } from "@/lib/softone/item-write";
import { SupplierSheets } from "@/components/admin/catalog/SupplierSheets";
import { hubFromParams } from "@/lib/catalog/import-hub/hub-file";

export const metadata = { title: "Templates & εισαγωγή excel" };
export const dynamic = "force-dynamic";

/** Templates excel προς τους προμηθευτές (ανά μάρκα, ένα φύλλο ανά κατηγορία) και μαζική εισαγωγή προϊόντων από αυτά. */
export default async function TemplatesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("catalog.products.read");
  const [brands, counts, groups, writeOn, pending, rules, feeds] = await Promise.all([
    db.brand.findMany({ select: { id: true, name: true, s1Id: true }, orderBy: { name: "asc" } }),
    db.product.groupBy({ by: ["brandId"], _count: { _all: true } }),
    db.s1SpecGroup.findMany({ where: { missing: false, active: true, cat1: { not: null }, cat2: { not: null } }, select: { s1Id: true, name: true }, orderBy: { name: "asc" } }),
    itemWriteEnabled(),
    db.pendingItem.count({ where: { status: { in: ["pending", "error"] } } }),
    db.markupRule.count({ where: { active: true } }),
    db.supplierFeed.count(),
  ]);
  const count = new Map(counts.map((c) => [c.brandId, c._count._all]));
  const canWrite = can(user.permissions, "catalog.products.write");
  const canErp = canWrite && can(user.permissions, "catalog.sync.run");
  const hub = hubFromParams(await searchParams);
  return (
    <div className="grid gap-4 min-w-0">
      <div className="grid gap-1">
        <div className="font-extrabold text-eu-blue text-[length:var(--fs-13)] tracking-wide uppercase inline-flex items-center gap-1.5"><FileSpreadsheet className="size-4" aria-hidden /> Κατάλογος</div>
        <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-24)]">Templates προμηθευτών & εισαγωγή excel</h2>
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)] max-w-[70ch]">Διάλεξε μάρκες, δες τι προϊόντα έχουν και κατέβασε ένα excel ανά μάρκα — ένα φύλλο ανά κατηγορία, με τα χαρακτηριστικά της όπως είναι σήμερα στο SoftOne. Ο προμηθευτής το συμπληρώνει και το ανεβάζεις στην «Εισαγωγή».</p>
      </div>
      {canWrite && (
        <Link href="/admin/catalog/templates/kentro" data-help="templates.hub" className="group flex flex-wrap gap-4 items-center rounded-xl border-2 border-eu-navy bg-white p-4 min-h-11 hover:bg-eu-chip/40 min-w-0">
          <span className="grid place-items-center size-12 rounded-xl bg-eu-chip text-eu-navy shrink-0"><Inbox className="size-6" aria-hidden /></span>
          <span className="grid gap-0.5 min-w-0 flex-[1_1_16rem]">
            <span className="font-semibold text-eu-ink text-[length:var(--fs-18)] group-hover:text-eu-navy">Κέντρο εισαγωγής</span>
            <span className="text-eu-ink-3 text-[length:var(--fs-14)]">Ξεκίνα από εδώ με κάθε αρχείο: ανεβάζεις, αναγνωρίζεται μόνο του (δικό μας template, τιμοκατάλογος προμηθευτή ή λίστα κωδικών), λες τι θέλεις να γίνει και συνεχίζεις στον σωστό οδηγό.</span>
          </span>
          <span className="inline-flex items-center gap-2 rounded-[10px] bg-eu-navy text-white px-4 min-h-11 font-semibold text-[length:var(--fs-15)] group-hover:bg-eu-blue">Ανέβασε αρχείο <ArrowRight className="size-4" aria-hidden /></span>
        </Link>
      )}
      <nav data-help="templates.foreign" aria-label="Εισαγωγή από άλλο Excel" className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(min(100%,17rem),1fr))]">
        {[
          { href: "/admin/catalog/templates/import", Icon: FileUp, title: "Εισαγωγή από άλλο Excel", text: "Κατευθείαν στις στήλες, χωρίς αναγνώριση. Το χρειάζεσαι για «Νέα προεπισκόπηση» μιας πρόσφατης εισαγωγής· για καινούργιο αρχείο ξεκίνα από το Κέντρο εισαγωγής.", badge: "Προχωρημένο", show: canWrite },
          { href: "/admin/catalog/templates/xml", Icon: FileCode2, title: "XML προμηθευτές", text: "XML feed προμηθευτή: φορτώνει όλα τα προϊόντα του σε λίστα ελέγχου, η αντιστοίχιση αποθηκεύεται και το επόμενο τρέξιμο είναι ένα πάτημα.", badge: feeds ? `${feeds} ${feeds === 1 ? "feed" : "feeds"}` : null, show: canWrite },
          { href: "/admin/catalog/templates/keyvoto", Icon: Boxes, title: "Keyvoto PIM", text: "Περιεχόμενο προϊόντων από το PIM των προμηθευτών: διαλέγεις εκδότη και τα προϊόντα περνούν από τον ίδιο οδηγό με τα XML — αντιστοίχιση, λίστα ελέγχου, δημοσίευση.", badge: null, show: canWrite },
          { href: "/admin/catalog/templates/nea-eidi", Icon: PackagePlus, title: "Νέα είδη προς δημιουργία", text: "Είδη από τα excel που δεν υπάρχουν στο SoftOne — συμπλήρωση και έγκριση.", badge: pending ? `${pending} σε αναμονή` : null, show: true },
          { href: "/admin/catalog/templates/apenergopoiisi", Icon: PowerOff, title: "Απενεργοποίηση από Excel", text: "Κατευθείαν στην απενεργοποίηση, χωρίς αναγνώριση. Το Κέντρο εισαγωγής σε φέρνει εδώ μόνο του όταν ανεβάσεις λίστα κωδικών.", badge: "Προχωρημένο", show: canWrite },
          { href: "/admin/catalog/templates/kanones-timon", Icon: Percent, title: "Κανόνες τιμολόγησης", text: "Markup από το κόστος στην τιμή web: γενικός κανόνας και εξαιρέσεις ανά μάρκα / κατηγορία.", badge: `${rules} ενεργοί`, show: true },
        ].filter((x) => x.show).map(({ href, Icon, title, text, badge }) => (
          <Link key={href} href={href} className="group flex gap-3 items-start rounded-xl border border-eu-line bg-white p-3 min-h-11 hover:border-eu-blue min-w-0">
            <Icon className="size-5 text-eu-blue shrink-0 mt-0.5" aria-hidden />
            <span className="grid gap-0.5 min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2 font-bold text-eu-ink text-[length:var(--fs-15)] group-hover:text-eu-navy">{title}{badge && <span className="rounded-full px-2 py-0.5 bg-eu-chip text-eu-navy font-bold text-[length:var(--fs-12)] tabular-nums">{badge}</span>}</span>
              <span className="text-eu-muted text-[length:var(--fs-13)] leading-snug">{text}</span>
            </span>
            <ChevronRight className="size-4 text-eu-muted shrink-0 mt-1" aria-hidden />
          </Link>
        ))}
      </nav>
      <SupplierSheets
        brands={brands.map((b) => ({ id: b.id, name: b.name, products: count.get(b.id) ?? 0, s1: !!b.s1Id }))}
        groups={groups.map((g) => ({ id: g.s1Id, name: g.name }))}
        canWrite={canWrite} canErp={canErp} writeOn={writeOn} flagOn={webFlagWriteEnabled()} hub={hub}
      />
    </div>
  );
}
