import Link from "next/link";
import type { ReactNode } from "react";
import { Ban, BellRing, Check, CircleDashed, Eye, FileText, Images, Inbox, LifeBuoy, MailX, MailQuestionMark, PackagePlus, Pencil, PhoneCall, Receipt, type LucideIcon } from "lucide-react";
import { Callout, focusRing } from "@/components/synergaton/ui";
import { KIND_LABEL, STATUS_LABEL, type Need, type NeedKind } from "@/lib/suppliers/core";
import type { Via, Why } from "@/lib/suppliers/board";

/** Κοινά κομμάτια των οθονών της Διαχείρισης Προμηθειών. Χρώμα πάντα μαζί με εικονίδιο και λέξη. */
export const KIND_ICON: Record<NeedKind, LucideIcon> = { prices: Receipt, photos: Images, content: FileText, new: PackagePlus };
export const field = `rounded-lg border border-eu-line bg-white px-3 min-h-11 text-[length:var(--fs-14)] text-eu-ink w-full ${focusRing}`;
export const box = "grid content-start gap-3 rounded-2xl border border-eu-line bg-white p-4 min-w-0";
export const h3 = "m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-17)]";
export const small = "text-eu-ink-3 text-[length:var(--fs-14)]";
export const day = (d: Date | string) => new Date(d).toLocaleDateString("el-GR", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Athens" });
export const when = (d: Date | string) => new Date(d).toLocaleString("el-GR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Athens" });

/** Πώς μας στέλνει ο καθένας: το χρώμα είναι ίδιο παντού για τον ίδιο τρόπο. */
export const VIA: Record<Via, { tag: string; text: string; color: string }> = {
  xlsx: { tag: "XLSX", text: "αρχεία όταν του τα ζητάμε", color: "bg-[#e8f4ec] text-eu-green" },
  xml: { tag: "XML", text: "στέλνει μόνος του", color: "bg-[#fdf1dc] text-[#8a5a0f]" },
  pim: { tag: "PIM", text: "περιεχόμενο από το Keyvoto", color: "bg-eu-chip text-eu-blue" },
};
export const Tag = ({ via }: { via: Via }) => <span title={`${VIA[via].tag}: ${VIA[via].text}`} className={`inline-grid h-3.5 min-w-7 place-items-center rounded-[3px] px-1 font-bold leading-none tracking-wide text-[length:var(--fs-8)] ${VIA[via].color}`}>{VIA[via].tag}</span>;

export function Head({ title, sub, action }: { title: string; sub: ReactNode; action?: ReactNode }) {
  return (
    <div className="eu-dense flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-28)]">{title}</h2>
        <p className="m-0 mt-1 max-w-[72ch] text-eu-ink-3 text-[length:var(--fs-15)]">{sub}</p>
      </div>
      {action}
    </div>
  );
}

const TONE = { warn: "bg-[#fdf3e1] text-[#8a5a0f]", bad: "bg-[#fdecea] text-[#b3261e]", good: "bg-[#e8f4ec] text-eu-green", info: "bg-eu-chip text-eu-blue", mute: "bg-eu-surface-2 text-eu-ink-2" };
const BY_STATUS: Record<string, [keyof typeof TONE, LucideIcon]> = { draft: ["bad", MailX], sent: ["warn", CircleDashed], opened: ["info", Eye], submitted: ["warn", Inbox], "needs-fix": ["info", Pencil], done: ["good", Check], cancelled: ["mute", Ban] };
const BY_WHY: Partial<Record<NonNullable<Why>, [keyof typeof TONE, LucideIcon, string]>> = { wrote: ["warn", MailQuestionMark, "Σας έγραψε"], call: ["bad", PhoneCall, "Δεν απαντά"], stuck: ["warn", LifeBuoy, "Κόλλησε στη δοκιμή"], "unsent-files": ["info", BellRing, "Ανέβασε, δεν υπέβαλε"] };

export function StatusBadge({ status, why }: { status: string; why?: Why }) {
  const [tone, Icon, text] = (why && BY_WHY[why]) ?? [...(BY_STATUS[status] ?? BY_STATUS.sent), STATUS_LABEL[status] ?? status];
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-bold text-[length:var(--fs-14)] leading-tight ${TONE[tone as keyof typeof TONE]}`}><Icon className="size-4 shrink-0" aria-hidden />{text as string}</span>;
}

export function Needs({ needs }: { needs: Need[] }) {
  return (
    <ul className="m-0 grid list-none gap-1 p-0">
      {needs.map((n) => { const Icon = KIND_ICON[n.kind]; return <li key={n.kind} className="flex items-center gap-2 text-eu-ink-2 text-[length:var(--fs-14)]"><Icon className="size-4 shrink-0 text-eu-blue" aria-hidden /><span>{KIND_LABEL[n.kind]}{n.count ? <span className="text-eu-muted tabular-nums"> ({n.count.toLocaleString("el-GR")})</span> : null}</span></li>; })}
    </ul>
  );
}

export function ModeBanner({ mode, canSettings }: { mode: { live: boolean; testEmail: string | null }; canSettings: boolean }) {
  if (mode.live) return null;
  return (
    <div data-help="suppliers.mode">
      <Callout tone="warn" title={mode.testEmail ? "Δοκιμαστική λειτουργία: κανένας προμηθευτής δεν παίρνει email" : "Η αποστολή δεν έχει ρυθμιστεί ακόμη"}
        action={canSettings ? <Link href="/admin/settings/suppliers" className={`inline-flex min-h-11 items-center font-bold text-eu-blue underline ${focusRing}`}>Ρυθμίσεις αποστολής</Link> : undefined}>
        {mode.testEmail ? <>Όλα τα emails, μαζί με τους κωδικούς εισόδου, έρχονται στο <b>{mode.testEmail}</b>. Έτσι βλέπεις όλη τη διαδρομή πριν τη δει ο πρώτος προμηθευτής.</> : "Γράψε πρώτα ένα δικό σου email για δοκιμές. Μέχρι τότε τα αιτήματα δεν φεύγουν."}
      </Callout>
    </div>
  );
}

export function Tabs({ on }: { on: "katalogos" | "erga" }) {
  const t = (key: typeof on, href: string, label: string) => <Link href={href} aria-current={on === key ? "page" : undefined} className={`inline-flex min-h-11 items-center border-b-[3px] px-1 font-bold text-[length:var(--fs-15)] ${focusRing} ${on === key ? "border-eu-blue text-eu-ink" : "border-transparent text-eu-ink-3 hover:text-eu-ink"}`}>{label}</Link>;
  return <nav data-help="suppliers.tabs" aria-label="Είδος αιτήματος" className="flex gap-6 border-b border-eu-line">{t("katalogos", "/admin/promithies", "Τιμές, φωτογραφίες, στοιχεία")}{t("erga", "/admin/promithies?tab=erga", "Ειδικές τιμές έργων")}</nav>;
}
