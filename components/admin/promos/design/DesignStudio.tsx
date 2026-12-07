"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ChevronLeft, Check, CopyPlus, Loader2, MapPin, Monitor, Smartphone, Tablet, Trash2 } from "lucide-react";
import { DesignedBanner } from "@/components/promo/DesignedBanner";
import type { BannerDesign, BannerProduct } from "@/lib/promo/banner-design";
import { applyProps, sameValue } from "@/lib/promo/banner-props";
import { SLOTS, slotWidth } from "@/lib/promo/landing-blocks";
import type { StickerParams } from "@/lib/stickers/model";
import { deleteDesignAction, designImpactAction, saveDesignAction, type ZoneImpact } from "@/app/admin/(shell)/prosfores/banner-design/actions";
import { bannerSampleProductsAction } from "@/app/admin/(shell)/prosfores/theseis/actions";
import { PropsPanel } from "./PropsPanel";
import { BgBar } from "./BgBar";
import { HeroCanvasEditor } from "@/components/admin/cms/HeroCanvasEditor";
import { SlotGlyph } from "../PlacementsEditor";
import { CopyProps, PasteProps } from "./PropsClipboard";
import { ImpactDialog } from "./ImpactDialog";
import { Modal, Scaled, btn, btnPrimary } from "./ui";

export interface StudioZone { id: string; title: string; slot: string; status: string; campaign: string | null }
const DEVICES = [{ key: "desktop", label: "Υπολογιστής", Icon: Monitor }, { key: "tablet", label: "Tablet", Icon: Tablet }, { key: "mobile", label: "Κινητό", Icon: Smartphone }] as const;
const ST: Record<string, { label: string; cls: string }> = { active: { label: "Ενεργό", cls: "bg-eu-green/10 text-eu-green" }, draft: { label: "Πρόχειρο", cls: "bg-eu-surface-2 text-eu-muted" }, paused: { label: "Σε παύση", cls: "bg-eu-amber/10 text-eu-amber" } };
const href = (key: string) => `/admin/prosfores/banner-design/${encodeURIComponent(key)}`;

/**
 * Το studio ενός σχεδίου: αριστερά τα props σε τρεις ομάδες, δεξιά το πραγματικό banner σε υπολογιστή / tablet / κινητό.
 * Η αποθήκευση υπάρχοντος σχεδίου δείχνει πρώτα ποιες ζώνες αλλάζουν. Τα έτοιμα σχέδια αποθηκεύονται μόνο ως νέα.
 */
