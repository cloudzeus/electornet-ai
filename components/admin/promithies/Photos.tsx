"use client";
import { useState } from "react";
import { ArrowRightLeft, Check, CircleSlash, ImageOff, ImageUp, Loader2, RotateCcw } from "lucide-react";
import { photosMove, photosReject, photosUse } from "@/app/admin/(shell)/promithies/actions";
import { Badge, btn, focusRing, type Tone } from "@/components/synergaton/ui";
import { PHOTO_NO, photosText, products } from "@/lib/suppliers/core";
import type { Tag } from "@/lib/suppliers/photo-core";
import type { PhotoGroup, PhotoItem, PhotoView, staffPhotos } from "@/lib/suppliers/photos";
import { Msg, useRun } from "./CardActions";
import { box, field, h3, small } from "./ui";

type Data = Awaited<ReturnType<typeof staffPhotos>>;
const TAG: Record<Tag, [Tone, string]> = { main: ["good", "Για κύρια"], ok: ["good", "Λευκό φόντο"], scene: ["warn", "Με φόντο"], small: ["warn", "Μικρή"], strip: ["warn", "Λωρίδα"], drawing: ["neutral", "Σχέδιο"], twin: ["neutral", "Διπλή"] };
/** Διπλές, λωρίδες και μικρές δεν μπαίνουν αν δεν το ζητήσεις. */
const GOOD: Tag[] = ["main", "ok", "scene", "drawing"];
const src = (id: string, big = false) => `/api/admin/suppliers/photos/${id}${big ? "?m=1" : ""}`;
const square = "grid place-items-center overflow-hidden rounded-xl border-2 bg-white p-1.5";
// eslint-disable-next-line @next/next/no-img-element -- έτοιμες μικρογραφίες: ιδιωτικές από το API μας ή από το CDN
const Img = ({ src }: { src: string }) => <img src={src} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />;

