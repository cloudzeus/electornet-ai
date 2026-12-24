import Link from "next/link";
import { ArrowRight, Boxes, Check, ChevronRight, FileCode2, FileSpreadsheet, FileUp, Hourglass, Inbox, PackagePlus, Percent, PowerOff } from "lucide-react";
import { requirePermission } from "@/lib/rbac/guard";
import { can } from "@/lib/rbac/permissions";
import { db } from "@/lib/db";
import { itemWriteEnabled, webFlagWriteEnabled } from "@/lib/softone/item-write";
import { SupplierSheets } from "@/components/admin/catalog/SupplierSheets";
import { hubFromParams } from "@/lib/catalog/import-hub/hub-file";
import { loadChannels } from "@/lib/catalog/import-hub/channels";

export const metadata = { title: "Templates & εισαγωγή excel" };

/** Το κανάλι όπως το λέει η οθόνη: τίτλος, εικονίδιο και πού πας για να το δουλέψεις. */
const CHANNEL = {
  api: { title: "Από σύνδεση PIM", Icon: Boxes, href: "/admin/catalog/templates/keyvoto" },
  xml: { title: "Από XML feed", Icon: FileCode2, href: "/admin/catalog/templates/xml" },
  file: { title: "Από αρχείο (Excel/CSV)", Icon: FileUp, href: "/admin/catalog/templates/kentro" },
} as const;
const day = (d: Date) => d.toLocaleDateString("el-GR", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "Europe/Athens" });
export const dynamic = "force-dynamic";

