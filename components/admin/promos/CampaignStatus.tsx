"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ExternalLink, Link2, Loader2, Pause, Pencil, Play, Plus, SlidersHorizontal, Trash2, TriangleAlert, Undo2, X } from "lucide-react";
import { sx } from "@/components/ui/sx";
import { DesignedBanner } from "@/components/promo/DesignedBanner";
import { SLOTS } from "@/lib/promo/landing-blocks";
import { CAMPAIGN_STATUS } from "@/lib/promo/campaign-core";
import { BANNER_STATE, clickRate, textIssues, type BannerState, type TextCheck } from "@/lib/promo/campaign-status-core";
import type { StatusBanner, StatusData } from "@/lib/promo/campaign-status";
import { savePlacementAction, setPlacementStatusAction, type PlacementInput } from "@/app/admin/(shell)/prosfores/actions";
import { campaignStateAction } from "@/app/admin/(shell)/prosfores/kampanies/actions";
import { btn, btnDanger, btnPri, card, ConfirmDialog, field, h3, Lamp, secH, TextCheckChip } from "./status-ui";
import { QuickBasics, QuickProducts, useLiveProducts } from "./BannerQuick";
import { ImageUrlField } from "./ImageUrlField";
import { SiteLinkInput } from "@/components/admin/SiteLinkInput";
import { HOME_TABS, HomeTiles, HomeZone, homeIssues, isHomeKey, type HomeKey } from "./CampaignHome";

/**
 * Οι 7 θέσεις του site ως μικρογραφία σελίδας: σύντομο όνομα, σε ποιες σελίδες είναι, και σκίτσο της σελίδας σε ποσοστά
 * [x, y, πλάτος, ύψος] — `ban` είναι το σημείο του banner.
 */
type Box = [number, number, number, number];
const ZONES: Record<string, { name: string; /** πιο σύντομο, για τις καρτέλες του παραθύρου */ tab?: string; where: string; boxes: Box[]; ban: Box; narrow?: string }> = {
  "home-strip": { name: "Αρχική", where: "Αρχική σελίδα", boxes: [[6, 15, 88, 26], [6, 46, 27, 16], [36.5, 46, 27, 16], [67, 46, 27, 16]], ban: [6, 68, 88, 20] },
  "offers-top": { name: "Σελίδα προσφορών", tab: "Προσφορές", where: "Σελίδα προσφορών", boxes: [[6, 46, 19, 42], [29, 46, 19, 42], [52, 46, 19, 42], [75, 46, 19, 42]], ban: [6, 15, 88, 24] },
  "listing-top": { name: "Λίστες κατηγοριών", tab: "Κατηγορίες", where: "Κάθε λίστα κατηγορίας", boxes: [[6, 38, 20, 54], [30, 38, 19, 24], [52.5, 38, 19, 24], [75, 38, 19, 24], [30, 68, 19, 24], [52.5, 68, 19, 24], [75, 68, 19, 24]], ban: [6, 15, 88, 17] },
  "pdp-below-buybox": { name: "Σελίδα προϊόντος", tab: "Προϊόν", where: "Κάθε σελίδα προϊόντος", boxes: [[6, 15, 44, 44], [56, 15, 38, 8], [68, 28, 26, 12], [56, 46, 38, 13]], ban: [6, 65, 44, 24], narrow: "max-w-[40rem]" },
  "cart-top": { name: "Καλάθι", where: "Καλάθι", boxes: [[6, 36, 54, 14], [6, 54, 54, 14], [6, 72, 54, 14], [66, 36, 28, 38]], ban: [6, 15, 88, 15] },
  "info-top": { name: "Πληροφοριακές, πλάτος", tab: "Πληροφοριακές", where: "Πληροφοριακές σελίδες", boxes: [[6, 44, 60, 6], [6, 55, 88, 5], [6, 65, 88, 5], [6, 75, 70, 5]], ban: [6, 15, 88, 22] },
  "info-aside": { name: "Πληροφοριακές, στήλη", tab: "Πλαϊνή στήλη", where: "Πληροφοριακές σελίδες", boxes: [[6, 15, 40, 6], [6, 27, 54, 5], [6, 37, 54, 5], [6, 47, 54, 5], [6, 57, 44, 5]], ban: [66, 15, 28, 38], narrow: "max-w-[26rem]" },
};
const zoneOf = (slot: string): (typeof ZONES)[string] => ZONES[slot] ?? { name: slot, where: slot, boxes: [], ban: [6, 15, 88, 20] };

const n = (x: number) => x.toLocaleString("el-GR");
const day = (iso: string) => new Date(iso).toLocaleDateString("el-GR", { day: "numeric", month: "short", timeZone: "Europe/Athens" });
const dayTime = (iso: string) => new Date(iso).toLocaleString("el-GR", { weekday: "long", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/Athens" });
const PROMO_STATUS: Record<string, string> = { draft: "Πρόχειρη", scheduled: "Προγραμματισμένη", active: "Ενεργή", paused: "Σε παύση", ended: "Έληξε" };

/** Όλα τα κείμενα ενός σχεδιασμένου banner σε μία γραμμή, για τον έλεγχο. Έτοιμη εικόνα: το κείμενο είναι μέσα στην εικόνα. */
const issuesOf = (b: PlacementInput, c: TextCheck) => (b.design ? [...new Set(textIssues([b.design.kicker, b.design.title, b.design.body, b.design.cta, ...b.design.products.bullets].join(" · "), c))] : []);
const hasArt = (b: PlacementInput) => !!(b.design || b.image);

function State({ s }: { s: BannerState }) {
  const m = BANNER_STATE[s];
  return <span title={m.help} className={`inline-flex items-center gap-2 font-bold text-[length:var(--fs-13)] whitespace-nowrap ${m.on ? "text-eu-green" : "text-eu-ink-3"}`}><Lamp on={m.on} warn={s === "blocked" || s === "expired"} />{m.label}</span>;
}
/** Μικρογραφία banner στον πίνακα: το εικαστικό του (φόντο ή εικόνα), αλλιώς το χρώμα του φόντου του. */
function Thumb({ b }: { b: PlacementInput }) {
  const src = b.design?.bg.image ?? b.image;
  const cls = "w-[4.5rem] h-8 shrink-0 rounded border border-eu-line-2 object-cover";
  if (src) return <img src={src} alt="" loading="lazy" className={cls} />;
  const s = sx({ background: b.design?.bg.color ?? "var(--eu-surface-2)" });
  return <span className={`${cls} ${s.className}`}>{s.node}</span>;
}
/** Σκίτσο σελίδας με τη θέση του banner: γεμάτο όταν ο πελάτης βλέπει banner της καμπάνιας, διακεκομμένο όταν είναι κενή. */
function PageSketch({ slot, lit }: { slot: string; lit: boolean }) {
  const z = zoneOf(slot);
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="block w-full aspect-[4/3] rounded-lg border border-eu-line bg-eu-surface group-hover:border-eu-blue-light">
      <rect x="0" y="0" width="100" height="9" className="fill-eu-navy" />
      {z.boxes.map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} className="fill-eu-line" />)}
      <rect x={z.ban[0]} y={z.ban[1]} width={z.ban[2]} height={z.ban[3]} vectorEffect="non-scaling-stroke" className={lit ? "fill-eu-blue-light" : "fill-white stroke-eu-muted [stroke-dasharray:4_3] [stroke-width:1.5]"} />
    </svg>
  );
}

