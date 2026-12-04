"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Check, ChevronLeft, Loader2 } from "lucide-react";
import { DEFAULT_BANNER_DESIGN, type BannerDesign, type BannerProduct } from "@/lib/promo/banner-design";
import { CAMPAIGN_PATHS, applyProps, baseProps, getProp, rebase, sameValue, type BannerProps } from "@/lib/promo/banner-props";
import type { StickerParams } from "@/lib/stickers/model";
import { lookImpactAction, saveCampaignLookAction, type ZoneImpact } from "@/app/admin/(shell)/prosfores/banner-design/actions";
import { PropsPanel } from "./PropsPanel";
import { ImpactDialog } from "./ImpactDialog";
import { BannerThumb, btnPrimary } from "./ui";

export interface LookZone { id: string; title: string; slot: string; status: string; design: BannerDesign; /** το κοινό σχέδιο που ακολουθεί· null = δεν ακολουθεί σχέδιο, άρα δεν παίρνει την εμφάνιση */ base: BannerDesign | null; baseName: string | null; products: BannerProduct[]; sticker: StickerParams | null }
const ST: Record<string, string> = { active: "Ενεργό", draft: "Πρόχειρο", paused: "Σε παύση" };

/**
 * Η εμφάνιση μιας καμπάνιας: τα props που ορίζει για ΟΛΑ τα banners της που ακολουθούν σχέδιο (φόντο, χρώματα, σήμα, sticker,
 * υπέρτιτλος). Αριστερά τσεκάρεις τι ορίζει και με ποια τιμή· δεξιά βλέπεις κάθε banner της όπως θα γίνει. Η αποθήκευση δείχνει
 * πρώτα τι αλλάζει. Banner που έχει αλλάξει ένα prop «μόνο εδώ» το κρατά.
 */
