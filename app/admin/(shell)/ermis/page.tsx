import Link from "next/link";
import { CircleAlert, CircleCheck, CircleX } from "lucide-react";
import { requirePermission } from "@/lib/rbac/guard";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings/store";
import { getAi, overBudget } from "@/lib/ai/openrouter";
import { ErmisTester } from "@/components/admin/ermis/ErmisTester";

export const metadata = { title: "Ερμής · δοκιμές" };
export const dynamic = "force-dynamic";
// μία απάντηση με AI παίρνει 5–20″
export const maxDuration = 60;

type Tone = "good" | "warn" | "bad";
const TONE: Record<Tone, { icon: typeof CircleCheck; cls: string }> = {
  good: { icon: CircleCheck, cls: "text-eu-green" },
  warn: { icon: CircleAlert, cls: "text-eu-amber" },
  bad: { icon: CircleX, cls: "text-eu-red" },
};

function Status({ label, value, sub, tone, href }: { label: string; value: string; sub: string; tone: Tone; href?: string }) {
  const { icon: Icon, cls } = TONE[tone];
  return (
    <div className="rounded-2xl bg-white border border-eu-line p-4 grid gap-1 content-start">
      <div className="text-eu-muted text-[length:var(--fs-13)]">{label}</div>
      <div className={`flex items-center gap-2 font-heading font-bold text-[length:var(--fs-18)] ${cls}`}><Icon className="size-5 shrink-0" aria-hidden />{value}</div>
      <div className="text-eu-ink-3 text-[length:var(--fs-13)]">{sub}</div>
      {href && <Link href={href} className="text-eu-blue font-bold text-[length:var(--fs-13)] hover:underline">Αλλαγή στις ρυθμίσεις</Link>}
    </div>
  );
}

export default async function ErmisTestPage() {
  await requirePermission("marketing.advisor.write");
  const [general, ai, cfg, guides] = await Promise.all([getSetting("general"), getSetting("ai"), getAi(), db.advisorGuide.aggregate({ _count: true, _max: { updatedAt: true } }).catch(() => null)]);
  const budgetOut = cfg ? await overBudget(cfg) : false;
  const hidden = general.data.advisorOff === true;
  const siteAi = ai.data.advisorEnabled !== false;
  const model = cfg ? (cfg.provider === "anthropic" ? `Claude (${cfg.claudeModel})` : "OpenRouter") : "";
  const last = guides?._max.updatedAt;
  return (
    <div className="grid gap-5 min-w-0">
      <div>
        <div className="font-extrabold text-eu-blue text-[length:var(--fs-13)]">Ερμής</div>
        <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-28)]">Δοκιμές πριν το live</h2>
        <p className="m-0 mt-1 text-eu-ink-3 text-[length:var(--fs-15)] max-w-[80ch]">Μιλάτε με τον Ερμή όπως θα μιλά στους πελάτες: ίδιος κατάλογος, τιμές, καταστήματα και πολιτικές. Οι δοκιμές δουλεύουν και όταν ο Ερμής είναι κρυφός στο site, δεν τις βλέπει κανένας πελάτης και δεν μπαίνουν στο ιστορικό συζητήσεων. Το κόστος AI μετράει στην αναφορά «Κόστος AI».</p>
      </div>
      <div data-help="ermis.status" className="grid grid-cols-1 @lg:grid-cols-2 @5xl:grid-cols-4 gap-3">
        <Status label="Ο Ερμής στο site" value={hidden ? "Κρυφός" : "Ορατός"} tone={hidden ? "warn" : "good"} sub={hidden ? "Οι πελάτες δεν τον βλέπουν ακόμη" : "Οι πελάτες τον βλέπουν τώρα"} href="/admin/settings/general#f-advisorOff" />
        <Status label="Απαντήσεις με AI στο site" value={siteAi ? "Ανοιχτές" : "Κλειστές"} tone={siteAi ? "good" : "warn"} sub={siteAi ? "Στο site απαντά με AI" : "Στο site θα απαντούσε μόνο με έτοιμους κανόνες"} href="/admin/settings/ai#f-advisorEnabled" />
        <Status label="AI για τις δοκιμές" value={!cfg ? "Λείπει κλειδί" : budgetOut ? "Τέλος ορίου ημέρας" : "Διαθέσιμο"} tone={!cfg || budgetOut ? "bad" : "good"} sub={!cfg ? "Χωρίς κλειδί AI απαντά μόνο με κανόνες" : budgetOut ? "Ξαναδουλεύει αύριο ή με μεγαλύτερο όριο κόστους" : model} href={!cfg || budgetOut ? "/admin/settings/ai" : undefined} />
        <Status label="Εκπαίδευση κατηγοριών" value={guides ? `${guides._count} κατηγορίες` : "Χωρίς οδηγούς"} tone={guides?._count ? "good" : "warn"} sub={last ? `Τελευταία ${last.toLocaleString("el-GR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Athens" })} · ενημερώνεται κάθε βράδυ 04:30` : "Ενημερώνεται κάθε βράδυ 04:30"} />
      </div>
      <ErmisTester aiAvailable={!!cfg && !budgetOut} />
    </div>
  );
}
