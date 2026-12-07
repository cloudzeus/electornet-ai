"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Check, ImageUp, LayoutTemplate, Loader2, PenLine, Plus } from "lucide-react";
import { SLOTS, slotWidth } from "@/lib/promo/landing-blocks";
import type { BannerDesign, BannerProduct } from "@/lib/promo/banner-design";
import { applyProps, zoneFromDesign, type BannerProps } from "@/lib/promo/banner-props";
import type { StickerParams } from "@/lib/stickers/model";
import { savePlacementAction } from "@/app/admin/(shell)/prosfores/actions";
import { membershipAction } from "@/app/admin/(shell)/prosfores/kampanies/actions";
import { bannerPreviewProductsAction } from "@/app/admin/(shell)/prosfores/theseis/actions";
import { BannerThumb, btn, btnPrimary } from "./design/ui";
import { ImageUrlField } from "./ImageUrlField";
import { SlotGlyph } from "./PlacementsEditor";
import { field } from "./status-ui";

type Lib = { key: string; name: string; design: BannerDesign };
type Camp = { id: string; title: string; startsAt: string; endsAt: string; landing: { id: string; title: string } | null };
/** τι έχει τώρα κάθε θέση: το banner που φαίνεται, το επόμενο προγραμματισμένο, και η μικρότερη προτεραιότητα (η μικρότερη κερδίζει) */
export type SlotNow = { now: { title: string; endsAt: string | null } | null; next: { title: string; startsAt: string } | null; top: number };
type Mode = "image" | "design";
const card = "rounded-2xl border border-eu-line bg-white p-3 grid gap-2 content-start min-w-0";
const h2 = "m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-15)]";
const lab = "grid gap-0.5 min-w-0 font-bold text-eu-ink-2 text-[length:var(--fs-13)]";
const hint = "font-normal text-eu-muted text-[length:var(--fs-12)] leading-snug";
const qrow = "grid grid-cols-[0.5rem_auto_minmax(0,1fr)_auto] items-center gap-1.5 rounded-lg px-2 min-h-7 text-[length:var(--fs-12)]";
const day = (iso: string) => new Date(iso).toLocaleDateString("el-GR", { day: "numeric", month: "numeric", timeZone: "Europe/Athens" });

/**
 * Ο απλός δρόμος για ένα banner: μια έτοιμη εικόνα ή ένα σωσμένο σχέδιο (Banner Design), οι θέσεις όπου θα φανεί και λίγα στοιχεία.
 * Φτιάχνει ένα banner ανά θέση, πάνω από ό,τι παίζει ήδη εκεί. Με καμπάνια: προσφορά, ημερομηνίες, εμφάνιση και σύνδεσμος έρχονται από εκείνη.
 */
