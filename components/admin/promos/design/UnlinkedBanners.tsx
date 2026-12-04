"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Link2, Loader2, Sparkles } from "lucide-react";
import type { BannerDesign, BannerProduct } from "@/lib/promo/banner-design";
import type { StickerParams } from "@/lib/stickers/model";
import { designFromBannerAction, linkPlacementsAction } from "@/app/admin/(shell)/prosfores/banner-design/actions";
import { BannerThumb, btn, btnPrimary } from "./ui";

export interface LooseBanner { id: string; title: string; slot: string; campaign: string | null; status: string; design: BannerDesign; products: BannerProduct[]; sticker: StickerParams | null }
export interface LooseGroup { key: string; label: string; banners: LooseBanner[] }
const ST: Record<string, string> = { active: "Ενεργό", draft: "Πρόχειρο", paused: "Σε παύση" };

/**
 * Τα banners που δεν ακολουθούν σχέδιο, ανά σχήμα. Για κάθε ομάδα: διάλεξε ποια, και είτε δέσε τα με σχέδιο που υπάρχει είτε
 * κάνε το πρώτο σχέδιο και δέσε τα όλα μαζί του. Το δέσιμο δεν αλλάζει την εμφάνιση κανενός banner.
 */
export function UnlinkedBanners({ groups, designs }: { groups: LooseGroup[]; designs: { key: string; name: string }[] }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [off, setOff] = useState<Set<string>>(new Set());
  const [pick, setPick] = useState<Record<string, string>>({});
  const [name, setName] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ g: string; ok: boolean; t: string } | null>(null);
  const run = (g: LooseGroup, fn: (ids: string[]) => Promise<{ ok: boolean; error?: string }>, okText: (n: number) => string) => {
    const ids = g.banners.filter((b) => !off.has(b.id)).map((b) => b.id);
    if (!ids.length) { setMsg({ g: g.key, ok: false, t: "Τσέκαρε τουλάχιστον ένα banner." }); return; }
    start(async () => { const r = await fn(ids); setMsg({ g: g.key, ok: r.ok, t: r.ok ? okText(ids.length) : r.error ?? "Δεν έγινε." }); if (r.ok) router.refresh(); });
  };
  return (
    <ul data-help="bd.loose" className="m-0 p-0 list-none grid gap-3">
      {groups.map((g) => { const n = g.banners.filter((b) => !off.has(b.id)).length, first = g.banners.find((b) => !off.has(b.id)); return (
        <li key={g.key} className="grid gap-3 rounded-2xl border border-eu-line bg-white p-3">
          <h4 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">{g.label} <span className="font-normal text-eu-muted text-[length:var(--fs-13)]">· {g.banners.length} {g.banners.length === 1 ? "banner" : "banners"}</span></h4>
          <ul className="m-0 p-0 list-none grid gap-2 @3xl:grid-cols-2 @6xl:grid-cols-3">
            {g.banners.map((b) => (
              <li key={b.id} className={`grid gap-1.5 rounded-xl border p-2 ${off.has(b.id) ? "border-eu-line opacity-60" : "border-eu-navy/30"}`}>
                <BannerThumb d={b.design} products={b.products} sticker={b.sticker} />
                <label className="flex items-start gap-2 min-h-10 cursor-pointer">
                  <input type="checkbox" checked={!off.has(b.id)} onChange={(e) => { const s = new Set(off); if (e.target.checked) s.delete(b.id); else s.add(b.id); setOff(s); }} className="mt-0.5 size-5 accent-eu-navy cursor-pointer" />
                  <span className="min-w-0 grid"><b className="text-eu-ink text-[length:var(--fs-14)] leading-snug">{b.title}</b><span className="text-eu-muted text-[length:var(--fs-12)]">{b.slot}{b.campaign ? ` · ${b.campaign}` : " · χωρίς καμπάνια"} · {ST[b.status] ?? b.status}</span></span>
                </label>
                <Link href={`/admin/prosfores/theseis/${b.id}`} className="justify-self-start font-bold text-eu-blue text-[length:var(--fs-12)] hover:underline">Άνοιγμα banner</Link>
              </li>
            ))}
          </ul>
          <div className="grid gap-2 @4xl:grid-cols-2">
            <div className="flex flex-wrap items-end gap-2 rounded-xl bg-eu-surface p-2.5">
              <label className="grid gap-0.5 flex-1 basis-48 min-w-0 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Δέσε τα με σχέδιο που υπάρχει
                <select value={pick[g.key] ?? ""} onChange={(e) => setPick({ ...pick, [g.key]: e.target.value })} className="w-full rounded-xl border-2 border-eu-line bg-white px-3 min-h-11 font-normal text-[length:var(--fs-15)]"><option value="">Διάλεξε σχέδιο…</option>{designs.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}</select>
              </label>
              <button type="button" disabled={busy || !pick[g.key] || !n} onClick={() => run(g, (ids) => linkPlacementsAction(ids, pick[g.key]), (k) => `Δέθηκαν ${k} banners. Η εμφάνισή τους δεν άλλαξε.`)} className={btn}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Link2 className="size-4" aria-hidden />}Δέσε {n}</button>
            </div>
            <div className="flex flex-wrap items-end gap-2 rounded-xl bg-eu-surface p-2.5">
              <label className="grid gap-0.5 flex-1 basis-48 min-w-0 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Ή κάνε σχέδιο το «{first?.title ?? "—"}»
                <input value={name[g.key] ?? ""} onChange={(e) => setName({ ...name, [g.key]: e.target.value })} maxLength={60} placeholder="Όνομα νέου σχεδίου" className="w-full rounded-xl border-2 border-eu-line bg-white px-3 min-h-11 font-normal text-[length:var(--fs-15)]" />
              </label>
              <button type="button" disabled={busy || !first || (name[g.key] ?? "").trim().length < 2} onClick={() => run(g, (ids) => designFromBannerAction(first!.id, name[g.key], ids), (k) => `Έγινε σχέδιο και το ακολουθούν ${k} banners.`)} className={btnPrimary}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}Κάνε το σχέδιο</button>
            </div>
          </div>
          <p role="status" aria-live="polite" className={`m-0 text-[length:var(--fs-13)] ${msg?.g === g.key ? (msg.ok ? "text-eu-green font-bold" : "text-eu-red font-bold") : "text-eu-muted"}`}>{msg?.g === g.key ? msg.t : "Το δέσιμο δεν αλλάζει την εμφάνιση: ό,τι διαφέρει από το σχέδιο μένει ως «Εδώ» στο banner."}</p>
        </li>
      ); })}
    </ul>
  );
}