/** Templates excel προς τους προμηθευτές (ανά μάρκα, ένα φύλλο ανά κατηγορία) και μαζική εισαγωγή προϊόντων από αυτά. */
export default async function TemplatesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePermission("catalog.products.read");
  const [brands, counts, groups, writeOn, pending, rules, channels] = await Promise.all([
    db.brand.findMany({ select: { id: true, name: true, s1Id: true }, orderBy: { name: "asc" } }),
    db.product.groupBy({ by: ["brandId"], _count: { _all: true } }),
    db.s1SpecGroup.findMany({ where: { missing: false, active: true, cat1: { not: null }, cat2: { not: null } }, select: { s1Id: true, name: true }, orderBy: { name: "asc" } }),
    itemWriteEnabled(),
    db.pendingItem.count({ where: { status: { in: ["pending", "error"] } } }),
    db.markupRule.count({ where: { active: true } }),
    loadChannels(),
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
      {/* ---------- τα τρία κανάλια ---------- */}
      <section data-help="templates.channels" aria-labelledby="hub-ch" className="grid gap-2">
        <h3 id="hub-ch" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Από πού μπαίνουν προϊόντα</h3>
        <nav aria-label="Κανάλια εισαγωγής" className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(min(100%,17rem),1fr))]">
          {channels.map((c) => {
            const m = CHANNEL[c.key];
            return (
              <Link key={c.key} href={m.href} className="group grid gap-2 rounded-xl border border-eu-line bg-white p-3 min-w-0 hover:border-eu-blue">
                <span className="flex items-center gap-2 min-w-0">
                  <m.Icon className="size-5 text-eu-blue shrink-0" aria-hidden />
                  <span className="font-bold text-eu-ink text-[length:var(--fs-15)] group-hover:text-eu-navy">{m.title}</span>
                  <ChevronRight className="size-4 text-eu-muted shrink-0 ms-auto" aria-hidden />
                </span>
                <span className="flex items-baseline gap-1.5 min-w-0">
                  <b className="font-heading text-eu-ink text-[length:var(--fs-24)] tabular-nums">{c.have.toLocaleString("el-GR")}</b>
                  <span className="text-eu-ink-3 text-[length:var(--fs-13)]">{c.haveLabel}</span>
                </span>
                <span className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-[length:var(--fs-13)] ${c.pending ? "bg-eu-yellow/30 text-eu-ink" : "bg-eu-surface text-eu-muted"}`}>
                  {c.pending ? <Hourglass className="size-3.5 shrink-0" aria-hidden /> : <Check className="size-3.5 shrink-0" aria-hidden />}
                  {c.pending ? <><b className="tabular-nums">{c.pending.toLocaleString("el-GR")}</b> {c.pendingLabel}</> : "τίποτα δεν εκκρεμεί"}
                </span>
                <span className="text-eu-muted text-[length:var(--fs-12)] tabular-nums">
                  {c.lastAt ? `Τελευταία εισαγωγή ${day(c.lastAt)}${c.lastCount ? ` · ${c.lastCount.toLocaleString("el-GR")} είδη` : ""}` : "Καμία εισαγωγή ακόμη"}
                </span>
              </Link>
            );
          })}
        </nav>
      </section>

      {/* ---------- εργαλεία, πιο ήσυχα ---------- */}
      <section data-help="templates.foreign" aria-labelledby="hub-tools" className="grid gap-2">
        <h3 id="hub-tools" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Εργαλεία</h3>
        <nav aria-label="Εργαλεία εισαγωγής" className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(min(100%,17rem),1fr))]">
          {[
            { href: "/admin/catalog/templates/nea-eidi", Icon: PackagePlus, title: "Νέα είδη προς δημιουργία", text: "Είδη από τα αρχεία που δεν υπάρχουν στο SoftOne — συμπλήρωση και έγκριση.", badge: pending ? `${pending} σε αναμονή` : null, show: true },
            { href: "/admin/catalog/templates/kanones-timon", Icon: Percent, title: "Κανόνες τιμολόγησης", text: "Markup από το κόστος στην τιμή web: γενικός κανόνας και εξαιρέσεις ανά μάρκα / κατηγορία.", badge: `${rules} ενεργοί`, show: true },
            { href: "/admin/catalog/templates/apenergopoiisi", Icon: PowerOff, title: "Απενεργοποίηση από Excel", text: "Κατευθείαν στην απενεργοποίηση, χωρίς αναγνώριση. Το Κέντρο εισαγωγής σε φέρνει εδώ μόνο του όταν ανεβάσεις λίστα κωδικών.", badge: "Προχωρημένο", show: canWrite },
            { href: "/admin/catalog/templates/import", Icon: FileUp, title: "Εισαγωγή από άλλο Excel", text: "Κατευθείαν στις στήλες, χωρίς αναγνώριση. Το χρειάζεσαι για «Νέα προεπισκόπηση» μιας πρόσφατης εισαγωγής.", badge: "Προχωρημένο", show: canWrite },
          ].filter((x) => x.show).map(({ href, Icon, title, text, badge }) => (
            <Link key={href} href={href} className="group flex gap-3 items-start rounded-xl border border-eu-line bg-white p-3 min-h-11 hover:border-eu-blue min-w-0">
              <Icon className="size-5 text-eu-muted shrink-0 mt-0.5" aria-hidden />
              <span className="grid gap-0.5 min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 font-bold text-eu-ink text-[length:var(--fs-15)] group-hover:text-eu-navy">{title}{badge && <span className="rounded-full px-2 py-0.5 bg-eu-chip text-eu-navy font-bold text-[length:var(--fs-12)] tabular-nums">{badge}</span>}</span>
                <span className="text-eu-muted text-[length:var(--fs-13)] leading-snug">{text}</span>
              </span>
              <ChevronRight className="size-4 text-eu-muted shrink-0 mt-1" aria-hidden />
            </Link>
          ))}
        </nav>
      </section>
      <SupplierSheets
        brands={brands.map((b) => ({ id: b.id, name: b.name, products: count.get(b.id) ?? 0, s1: !!b.s1Id }))}
        groups={groups.map((g) => ({ id: g.s1Id, name: g.name }))}
        canWrite={canWrite} canErp={canErp} writeOn={writeOn} flagOn={webFlagWriteEnabled()} hub={hub}
      />
    </div>
  );
}
