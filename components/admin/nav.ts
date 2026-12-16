import type { LucideIcon } from "lucide-react";
import {
  GitBranch, Palette,
  BadgeCheck, BadgePercent, BookOpen, BookText, BarChart3, Box, Boxes, Database, DatabaseBackup, FileSpreadsheet, FolderKanban, FolderTree, Images, LayoutDashboard, LayoutTemplate, ListChecks, Mail, Megaphone, Package, Radar,
  RefreshCw, ScanText, ScrollText, Settings, ShieldCheck, ShieldHalf, ShoppingBag, Sticker, Store, Truck, Users, Wrench, Zap, CalendarCheck,
  BookOpenCheck, Contact, ListTodo, MailCheck, Send, Handshake, HeartPulse, PackagePlus, Sparkles, Receipt, Newspaper, UserRound, Warehouse, Map as MapIcon, Scale, Timer, Percent, Ruler, CreditCard,
} from "lucide-react";
import type { Feature } from "@/lib/admin/features";

export interface AdminNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** permission needed to see it (wildcards allowed) · "*" = κάθε συνδεδεμένος */
  perm: string;
  /** δεν έχει υλοποιηθεί ακόμη — δεν εμφανίζεται στο μενού */
  soon?: boolean;
  /** visible only to the super-admin role, regardless of permissions */
  superOnly?: boolean;
  /** εμφανίζεται μόνο όταν η λειτουργία είναι ενεργή στις Ρυθμίσεις */
  feature?: Feature;
}
export interface AdminNavGroup {
  label: string;
  items: AdminNavItem[];
}

/**
 * Το μενού της διαχείρισης, ανά περιοχή εργασίας. Ένα στοιχείο φαίνεται μόνο αν ο χρήστης έχει το δικαίωμα ΚΑΙ η
 * λειτουργία είναι ενεργή στις Ρυθμίσεις (`feature`)· όσα είναι «σύντομα» δεν φαίνονται καθόλου.
 */