export function CampaignLook({ campaignId, initial, zones }: { campaignId: string; initial: BannerProps; zones: LookZone[] }) {
  const router = useRouter();
  const [look, setLook] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [stickers, setStickers] = useState<Record<string, StickerParams | null>>(() => Object.fromEntries(zones.filter((z) => z.design.stickerKey).map((z) => [z.design.stickerKey!, z.sticker])));
  const [impact, setImpact] = useState<ZoneImpact[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, start] = useTransition();
  const dirty = !sameValue(look, saved);
  const linked = zones.filter((z) => z.base), loose = zones.filter((z) => !z.base);
  // ο πίνακας δουλεύει πάνω σε ένα σχέδιο: οι τιμές της εμφάνισης πάνω στις προεπιλογές
  const d = useMemo(() => applyProps(DEFAULT_BANNER_DESIGN, look), [look]);
  // τσεκάρισμα ενός prop: ξεκινά από την τιμή που έχει ήδη το πρώτο banner, ώστε να μην αλλάξει τίποτα πριν το ρυθμίσεις
  const pick = { on: (p: string) => p in look, set: (p: string, on: boolean) => { const n = { ...look }; if (on) n[p] = getProp(linked[0]?.design ?? DEFAULT_BANNER_DESIGN, p); else delete n[p]; setLook(n); } };
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const save = () => { setMsg(null); start(async () => setImpact(await lookImpactAction(campaignId, look))); };
  const confirm = () => start(async () => {
    const r = await saveCampaignLookAction(campaignId, look);
    setImpact(null);
    if (!r.ok) { setMsg({ ok: false, t: r.error }); return; }
    setSaved(look); setMsg({ ok: true, t: r.zones ? `Αποθηκεύτηκε και ενημερώθηκαν ${r.zones} ${r.zones === 1 ? "banner" : "banners"}.` : "Αποθηκεύτηκε. Κανένα banner δεν χρειάστηκε αλλαγή." });
    router.refresh();
  });

  return (
    <div className="@container grid gap-4 min-w-0">
      <div data-help="look.head" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-eu-line bg-white p-3">
        <Link href={`/admin/prosfores/kampanies/${campaignId}`} className="inline-flex items-center gap-0.5 min-h-10 font-bold text-eu-blue text-[length:var(--fs-13)] hover:underline"><ChevronLeft className="size-4" aria-hidden />Κατάσταση καμπάνιας</Link>
        <p role="status" aria-live="polite" className={`m-0 flex-1 basis-80 text-[length:var(--fs-14)] ${msg ? (msg.ok ? "text-eu-green font-bold" : "text-eu-red font-bold") : "text-eu-ink-3"}`}>{msg?.t ?? `Η καμπάνια ορίζει ${Object.keys(look).length} από τα ${CAMPAIGN_PATHS.length} props. ${linked.length} ${linked.length === 1 ? "banner της ακολουθεί" : "banners της ακολουθούν"} σχέδιο και ${linked.length === 1 ? "παίρνει" : "παίρνουν"} την εμφάνιση.`}</p>
        <button type="button" data-help="look.save" onClick={save} disabled={busy || !dirty} className={btnPrimary}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}{dirty ? "Αποθήκευση εμφάνισης" : "Αποθηκευμένη"}</button>
      </div>
      <div className="grid gap-4 items-start @5xl:grid-cols-[minmax(22rem,26rem)_minmax(0,1fr)]">
        <div data-help="look.props" className="min-w-0"><PropsPanel d={d} onChange={(p) => setLook({ ...look, ...p })} paths={CAMPAIGN_PATHS} pick={pick} onSticker={(p) => setStickers((s) => ({ ...s, [String(d.stickerKey)]: p }))} /></div>
        <section data-help="look.banners" aria-label="Τα banners της καμπάνιας" className="grid gap-3 min-w-0 @5xl:sticky @5xl:top-16">
          <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Τα banners της καμπάνιας, όπως θα γίνουν</h3>
          {linked.length ? (
            <ul className="m-0 p-0 list-none grid gap-3 @3xl:grid-cols-2">
              {linked.map((z) => { const next = rebase(z.design, baseProps(z.base!, saved), baseProps(z.base!, look)); const n = next.rows.filter((r) => r.kind === "change").length, kept = next.rows.filter((r) => r.kind === "own"); return (
                <li key={z.id} className="grid gap-1.5 content-start rounded-2xl border border-eu-line bg-white p-2.5">
                  <BannerThumb d={next.design} products={z.products} sticker={next.design.stickerKey ? stickers[next.design.stickerKey] ?? z.sticker : null} />
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1"><b className="text-eu-ink text-[length:var(--fs-14)]">{z.title}</b><span className="text-eu-muted text-[length:var(--fs-12)]">{z.slot} · {ST[z.status] ?? z.status} · σχέδιο «{z.baseName}»</span></span>
                  <span className={`mx-1 justify-self-start rounded-full px-2 py-0.5 font-bold text-[length:var(--fs-12)] ${n ? "bg-eu-green/10 text-eu-green" : "bg-eu-surface-2 text-eu-muted"}`}>{n ? `Αλλάζει σε ${n} ${n === 1 ? "prop" : "props"}` : "Καμία αλλαγή"}</span>
                  {kept.length > 0 && <span className="px-1 text-eu-muted text-[length:var(--fs-12)] leading-snug">Κρατά δικά του: {kept.map((r) => r.label).join(", ")}.</span>}
                </li>
              ); })}
            </ul>
          ) : <p className="m-0 rounded-2xl border-2 border-dashed border-eu-line bg-white px-4 py-5 text-eu-ink-2 text-[length:var(--fs-15)]">Κανένα banner της καμπάνιας δεν ακολουθεί σχέδιο ακόμη, άρα η εμφάνιση δεν έχει πού να εφαρμοστεί. Δέσε τα banners με σχέδιο στο <Link href="/admin/prosfores/banner-design" className="font-bold text-eu-blue hover:underline">Banner Design</Link>.</p>}
          {loose.length > 0 && (
            <div className="grid gap-1 rounded-2xl bg-eu-amber/10 px-3.5 py-3 text-eu-ink text-[length:var(--fs-14)]">
              <b>{loose.length} {loose.length === 1 ? "banner δεν ακολουθεί σχέδιο και δεν παίρνει" : "banners δεν ακολουθούν σχέδιο και δεν παίρνουν"} την εμφάνιση:</b>
              <ul className="m-0 pl-5">{loose.map((z) => <li key={z.id}><Link href={`/admin/prosfores/theseis/${z.id}`} className="text-eu-blue hover:underline">{z.title}</Link> <span className="text-eu-muted text-[length:var(--fs-13)]">· {z.slot}</span></li>)}</ul>
              <Link href="/admin/prosfores/banner-design" className="justify-self-start font-bold text-eu-blue hover:underline">Δέσε τα με σχέδιο στο Banner Design</Link>
            </div>
          )}
        </section>
      </div>
      <ImpactDialog zones={impact} title="Αποθήκευση εμφάνισης καμπάνιας" confirm={impact?.some((z) => z.rows.some((r) => r.kind === "change")) ? "Αποθήκευση και ενημέρωση banners" : "Αποθήκευση εμφάνισης"} onConfirm={confirm} onClose={() => setImpact(null)} busy={busy} />
    </div>
  );
}
