"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Plus, Pencil, Eye, MousePointerClick, LayoutTemplate, Pause, Play, Trash2, Copy, ChevronUp, ChevronDown, Search, Clock3, MonitorPlay } from "lucide-react";
import { SLOTS } from "@/lib/promo/landing-blocks";
import { duplicatePlacementAction, movePlacementPriorityAction, setPlacementStatusAction, type PlacementInput } from "@/app/admin/(shell)/prosfores/actions";
import { sx } from "@/components/ui/sx";
import type { BannerDesign, BannerProduct } from "@/lib/promo/banner-design";
import type { StickerParams } from "@/lib/stickers/model";
import { BannerThumb } from "./design/ui";

type Row = PlacementInput & { id: string; impressions: number; clicks: number; promoLive: boolean | null; /** σχεδιασμένο banner: ό,τι χρειάζεται η πραγματική μικρογραφία του, και το κοινό σχέδιο που ακολουθεί */ thumb: { design: BannerDesign; products: BannerProduct[]; sample: boolean; sticker: StickerParams | null; designName: string | null } | null };
const ST: Record<string, { label: string; cls: string }> = { draft: { label: "Πρόχειρο", cls: "bg-eu-surface-2 text-eu-muted" }, active: { label: "Ενεργό", cls: "bg-eu-green/10 text-eu-green" }, paused: { label: "Σε παύση", cls: "bg-eu-amber/10 text-eu-amber" }, archived: { label: "Αρχείο", cls: "bg-eu-surface-2 text-eu-muted" } };
const SOON_MS = 3 * 24 * 3600_000;

const live = (r: Row, now: number) => r.status === "active" && r.promoLive !== false && (!r.startsAt || +new Date(r.startsAt) <= now) && (!r.endsAt || +new Date(r.endsAt) > now);
const expiresSoon = (r: Row, now: number) => r.status === "active" && !!r.endsAt && +new Date(r.endsAt) - now > 0 && +new Date(r.endsAt) - now < SOON_MS;
const daysLeft = (r: Row, now: number) => Math.max(1, Math.ceil((+new Date(r.endsAt!) - now) / 86_400_000));

/** γκρι = σταθερό περιεχόμενο της σελίδας, μπλε = πού ακριβώς μπαίνει αυτό το banner. */
const SLOT_GLYPH: Record<string, string> = {
  "home-strip": "M2 4h44v6H2zM2 13h13v15H2zM17 13h13v15H17zM32 13h14v15H32z|M2 40h44v5H2z",
  "offers-top": "M2 4h44v6H2zM2 20h21v18H2zM25 20h21v18H25z|M2 12h44v6H2z",
  "listing-top": "M2 4h44v5H2zM2 11h10v34H2zM14 20h14v9H14zM30 20h16v9H30zM14 32h14v9H14zM30 32h16v9H30z|M14 11h32v7H14z",
  "pdp-below-buybox": "M2 4h44v5H2zM2 11h20v18H2zM24 11h22v18H24zM2 39h30v2H2zM2 43h20v2H2z|M2 31h44v6H2z",
  "cart-top": "M2 4h44v5H2zM2 18h44v3H2zM2 23h44v3H2zM2 28h44v3H2zM34 34h12v11H34z|M2 11h44v5H2z",
  "info-top": "M2 4h44v5H2zM2 21h44v2H2zM2 27h38v2H2zM2 33h44v2H2zM2 39h28v2H2z|M2 12h44v6H2z",
  "info-aside": "M2 4h44v5H2zM2 11h28v34H2z|M33 11h13v34H33z",
};
export function SlotGlyph({ slotKey, label }: { slotKey: string; label: string }) {
  const spec = SLOT_GLYPH[slotKey];
  if (!spec) return null;
  const [chrome, banner] = spec.split("|");
  return (
    <svg viewBox="0 0 48 48" className="size-9 shrink-0 rounded-lg border border-eu-line bg-eu-surface" role="img" aria-label={`Θέση στη σελίδα: ${label}`}>
      <title>{label}</title>
      <path d={chrome} className="fill-eu-muted-3" />
      <path d={banner} className="fill-eu-blue" />
    </svg>
  );
}