export function DesignStudio({ designKey, builtIn, initial, zones, products: products0, sticker: sticker0 }: { designKey: string | null; builtIn: boolean; initial: { name: string; help: string; design: BannerDesign }; zones: StudioZone[]; products: BannerProduct[]; sticker: StickerParams | null }) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [help, setHelp] = useState(initial.help);
  const [d, setD] = useState(initial.design);
  const [saved, setSaved] = useState(() => JSON.stringify(initial));
  const [device, setDevice] = useState<(typeof DEVICES)[number]["key"]>("desktop");
  const [slot, setSlot] = useState(zones[0]?.slot && SLOTS.some((s) => s.key === zones[0].slot) ? zones[0].slot : SLOTS[0].key);
  const [products, setProducts] = useState(products0);
  const [sticker, setSticker] = useState(sticker0);
  const [canvasSel, setCanvasSel] = useState<string | null>(null);
  const setCanvas = (canvas: NonNullable<BannerDesign["canvas"]>) => setD((x) => ({ ...x, canvas: canvas.length ? canvas : undefined }));
  const [impact, setImpact] = useState<ZoneImpact[] | null>(null);
  const [asNew, setAsNew] = useState<string | null>(null);
  const [del, setDel] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, start] = useTransition();
  const isNew = !designKey || builtIn;
  const dirty = JSON.stringify({ name, help, design: d }) !== saved;
  const nameErr = name.trim().length < 2 ? "Δώσε όνομα, για να το βρίσκεις στη λίστα (τουλάχιστον 2 χαρακτήρες)." : null;

  // δείγμα προϊόντων: ξαναδιαβάζεται όταν αλλάξει το πόσα φαίνονται ή το «χωρίς φόντο»
  const pkey = `${d.products.max}|${d.products.cutout}`;
  useEffect(() => {
    if (pkey === `${initial.design.products.max}|${initial.design.products.cutout}`) return;
    let on = true;
    const t = setTimeout(() => { void bannerSampleProductsAction(d).then((r) => { if (on && r.length) setProducts(r); }).catch(() => {}); }, 300);
    return () => { on = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- μόνο όταν αλλάξει το κλειδί των προϊόντων
  }, [pkey]);
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const done = (r: Awaited<ReturnType<typeof saveDesignAction>>, wasNew: boolean) => {
    if (!r.ok) { setMsg({ ok: false, t: r.error }); return; }
    setSaved(JSON.stringify({ name, help, design: d })); setImpact(null); setAsNew(null);
    setMsg({ ok: true, t: wasNew ? "Το σχέδιο αποθηκεύτηκε. Μπορείς να το βάλεις σε ζώνη." : r.zones ? `Αποθηκεύτηκε και ενημερώθηκαν ${r.zones} ${r.zones === 1 ? "banner" : "banners"}.` : "Αποθηκεύτηκε." });
    if (wasNew) router.replace(href(r.key)); else router.refresh();
  };
  const save = () => { setMsg(null); if (nameErr) { setMsg({ ok: false, t: nameErr }); return; } start(async () => {
    if (isNew) return done(await saveDesignAction({ key: null, name, help, design: d }), true);
    // ζώνες που το ακολουθούν: πρώτα δείχνουμε τι αλλάζει
    if (zones.length && !sameValue(d, initial.design)) { setImpact(await designImpactAction(designKey!, d)); return; }
    done(await saveDesignAction({ key: designKey, name, help, design: d }), false);
  }); };
  const confirm = () => start(async () => done(await saveDesignAction({ key: designKey, name, help, design: d }), false));
  const saveAsNew = () => start(async () => { const r = await saveDesignAction({ key: null, name: asNew ?? "", help, design: d }); if (r.ok) setName(asNew ?? name); done(r, true); });
  const remove = () => start(async () => { const r = await deleteDesignAction(designKey!); if (r.ok) { setSaved(JSON.stringify({ name, help, design: d })); router.replace("/admin/prosfores/banner-design"); } });
  const zone = SLOTS.find((s) => s.key === slot) ?? SLOTS[0], width = slotWidth(zone.key, device);

  // ένα κουμπί για το επόμενο βήμα, ίδιο όπου φαίνεται: με αλλαγές που δεν σώθηκαν, πρώτα αποθηκεύει
  const place = designKey && !dirty
    ? <Link href={`/admin/prosfores/theseis/topothetisi?design=${encodeURIComponent(designKey)}`} className={btnPrimary}><MapPin className="size-4" aria-hidden />Βάλ’ το σε ζώνη</Link>
    : <button type="button" onClick={save} disabled={busy} className={btn}><Check className="size-4" aria-hidden />Αποθήκευσε πρώτα, για να το βάλεις σε ζώνη</button>;

  return (
    <div className="@container grid gap-4 min-w-0">
      <div data-help="bd.head" className="flex flex-wrap items-end gap-x-3 gap-y-2 rounded-2xl border border-eu-line bg-white p-3">
        <Link href="/admin/prosfores/banner-design" className="inline-flex items-center gap-0.5 min-h-10 font-bold text-eu-blue text-[length:var(--fs-13)] hover:underline"><ChevronLeft className="size-4" aria-hidden />Σχέδια</Link>
        <label className="grid gap-0.5 flex-1 basis-56 min-w-0 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Όνομα σχεδίου <span className="sr-only">(υποχρεωτικό)</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required aria-invalid={!!nameErr && dirty} placeholder="π.χ. Τετράγωνα καμπάνιας, 4 ανά σειρά" className="w-full rounded-xl border-2 border-eu-line bg-white px-3 min-h-11 font-heading font-bold text-eu-ink text-[length:var(--fs-16)] outline-none focus-visible:border-eu-blue aria-[invalid=true]:border-eu-red" />
        </label>
              <label data-help="bd.zone" className="inline-flex items-center gap-2 font-bold text-eu-ink-2 text-[length:var(--fs-13)]"><MapPin className="size-4 text-eu-muted" aria-hidden />Διαστάσεις
                <select value={slot} onChange={(e) => setSlot(e.target.value)} className="rounded-full border-2 border-eu-line bg-white pl-3 pr-8 min-h-10 max-w-80 font-bold text-eu-ink text-[length:var(--fs-13)] cursor-pointer focus-visible:outline-2 focus-visible:outline-eu-blue">
                  {SLOTS.map((s) => <option key={s.key} value={s.key}>{s.label} · {s.size}</option>)}
                </select>
              </label>
        <fieldset data-help="bd.repeat" className="m-0 p-0 border-0 grid gap-0.5 min-w-0">
          <legend className="font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Επαναλαμβανόμενο;</legend>
          <div role="radiogroup" aria-label="Επαναλαμβανόμενο" className="inline-flex rounded-full border border-eu-line bg-eu-surface p-1">
            {([["strip", "Όχι, ένα banner"], ["posts", "Ναι, ένα ανά προϊόν"]] as const).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={d.layout === k} onClick={() => setD(applyProps(d, { layout: k }))} className={`rounded-full px-3 min-h-9 font-bold text-[length:var(--fs-13)] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-eu-blue ${d.layout === k ? "bg-eu-navy text-white" : "text-eu-ink-2 hover:bg-white"}`}>{l}</button>)}
          </div>
        </fieldset>
          <button type="button" data-help="bd.save" onClick={save} disabled={busy || (!dirty && !isNew)} className={btnPrimary}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}{builtIn ? "Αποθήκευση ως δικό μας σχέδιο" : isNew ? "Αποθήκευση σχεδίου" : dirty ? "Αποθήκευση" : "Αποθηκευμένο"}</button>
          {designKey && !dirty && <Link data-help="bd.place" href={`/admin/prosfores/theseis/topothetisi?design=${encodeURIComponent(designKey)}`} className={btnPrimary}><MapPin className="size-4" aria-hidden />Βάλ’ το σε ζώνη</Link>}
        <p role="status" aria-live="polite" className={`m-0 basis-full text-[length:var(--fs-14)] ${msg ? (msg.ok ? "text-eu-green font-bold" : "text-eu-red font-bold") : "text-eu-muted"}`}>
          {msg?.t ?? (builtIn ? "Έτοιμο σχέδιο: δεν αλλάζει. Ό,τι ρυθμίσεις εδώ αποθηκεύεται ως δικό μας σχέδιο με νέο όνομα." : isNew ? "Διάλεξε διαστάσεις, σχεδίασε πάνω στο banner και αποθήκευσε." : zones.length ? `Το ακολουθούν ${zones.length} ${zones.length === 1 ? "banner" : "banners"}. Στην αποθήκευση θα δεις ποια αλλάζουν, πριν γίνει οτιδήποτε.` : "Δεν το ακολουθεί κανένα banner ακόμη.")}
        </p>
      </div>

      <section data-help="bd.preview" aria-label="Σχεδίαση" className="@container grid gap-2 rounded-2xl border border-eu-line bg-white p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p data-help="bd.where" className="m-0 flex items-center gap-2 text-eu-navy font-bold text-[length:var(--fs-14)]"><SlotGlyph slotKey={zone.key} label={zone.label} />{zone.label} · {width} px</p>
              <div role="radiogroup" aria-label="Συσκευή προεπισκόπησης" className="inline-flex rounded-full border border-eu-line bg-eu-surface p-1">
                {DEVICES.map((x) => <button key={x.key} type="button" role="radio" aria-checked={device === x.key} onClick={() => setDevice(x.key)} className={`inline-flex items-center gap-1.5 rounded-full px-3 min-h-9 font-bold text-[length:var(--fs-13)] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-eu-blue ${device === x.key ? "bg-eu-navy text-white" : "text-eu-ink-2 hover:bg-white"}`}><x.Icon className="size-4" aria-hidden />{x.label}</button>)}
              </div>
        </div>
            <div className="rounded-xl bg-eu-line-2 p-3">
              {d.layout === "posts" && !products.length
                ? <p className="m-0 grid place-items-center min-h-40 text-eu-muted text-[length:var(--fs-14)]">Δεν υπάρχουν προϊόντα σε προσφορά τώρα για δείγμα. Το σχέδιο αποθηκεύεται κανονικά.</p>
                : <div onPointerDown={() => setCanvasSel(null)} onClickCapture={(e) => { if ((e.target as HTMLElement).closest("a")) e.preventDefault(); }}><Scaled key={`${slot}-${device}`} width={width}><DesignedBanner d={d} products={products} shape={zone.square ? "square" : "wide"} bleed={!!zone.bleed} href="#" sticker={d.stickerKey ? sticker : null} editCanvas={{ selectedId: canvasSel, onSelect: setCanvasSel, device, onCommit: (next) => setCanvas((d.canvas ?? []).map((e) => (e.id === next.id ? next : e))) }} /></Scaled></div>}
            </div>
        <BgBar bg={d.bg} onChange={(p) => setD({ ...d, bg: { ...d.bg, ...p } })} />
        <div data-help="bd.parts" className="flex flex-wrap items-center gap-1.5 text-[length:var(--fs-13)]">
          <span className="font-bold text-eu-ink-2">Δείξε:</span>
          {([["Τίτλος", !!d.title, () => setD(applyProps(d, { title: d.title ? "" : "Τίτλος banner" }))], ["Κουμπί", !!d.cta, () => setD(applyProps(d, { cta: d.cta ? "" : "Δες τις προσφορές" }))], ...(d.layout === "strip" ? [["Προϊόντα", !d.noProducts, () => setD({ ...d, noProducts: d.noProducts ? undefined : true })] as const] : [])] as const).map(([l, on, toggle]) => (
            <button key={l} type="button" aria-pressed={on} onClick={toggle} className={`inline-flex items-center gap-1 rounded-full border-2 px-3 min-h-9 font-bold cursor-pointer ${on ? "border-eu-navy bg-eu-chip text-eu-navy" : "border-eu-line text-eu-muted line-through"}`}>{on ? <Check className="size-4" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}{l}</button>
          ))}
        </div>
        <div data-help="bd.canvas">
            <HeroCanvasEditor noSticker elements={d.canvas ?? []} onChange={setCanvas} canUpload stickers={{}} selId={canvasSel} onSelectId={setCanvasSel} device={device} />
        </div>
      </section>

      <details data-help="bd.props" className="rounded-2xl border border-eu-line bg-white p-3 [&[open]>summary]:mb-3">
        <summary className="cursor-pointer min-h-10 inline-flex items-center font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Περισσότερες ρυθμίσεις <span className="ml-2 font-normal text-eu-muted text-[length:var(--fs-13)]">φόντο, χρώματα, τίτλος, προϊόντα</span></summary>
        <div className="grid gap-3 min-w-0">
          <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-0.5 flex-[2] basis-72 min-w-0 font-bold text-eu-ink-2 text-[length:var(--fs-13)]">Πότε το χρησιμοποιούμε <span className="font-normal text-eu-muted">(προαιρετικό)</span>
          <input value={help} onChange={(e) => setHelp(e.target.value)} maxLength={160} placeholder="π.χ. Για την αρχική, με το εικαστικό της καμπάνιας" className="w-full rounded-xl border-2 border-eu-line bg-white px-3 min-h-11 font-normal text-eu-ink text-[length:var(--fs-15)] outline-none focus-visible:border-eu-blue" />
        </label>
          <CopyProps d={d} />
          <PasteProps d={d} onApply={(p) => setD(applyProps(d, p))} />
          {!isNew && <button type="button" data-help="bd.save-as" onClick={() => setAsNew(`${name} (αντίγραφο)`.slice(0, 60))} disabled={busy} className={btn}><CopyPlus className="size-4" aria-hidden />Ως νέο σχέδιο</button>}
          </div>
          <PropsPanel d={d} onChange={(p) => setD(applyProps(d, p))} onSticker={setSticker} />
        </div>
      </details>

      {!isNew && (
          <section data-help="bd.zones" aria-label="Πού χρησιμοποιείται" className="grid gap-2 rounded-2xl border border-eu-line bg-white p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-16)]">Πού χρησιμοποιείται <span className="font-normal text-eu-muted text-[length:var(--fs-13)]">· {zones.length} {zones.length === 1 ? "banner" : "banners"}</span></h3>
              {place}
            </div>
            {zones.length ? (
              <ul className="m-0 p-0 list-none grid gap-1.5">
                {zones.map((z) => <li key={z.id}><Link href={`/admin/prosfores/theseis/${z.id}`} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-xl border border-eu-line px-3 min-h-11 hover:border-eu-blue"><MapPin className="size-4 text-eu-muted" aria-hidden /><b className="text-eu-ink text-[length:var(--fs-14)]">{z.title}</b><span className="text-eu-muted text-[length:var(--fs-13)]">{z.slot}{z.campaign ? ` · ${z.campaign}` : " · χωρίς καμπάνια"}</span><span className={`ml-auto rounded-full px-2 py-0.5 font-bold text-[length:var(--fs-11)] ${(ST[z.status] ?? ST.draft).cls}`}>{(ST[z.status] ?? ST.draft).label}</span></Link></li>)}
              </ul>
            ) : <p className="m-0 rounded-xl bg-eu-surface px-3 py-2.5 text-eu-ink-3 text-[length:var(--fs-14)]">Δεν φαίνεται ακόμη πουθενά στο site. Πάτα «Βάλ’ το σε ζώνη» και διάλεξε καμπάνια και ζώνη.</p>}
            {!isNew && <button type="button" data-help="bd.delete" onClick={() => setDel(true)} disabled={busy} className="justify-self-start inline-flex items-center gap-1.5 min-h-10 px-2 rounded-full font-bold text-eu-red text-[length:var(--fs-13)] hover:bg-eu-red/10 cursor-pointer focus-visible:outline-2 focus-visible:outline-eu-red"><Trash2 className="size-4" aria-hidden />Διαγραφή σχεδίου</button>}
          </section>
      )}

      <ImpactDialog zones={impact} title={`Αποθήκευση «${name}»`} confirm={impact?.some((z) => z.rows.some((r) => r.kind === "change")) ? "Αποθήκευση και ενημέρωση banners" : "Αποθήκευση σχεδίου"} onConfirm={confirm} onClose={() => setImpact(null)} busy={busy}
        extra={<button type="button" onClick={() => { setImpact(null); setAsNew(`${name} (νέο)`.slice(0, 60)); }} disabled={busy} className={btn}><CopyPlus className="size-4" aria-hidden />Αποθήκευση ως νέο σχέδιο</button>} />
      <Modal open={asNew !== null} onClose={() => setAsNew(null)} title="Αποθήκευση ως νέο σχέδιο" lead="Το σχέδιο που άνοιξες μένει όπως ήταν, και τα banners του δεν αλλάζουν."
        footer={<><button type="button" onClick={() => setAsNew(null)} disabled={busy} className={btn}>Άκυρο</button><button type="button" onClick={saveAsNew} disabled={busy || (asNew ?? "").trim().length < 2} className={btnPrimary}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}Αποθήκευση</button></>}>
        <label className="grid gap-1 font-bold text-eu-ink-2 text-[length:var(--fs-14)]">Όνομα νέου σχεδίου
          <input value={asNew ?? ""} onChange={(e) => setAsNew(e.target.value)} maxLength={60} autoFocus className="w-full rounded-xl border-2 border-eu-line bg-white px-3 min-h-11 font-normal text-[length:var(--fs-15)] outline-none focus-visible:border-eu-blue" />
        </label>
        {msg && !msg.ok && <p role="alert" className="m-0 font-bold text-eu-red text-[length:var(--fs-14)]">{msg.t}</p>}
      </Modal>
      <Modal open={del} onClose={() => setDel(false)} title={`Διαγραφή «${name}»;`} lead={zones.length ? `Τα ${zones.length} banners που το ακολουθούν ΔΕΝ αλλάζουν εμφάνιση· απλώς δεν θα ακολουθούν πια σχέδιο.` : "Δεν το ακολουθεί κανένα banner."}
        footer={<><button type="button" onClick={() => setDel(false)} disabled={busy} className={btn}>Άκυρο</button><button type="button" onClick={remove} disabled={busy} className="inline-flex items-center gap-1.5 rounded-full bg-eu-red px-4 min-h-10 font-bold text-white text-[length:var(--fs-13)] hover:opacity-90 cursor-pointer disabled:opacity-50">{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}Διαγραφή σχεδίου</button></>}>
        <p className="m-0 text-eu-ink-2 text-[length:var(--fs-14)]">Το σχέδιο φεύγει από τη λίστα και δεν ξαναγυρίζει. Αν το θέλεις ξανά, το φτιάχνεις από ένα banner που το είχε.</p>
      </Modal>
    </div>
  );
}