export function BannerPlace({ designs, old = [], stickers, sample, look, promos, slots, campaign, initial }: {
  designs: Lib[]; /** παλιά banners: ξαναμπαίνουν όπως είναι (χωρίς σύνδεση με σχέδιο), με νέα στοιχεία */ old?: Lib[]; stickers: Record<string, StickerParams | null>; sample: BannerProduct[]; look: BannerProps;
  promos: { id: string; label: string }[]; slots: Record<string, SlotNow>; campaign: Camp | null; initial: { slot: string | null; design: string | null };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [zones, setZones] = useState<string[]>(SLOTS.some((s) => s.key === initial.slot) ? [initial.slot!] : []);
  const all = [...designs, ...old];
  const picked = all.find((d) => d.key === initial.design)?.key;
  const [mode, setMode] = useState<Mode>(picked ? "design" : "image");
  const [key, setKey] = useState(picked ?? all[0]?.key ?? "");
  /** η λίστα όλων των banners: κλειστή όταν ήρθες με διαλεγμένο σχέδιο ή μόλις διαλέξεις, ώστε να φαίνεται αμέσως το «Πού θα φανεί» */
  const [browse, setBrowse] = useState(!picked);
  const [image, setImage] = useState("");
  const [alt, setAlt] = useState("");
  const [promotionId, setPromotionId] = useState(campaign ? promos[0]?.id ?? "" : "");
  // ό,τι δεν αγγίξεις μένει όπως το έχει το σωσμένο banner
  const [own, setOwn] = useState<{ title?: string; cta?: string; max?: number; /** δικές τιμές για τα ελεύθερα στοιχεία του σχεδίου, ανά id */ canvas?: Record<string, { content?: string; href?: string }> }>({});
  const [error, setError] = useState<string | null>(null);
  const lib = all.find((d) => d.key === key);
  const isOld = key.startsWith("ad:");
  const g = mode === "design" && lib ? applyProps(isOld ? (promotionId ? { ...lib.design, products: { ...lib.design.products, source: "promotion", ids: [] } } : lib.design) : zoneFromDesign(lib.key, lib.design, look, promotionId ? "promotion" : "none"), { ...(own.title !== undefined ? { title: own.title } : {}), ...(own.cta !== undefined ? { cta: own.cta } : {}), ...(own.max !== undefined ? { "products.max": own.max } : {}), ...(own.canvas && lib.design.canvas ? { canvas: lib.design.canvas.map((e) => ({ ...e, ...own.canvas![e.id] })) } : {}) }) : null;
  const setEl = (id: string, p: { content?: string; href?: string }) => setOwn({ ...own, canvas: { ...own.canvas, [id]: { ...own.canvas?.[id], ...p } } });

  const pk = g && promotionId ? `${promotionId}|${g.products.max}|${g.layout}` : "";
  const [got, setGot] = useState<{ key: string; items: BannerProduct[] } | null>(null);
  useEffect(() => {
    if (!pk || !g) return;
    let on = true;
    void bannerPreviewProductsAction(g, promotionId).then((items) => { if (on) setGot({ key: pk, items }); }).catch(() => {});
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- μόνο όταν αλλάξει το κλειδί των προϊόντων
  }, [pk]);
  const products = !pk ? [] : got?.key === pk ? got.items : sample;
  const name = mode === "image" ? "Η εικόνα σου" : lib?.name ?? "";
  const missing = mode === "image" ? (!image ? "Ανέβασε ή διάλεξε την εικόνα." : null)
    : !lib ? "Δεν υπάρχει σωσμένο banner. Φτιάξε ένα στο Banner Design." : g?.layout === "posts" && !promotionId ? "Αυτό το banner δείχνει προϊόντα: διάλεξε προσφορά." : null;
  const stop = missing ?? (!zones.length ? "Διάλεξε τουλάχιστον μία θέση." : null);

  const toggle = (k: string) => setZones((z) => (z.includes(k) ? z.filter((x) => x !== k) : [...z, k]));
  const save = (status: "active" | "draft", then: "list" | "editor") => start(async () => {
    setError(null);
    const ids: string[] = [];
    for (const slot of zones) {
      const label = SLOTS.find((s) => s.key === slot)!.label;
      // πάνω από ό,τι έχει ήδη η θέση: μόλις έρθει η μέρα του, φαίνεται αυτό
      const priority = Math.max(0, Math.min(100, (slots[slot]?.top ?? 101) - 1));
      const r = await savePlacementAction({ id: null, slot, title: `${campaign?.title ?? (mode === "image" ? "Εικόνα" : name)} · ${label.split(" · ")[0]}`, image: mode === "image" ? image : null, imageMobile: null, alt: mode === "image" ? alt.trim() || campaign?.title || null : null, href: campaign?.landing ? null : "/prosfores", promotionId: promotionId || null, landingId: campaign?.landing?.id ?? null, status, startsAt: campaign?.startsAt ?? null, endsAt: campaign?.endsAt ?? null, priority, categories: [], design: g });
      if (!r.ok) { setError(`${label}: ${r.error}${ids.length ? ` (${ids.length} αποθηκεύτηκαν ήδη)` : ""}`); break; }
      ids.push(r.id);
    }
    if (ids.length && campaign) await membershipAction(campaign.id, "ad", ids, true);
    if (ids.length !== zones.length) { router.refresh(); return; }
    router.push(then === "editor" ? `/admin/prosfores/theseis/${ids[0]}` : campaign ? `/admin/prosfores/kampanies/${campaign.id}` : "/admin/prosfores/theseis");
  });
  const tab = (m: Mode, Icon: typeof ImageUp, text: string) => (
    <button type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 min-h-11 md:min-h-9 font-bold cursor-pointer text-[length:var(--fs-13)] ${mode === m ? "bg-white text-eu-navy shadow-[0_0_0_1px_var(--eu-line)]" : "text-eu-ink-2 hover:text-eu-navy"}`}><Icon className="size-4" aria-hidden />{text}</button>
  );

  return (
    <div className="grid gap-3 min-w-0 items-start grid-cols-1 @4xl:grid-cols-[minmax(0,1fr)_19rem] @4xl:grid-rows-[auto_1fr] @6xl:grid-cols-[19rem_minmax(0,1fr)_19rem]">
      <section data-help="place.banner" className={`${card} @6xl:col-start-2 @6xl:row-start-1`}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className={h2}>Τι θα μπει</h2>
          <div role="tablist" aria-label="Τι θα μπει" className="flex gap-0.5 rounded-xl bg-eu-surface p-0.5">
            {tab("image", ImageUp, "Έτοιμη εικόνα")}
            {tab("design", LayoutTemplate, `Σωσμένο ή παλιό banner (${all.length})`)}
          </div>
          {mode === "design" && browse && <Link href="/admin/prosfores/banner-design/new" className="ml-auto inline-flex items-center gap-1 min-h-9 font-bold text-eu-blue text-[length:var(--fs-13)] hover:underline"><Plus className="size-4" aria-hidden />Σχεδίασε νέο</Link>}
        </div>
        {mode === "image" ? (
          <div className="grid gap-2">
            <ImageUrlField hideLabel label="Εικόνα banner" value={image} onChange={setImage} help="JPG ή PNG από το γραφιστικό. Ανέβασέ τη ή διάλεξέ τη από τα μέσα." />
            {image
              // eslint-disable-next-line @next/next/no-img-element -- προεπισκόπηση αρχείου που μόλις ανέβηκε, σε όποιο μέγεθος έχει
              ? <div data-help="place.preview" className="grid gap-1"><span className="font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Έτσι θα φανεί στο site</span><img src={image} alt={alt} className="w-full h-auto rounded-xl border border-eu-line bg-eu-surface" /><span className={hint}>Η εικόνα φαίνεται ολόκληρη, στις αναλογίες της. Δεν κόβεται και δεν παραμορφώνεται.</span></div>
              : <p className={`m-0 rounded-xl border-2 border-dashed border-eu-line px-4 py-6 text-center ${hint}`}>Εδώ θα δεις την εικόνα μόλις τη διαλέξεις.<br />Για την αρχική ταιριάζει 1600×300, για πλευρική στήλη 600×600.</p>}
          </div>
        ) : (
          <>
            {!browse && <div className="flex flex-wrap items-center gap-2"><b className="text-eu-navy text-[length:var(--fs-15)]">{name}</b><button type="button" onClick={() => setBrowse(true)} className="ml-auto inline-flex items-center rounded-full border border-eu-line px-3 min-h-9 font-bold text-eu-ink-2 text-[length:var(--fs-13)] cursor-pointer hover:bg-eu-surface">Άλλο banner</button></div>}
            {browse && <>
            <ul className="m-0 p-0 list-none grid gap-2 grid-cols-2 @2xl:grid-cols-3">
              {designs.map((d) => { const on = d.key === key; return (
                <li key={d.key}>
                  {/* div αντί για button: η μικρογραφία έχει δικά της κουμπιά (slider) και button μέσα σε button σπάει το hydration */}
                  <div role="button" tabIndex={0} aria-pressed={on} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setKey(d.key); setOwn({}); setBrowse(false); } }} onClick={() => { setKey(d.key); setOwn({}); setBrowse(false); }} className={`w-full grid gap-1 rounded-xl border-2 p-1 text-left cursor-pointer ${on ? "border-eu-navy bg-eu-chip" : "border-eu-line bg-white hover:border-eu-navy/50"}`}>
                    <BannerThumb d={d.design} products={sample} sticker={d.design.stickerKey ? stickers[d.design.stickerKey] ?? null : null} className="!p-0.5" />
                    <span className={`px-1 pb-0.5 font-bold leading-snug text-[length:var(--fs-13)] ${on ? "text-eu-navy" : "text-eu-ink"}`}>{d.name}</span>
                  </div>
                </li>
              ); })}
            </ul>
            {old.length > 0 && <>
              <span data-help="place.old" className="grid"><b className="text-eu-ink text-[length:var(--fs-14)]">Παλιά banners</b><span className={hint}>Διάλεξε ένα που έχει ξαναπαίξει. Μπαίνει όπως ήταν· δεξιά αλλάζεις προσφορά, τίτλο και κουμπί. Το παλιό δεν αλλάζει.</span></span>
            <ul className="m-0 p-0 list-none grid gap-2 grid-cols-2 @2xl:grid-cols-3">
              {old.map((d) => { const on = d.key === key; return (
                <li key={d.key}>
                  <div role="button" tabIndex={0} aria-pressed={on} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setKey(d.key); setOwn({}); setBrowse(false); } }} onClick={() => { setKey(d.key); setOwn({}); setBrowse(false); }} className={`w-full grid gap-1 rounded-xl border-2 p-1 text-left cursor-pointer ${on ? "border-eu-navy bg-eu-chip" : "border-eu-line bg-white hover:border-eu-navy/50"}`}>
                    <BannerThumb d={d.design} products={sample} sticker={d.design.stickerKey ? stickers[d.design.stickerKey] ?? null : null} className="!p-0.5" />
                    <span className={`px-1 pb-0.5 font-bold leading-snug text-[length:var(--fs-13)] ${on ? "text-eu-navy" : "text-eu-ink"}`}>{d.name}</span>
                  </div>
                </li>
              ); })}
            </ul>
            </>}
            </>}
            {g && (
              <div data-help="place.preview" className="grid gap-1">
                <span className="font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Έτσι θα φανεί στο site</span>
                <BannerThumb d={g} products={products} sticker={g.stickerKey ? stickers[g.stickerKey] ?? null : null} width={slotWidth(zones[0] ?? SLOTS[0].key, "desktop")} />
                {!!pk && got?.key !== pk && <span className={hint}>Φορτώνω τα προϊόντα της προσφοράς…</span>}
              </div>
            )}
          </>
        )}
      </section>

      <section data-help="place.zones" className={`${card} @4xl:col-start-1 @6xl:row-start-1`}>
        <h2 className={h2}>Πού θα φανεί</h2>
        <ul className="m-0 p-0 list-none grid gap-1.5 grid-cols-1 @2xl:grid-cols-2 @6xl:grid-cols-1">
          {SLOTS.map((s) => { const on = zones.includes(s.key), z = slots[s.key]; return (
            <li key={s.key}>
              <button type="button" aria-pressed={on} onClick={() => toggle(s.key)} className={`w-full grid gap-1.5 rounded-xl border-2 p-1.5 text-left cursor-pointer ${on ? "border-eu-navy bg-eu-chip" : "border-eu-line bg-white hover:border-eu-navy/50"}`}>
                <span className="flex items-center gap-2">
                  <SlotGlyph slotKey={s.key} label={s.label} />
                  <span className={`min-w-0 flex-1 font-bold leading-snug text-[length:var(--fs-13)] ${on ? "text-eu-navy" : "text-eu-ink"}`}>{s.label}</span>
                  <span className={`shrink-0 grid place-items-center size-5 rounded-full border-2 ${on ? "border-eu-navy bg-eu-navy text-white" : "border-eu-line"}`} aria-hidden>{on && <Check className="size-3.5" />}</span>
                </span>
                <span className={`${qrow} bg-eu-surface text-eu-ink-3`}>
                  <span className={`size-2 rounded-full ${z?.now ? "bg-eu-green" : "border border-eu-line"}`} aria-hidden />
                  <span>Παίζει τώρα</span>
                  <span className={`truncate ${z?.now ? "font-bold text-eu-ink" : ""}`}>{z?.now ? z.now.title : "τίποτα, κενή θέση"}</span>
                  <span className="tabular-nums">{z?.now?.endsAt ? `έως ${day(z.now.endsAt)}` : ""}</span>
                </span>
                {z?.next && (
                  <span className={`${qrow} bg-eu-surface text-eu-ink-3`}>
                    <span className="size-2 rounded-full bg-eu-blue" aria-hidden />
                    <span>Έρχεται</span>
                    <span className="truncate font-bold text-eu-ink">{z.next.title}</span>
                    <span className="tabular-nums">από {day(z.next.startsAt)}</span>
                  </span>
                )}
                {on && (
                  <span className={`${qrow} bg-white text-eu-ink-3 shadow-[inset_0_0_0_1px_var(--eu-navy)]`}>
                    <span className="size-2 rounded-full bg-eu-yellow" aria-hidden />
                    <span>Νέο</span>
                    <span className="truncate font-bold text-eu-ink">{campaign?.title ?? name}</span>
                    <span className="tabular-nums">{campaign ? `από ${day(campaign.startsAt)}` : "από τώρα"}</span>
                  </span>
                )}
              </button>
            </li>
          ); })}
        </ul>
        <p className={`m-0 ${hint}`}>Ό,τι παίζει τώρα δεν πειράζεται. Το νέο μπαίνει από πάνω του και φαίνεται μόλις έρθει η μέρα του. Το μπλε στο εικονίδιο δείχνει πού είναι η θέση στη σελίδα.</p>
      </section>

      <section data-help="place.props" className={`${card} @4xl:col-start-2 @4xl:row-start-1 @4xl:row-span-2 @6xl:col-start-3`}>
        <h2 className={h2}>Στοιχεία</h2>
        <label className={lab}>Προσφορά
          <select className={field} value={promotionId} onChange={(e) => setPromotionId(e.target.value)}>
            <option value="">{mode === "image" ? "Καμία: φαίνεται ανεξάρτητα από προσφορά" : "Καμία: χωρίς προϊόντα"}</option>
            {promos.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          <span className={hint}>{campaign ? "Οι προσφορές της καμπάνιας. " : ""}{mode === "image" ? "Με προσφορά, το banner κρύβεται μόνο του όταν εκείνη λήξει." : "Το banner δείχνει τα προϊόντα της και κρύβεται μόνο του όταν λήξει."}</span>
        </label>
        {mode === "image" && (
          <label className={lab}>Τι δείχνει η εικόνα
            <input className={field} maxLength={160} value={alt} onChange={(e) => setAlt(e.target.value)} placeholder={campaign?.title ?? "π.χ. Προσφορές σε τηλεοράσεις"} />
            <span className={hint}>Μία φράση, για όσους δεν βλέπουν την εικόνα και για τη Google.</span>
          </label>
        )}
        {g && <>
          <label className={lab}>Τίτλος
            <input className={field} maxLength={80} value={g.title} onChange={(e) => setOwn({ ...own, title: e.target.value })} />
          </label>
          <label className={lab}>Κουμπί
            <input className={field} maxLength={30} value={g.cta} onChange={(e) => setOwn({ ...own, cta: e.target.value })} />
          </label>
          {(g.canvas ?? []).filter((e) => e.kind !== "video" && e.kind !== "sticker" && (e.kind !== "area" || e.content)).map((e, i) => e.kind === "image" || e.kind === "area" ? (
            <ImageUrlField key={e.id} label={e.kind === "area" ? "Εικόνα φόντου" : `Εικόνα ${i + 1}`} value={e.content} onChange={(v) => setEl(e.id, { content: v })} />
          ) : (
            <label key={e.id} className={lab}>{e.kind === "button" ? "Δικό σου κουμπί" : `Κείμενο ${i + 1}`}
              <input className={field} maxLength={200} value={e.content} onChange={(ev) => setEl(e.id, { content: ev.target.value })} />
              {e.kind === "button" && <input className={field} maxLength={300} aria-label="Πού οδηγεί το κουμπί" placeholder="/prosfores ή https://…" value={e.href ?? ""} onChange={(ev) => setEl(e.id, { href: ev.target.value })} />}
            </label>
          ))}
          {!!promotionId && (
            <fieldset className="m-0 p-0 border-0 grid gap-0.5 min-w-0">
              <legend className="font-bold text-eu-ink-2 text-[length:var(--fs-13)] mb-0.5">Πόσα προϊόντα</legend>
              <div className="flex flex-wrap gap-1">{(g.layout === "posts" ? [2, 3, 4, 6, 8] : [1, 2, 3]).map((n) => <button key={n} type="button" aria-pressed={g.products.max === n} onClick={() => setOwn({ ...own, max: n })} className={`rounded-lg border-2 px-3 min-h-11 md:min-h-8 font-bold tabular-nums cursor-pointer text-[length:var(--fs-13)] ${g.products.max === n ? "border-eu-navy bg-eu-chip text-eu-navy" : "border-eu-line text-eu-ink-2 hover:border-eu-navy/50"}`}>{n}</button>)}</div>
            </fieldset>
          )}
        </>}
        <dl className="m-0 grid gap-1 rounded-xl bg-eu-surface p-2.5 text-[length:var(--fs-13)]">
          <div><dt className="inline text-eu-muted">Πότε: </dt><dd className="inline m-0 font-bold text-eu-ink">{campaign ? `${day(campaign.startsAt)} – ${day(campaign.endsAt)}, όπως η καμπάνια` : "από τώρα, μέχρι να το σταματήσεις"}</dd></div>
          <div><dt className="inline text-eu-muted">Το κλικ πάει: </dt><dd className="inline m-0 font-bold text-eu-ink">{campaign?.landing ? `στη σελίδα «${campaign.landing.title}»` : "στις Προσφορές"}</dd></div>
          {mode === "design" && campaign && Object.keys(look).length > 0 && <div><dt className="inline text-eu-muted">Χρώματα και σήμα: </dt><dd className="inline m-0 font-bold text-eu-ink">της καμπάνιας</dd></div>}
        </dl>
        {(error ?? stop) && <p role={error ? "alert" : "status"} className={`m-0 rounded-lg px-3 py-2 font-semibold text-eu-ink text-[length:var(--fs-13)] ${error ? "bg-eu-red/10" : "bg-eu-amber/15"}`}>{error ?? stop}</p>}
        <div className="grid gap-1.5">
          <button type="button" disabled={pending || !!stop} onClick={() => save("active", "list")} className={`${btnPrimary} min-h-11`}>{pending && <Loader2 className="size-4 animate-spin" aria-hidden />}{zones.length > 1 ? `Δημοσίευση σε ${zones.length} θέσεις` : "Δημοσίευση"}</button>
          <button type="button" disabled={pending || !!stop} onClick={() => save("draft", "list")} className={btn}>Αποθήκευση ως πρόχειρο</button>
          <button type="button" disabled={pending || !!stop || zones.length !== 1} onClick={() => save("draft", "editor")} title={zones.length > 1 ? "Με μία θέση επιλεγμένη" : undefined} className="inline-flex items-center justify-center gap-1 min-h-9 font-bold text-eu-blue text-[length:var(--fs-13)] hover:underline cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"><PenLine className="size-4" aria-hidden />Όλες οι ρυθμίσεις</button>
        </div>
        <p className={`m-0 ${hint}`}>«Όλες οι ρυθμίσεις» το σώζει ως πρόχειρο και ανοίγει τον πλήρη editor (εικόνα κινητού, άλλες μέρες, άλλος σύνδεσμος, σχεδίαση). Δεν χρειάζεται για να δημοσιεύσεις.</p>
      </section>
    </div>
  );
}