function Group({ id, g, items, canWrite, canUse }: { id: string; g: PhotoGroup; items: PhotoItem[]; canWrite: boolean; canUse: boolean }) {
  const { msg, busy, run, start, setMsg } = useRun();
  const wait = g.photos.filter((p) => p.status === "sent"), [off, setOff] = useState<string[]>(() => wait.filter((p) => !GOOD.includes(p.tag)).map((p) => p.id)), [first, setFirst] = useState(!g.shop.length || g.photos.some((p) => p.tag === "main")), [edit, setEdit] = useState<PhotoView | null>(null);
  const on = wait.filter((p) => !off.includes(p.id)), act = canWrite && wait.length > 0, pick = act && canUse && g.inShop;
  const use = () => start(async () => { setMsg(null); const r = await photosUse(id, g.item!, on.map((p) => p.id), first).catch(() => ({ ok: false as const, error: "Κόπηκε η σύνδεση. Ανανέωσε τη σελίδα πριν ξαναδοκιμάσεις." })); setMsg(r.ok ? { ok: true, text: r.text } : { ok: false, text: r.error }); });
  return (
    <li className="grid gap-3 border-t border-eu-line py-4 first:border-t-0 first:pt-0 last:pb-0">
      <div><b className="break-words text-eu-ink text-[length:var(--fs-15)]">{g.title}</b>{g.model && <span className={small}>, {g.model}</span>}</div>
      <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-4">
        <div className="grid content-start gap-1.5">
          <span className={small}>Σήμερα στο eshop</span>
          {g.shop.length ? <ul className={`m-0 grid list-none gap-1.5 p-0 ${g.shop.length > 1 ? "grid-cols-2" : ""}`}>{g.shop.slice(0, 4).map((u) => <li key={u} className="grid aspect-square place-items-center overflow-hidden rounded-lg border border-eu-line bg-white p-1"><Img src={u} /></li>)}</ul> : <span className="grid aspect-square place-items-center rounded-xl bg-eu-surface text-eu-muted"><ImageOff className="size-6" aria-label="Χωρίς φωτογραφία" /></span>}
          {g.shop.length > 4 && <span className={small}>και άλλες {g.shop.length - 4}</span>}
        </div>
        <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] content-start gap-3 p-0">{g.photos.map((p) => { const [tone, text] = TAG[p.tag], sel = on.includes(p), open = p.status === "sent"; return (
          <li key={p.id} className="grid content-start gap-1">
            {open && pick ? <button type="button" aria-pressed={sel} onClick={() => setOff(sel ? [...off, p.id] : off.filter((x) => x !== p.id))} aria-label={`${sel ? "Μπαίνει" : "Μένει έξω"}: ${p.name}`} className={`relative aspect-square cursor-pointer ${square} ${focusRing} ${sel ? "border-eu-blue" : "border-eu-line opacity-60"}`}><Img src={src(p.id)} />{sel && <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-eu-blue text-white"><Check className="size-4" aria-hidden /></span>}</button>
              : <span className={`aspect-square border-eu-line ${square}`}><Img src={src(p.id)} /></span>}
            <div className="flex flex-wrap items-center gap-1">{p.status === "used" ? <Badge tone="good">Μπήκε</Badge> : <Badge tone={tone} icon={false}>{text}</Badge>}</div>
            <a href={src(p.id, true)} target="_blank" rel="noopener" className={`break-all rounded text-eu-blue text-[length:var(--fs-14)] underline ${focusRing}`}>{p.name}</a>
            <span className="text-eu-ink-3 tabular-nums text-[length:var(--fs-14)]">{p.width} x {p.height}</span>
            {open && act && <button type="button" aria-expanded={edit?.id === p.id} onClick={() => setEdit(edit?.id === p.id ? null : p)} className={`min-h-9 justify-self-start rounded font-bold text-eu-blue text-[length:var(--fs-14)] ${focusRing}`}>Δεν πάει εδώ</button>}
          </li>); })}</ul>
      </div>
      {edit && <div className="grid gap-3 rounded-xl bg-eu-surface p-3">
        <p className={`m-0 break-all ${small}`}><b className="text-eu-ink">{edit.name}</b>: τι φταίει; Τον λόγο τον βλέπει ο προμηθευτής.</p>
        <div className="flex flex-wrap gap-2">{PHOTO_NO.map((w, i) => <button key={w} type="button" disabled={busy} onClick={() => run(() => photosReject(id, [edit.id], i), "Δεν θα μπει.", () => setEdit(null))} className={btn("secondary", "sm")}><CircleSlash className="size-4" aria-hidden />{w}</button>)}</div>
        <label className="grid max-w-xl gap-1 font-bold text-eu-ink-2 text-[length:var(--fs-14)]">Ή πάει σε άλλο προϊόν<span className="flex items-center gap-2"><ArrowRightLeft className="size-4 shrink-0 text-eu-blue" aria-hidden /><select defaultValue="" disabled={busy} onChange={(e) => { const item = e.target.value; if (item) run(() => photosMove(id, item, [edit.id]), "Άλλαξε προϊόν.", () => setEdit(null)); }} className={field}><option value="" disabled>Διάλεξε προϊόν</option>{items.filter((i) => i.id !== g.item).map((i) => <option key={i.id} value={i.id}>{i.model ? `${i.model}, ${i.title}` : i.title}</option>)}</select></span></label>
      </div>}
      {act && (g.inShop ? canUse ? <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" disabled={busy || !on.length} onClick={use} className={btn("primary", "sm")}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImageUp className="size-4" aria-hidden />}{on.length ? `Βάλε ${photosText(on.length)} στο προϊόν` : "Διάλεξε ποιες μπαίνουν"}</button>
        {g.shop.length > 0 && <label className="flex min-h-11 cursor-pointer items-center gap-2 text-eu-ink-2 text-[length:var(--fs-14)]"><input type="checkbox" checked={first} onChange={(e) => setFirst(e.target.checked)} className="size-5 accent-eu-blue" />Πριν από τις σημερινές, η πρώτη γίνεται κύρια</label>}
      </div> : <p className={`m-0 ${small}`}>Για να μπουν στο προϊόν χρειάζεται δικαίωμα επεξεργασίας προϊόντων.</p>
        : <p className="m-0 rounded-xl bg-[#fdf3e1] p-3 text-[#7a4f0d] text-[length:var(--fs-14)]">Το προϊόν δεν είναι ακόμη στο eshop. Οι φωτογραφίες μένουν εδώ: μόλις ανοίξει, γύρνα να τις βάλεις.</p>)}
      <Msg m={msg} />
    </li>
  );
}