export const ADMIN_NAV: AdminNavGroup[] = [
  { label: "Dashboard", items: [{ href: "/admin", label: "Dashboard", icon: LayoutDashboard, perm: "*" }] },
  {
    label: "Πωλήσεις & πελάτες",
    items: [
      { href: "/admin/orders", label: "Παραγγελίες", icon: ShoppingBag, perm: "orders.read" },
      { href: "/admin/orders/pliromes", label: "Αποτυχημένες πληρωμές", icon: CreditCard, perm: "orders.read" },
      { href: "/admin/orders/enimerosi", label: "Ρυθμίσεις ενημέρωσης", icon: Mail, perm: "orders.write" },
      { href: "/admin/customers", label: "Πελάτες", icon: Users, perm: "customers.read" },
      { href: "/admin/stores", label: "Καταστήματα", icon: Store, perm: "stores.read" },
      { href: "/admin/synergates", label: "Συνεργάτες (B2B)", icon: Handshake, perm: "stores.partners.read" },
      { href: "/admin/synergates/anaplirosis", label: "Αναπληρώσεις (B2B)", icon: PackagePlus, perm: "stores.partners.read" },
      { href: "/admin/synergates/endiaferon", label: "Ενδιαφέρον συνεργατών", icon: Sparkles, perm: "stores.partners.read" },
      { href: "/admin/gdpr", label: "GDPR", icon: ShieldCheck, perm: "customers.read" },
      { href: "/admin/rfp", label: "Αιτήματα προσφοράς", icon: Receipt, perm: "rfp.read" },
      { href: "/admin/service", label: "Service & ραντεβού", icon: Wrench, perm: "service.tickets.read" },
      { href: "/admin/eggyiseis", label: "Εγγυήσεις συσκευών", icon: ShieldHalf, perm: "service.tickets.read" },
    ],
  },
  {
    label: "Αποστολές",
    items: [
      { href: "/admin/apostoles", label: "Αποστολές", icon: Truck, perm: "catalog.products.read" },
      { href: "/admin/apostoles/vouchers", label: "Vouchers courier", icon: Truck, perm: "orders.read", feature: "vouchers" },
      { href: "/admin/apostoles/kentro", label: "Κέντρο ελέγχου αποστολών", icon: Radar, perm: "orders.read" },
      { href: "/admin/apostoles/timokatalogoi", label: "Τιμοκατάλογοι μεταφορικών", icon: Receipt, perm: "catalog.products.read" },
      { href: "/admin/apostoles/praktoreia", label: "Πρακτορεία", icon: Warehouse, perm: "stores.partners.read" },
      { href: "/admin/apostoles/xartis", label: "Χάρτης δικτύου", icon: MapIcon, perm: "stores.partners.read" },
    ],
  },
  {
    label: "Κατάλογος",
    items: [
      { href: "/admin/catalog", label: "Προϊόντα", icon: Package, perm: "catalog.products.read" },
      { href: "/admin/catalog/categories", label: "Κατηγορίες", icon: FolderTree, perm: "catalog.products.read" },
      { href: "/admin/catalog/specs", label: "Χαρακτηριστικά", icon: ListChecks, perm: "catalog.products.read" },
      { href: "/admin/catalog/completeness", label: "Πληρότητα", icon: BadgeCheck, perm: "catalog.products.read" },
      { href: "/admin/catalog/dimensions/missing", label: "Διαστάσεις & βάρος", icon: Ruler, perm: "catalog.products.read" },
      { href: "/admin/catalog/competitors", label: "Σύγκριση τιμών", icon: Scale, perm: "catalog.products.read" },
      { href: "/admin/catalog/timologisi", label: "Τιμολόγηση", icon: Percent, perm: "catalog.products.read" },
      { href: "/admin/catalog/availability", label: "Διαθεσιμότητα", icon: CalendarCheck, perm: "catalog.products.read" },
      { href: "/admin/catalog?type=set", label: "Σετ ειδών", icon: Boxes, perm: "catalog.products.read" },
      { href: "/admin/catalog/templates", label: "Templates & excel", icon: FileSpreadsheet, perm: "catalog.products.read" },
      { href: "/admin/catalog/banners", label: "Απόδελτίωση banners", icon: ScanText, perm: "catalog.products.write" },
      { href: "/admin/eprel", label: "Ενεργειακές ετικέτες (EPREL)", icon: Zap, perm: "catalog.products.read" },
      { href: "/admin/ar", label: "AR · στον χώρο σου", icon: Box, perm: "catalog.products.read" },
    ],
  },
  {
    label: "Διαχείριση Προμηθειών",
    items: [
      { href: "/admin/promithies", label: "Ποιος έστειλε", icon: ListTodo, perm: "suppliers.read" },
      { href: "/admin/promithies/neo", label: "Νέο αίτημα", icon: Send, perm: "suppliers.write" },
      { href: "/admin/promithies/promitheutes", label: "Προμηθευτές & επαφές", icon: Contact, perm: "suppliers.read" },
      { href: "/admin/promithies/odigos", label: "Οδηγός αρχείων", icon: BookOpenCheck, perm: "suppliers.read" },
      { href: "/admin/settings/suppliers", label: "Ρυθμίσεις αποστολής", icon: MailCheck, perm: "settings.read" },
    ],
  },
  {
    // Όλη η διαδρομή μιας καμπάνιας σε ένα σημείο: φάκελος → προσφορά → banners → ζώνες όπου εμφανίζονται.
    label: "Καμπάνιες & banners",
    items: [
      { href: "/admin/prosfores/kampanies", label: "Καμπάνιες", icon: FolderKanban, perm: "catalog.promos.write" },
      { href: "/admin/prosfores", label: "Προσφορές & κουπόνια", icon: BadgePercent, perm: "catalog.promos.write" },
      { href: "/admin/prosfores/banner-design", label: "Banner Design", icon: Palette, perm: "catalog.promos.write" },
      { href: "/admin/prosfores/theseis", label: "Banners", icon: Megaphone, perm: "catalog.promos.write" },
      { href: "/admin/stickers", label: "Stickers", icon: Sticker, perm: "catalog.promos.write" },
      { href: "/admin/cms/home", label: "Ζώνες αρχικής", icon: LayoutTemplate, perm: "cms.zones.read" },
      { href: "/admin/cms/pages", label: "Ζώνες σελίδων", icon: LayoutTemplate, perm: "cms.pages.write" },
      { href: "/admin/cms/slides", label: "Hero slides", icon: LayoutTemplate, perm: "cms.slides.write" },
      { href: "/admin/cms/campaigns", label: "Καμπάνιες κατασκευαστών", icon: Megaphone, perm: "cms.zones.read" },
    ],
  },
  {
    label: "Υπηρεσίες",
    items: [
      { href: "/admin/ypiresies", label: "Υπηρεσίες", icon: Wrench, perm: "catalog.products.read" },
      { href: "/admin/epektasi-eggyisis", label: "Επέκταση εγγύησης", icon: ShieldCheck, perm: "catalog.products.read" },
    ],
  },
  {
    label: "Περιεχόμενο",
    items: [
      { href: "/admin/cms/brand-stores", label: "Σελίδες μαρκών", icon: Store, perm: "cms.brandstores.write" },
      { href: "/admin/cms/components", label: "Συλλογή components", icon: LayoutTemplate, perm: "cms.pages.write" },
      { href: "/admin/cms/copy", label: "Κείμενα UI", icon: ScrollText, perm: "cms.copy.write" },
      { href: "/admin/katalogoi", label: "Ψηφιακοί κατάλογοι", icon: BookText, perm: "cms.pages.write" },
      { href: "/admin/wellness", label: "Euronics Wellness", icon: HeartPulse, perm: "cms.pages.write" },
      { href: "/admin/media", label: "Media", icon: Images, perm: "cms.media.read" },
    ],
  },
  {
    label: "Blog",
    items: [
      { href: "/admin/blog", label: "Άρθρα", icon: Newspaper, perm: "cms.news.write" },
      { href: "/admin/blog/katigories", label: "Κατηγορίες", icon: FolderTree, perm: "cms.news.write" },
      { href: "/admin/blog/syggrafeis", label: "Συγγραφείς", icon: UserRound, perm: "cms.news.write" },
    ],
  },
  {
    label: "Marketing & αναφορές",
    items: [
      { href: "/admin/newsletter", label: "Newsletter", icon: Megaphone, perm: "marketing.newsletter.write" },
      { href: "/admin/emails", label: "Emails πελατών", icon: Mail, perm: "marketing.emails.write" },
      { href: "/admin/ermis", label: "Ερμής · δοκιμές", icon: Sparkles, perm: "marketing.advisor.write" },
      { href: "/admin/radar", label: "Ραντάρ ζήτησης", icon: Radar, perm: "marketing.radar.read", feature: "advisor" },
      { href: "/admin/reports", label: "Αναφορές", icon: BarChart3, perm: "reports.read" },
    ],
  },
  {
    label: "SoftOne ERP",
    items: [
      { href: "/admin/softone", label: "Βασικοί πίνακες", icon: Database, perm: "settings.integrations.write", feature: "softone" },
      { href: "/admin/softone/chain", label: "Πορεία παραστατικού", icon: GitBranch, perm: "orders.read", feature: "softone" },
      { href: "/admin/softone/brand/logos", label: "Λογότυπα μαρκών", icon: BadgeCheck, perm: "settings.integrations.write", feature: "softone" },
      { href: "/admin/softone/sync", label: "Συγχρονισμοί & ιστορικό", icon: RefreshCw, perm: "settings.integrations.write", feature: "softone" },
      { href: "/admin/softone/log", label: "Καταγραφή κλήσεων", icon: ScrollText, perm: "settings.integrations.write", feature: "softone" },
      { href: "/admin/softone/catalog", label: "Κατάλογος & CCC", icon: Package, perm: "catalog.products.read", feature: "softone" },
      { href: "/admin/softone/customers", label: "Πελάτες ERP", icon: Users, perm: "settings.integrations.write", feature: "softone" },
      { href: "/admin/softone/timologiakes", label: "Τιμολογιακές πολιτικές", icon: BadgePercent, perm: "*", superOnly: true, feature: "softone" },
      { href: "/admin/softone/orders", label: "Παραγγελίες προς ERP", icon: ShoppingBag, perm: "settings.integrations.write", soon: true, feature: "softone" },
    ],
  },
  { label: "Βοήθεια", items: [{ href: "/admin/help", label: "Wiki & οδηγοί", icon: BookOpen, perm: "*" }] },
  {
    label: "Διαχείριση",
    items: [
      { href: "/admin/settings", label: "Ρυθμίσεις & διασυνδέσεις", icon: Settings, perm: "settings.read" },
      { href: "/admin/settings/softone", label: "SoftOne · σύνδεση", icon: Database, perm: "settings.read" },
      { href: "/admin/staff", label: "Χρήστες", icon: Users, perm: "staff.read" },
      { href: "/admin/staff/anafora", label: "Αναφορά δραστηριότητας", icon: Timer, perm: "*", superOnly: true },
      { href: "/admin/roles", label: "Ρόλοι & δικαιώματα", icon: ShieldCheck, perm: "staff.roles.write" },
      { href: "/admin/audit", label: "Audit log", icon: ScrollText, perm: "audit.read" },
      { href: "/admin/backups", label: "Backups βάσης", icon: DatabaseBackup, perm: "*", superOnly: true },
      { href: "/admin/asfaleia", label: "Ασφάλεια", icon: ShieldHalf, perm: "*", superOnly: true },
    ],
  },
];

/** Τα στοιχεία του μενού που βλέπει ο χρήστης: δικαίωμα + ενεργή λειτουργία, χωρίς όσα δεν έχουν υλοποιηθεί. */
export function visibleNav(user: { roles: string[]; permissions: string[] }, features: Partial<Record<Feature, boolean>>, can: (perms: string[], key: string) => boolean): AdminNavGroup[] {
  return ADMIN_NAV.map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.soon && (!i.feature || features[i.feature]) && (i.superOnly ? user.roles.includes("super-admin") : i.perm === "*" || can(user.permissions, i.perm))),
  })).filter((g) => g.items.length);
}