type Row = StatusBanner & { issues: string[]; on: boolean };

/**
 * Η σελίδα μιας καμπάνιας ως οθόνη κατάστασης: η διαδρομή φάκελος → προσφορά → banners → προορισμός, τι θέλει ενέργεια,
 * πού φαίνεται στο site και πώς αποδίδει. Κλικ σε θέση ή σε τίτλο banner ανοίγει τη ζώνη με το πραγματικό της περιεχόμενο
 * (το ίδιο component με το site), όπου τα κείμενα και ο σύνδεσμος διορθώνονται επί τόπου. Στο ίδιο παράθυρο ανοίγει
 * και η κορυφή της αρχικής (κυλιόμενη λωρίδα, hero), βλ. CampaignHome.
 */
export function CampaignStatus({ data }: { data: StatusData }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [zone, setZone] = useState<{ slot: string; pick?: string; edit?: boolean } | null>(null);
  const [askPause, setAskPause] = useState(false);
  const run = (fn: () => Promise<{ ok: boolean; error?: string | null }>) => start(async () => { setErr(null); const r = await fn(); if (!r.ok) setErr(r.error ?? "Δεν έγινε."); router.refresh(); });

  const check: TextCheck = { endsAt: new Date(data.check.endsAt), coupons: data.check.coupons, products: data.check.products };
  // με τη σειρά του χάρτη θέσεων· μέσα σε κάθε θέση μένει η σειρά εμφάνισης (προτεραιότητα) που έδωσε ο server
  const at = (slot: string) => SLOTS.findIndex((s) => s.key === slot);
  const rows: Row[] = data.banners.map((b) => ({ ...b, issues: issuesOf(b.input, check), on: BANNER_STATE[b.state].on })).sort((a, b) => at(a.input.slot) - at(b.input.slot));
  const onCount = rows.filter((r) => r.on).length;
  const hidden = rows.filter((r) => !r.on && r.state !== "scheduled");
  const ready = rows.filter((r) => r.state === "draft" && !r.issues.length && hasArt(r.input));
  const toFix = rows.filter((r) => r.state === "draft" && r.issues.length > 0).length;
  const over = data.status === "ended" || data.status === "archived";
  const base = `/admin/prosfores/kampanies/${data.id}`;

  const publish = (b: PlacementInput) => savePlacementAction({ ...b, status: "active" });
  const toggle = (r: Row) => run(() => (r.input.status === "active" ? setPlacementStatusAction(r.input.id, "paused") : publish(r.input)));
  // διαγραφή banner: αν είναι δημοσιευμένο ρωτάμε πρώτα· αλλιώς σβήνεται αμέσως, με «Αναίρεση» για το λάθος κλικ
  const [askDel, setAskDel] = useState<Row | null>(null);
  const [gone, setGone] = useState<{ id: string; title: string; back: "draft" | "active" | "paused" } | null>(null);
  const remove = (r: Row) => start(async () => {
    setErr(null); setAskDel(null);
    const x = await setPlacementStatusAction(r.input.id, "archived");
    if (!x.ok) setErr(x.error); else setGone({ id: r.input.id, title: r.input.title, back: r.input.status === "archived" ? "draft" : r.input.status });
    router.refresh();
  });
  const undoRemove = () => { const g = gone; if (!g) return; setGone(null); run(() => setPlacementStatusAction(g.id, g.back)); };
  const publishReady = () => run(async () => { for (const r of ready) { const x = await publish(r.input); if (!x.ok) return { ok: false, error: `${r.input.title}: ${x.error}` }; } return { ok: true }; });

  // ---- κεφαλίδα: κατάσταση και πόσος χρόνος μένει ----
  const st = CAMPAIGN_STATUS[data.status];
  const now = new Date(data.now).getTime(), startMs = new Date(data.startsAt).getTime(), endMs = new Date(data.endsAt).getTime();
  const days = (ms: number) => { const d = Math.floor(ms / 86_400_000); return d < 1 ? "σε λιγότερο από μία ημέρα" : d === 1 ? "σε 1 ημέρα" : `σε ${d} ημέρες`; };
  const timing = data.status === "live" ? `λήγει ${days(endMs - now)}, ${dayTime(data.endsAt)}` : data.status === "scheduled" ? `ξεκινά ${days(startMs - now)}, ${dayTime(data.startsAt)}` : null;
  const urgent = data.status === "live" && endMs - now < 3 * 86_400_000;
  const length = Math.round((endMs - startMs) / 86_400_000);

  // ---- προσφορά ----
  const liveProm = data.promotions.filter((p) => p.live).length;
  const products = data.promotions.reduce((s, p) => s + p.products, 0), groups = data.promotions.reduce((s, p) => s + p.groups, 0);
  const promoValue = !data.promotions.length ? "Καμία προσφορά" : products ? `${n(products)} προϊόντα` : groups ? `${n(groups)} κατηγορίες / μάρκες` : data.promotions.length === 1 ? "1 προσφορά" : `${data.promotions.length} προσφορές`;

  // ---- προορισμός κλικ ----
  const hrefs = new Map<string, number>();
  for (const r of rows) if (r.input.href) hrefs.set(r.input.href, (hrefs.get(r.input.href) ?? 0) + 1);
  const topHref = [...hrefs].sort((a, b) => b[1] - a[1])[0];
  const noLink = rows.filter((r) => !r.input.href);
  const landing = data.landings[0];

  // ---- θέλει ενέργεια ----
  const todos: { ok?: boolean; t: string; d: string; act?: ReactNode }[] = [];
  if (!data.promotions.length) todos.push({ t: "Η καμπάνια δεν έχει προσφορά", d: "Χωρίς προσφορά δεν αλλάζει καμία τιμή στο site.", act: <Link href={`${base}?step=2`} className={btn}>Πρόσθεσε προσφορά</Link> });
  else if (data.status === "live" && !liveProm) todos.push({ t: "Καμία προσφορά της καμπάνιας δεν ισχύει τώρα", d: "Η καμπάνια τρέχει, αλλά οι τιμές της δεν φαίνονται στο site.", act: <a href="#s-offer" className={btn}>Δες την προσφορά</a> });
  if (!rows.length) todos.push({ t: "Η καμπάνια δεν έχει banners", d: "Ο πελάτης δεν τη βλέπει πουθενά στο site.", act: <Link href={`${base}?wizard=1`} className={btnPri}>Banner Wizard</Link> });
  else if (hidden.length) todos.push({ t: hidden.length === 1 ? "1 banner δεν φαίνεται στο site" : `${hidden.length} banners δεν φαίνονται στο site`, d: `${ready.length === 1 ? "1 είναι έτοιμο" : `${ready.length} είναι έτοιμα`}${toFix ? ` και ${toFix} ${toFix === 1 ? "θέλει" : "θέλουν"} διόρθωση κειμένου πρώτα` : ""}.`, act: ready.length ? <button type="button" disabled={pending} onClick={publishReady} className={btnPri}>Δημοσίευση των {ready.length}</button> : undefined });
  else todos.push({ ok: true, t: "Όλα τα banners είναι στο site", d: `${onCount === 1 ? "1 banner" : `${onCount} banners`} σε ${new Set(rows.filter((r) => r.on).map((r) => r.input.slot)).size} από τις ${SLOTS.length} θέσεις.` });
  for (const r of rows.filter((x) => x.on && x.issues.length)) todos.push({ t: `Το «${r.input.title}» είναι στο site με λάθος κείμενο`, d: `${r.issues.join(". ")}.`, act: <button type="button" onClick={() => setZone({ slot: r.input.slot, pick: r.input.id, edit: true })} className={btn}>Διόρθωση</button> });
  const liveNoLink = rows.filter((r) => r.on && !r.input.href);
  if (liveNoLink.length) todos.push({ t: liveNoLink.length === 1 ? `Το «${liveNoLink[0].input.title}» είναι στο site χωρίς σύνδεσμο` : `${liveNoLink.length} banners είναι στο site χωρίς σύνδεσμο`, d: "Ο πελάτης το βλέπει, αλλά το κλικ δεν τον πάει πουθενά.", act: <button type="button" onClick={() => setZone({ slot: liveNoLink[0].input.slot, pick: liveNoLink[0].input.id, edit: true })} className={btn}>Όρισε σύνδεσμο</button> });
  const hi = homeIssues(data.home, check);
  const openHome = (k: HomeKey, pick?: string) => setZone({ slot: k, pick, edit: !!pick });
  if (hi.ticker.length) todos.push({ t: "Η κυλιόμενη λωρίδα της αρχικής γράφει κάτι που δεν ισχύει", d: `${hi.ticker.join(". ")}.`, act: <button type="button" onClick={() => openHome("home-ticker")} className={btn}>Διόρθωση</button> });
  for (const x of hi.slides) todos.push({ t: `Το slide «${x.title}» του hero είναι στο site με λάθος κείμενο`, d: `${x.issues.join(". ")}.`, act: <button type="button" onClick={() => openHome("home-hero", x.id)} className={btn}>Διόρθωση</button> });
  if (!landing) todos.push({ t: "Η καμπάνια δεν έχει δική της σελίδα", d: "Τα κλικ πάνε στη γενική σελίδα προσφορών, μαζί με ό,τι άλλο τρέχει.", act: <a href="#s-dest" className={btn}>Δες τον προορισμό</a> });

  // ---- απόδοση ανά θέση, δίπλα στην προηγούμενη καμπάνια ----
  const perf = SLOTS.map((s) => {
    const mine = rows.filter((r) => r.input.slot === s.key);
    const cur = { impressions: mine.reduce((a, r) => a + r.impressions, 0), clicks: mine.reduce((a, r) => a + r.clicks, 0) };
    const prev = data.prev?.bySlot[s.key] ?? { impressions: 0, clicks: 0 };
    return { key: s.key, name: zoneOf(s.key).name, cur, prev, curRate: clickRate(cur.clicks, cur.impressions), prevRate: clickRate(prev.clicks, prev.impressions), on: mine.some((r) => r.on), has: mine.length > 0 };
  // μόνο θέσεις όπου κάποια από τις δύο έχει αρκετές προβολές· ποσοστό από λίγες προβολές δεν ζωγραφίζεται και δεν ορίζει την κλίμακα
  }).filter((p) => (p.curRate && !p.curRate.thin) || (p.prevRate && !p.prevRate.thin));
  const maxRate = Math.max(0.0001, ...perf.flatMap((p) => [p.curRate, p.prevRate]).map((r) => (r && !r.thin ? r.rate : 0)));
  const clicksAll = rows.reduce((a, r) => a + r.clicks, 0);
  const best = [...perf].sort((a, b) => b.cur.clicks - a.cur.clicks)[0];
  const emptySlots = SLOTS.filter((s) => !rows.some((r) => r.on && r.input.slot === s.key)).length;

  return (
    <div className="grid gap-5 min-w-0">
      <div data-help="status.head" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-eu-ink-3 text-[length:var(--fs-14)]">
          <span className={`inline-flex items-center gap-2 rounded-full px-3 min-h-7 font-bold text-[length:var(--fs-13)] ${data.status === "live" ? "bg-eu-green/12 text-eu-green" : "bg-eu-surface-2 text-eu-ink-2"}`}><Lamp on={data.status === "live"} warn={data.status === "paused"} />{st.label}</span>
          <span className="tabular-nums">{day(data.startsAt)} – {day(data.endsAt)}</span>
          {timing && <span className={urgent ? "font-bold text-eu-ink" : ""}>{timing}</span>}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`${base}?step=0`} data-help="status.details" className={btn}><SlidersHorizontal className="size-4" aria-hidden />Στοιχεία & ημερομηνίες</Link>
          {(data.status === "live" || data.status === "scheduled") && !askPause && <button type="button" data-help="status.pause" onClick={() => setAskPause(true)} className={btn}><Pause className="size-4" aria-hidden />Παύση καμπάνιας</button>}
          {data.status === "paused" && <button type="button" data-help="status.pause" disabled={pending} onClick={() => run(() => campaignStateAction(data.id, "resume"))} className={btnPri}><Play className="size-4" aria-hidden />Συνέχεια καμπάνιας</button>}
        </div>
        {askPause && (
          <div role="alertdialog" aria-label="Παύση καμπάνιας" className="basis-full flex flex-wrap items-center gap-3 rounded-xl border border-eu-amber/40 bg-eu-amber/10 px-4 py-3">
            <p className="m-0 flex-1 basis-80 text-eu-ink-2 text-[length:var(--fs-14)]"><b>Παύση:</b> σταματούν αμέσως όλες οι προσφορές της καμπάνιας και οι τιμές γυρίζουν στις κανονικές. Τη συνεχίζεις όποτε θέλεις.</p>
            <button type="button" disabled={pending} onClick={() => { setAskPause(false); run(() => campaignStateAction(data.id, "pause")); }} className={btnPri}>Ναι, παύση</button>
            <button type="button" onClick={() => setAskPause(false)} className={btn}>Άκυρο</button>
          </div>
        )}
      </div>
      {err && <p role="alert" className="m-0 rounded-xl bg-eu-red/10 text-eu-red font-bold px-4 py-2.5 text-[length:var(--fs-14)]">{err}</p>}

      <nav data-help="status.route" aria-label="Διαδρομή καμπάνιας" className={`${card} grid grid-cols-4 divide-x divide-eu-line-2`}>
        {([
          { href: `${base}?step=0`, k: "1 · Φάκελος", on: data.status === "live", v: st.label, d: `${length} ${length === 1 ? "ημέρα" : "ημέρες"}, ${data.budgetEur ? `budget ${n(data.budgetEur)} €` : "χωρίς budget"}` },
          { href: "#s-offer", k: "2 · Προσφορά", on: liveProm > 0, v: promoValue, d: data.promotions.length ? `${data.promotions[0].kind}${data.promotions.length > 1 ? ` + ${data.promotions.length - 1} ακόμη` : ""} · ${liveProm ? "ισχύει τώρα" : "δεν ισχύει τώρα"}` : "Δεν αλλάζει καμία τιμή" },
          { href: "#s-banners", k: "3 · Banners", on: rows.length > 0 && onCount === rows.length, v: rows.length ? `${onCount} από ${rows.length} στο site` : "Κανένα banner", d: !rows.length ? "Η καμπάνια δεν φαίνεται πουθενά" : hidden.length ? `${hidden.length} δεν ${hidden.length === 1 ? "φαίνεται" : "φαίνονται"}` : "Όλα δημοσιευμένα" },
          { href: "#s-dest", k: "4 · Προορισμός κλικ", on: !!landing, v: landing ? `/prosfores/${landing.slug}` : "Χωρίς δική της σελίδα", d: topHref ? `${topHref[1] === 1 ? "1 banner οδηγεί" : `${topHref[1]} banners οδηγούν`} στο ${topHref[0]}` : "Κανένα banner δεν έχει σύνδεσμο" },
        ]).map((x) => (
          <a key={x.k} href={x.href} className="grid content-start gap-1 px-5 py-4 min-w-0 text-inherit no-underline first:rounded-l-xl last:rounded-r-xl hover:bg-eu-surface">
            <span className="inline-flex items-center gap-2 text-eu-muted text-[length:var(--fs-13)]"><Lamp on={x.on} warn={!x.on && !over} />{x.k}</span>
            <span className={`font-heading font-bold text-[length:var(--fs-18)] leading-snug break-words ${x.on || over ? "text-eu-ink" : "text-eu-ink-2"}`}>{x.v}</span>
            <span className="text-eu-ink-3 text-[length:var(--fs-13)] break-words">{x.d}</span>
          </a>
        ))}
      </nav>

      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-5 items-start">
        <section data-help="status.todo" aria-labelledby="h-todo" className={card}>
          <div className={secH}><h3 id="h-todo" className={h3}>Θέλει ενέργεια</h3></div>
          {over ? <p className="m-0 px-5 py-4 text-eu-ink-3 text-[length:var(--fs-14)]">Η καμπάνια έχει λήξει, δεν εκκρεμεί τίποτα. Από κάτω μένει ό,τι έτρεξε και πώς απέδωσε.</p> : (
            <ul className="m-0 p-0 list-none divide-y divide-eu-line-2">
              {todos.map((x) => (
                <li key={x.t} className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-3 px-5 py-3">
                  {x.ok ? <Check className="size-5 text-eu-green" aria-hidden /> : <TriangleAlert className="size-5 text-eu-amber" aria-hidden />}
                  <div className="grid min-w-0"><b className="font-bold text-eu-ink text-[length:var(--fs-14)]">{x.t}</b><span className="text-eu-ink-3 text-[length:var(--fs-13)]">{x.d}</span></div>
                  {x.act}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section id="s-offer" data-help="status.offer" aria-labelledby="h-offer" className={`${card} scroll-mt-4`}>
          <div className={secH}><h3 id="h-offer" className={h3}>{data.promotions.length > 1 ? "Προσφορές" : "Προσφορά"}</h3><Link href={`${base}?step=2`} className={btn}>Αλλαγή περιεχομένων</Link></div>
          {!data.promotions.length && <p className="m-0 px-5 py-4 text-eu-ink-3 text-[length:var(--fs-14)]">Η καμπάνια δεν έχει ακόμη προσφορά.</p>}
          <div className="divide-y divide-eu-line-2">
            {data.promotions.map((p) => (
              <div key={p.id} className="grid gap-3 px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="grid min-w-0"><span className="font-bold text-eu-ink text-[length:var(--fs-16)]">{p.name}</span><span className="font-mono text-eu-muted text-[length:var(--fs-13)]">{p.code}</span></div>
                  <Link href={`/admin/prosfores/${p.id}`} className={btn}>Άνοιγμα</Link>
                </div>
                <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-[length:var(--fs-13)] [&_dt]:text-eu-muted [&_dd]:m-0 [&_dd]:text-eu-ink-2 [&_dd]:font-semibold">
                  <dt>Είδος</dt><dd>{p.kind}</dd>
                  <dt>Ισχύει</dt><dd className="flex flex-wrap items-center gap-x-2"><span className={`inline-flex items-center gap-2 ${p.live ? "text-eu-green" : "text-eu-ink-3"}`}><Lamp on={p.live} warn={!p.live && !over} />{p.live ? "Ισχύει τώρα" : PROMO_STATUS[p.status] ?? p.status}</span>{p.startsAt && p.endsAt && <span className="tabular-nums">{day(p.startsAt)} – {day(p.endsAt)}</span>}</dd>
                  <dt>Προϊόντα</dt><dd>{p.products ? `${n(p.products)} προϊόντα` : ""}{p.products && p.groups ? " + " : ""}{p.groups ? `${n(p.groups)} κατηγορίες / μάρκες ολόκληρες` : ""}{!p.products && !p.groups ? "Όλο το κατάστημα" : ""}</dd>
                  {data.cartOpensAt && <><dt>Αγορές από</dt><dd className="tabular-nums">{dayTime(data.cartOpensAt)}</dd></>}
                  <dt>Κουπόνια</dt><dd>{p.coupons.length ? <span className="font-mono">{p.coupons.slice(0, 4).join(", ")}{p.coupons.length > 4 ? ` +${p.coupons.length - 4}` : ""}</span> : "Κανένα"}</dd>
                </dl>
              </div>
            ))}
          </div>
        </section>
      </div>

      <HomeTiles home={data.home} issues={hi} onOpen={openHome} />

      <section id="s-banners" data-help="status.banners" aria-labelledby="h-ban" className={`${card} scroll-mt-4`}>
        <div className={secH}>
          <h3 id="h-ban" className={h3}>Banners <span className="ml-2 font-normal text-eu-ink-3 text-[length:var(--fs-14)]">{rows.length ? `${onCount} από ${rows.length} στο site` : "κανένα ακόμη"}</span></h3>
          {ready.length > 0 && !over && <button type="button" data-help="status.bulk" disabled={pending} onClick={publishReady} className={btn}>{pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Play className="size-4" aria-hidden />}Δημοσίευση των {ready.length} έτοιμων</button>}
        </div>
        <div data-help="status.map" aria-label="Πού φαίνεται στο site" className="grid grid-cols-7 gap-3 p-5">
          {SLOTS.map((s) => {
            const mine = rows.filter((r) => r.input.slot === s.key), on = mine.filter((r) => r.on).length;
            return (
              <button key={s.key} type="button" onClick={() => setZone({ slot: s.key })} title="Δες τη ζώνη με το πραγματικό της περιεχόμενο" className="group grid content-start gap-2 p-0 border-0 bg-transparent text-left cursor-pointer min-w-0">
                <PageSketch slot={s.key} lit={on > 0} />
                <b className="font-bold text-eu-ink text-[length:var(--fs-13)] leading-snug min-h-[2.6em] group-hover:text-eu-blue">{zoneOf(s.key).name}</b>
                <span className={`inline-flex items-center gap-2 text-[length:var(--fs-13)] ${on ? "text-eu-green font-bold" : "text-eu-ink-3"}`}><Lamp on={on > 0} />{on ? (mine.length > 1 ? `${on} από ${mine.length} στο site` : "Στο site") : mine.length ? "Κενή, έχει πρόχειρο" : "Κενή θέση"}</span>
              </button>
            );
          })}
        </div>
        {gone && (
          <p role="status" className="mx-5 mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-eu-line bg-eu-surface-2 px-4 py-2.5 text-eu-ink-2 text-[length:var(--fs-14)]">
            <span className="flex-1 basis-72">Το banner <b>«{gone.title}»</b> διαγράφηκε{gone.back === "active" ? " και έφυγε από το site" : ""}.</span>
            <button type="button" disabled={pending} onClick={undoRemove} className={btn}><Undo2 className="size-4" aria-hidden />Αναίρεση</button>
            <button type="button" onClick={() => setGone(null)} aria-label="Κλείσιμο μηνύματος" className="size-9 grid place-items-center rounded-full hover:bg-white"><X className="size-4" aria-hidden /></button>
          </p>
        )}
        {rows.length > 0 && (
          <table data-help="status.table" className="w-full border-collapse text-[length:var(--fs-13)] [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold [&_th]:text-eu-muted [&_th]:border-y [&_th]:border-eu-line-2 [&_th]:whitespace-nowrap [&_td]:px-3 [&_td]:py-2.5 [&_td]:align-middle [&_tr+tr_td]:border-t [&_tr+tr_td]:border-eu-line-2 [&_th:first-child]:pl-5 [&_td:first-child]:pl-5 [&_th:last-child]:pr-5 [&_td:last-child]:pr-5">
            <thead><tr><th className="w-[28%]">Banner</th><th>Θέση στο site</th><th>Κατάσταση</th><th className="text-right!">Προβολές · κλικ</th><th>Έλεγχος κειμένου</th><th><span className="sr-only">Ενέργεια</span></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.input.id}>
                  <td><div className="flex items-center gap-3 min-w-0"><Thumb b={r.input} /><span className="grid min-w-0">
                    <button type="button" onClick={() => setZone({ slot: r.input.slot, pick: r.input.id })} title="Δες το στη ζώνη του, όπως το σχεδιάζει το site" className="p-0 border-0 bg-transparent text-left font-bold text-eu-ink cursor-pointer hover:text-eu-blue hover:underline">{r.input.title}</button>
                    <span className="text-eu-muted">{r.input.design ? "Σχεδιασμένο" : "Έτοιμη εικόνα"}</span></span></div></td>
                  <td>{zoneOf(r.input.slot).name}</td>
                  <td><State s={r.state} /></td>
                  <td className="text-right tabular-nums whitespace-nowrap">{r.impressions ? `${n(r.impressions)} · ${n(r.clicks)}` : <span className="text-eu-muted">—</span>}</td>
                  <td><TextCheckChip issues={r.issues} isImage={!r.input.design} onFix={() => setZone({ slot: r.input.slot, pick: r.input.id, edit: true })} /></td>
                  <td><span className="flex justify-end gap-2">
                    <button type="button" onClick={() => setZone({ slot: r.input.slot, pick: r.input.id, edit: true })} title="Άλλαξε κείμενα και σύνδεσμο" className={btn}><Pencil className="size-4" aria-hidden />Επεξεργασία</button>
                    {!over && <button type="button" disabled={pending || (r.input.status !== "active" && !hasArt(r.input))} onClick={() => toggle(r)} className={btn}>{r.input.status === "active" ? "Παύση" : "Δημοσίευση"}</button>}
                    <button type="button" data-help="status.delete" disabled={pending} onClick={() => (r.input.status === "active" ? setAskDel(r) : remove(r))} aria-label={`Διαγραφή του banner «${r.input.title}»`} title={r.input.status === "active" ? "Διαγραφή (είναι δημοσιευμένο: θα σε ρωτήσει πρώτα)" : "Διαγραφή banner"} className="size-9 shrink-0 grid place-items-center rounded-full border border-eu-line bg-white text-eu-red cursor-pointer hover:border-eu-red hover:bg-eu-red/10 disabled:opacity-45 disabled:cursor-default"><Trash2 className="size-4" aria-hidden /></button>
                  </span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-5 items-start">
        <section data-help="status.perf" aria-labelledby="h-perf" className={card}>
          <div className={secH}><h3 id="h-perf" className={h3}>Απόδοση banners <span className="ml-2 font-normal text-eu-ink-3 text-[length:var(--fs-14)]">κλικ στις 100 προβολές, ανά θέση</span></h3></div>
          {!perf.length ? <p className="m-0 px-5 py-4 text-eu-ink-3 text-[length:var(--fs-14)]">Πολύ λίγες προβολές ακόμη για να βγει συμπέρασμα. Το γράφημα εμφανίζεται όταν μια θέση περάσει τις 2.000 προβολές.</p> : (
            <div className="grid gap-4 px-5 pt-4 pb-5">
              <p className="m-0 text-eu-ink-2 text-[length:var(--fs-15)] max-w-[60ch]">
                {clicksAll > 0 && best ? <b>Η θέση «{best.name}» φέρνει {n(best.cur.clicks)} από τα {n(clicksAll)} κλικ.</b> : <b>Κανένα κλικ ακόμη.</b>}
                {emptySlots > 0 && !over && <> {emptySlots === 1 ? "1 θέση είναι κενή και δεν φέρνει" : `${emptySlots} θέσεις είναι κενές και δεν φέρνουν`} τίποτα.</>}
              </p>
              <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-eu-ink-3 text-[length:var(--fs-13)]">
                <span className="inline-flex items-center gap-2"><i aria-hidden className="size-3 rounded-[3px] bg-eu-blue-light" />{data.title}</span>
                {data.prev && <span className="inline-flex items-center gap-2"><i aria-hidden className="size-3 rounded-[3px] bg-[#7d8594]" />{data.prev.title}, ίδια θέση</span>}
              </p>
              <div className="grid grid-cols-[9.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-3">
                {perf.map((p) => (
                  <PerfRow key={p.key} name={p.name} max={maxRate} bars={[
                    { tone: "bg-eu-blue-light", who: data.title, ...p.cur, r: p.curRate, none: !p.has ? "δεν έχει banner" : !p.on ? "δεν είναι στο site" : "χωρίς προβολές ακόμη" },
                    ...(data.prev ? [{ tone: "bg-[#7d8594]", who: data.prev.title, ...p.prev, r: p.prevRate, none: "δεν είχε banner εδώ" }] : []),
                  ]} />
                ))}
              </div>
            </div>
          )}
        </section>

        <section id="s-dest" data-help="status.dest" aria-labelledby="h-dest" className={`${card} scroll-mt-4`}>
          <div className={secH}><h3 id="h-dest" className={h3}>Προορισμός κλικ</h3></div>
          <div className="grid gap-3 px-5 py-4">
            <p className="m-0 inline-flex items-center gap-2 font-bold text-eu-ink text-[length:var(--fs-16)] break-all"><Link2 className="size-[1.125rem] shrink-0" aria-hidden />{landing ? `/prosfores/${landing.slug}` : topHref?.[0] ?? "Κανένας σύνδεσμος"}</p>
            <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">
              {landing ? `Η σελίδα της καμπάνιας, «${landing.title}».` : "Η καμπάνια δεν έχει δική της σελίδα· ο πελάτης φτάνει σε σελίδα που δείχνει και ό,τι άλλο τρέχει."}
              {topHref && ` ${topHref[1] === 1 ? "1 banner οδηγεί" : `${topHref[1]} banners οδηγούν`} στο ${topHref[0]}.`}
              {noLink.length > 0 && ` ${noLink.length === 1 ? "1 banner δεν έχει" : `${noLink.length} banners δεν έχουν`} σύνδεσμο.`}
            </p>
            <div className="flex flex-wrap gap-2">
              {landing ? <Link href={`/admin/prosfores/selides/${landing.id}`} className={btn}>Άνοιγμα σελίδας</Link> : <Link href={`${base}?step=2`} className={btn}>Σύνδεσε ή φτιάξε σελίδα</Link>}
              {noLink.length > 0 && <button type="button" onClick={() => setZone({ slot: noLink[0].input.slot, pick: noLink[0].input.id, edit: true })} className={btn}>Όρισε σύνδεσμο</button>}
            </div>
          </div>
        </section>
      </div>

      <ConfirmDialog open={!!askDel} onClose={() => setAskDel(null)} title={askDel?.on ? "Το banner το βλέπουν τώρα οι πελάτες. Να διαγραφεί;" : "Το banner είναι δημοσιευμένο. Να διαγραφεί;"}>
        {askDel && <>
          <p className="m-0 text-eu-ink-2 text-[length:var(--fs-14)] leading-relaxed">
            <b>«{askDel.input.title}»</b> · {zoneOf(askDel.input.slot).name}{askDel.impressions > 0 && <> · {n(askDel.impressions)} προβολές, {n(askDel.clicks)} κλικ</>}.<br />
            {askDel.on ? "Με τη διαγραφή φεύγει αμέσως από το site και από αυτή τη λίστα." : "Δεν φαίνεται αυτή τη στιγμή στο site, αλλά θα φαινόταν μόλις έρθει η ώρα του. Με τη διαγραφή φεύγει από τη λίστα."} Αν θέλεις μόνο να μη φαίνεται, διάλεξε «Παύση»: το banner μένει εδώ και το ξαναδημοσιεύεις όποτε θέλεις.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" autoFocus onClick={() => setAskDel(null)} className={btn}>Άκυρο</button>
            <button type="button" disabled={pending} onClick={() => { const r = askDel; setAskDel(null); toggle(r); }} className={btn}><Pause className="size-4" aria-hidden />Μόνο παύση</button>
            <button type="button" disabled={pending} onClick={() => remove(askDel)} className={btnDanger}><Trash2 className="size-4" aria-hidden />Διαγραφή</button>
          </div>
        </>}
      </ConfirmDialog>
      <ZoneDialog campaignId={data.id} zone={zone} setZone={setZone} home={data.home} promos={data.promotions} rows={rows} check={check} pending={pending} over={over} onToggle={toggle} onSaved={() => router.refresh()} />
    </div>
  );
}

type Bar = { tone: string; who: string; impressions: number; clicks: number; r: ReturnType<typeof clickRate>; none: string };
/** Μία θέση στο γράφημα: μία μπάρα ανά καμπάνια, με τον αριθμό δίπλα. */
function PerfRow({ name, bars, max }: { name: string; bars: Bar[]; max: number }) {
  return (
    <>
      <span className="font-bold text-eu-ink text-[length:var(--fs-13)]">{name}</span>
      <div className="grid gap-0.5 border-l border-eu-line py-0.5">
        {bars.map((b) => {
          const w = sx({ width: `${b.r && !b.r.thin ? Math.max(0.5, (b.r.rate / max) * 62) : 0}%` });
          return (
            <div key={b.who} title={b.r ? `${b.who}: ${n(b.clicks)} κλικ σε ${n(b.impressions)} προβολές` : `${b.who}: ${b.none}`} className="flex items-center gap-2 min-h-5">
              {w.node}<i aria-hidden className={`block h-3.5 rounded-r ${b.tone} ${w.className}`} />
              <span className="text-eu-ink-3 text-[length:var(--fs-13)] whitespace-nowrap tabular-nums">{b.r ? <><b className="text-eu-ink">{b.r.rate.toLocaleString("el-GR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b> · {n(b.clicks)} κλικ{b.r.thin ? ` σε ${n(b.impressions)} προβολές, λίγες για σύγκριση` : ""}</> : b.none}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

/**
 * Παράθυρο ζώνης: το περιεχόμενο ΜΙΑΣ θέσης μιας σελίδας, με τα banners της καμπάνιας όπως τα σχεδιάζει το site (ίδιο
 * component, σημερινές τιμές προϊόντων). Οι καρτέλες αλλάζουν θέση. Όταν είναι ανοιχτό, η σελίδα πίσω δεν κυλά.
 */
function ZoneDialog({ campaignId, zone, setZone, home, promos, rows, check, pending, over, onToggle, onSaved }: { campaignId: string; zone: { slot: string; pick?: string; edit?: boolean } | null; setZone: (z: { slot: string; pick?: string; edit?: boolean } | null) => void; home: StatusData["home"]; promos: StatusData["promotions"]; rows: Row[]; check: TextCheck; pending: boolean; over: boolean; onToggle: (r: Row) => void; onSaved: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const open = !!zone;
  // κείμενα που γράφτηκαν και δεν αποθηκεύτηκαν: πριν κλείσει το παράθυρο ή αλλάξει θέση, ρωτάμε
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const [leave, setLeave] = useState<(() => void) | null>(null);
  const onDirty = useCallback((id: string, v: boolean) => setDirty((m) => (!!m[id] === v ? m : { ...m, [id]: v })), []);
  const anyDirty = Object.values(dirty).some(Boolean);
  const go = (fn: () => void) => { if (anyDirty) setLeave(() => fn); else fn(); };
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    document.documentElement.classList.toggle("overflow-hidden", open);
    return () => document.documentElement.classList.remove("overflow-hidden");
  }, [open]);
  useEffect(() => {
    if (!zone) return;
    if (zone.pick) document.getElementById(`zb-${zone.pick}`)?.scrollIntoView({ block: "nearest" }); else body.current?.scrollTo({ top: 0 });
  }, [zone]);
  const meta = zone ? SLOTS.find((s) => s.key === zone.slot) : null;
  // η κορυφή της αρχικής (λωρίδα, hero) ανοίγει στο ίδιο παράθυρο, με δικές της καρτέλες πριν από τις θέσεις banner
  const homeTab = zone && isHomeKey(zone.slot) ? HOME_TABS.find((t) => t.key === zone.slot) : null;
  const homeOn = (k: HomeKey) => (k === "home-ticker" ? home.ticker.on && home.ticker.items.some((x) => !x.off) : home.hero.on);
  const mine = zone ? rows.filter((r) => r.input.slot === zone.slot) : [];
  const first = mine.find((r) => r.on);
  const onN = mine.filter((r) => r.on).length;
  return (
    <dialog ref={ref} onClose={() => { setLeave(null); setZone(null); }} onCancel={(e) => { if (anyDirty) { e.preventDefault(); setLeave(() => () => setZone(null)); } }} onClick={(e) => { if (e.target === ref.current) go(() => setZone(null)); }} aria-labelledby="z-title"
      className="m-auto w-[min(70rem,calc(100vw-3rem))] max-h-[calc(100dvh-3rem)] rounded-2xl p-0 bg-eu-surface backdrop:bg-eu-ink/55 shadow-[var(--shadow-overlay)]">
      {zone && (
        <div className="grid grid-rows-[auto_auto_minmax(0,1fr)] max-h-[calc(100dvh-3rem)]">
          <div className="flex items-start justify-between gap-4 bg-white px-6 pt-5 pb-3">
            <div className="grid gap-1 min-w-0">
              <h3 id="z-title" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-20)] leading-snug">{homeTab?.title ?? meta?.label ?? zone.slot}</h3>
              <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">{homeTab ? homeTab.where : <>{zoneOf(zone.slot).where} · {meta?.size} · {!mine.length ? "κανένα banner της καμπάνιας" : mine.length === 1 ? "1 banner της καμπάνιας" : `${mine.length} banners της καμπάνιας. Κάθε ζώνη αυτής της θέσης στη σελίδα παίρνει το επόμενο δημοσιευμένο, με αυτή τη σειρά`}</>}</p>
            </div>
            <button type="button" onClick={() => go(() => setZone(null))} className={btn}><X className="size-4" aria-hidden />Κλείσιμο</button>
          </div>
          <div role="tablist" data-help="status.zone" aria-label="Θέσεις του site" className="flex flex-wrap gap-x-1 bg-white px-5 border-b border-eu-line">
            {HOME_TABS.map((t) => (
              <button key={t.key} type="button" role="tab" aria-selected={t.key === zone.slot} onClick={() => t.key !== zone.slot && go(() => setZone({ slot: t.key }))} className={`inline-flex items-center gap-2 min-h-11 px-2.5 border-0 border-b-2 bg-transparent text-[length:var(--fs-13)] whitespace-nowrap cursor-pointer ${t.key === zone.slot ? "border-eu-navy text-eu-navy font-bold" : "border-transparent text-eu-ink-3 hover:text-eu-blue"}`}>
                <Lamp on={homeOn(t.key)} />{t.name}
              </button>
            ))}
            <i aria-hidden className="self-center mx-2 h-5 w-px bg-eu-line" />
            {SLOTS.map((s) => (
              <button key={s.key} type="button" role="tab" aria-selected={s.key === zone.slot} onClick={() => s.key !== zone.slot && go(() => setZone({ slot: s.key }))} className={`inline-flex items-center gap-2 min-h-11 px-2.5 border-0 border-b-2 bg-transparent text-[length:var(--fs-13)] whitespace-nowrap cursor-pointer ${s.key === zone.slot ? "border-eu-navy text-eu-navy font-bold" : "border-transparent text-eu-ink-3 hover:text-eu-blue"}`}>
                <Lamp on={rows.some((r) => r.on && r.input.slot === s.key)} />{zoneOf(s.key).tab ?? zoneOf(s.key).name}
              </button>
            ))}
          </div>
          <div ref={body} className="overflow-y-auto overscroll-contain p-6 flex flex-col gap-6 [&>*]:flex-none">
            {leave && (
              <div role="alertdialog" aria-label="Αλλαγές που δεν αποθηκεύτηκαν" className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-eu-amber/40 bg-[#fbf3e3] px-4 py-3 shadow-[var(--shadow-overlay)]">
                <p className="m-0 flex-1 basis-72 font-semibold text-eu-ink-2 text-[length:var(--fs-14)]">Έχεις αλλαγές που δεν αποθήκευσες. Αν φύγεις, χάνονται.</p>
                <button type="button" autoFocus onClick={() => setLeave(null)} className={btnPri}>Συνέχεια επεξεργασίας</button>
                <button type="button" onClick={() => { const f = leave; setLeave(null); setDirty({}); f(); }} className={btn}>Φύγε χωρίς αποθήκευση</button>
              </div>
            )}
            {homeTab ? <HomeZone which={homeTab.key} home={home} check={check} pick={zone.pick} onSaved={onSaved} onDirty={onDirty} /> : <>
            {!first && (
              <p className="m-0 flex flex-wrap items-center gap-3 rounded-xl border border-eu-amber/40 bg-eu-amber/10 px-4 py-3 text-eu-ink-2 font-semibold text-[length:var(--fs-14)]">
                <TriangleAlert className="size-5 shrink-0 text-eu-amber" aria-hidden />
                <span className="flex-1 basis-80">Η θέση είναι κενή στο site: ο πελάτης δεν βλέπει τίποτα της καμπάνιας εδώ.{mine.length > 0 && " Από κάτω είναι ό,τι έχει ετοιμαστεί."}</span>
                {!mine.length && <Link href={`/admin/prosfores/theseis/topothetisi?slot=${zone.slot}&campaign=${campaignId}`} className={btn}><Plus className="size-4" aria-hidden />Νέο banner για αυτή τη θέση</Link>}
              </p>
            )}
            {mine.map((r, k) => <ZoneBanner key={r.input.id} r={r} order={mine.length > 1 ? k + 1 : null} first={first?.input.id === r.input.id} many={onN > 1} picked={zone.pick === r.input.id} startEdit={zone.pick === r.input.id && !!zone.edit} promos={promos} check={check} pending={pending} over={over} onToggle={onToggle} onSaved={onSaved} onDirty={onDirty} />)}
            </>}
          </div>
        </div>
      )}
    </dialog>
  );
}

/** Ένα banner μέσα στη ζώνη: όπως το βλέπει ο πελάτης, και από κάτω η γρήγορη διόρθωση κειμένων και συνδέσμου (ζωντανά στην προεπισκόπηση). */
function ZoneBanner({ r, order, first, many, picked, startEdit, promos, check, pending, over, onToggle, onSaved, onDirty }: { onDirty: (id: string, dirty: boolean) => void; r: Row; order: number | null; first: boolean; many: boolean; picked: boolean; startEdit: boolean; promos: StatusData["promotions"]; check: TextCheck; pending: boolean; over: boolean; onToggle: (r: Row) => void; onSaved: () => void }) {
  const [draft, setDraft] = useState<PlacementInput | null>(startEdit ? r.input : null);
  const [saving, startSave] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const b = draft ?? r.input, g = b.design ?? null;
  const issues = draft ? issuesOf(draft, check) : r.issues;
  const live = useLiveProducts(draft, r.input, r.products);
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(r.input);
  const id = r.input.id;
  useEffect(() => { onDirty(id, dirty); return () => onDirty(id, false); }, [id, dirty, onDirty]);
  const setG = (p: Partial<NonNullable<PlacementInput["design"]>>) => draft?.design && setDraft({ ...draft, design: { ...draft.design, ...p } });
  const save = () => draft && startSave(async () => {
    setMsg(null);
    const x = await savePlacementAction(draft);
    if (!x.ok) { setMsg(x.error); return; }
    setDraft(null); onSaved();
  });
  const narrow = zoneOf(b.slot).narrow ?? "";
  const lab = "grid gap-1 min-w-0 font-bold text-eu-ink-2 text-[length:var(--fs-13)]";
  return (
    <article id={`zb-${r.input.id}`} className={`rounded-xl border bg-white overflow-clip ${picked ? "border-eu-blue-light ring-[3px] ring-eu-chip" : "border-eu-line"}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        {order && <span className="size-7 shrink-0 grid place-items-center rounded-full bg-eu-chip text-eu-navy font-bold text-[length:var(--fs-13)]" title="Σειρά εμφάνισης στη θέση">{order}</span>}
        <span className="grid flex-1 basis-52 min-w-0"><b className="font-bold text-eu-ink text-[length:var(--fs-15)]">{r.input.title}</b><span className="text-eu-muted text-[length:var(--fs-13)]">{g ? "Σχεδιασμένο" : "Έτοιμη εικόνα"}</span></span>
        {first && <span className="rounded-full bg-eu-green/12 text-eu-green font-bold px-2.5 py-0.5 text-[length:var(--fs-13)]">{many ? "Αυτό βλέπει πρώτο ο πελάτης" : "Αυτό βλέπει ο πελάτης τώρα"}</span>}
        <State s={r.state} />
        <span className="flex flex-wrap gap-2">
          {!draft && <button type="button" onClick={() => setDraft(r.input)} className={btn}><Pencil className="size-4" aria-hidden />Επεξεργασία</button>}
          {!over && !draft && <button type="button" disabled={pending || (r.input.status !== "active" && !hasArt(r.input))} onClick={() => onToggle(r)} className={btn}>{r.input.status === "active" ? "Παύση" : "Δημοσίευση"}</button>}
        </span>
      </div>
      <div className="bg-eu-surface-2 border-y border-eu-line-2 p-4">
        {/* οι σύνδεσμοι του banner δεν ανοίγουν εδώ: είναι προεπισκόπηση */}
        <div className={`mx-auto ${narrow}`} onClickCapture={(e) => { if ((e.target as HTMLElement).closest("a")) e.preventDefault(); }}>
          {g ? <DesignedBanner d={g} products={live.preview} shape={b.slot === "info-aside" ? "square" : "wide"} sticker={r.sticker} href={b.href} />
            : b.image ? <img src={b.image} alt={b.alt ?? b.title} className="block w-full h-auto rounded-2xl" />
            : <p className="m-0 rounded-xl border-2 border-dashed border-eu-line bg-white p-6 text-center text-eu-ink-3 text-[length:var(--fs-14)]">Το banner δεν έχει ακόμη ούτε σχέδιο ούτε εικόνα. Άνοιξε «Όλες οι ρυθμίσεις» για να το φτιάξεις.</p>}
        </div>
      </div>
      {draft ? (
        <form data-help="status.zone-edit" onSubmit={(e) => { e.preventDefault(); save(); }} className="grid gap-5 px-4 pt-4 [&>fieldset+fieldset]:border-t [&>fieldset+fieldset]:border-eu-line-2 [&>fieldset+fieldset]:pt-4">
          <fieldset className="m-0 p-0 border-0 grid gap-3 min-w-0">
          <legend className="font-heading font-bold text-eu-ink text-[length:var(--fs-15)] mb-2">{g ? "Κείμενα και σύνδεσμος" : "Εικόνα και σύνδεσμος"}</legend>
          {g ? (
            <div className="grid grid-cols-2 gap-3">
              <label className={lab}>Μικρός τίτλος<input className={field} value={g.kicker} maxLength={60} onChange={(e) => setG({ kicker: e.target.value })} /></label>
              <label className={lab}>Κουμπί<input className={field} value={g.cta} maxLength={40} onChange={(e) => setG({ cta: e.target.value })} /></label>
              <label className={`${lab} col-span-2`}>Τίτλος<input autoFocus className={field} value={g.title} maxLength={120} onChange={(e) => setG({ title: e.target.value })} /></label>
              <label className={`${lab} col-span-2`}>Κείμενο<textarea className={`${field} py-2 min-h-20`} value={g.body} maxLength={300} onChange={(e) => setG({ body: e.target.value })} /></label>
            </div>
          ) : (
            <>
              <ImageUrlField label="Εικόνα" value={draft.image ?? ""} onChange={(v) => setDraft({ ...draft, image: v || null })} help="Αυτή βλέπει ο πελάτης σε υπολογιστή." />
              <ImageUrlField label="Εικόνα για κινητό" value={draft.imageMobile ?? ""} onChange={(v) => setDraft({ ...draft, imageMobile: v || null })} help="Κενό = η ίδια εικόνα και στο κινητό." />
              <label className={lab}>Περιγραφή εικόνας (για όσους δεν τη βλέπουν)<input className={field} value={draft.alt ?? ""} maxLength={200} onChange={(e) => setDraft({ ...draft, alt: e.target.value || null })} /></label>
            </>
          )}
          <SiteLinkInput label="Σύνδεσμος στο κλικ" inputClass={field} value={draft.href ?? ""} onChange={(v) => setDraft({ ...draft, href: v || null })} help="Γράψε / για τις σελίδες του site. Κενό = το banner δεν πατιέται." />
          <TextCheckChip issues={issues} isImage={!g} />
          </fieldset>
          {g && <QuickProducts draft={draft} setDraft={setDraft} all={live.all} loading={live.loading} promoName={promos.find((p) => p.id === draft.promotionId)?.name ?? null} />}
          <QuickBasics draft={draft} setDraft={setDraft} promos={promos} />
          {msg && <p role="alert" className="m-0 rounded-lg bg-eu-red/10 text-eu-red font-bold px-3 py-2 text-[length:var(--fs-13)]">{msg}</p>}
          {/* μένει στο κάτω μέρος του παραθύρου όσο κυλάς τη φόρμα: η αποθήκευση είναι πάντα μπροστά σου */}
          <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-2 border-t border-eu-line bg-white px-4 py-3">
            <button type="submit" disabled={saving || !dirty} className={btnPri}>{saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}Αποθήκευση</button>
            <button type="button" disabled={saving} onClick={() => { setDraft(null); setMsg(null); }} className={btn}>Άκυρο</button>
            {dirty && <span role="status" className="inline-flex items-center gap-2 font-semibold text-eu-ink-2 text-[length:var(--fs-13)]"><i aria-hidden className="size-2 rounded-full bg-eu-amber" />Έχεις αλλαγές που δεν αποθήκευσες</span>}
            <Link href={`/admin/prosfores/theseis/${r.input.id}`} className="ml-auto inline-flex items-center gap-1.5 min-h-9 font-bold text-eu-blue text-[length:var(--fs-13)] hover:underline">Όλες οι ρυθμίσεις: σχέδιο, φόντο, θέση<ExternalLink className="size-4" aria-hidden /></Link>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-eu-ink-3 text-[length:var(--fs-13)]">
          <span className="inline-flex items-center gap-2"><Link2 className="size-4" aria-hidden />{b.href ? `Οδηγεί στο ${b.href}` : "Χωρίς σύνδεσμο"}</span>
          {r.impressions > 0 && <span className="tabular-nums">{n(r.impressions)} προβολές · {n(r.clicks)} κλικ</span>}
          <span className="flex-1" />
          <TextCheckChip issues={issues} isImage={!g} onFix={() => setDraft(r.input)} />
        </div>
      )}
    </article>
  );
}