/** Φωτογραφίες που υπέβαλε, ανά προϊόν, δίπλα σε όσες έχει σήμερα το eshop. Τίποτα δεν γίνεται δημόσιο πριν το πατήσεις. */
export function Photos({ id, data, canWrite, canUse }: { id: string; data: Data; canWrite: boolean; canUse: boolean }) {
  const { msg, busy, run } = useRun(), [show, setShow] = useState(10);
  const { counts, board } = data;
  if (!board) return counts.new ? <section data-help="suppliers.photos" className={box}><h3 className={h3}>Φωτογραφίες</h3><p className={`m-0 ${small}`}>Έχει ανεβάσει {photosText(counts.new)} και δεν τις έχει υποβάλει ακόμη. Θα φανούν εδώ μόλις τις στείλει.</p></section> : null;
  // πρώτα όσα μπορούν να μπουν τώρα, μετά όσα περιμένουν να ανοίξει το προϊόν
  const open = board.groups.filter((g) => g.photos.some((p) => p.status === "sent")).sort((a, b) => Number(b.inShop) - Number(a.inShop)), done = board.groups.filter((g) => !open.includes(g));
  return (
    <section data-help="suppliers.photos" className={box}>
      <div><h3 className={h3}>Φωτογραφίες</h3><p className={`m-0 ${small}`}>{counts.sent ? <><b className="text-eu-ink">{photosText(counts.sent)}</b> για {products(open.length)} περιμένουν να τις δεις. Μέχρι τότε δεν τις βλέπει κανένας πελάτης.</> : "Τις έχεις δει όλες."}{counts.used ? ` Μπήκαν ${photosText(counts.used)}.` : ""}{counts.new ? ` Έχει κι άλλες ${counts.new.toLocaleString("el-GR")} που δεν υπέβαλε ακόμη.` : ""}</p></div>
      {open.length > 0 && <ul className="m-0 list-none p-0">{open.slice(0, show).map((g) => <Group key={`${g.key}:${g.photos.map((p) => p.id + p.status).join()}`} id={id} g={g} items={board.items} canWrite={canWrite} canUse={canUse} />)}</ul>}
      {open.length > show && <button type="button" onClick={() => setShow(show + 10)} className={`${btn("ghost", "sm")} justify-self-start`}>Δείξε κι άλλα προϊόντα ({open.length - show})</button>}
      {done.length > 0 && <details><summary className={`min-h-11 cursor-pointer content-center rounded-lg font-bold text-eu-blue text-[length:var(--fs-15)] ${focusRing}`}>Τελειωμένα προϊόντα ({done.length})</summary><ul className="m-0 grid list-none gap-1 p-0 text-[length:var(--fs-14)]">{done.map((g) => <li key={g.key} className="flex items-start gap-2 text-eu-ink-2"><Check className="mt-0.5 size-4 shrink-0 text-eu-green" aria-hidden />{g.title}, {photosText(g.photos.length)}</li>)}</ul></details>}
      {board.rejected.length > 0 && <details><summary className={`min-h-11 cursor-pointer content-center rounded-lg font-bold text-eu-blue text-[length:var(--fs-15)] ${focusRing}`}>Δεν μπήκαν ({board.rejected.length})</summary><ul className="m-0 grid list-none gap-2 p-0 text-[length:var(--fs-14)]">{board.rejected.map((p) => <li key={p.id} className="flex flex-wrap items-center gap-3"><span className="grid size-12 place-items-center overflow-hidden rounded-lg border border-eu-line bg-white p-0.5"><Img src={src(p.id)} /></span><span className="min-w-0 flex-1 break-all"><b>{p.name}</b><span className="block text-eu-ink-3">{p.why}</span></span>{canWrite && <button type="button" disabled={busy} onClick={() => run(() => photosReject(id, [p.id], null), "Ξαναγύρισε στη λίστα.")} className={btn("ghost", "sm")}><RotateCcw className="size-4" aria-hidden />Αναίρεση</button>}</li>)}</ul></details>}
      {board.ask.length > 0 && <p className={`m-0 ${small}`}>{photosText(board.ask.length)} έχασαν το προϊόν τους, γιατί άλλαξε στο SoftOne. Ζήτα από τον προμηθευτή να τις ξαναστείλει.</p>}
      <Msg m={msg} />
    </section>
  );
}