/**
 * Οι θέσεις της βιτρίνας σε πυκνό πλέγμα: ανά θέση τι φαίνεται τώρα, τα banners της με προβολές/κλικ/CTR και «+ Banner».
 * Κάθε banner ανοίγει στον δικό του editor (/admin/prosfores/theseis/<id>).
 */
export function PlacementsEditor({ rows }: { rows: Row[] }) {
  const [now] = useState(() => Date.now());
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [q, setQ] = useState("");

  const counts = useMemo(() => {
    const c = { active: 0, paused: 0, draft: 0, soon: 0 };
    for (const r of rows) { if (r.status === "active") c.active++; else if (r.status === "paused") c.paused++; else if (r.status === "draft") c.draft++; if (expiresSoon(r, now)) c.soon++; }
    return c;
  }, [rows, now]);

  const setStatus = (r: Row, status: "active" | "paused" | "archived") => {
    if (status === "archived" && !window.confirm(`Να διαγραφεί το banner «${r.title}»; Δεν θα φαίνεται πουθενά πια.`)) return;
    setBusy(r.id);
    start(async () => { await setPlacementStatusAction(r.id, status); setBusy(null); router.refresh(); });
  };
  const duplicate = (r: Row) => { setBusy(r.id); start(async () => { await duplicatePlacementAction(r.id); setBusy(null); router.refresh(); }); };
  const move = (r: Row, dir: "up" | "down") => { setBusy(r.id); start(async () => { await movePlacementPriorityAction(r.id, dir); setBusy(null); router.refresh(); }); };

  return (
    <div className="grid gap-4">
      <div data-help="ads.toolbar" className="flex flex-wrap items-center gap-2 rounded-2xl bg-white border border-eu-line p-3">
        <Link data-help="ads.new" href="/admin/prosfores/theseis/topothetisi" className="inline-flex items-center gap-1.5 rounded-full bg-eu-navy text-white px-4 min-h-10 font-extrabold text-[length:var(--fs-14)] hover:bg-eu-blue"><Plus className="size-4" aria-hidden />Νέο banner</Link>
        <span className="rounded-full bg-eu-green/10 text-eu-green font-bold px-3 py-1.5 text-[length:var(--fs-13)]">{counts.active} ενεργά</span>
        <span className="rounded-full bg-eu-amber/10 text-eu-amber font-bold px-3 py-1.5 text-[length:var(--fs-13)]">{counts.paused} σε παύση</span>
        <span className="rounded-full bg-eu-surface-2 text-eu-muted font-bold px-3 py-1.5 text-[length:var(--fs-13)]">{counts.draft} πρόχειρα</span>
        {counts.soon > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-eu-red/10 text-eu-red font-bold px-3 py-1.5 text-[length:var(--fs-13)]"><Clock3 className="size-3.5" aria-hidden />{counts.soon} λήγει σύντομα</span>}
        <Link href="/admin/prosfores/banner-design" className="inline-flex items-center gap-1.5 rounded-full border border-eu-line px-3 min-h-10 font-bold text-[length:var(--fs-13)] hover:border-eu-navy"><LayoutTemplate className="size-4" aria-hidden />Banner Design</Link>
        <Link href="/admin/prosfores/theseis/preview" className="inline-flex items-center gap-1.5 rounded-full border border-eu-line px-3 min-h-10 font-bold text-[length:var(--fs-13)] hover:border-eu-navy"><MonitorPlay className="size-4" aria-hidden />Live προεπισκόπηση ζωνών</Link>
        <div className="ml-auto relative min-w-[14rem]">
          <Search className="size-4 text-eu-muted absolute left-3 top-1/2 -translate-y-1/2" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Αναζήτηση banner…" aria-label="Αναζήτηση banner" className="w-full rounded-full border border-eu-line pl-9 pr-3 min-h-10 text-[length:var(--fs-13)]" />
        </div>
      </div>
      <ul data-help="promo.slots" className="m-0 p-0 list-none grid gap-3 @3xl:grid-cols-2 @6xl:grid-cols-3">
        {SLOTS.map((s) => {
          const list = rows.filter((r) => r.slot === s.key).sort((a, b) => a.priority - b.priority);
          const showing = list.filter((r) => live(r, now))[0];
          return (
            <li key={s.key} className="rounded-2xl bg-white border border-eu-line p-3 grid gap-2 content-start min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex items-start gap-2">
                  <SlotGlyph slotKey={s.key} label={s.label} />
                  <div className="min-w-0"><h3 className="m-0 font-bold text-eu-ink text-[length:var(--fs-15)] leading-snug">{s.label}</h3><div className="text-eu-muted text-[length:var(--fs-12)]">{s.size}</div></div>
                </div>
                <Link href={`/admin/prosfores/theseis/topothetisi?slot=${s.key}`} aria-label={`Νέο banner: ${s.label}`} className="shrink-0 inline-flex items-center gap-1 rounded-full border border-eu-line px-3 min-h-10 font-bold text-[length:var(--fs-13)] hover:border-eu-navy"><Plus className="size-4" aria-hidden /> Banner</Link>
              </div>
              <p className={`m-0 rounded-lg px-2.5 py-1.5 text-[length:var(--fs-13)] font-bold ${showing ? "bg-eu-green/10 text-eu-green" : "bg-eu-surface text-eu-muted"}`}>{showing ? `Τώρα φαίνεται: ${showing.title}` : "Κενή — δεν φαίνεται τίποτα"}</p>
              {list.length > 0 && (
                <ul className="m-0 p-0 list-none grid gap-1.5">
                  {list.map((r, i) => {
                    const sThumb = sx({ backgroundImage: r.image ? `url("${r.image}")` : undefined });
                    const rowBusy = pending && busy === r.id;
                    const matches = !q.trim() || r.title.toLowerCase().includes(q.trim().toLowerCase());
                    const soon = expiresSoon(r, now);
                    return matches && (
                    <li key={r.id} className={`grid gap-1.5 rounded-xl border border-eu-line p-1.5 hover:border-eu-blue ${rowBusy ? "opacity-50" : ""}`}>
                      {r.thumb && (
                        <div data-help="ads.thumb" className="relative grid gap-1">
                          <Link href={`/admin/prosfores/theseis/${r.id}`} aria-label={`Άνοιγμα banner: ${r.title}`} className="absolute inset-0 z-10 rounded-xl focus-visible:outline-2 focus-visible:outline-eu-blue" />
                          <BannerThumb d={r.thumb.design} products={r.thumb.products} sticker={r.thumb.sticker} />
                          <span className="flex flex-wrap items-center gap-1.5 px-0.5 text-[length:var(--fs-12)]">
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold ${r.thumb.designName ? "bg-eu-chip text-eu-navy" : "bg-eu-amber/15 text-eu-ink"}`}><LayoutTemplate className="size-3" aria-hidden />{r.thumb.designName ? `Σχέδιο: ${r.thumb.designName}` : "Χωρίς σχέδιο"}</span>
                            {r.thumb.sample && <span className="text-eu-muted">δείγμα προϊόντων · τα δικά του δεν φαίνονται τώρα</span>}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-1 min-w-0">
                      <div className="flex flex-col shrink-0">
                        <button type="button" disabled={rowBusy || i === 0} aria-label="Ανέβασμα προτεραιότητας" title="Ανέβασμα προτεραιότητας" onClick={() => move(r, "up")} className="grid place-items-center size-6 rounded text-eu-muted hover:bg-eu-surface disabled:opacity-30"><ChevronUp className="size-3.5" aria-hidden /></button>
                        <button type="button" disabled={rowBusy || i === list.length - 1} aria-label="Κατέβασμα προτεραιότητας" title="Κατέβασμα προτεραιότητας" onClick={() => move(r, "down")} className="grid place-items-center size-6 rounded text-eu-muted hover:bg-eu-surface disabled:opacity-30"><ChevronDown className="size-3.5" aria-hidden /></button>
                      </div>
                      <Link href={`/admin/prosfores/theseis/${r.id}`} className={`min-w-0 flex-1 grid items-center gap-2 ${r.thumb ? "" : "grid-cols-[4.5rem_minmax(0,1fr)]"}`}>
                        {sThumb.node}
                        {r.thumb ? null : r.image ? <span className={`h-10 rounded-lg bg-center bg-cover border border-eu-line ${sThumb.className}`} aria-hidden /> : <span className="h-10 rounded-lg bg-eu-surface grid place-items-center text-eu-muted text-[length:var(--fs-12)]">χωρίς</span>}
                        <span className="min-w-0 grid">
                          <span className="font-bold text-eu-ink text-[length:var(--fs-13)] truncate">{r.title}</span>
                          <span className="text-eu-muted text-[length:var(--fs-12)] tabular-nums inline-flex flex-wrap items-center gap-x-2">
                            <span className={`rounded-full px-1.5 py-0.5 font-bold text-[length:var(--fs-11)] ${ST[r.status].cls}`}>{ST[r.status].label}</span>
                            {r.promoLive === false && <span>προσφορά ανενεργή</span>}
                            {soon && <span className="inline-flex items-center gap-0.5 text-eu-red font-semibold"><Clock3 className="size-3" aria-hidden />λήγει σε {daysLeft(r, now)}{daysLeft(r, now) === 1 ? " μέρα" : " μέρες"}</span>}
                            <span className="inline-flex items-center gap-0.5"><Eye className="size-3" aria-hidden />{r.impressions.toLocaleString("el-GR")}</span>
                            <span className="inline-flex items-center gap-0.5"><MousePointerClick className="size-3" aria-hidden />{r.clicks.toLocaleString("el-GR")}</span>
                            {r.impressions > 0 && <span>CTR {((r.clicks / r.impressions) * 100).toLocaleString("el-GR", { maximumFractionDigits: 2 })} %</span>}
                          </span>
                        </span>
                      </Link>
                      <Link href={`/admin/prosfores/theseis/${r.id}`} aria-label="Αλλαγή" className="shrink-0 grid place-items-center size-9 rounded-lg text-eu-muted hover:bg-eu-surface"><Pencil className="size-4" aria-hidden /></Link>
                      {r.thumb && <Link data-help="ads.reuse" href={`/admin/prosfores/theseis/topothetisi?design=ad:${r.id}`} className="shrink-0 inline-flex items-center rounded-full border border-eu-line px-3 min-h-9 font-bold text-eu-navy text-[length:var(--fs-13)] hover:border-eu-navy">Βάλ’ το ξανά</Link>}
                      <button type="button" disabled={rowBusy} aria-label="Αντιγραφή" title="Αντιγραφή" onClick={() => duplicate(r)} className="shrink-0 grid place-items-center size-9 rounded-lg text-eu-muted hover:bg-eu-surface disabled:opacity-50"><Copy className="size-4" aria-hidden /></button>
                      {r.status === "paused"
                        ? <button type="button" disabled={rowBusy} aria-label="Επανενεργοποίηση" title="Επανενεργοποίηση" onClick={() => setStatus(r, "active")} className="shrink-0 grid place-items-center size-9 rounded-lg text-eu-green hover:bg-eu-green/10 disabled:opacity-50"><Play className="size-4" aria-hidden /></button>
                        : <button type="button" disabled={rowBusy} aria-label="Απενεργοποίηση" title="Απενεργοποίηση" onClick={() => setStatus(r, "paused")} className="shrink-0 grid place-items-center size-9 rounded-lg text-eu-muted hover:bg-eu-surface disabled:opacity-50"><Pause className="size-4" aria-hidden /></button>}
                      <button type="button" disabled={rowBusy} aria-label="Διαγραφή" title="Διαγραφή" onClick={() => setStatus(r, "archived")} className="shrink-0 grid place-items-center size-9 rounded-lg text-eu-red hover:bg-eu-red/10 disabled:opacity-50"><Trash2 className="size-4" aria-hidden /></button>
                      </div>
                    </li>
                  ); })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
