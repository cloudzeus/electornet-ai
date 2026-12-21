"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { ArrowRightLeft, Check, ImageOff, Loader2, Package, PackagePlus, Search, Send, Trash2 } from "lucide-react";
import { photoPlace, photoRemove, photoSubmit } from "@/app/promitheftes/actions";
import { Badge, btn, Callout, Card, focusRing, Meter, type Tone } from "@/components/synergaton/ui";
import { inputCls } from "@/components/synergaton/wizard";
import { photosText, products } from "@/lib/suppliers/core";
import type { Tag } from "@/lib/suppliers/photo-core";
import type { PhotoBoard as Data, PhotoGroup, PhotoItem, PhotoView } from "@/lib/suppliers/photos";
import { PhotoDrop, usePhotoUpload } from "./PhotoDrop";

const n = (x: number) => x.toLocaleString("el-GR");
const h2 = "m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-20)]";
/** Τι θα κάνουμε με την καθεμία, πάντα με λόγια δίπλα στο χρώμα. */
const TAG: Record<Tag, [Tone, string, string?]> = {
  main: ["good", "Για κύρια"], ok: ["good", "Μπαίνει"],
  scene: ["warn", "Όχι για κύρια", "Το φόντο δεν είναι λευκό"], small: ["warn", "Όχι για κύρια", "Είναι μικρή. Στείλτε την στα 1500 pixel"],
  strip: ["warn", "Όχι για κύρια", "Είναι λωρίδα"], drawing: ["neutral", "Μπαίνει τελευταία", "Σχέδιο ή ετικέτα"], twin: ["neutral", "Την έχουμε ήδη"],
};
const src = (id: string, big = false) => `/api/promitheftes/foto?id=${id}${big ? "&m=1" : ""}`;
// eslint-disable-next-line @next/next/no-img-element -- ιδιωτική μικρογραφία, έτοιμη στο μέγεθός της
const Thumb = ({ id, alt }: { id: string; alt: string }) => <img src={src(id)} alt={alt} loading="lazy" decoding="async" className="max-h-full max-w-full object-contain" />;

/** Ένα προϊόν από όσα πουλάμε ήδη από αυτόν, ή το μοντέλο ενός νέου. */
function Picker({ items, maybe, busy, many, onPick }: { items: PhotoItem[]; maybe: string[]; busy: boolean; many: boolean; onPick: (to: { item?: string; model?: string }) => void }) {
  const [q, setQ] = useState("");
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), likely = maybe.flatMap((id) => items.find((i) => i.id === id) ?? []);
  const found = words.length ? items.filter((i) => words.every((w) => `${i.title} ${i.model}`.toLowerCase().includes(w))).slice(0, 8) : likely.length ? likely : items.filter((i) => i.needs).slice(0, 6);
  const row = `flex w-full min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-eu-chip disabled:opacity-45 ${focusRing}`;
  return (
    <div className="grid gap-2">
      <label className="grid gap-1.5 font-bold text-eu-ink text-[length:var(--fs-15)]">{many ? "Σε ποιο προϊόν πάνε;" : "Σε ποιο προϊόν πάει;"}
        <span className="relative"><Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-eu-muted" aria-hidden /><input type="search" value={q} maxLength={80} onChange={(e) => setQ(e.target.value)} placeholder="Μοντέλο ή όνομα" className={`${inputCls()} pl-11`} /></span>
      </label>
      {!words.length && found.length > 0 && <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{likely.length ? "Μάλλον ένα από αυτά:" : "Αυτά χρειάζονται φωτογραφίες:"}</p>}
      <ul className="m-0 grid list-none gap-1 p-0">
        {found.map((i) => <li key={i.id}><button type="button" disabled={busy} onClick={() => onPick({ item: i.id })} className={row}><Package className="size-5 shrink-0 text-eu-blue" aria-hidden /><span className="min-w-0"><b className="line-clamp-2 break-words text-eu-ink text-[length:var(--fs-15)]">{i.title}</b>{i.model && <span className="text-eu-ink-3 text-[length:var(--fs-14)]">{i.model}</span>}</span></button></li>)}
        {words.length > 0 && q.trim().length >= 3 && <li><button type="button" disabled={busy} onClick={() => onPick({ model: q.trim() })} className={row}><PackagePlus className="size-5 shrink-0 text-eu-blue" aria-hidden /><span className="min-w-0 break-words text-eu-ink text-[length:var(--fs-15)]"><b>Είναι νέο προϊόν, «{q.trim()}»</b><span className="block text-eu-ink-3 text-[length:var(--fs-14)]">Δεν το έχει ακόμη η Euronics</span></span></button></li>}
      </ul>
    </div>
  );
}

function Group({ id, g, items, busy, open, act }: { id: string; g: PhotoGroup; items: PhotoItem[]; busy: boolean; open: boolean; act: (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) => void }) {
  const [moving, setMoving] = useState<PhotoView | null>(null);
  return (
    <Card as="li" className="grid gap-4 p-4 sm:p-4">
      <div className="grid gap-1">
        <h3 className="m-0 break-words font-heading font-extrabold text-eu-ink text-[length:var(--fs-18)] leading-snug">{g.title}</h3>
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-15)]">{[g.model, g.item ? (g.shop.length ? `Σήμερα στο euronics.gr: ${photosText(g.shop.length)}` : "Σήμερα χωρίς φωτογραφία στο euronics.gr") : "Θα τις κρατήσουμε μέχρι να ανοίξουμε το προϊόν"].filter(Boolean).join(". ")}</p>
      </div>
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 xl:grid-cols-4">{g.photos.map((p) => { const [tone, text, why] = TAG[p.tag], mine = open && p.status === "new"; return (
        <li key={p.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-2">
          <a href={src(p.id, true)} target="_blank" rel="noopener" aria-label={`Μεγάλη φωτογραφία: ${p.name}`} className={`grid aspect-square place-items-center overflow-hidden rounded-xl border-2 bg-white p-2 ${focusRing} ${p.tag === "main" ? "border-eu-green" : "border-eu-line"}`}><Thumb id={p.id} alt={p.name} /></a>
          <div className="grid justify-items-start gap-1"><Badge tone={tone}>{text}</Badge>{(why || p.twinOf) && <span className="text-eu-ink-2 text-[length:var(--fs-14)] leading-snug [overflow-wrap:anywhere]">{p.twinOf ? `Ίδια με τη ${p.twinOf}` : why}</span>}<span className="text-eu-ink-3 text-[length:var(--fs-14)] [overflow-wrap:anywhere]">{p.name}{p.status === "sent" ? ", στάλθηκε" : p.status === "used" ? ", μπήκε στο κατάστημα" : p.hand ? ", το ορίσατε εσείς" : ""}</span></div>
          {mine && <div className="-ml-2 flex gap-1"><button type="button" disabled={busy} aria-expanded={moving?.id === p.id} onClick={() => setMoving(moving?.id === p.id ? null : p)} aria-label={`Άλλο προϊόν για τη ${p.name}`} title="Άλλο προϊόν" className={`grid size-11 cursor-pointer place-items-center rounded-full text-eu-blue hover:bg-eu-chip ${focusRing}`}><ArrowRightLeft className="size-5" aria-hidden /></button><button type="button" disabled={busy} onClick={() => act(() => photoRemove(id, [p.id]), "Η φωτογραφία αφαιρέθηκε.")} aria-label={`Αφαίρεση: ${p.name}`} title="Αφαίρεση" className={`grid size-11 cursor-pointer place-items-center rounded-full text-[#b3261e] hover:bg-[#fdecea] ${focusRing}`}><Trash2 className="size-5" aria-hidden /></button></div>}
        </li>); })}</ul>
      {moving && <div className="grid gap-2 rounded-xl bg-eu-surface p-4"><p className="m-0 font-bold text-eu-ink text-[length:var(--fs-15)] [overflow-wrap:anywhere]">{moving.name}</p><Picker items={items.filter((i) => i.id !== g.item)} maybe={[]} busy={busy} many={false} onPick={(to) => { const one = moving.id; setMoving(null); act(() => photoPlace(id, [one], to), "Η φωτογραφία άλλαξε προϊόν."); }} /><button type="button" onClick={() => setMoving(null)} className={`${btn("ghost", "sm")} justify-self-start`}>Άκυρο</button></div>}
      {g.noMain && <p className="m-0 flex gap-2 rounded-xl bg-[#fdf3e1] p-3 text-[#7a4f0d] text-[length:var(--fs-15)]"><ImageOff className="mt-0.5 size-5 shrink-0" aria-hidden />Λείπει κύρια φωτογραφία. Στείλτε μία του προϊόντος μόνο του, σε λευκό φόντο, χωρίς λόγια.</p>}
    </Card>
  );
}

const STEP = 15;
export function PhotoBoard({ id, v, names }: { id: string; v: Data & { canUpload: boolean }; names: ReactNode }) {
  const router = useRouter(), [busy, start] = useTransition(), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [marked, setMarked] = useState<string[]>([]), [show, setShow] = useState(STEP), [note, setNote] = useState("");
  const up = usePhotoUpload(id, { done: () => { setMsg(null); router.refresh(); } });
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string, after?: () => void) => start(async () => {
    setMsg(null);
    const r = await fn().catch(() => ({ ok: false, error: "Κόπηκε η σύνδεση. Δοκιμάστε ξανά." }));
    setMsg({ ok: r.ok, text: r.ok ? done : r.error ?? "Κάτι πήγε στραβά." });
    if (r.ok) after?.();
  });
  const placed = v.groups.flatMap((g) => g.photos), all = placed.length + v.ask.length, fresh = placed.filter((p) => p.status === "new"), forProducts = v.groups.filter((g) => g.photos.some((p) => p.status === "new")).length;
  const need = useMemo(() => { const has = new Set(v.groups.map((g) => g.item)), list = v.items.filter((i) => i.needs); return { all: list.length, left: list.filter((i) => !has.has(i.id)) }; }, [v]);
  const picked = marked.filter((x) => v.ask.some((a) => a.id === x)), on = v.ask.length === 1 ? [v.ask[0].id] : picked, folders = [...new Set(v.ask.map((a) => a.folder))].filter((f) => f && v.ask.filter((a) => a.folder === f).length > 1 && v.ask.some((a) => a.folder !== f));
  const maybe = [...new Set(v.ask.filter((a) => on.includes(a.id)).flatMap((a) => a.maybe))];
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid min-w-0 gap-4">
        {v.canUpload && <PhotoDrop up={up} compact={all > 0} />}
        {all > 0 && <Card className="grid gap-4 p-4 sm:p-4">
          <div className="grid gap-2"><h2 className={h2}>{v.ask.length ? `${n(placed.length)} από ${n(all)} βρήκαν προϊόν` : all === 1 ? "Η φωτογραφία βρήκε το προϊόν της" : `Και οι ${n(all)} βρήκαν προϊόν`}</h2><Meter value={placed.length} max={all} tone={v.ask.length ? "blue" : "good"} label={`${placed.length} από ${all} φωτογραφίες βρήκαν προϊόν`} /></div>
          {need.all > 0 && <div className="grid gap-2"><p className="m-0 text-eu-ink-2 text-[length:var(--fs-15)]">Χρειάζονται φωτογραφίες {products(need.all)} σας. Έχετε δώσει για <b className="text-eu-ink">{n(need.all - need.left.length)}</b>.</p><Meter size="sm" value={need.all - need.left.length} max={need.all} tone={need.left.length ? "brand" : "good"} label={`Δώσατε φωτογραφίες για ${need.all - need.left.length} από ${need.all} προϊόντα που τις χρειάζονται`} />
            {need.left.length > 0 && <details><summary className={`min-h-11 cursor-pointer content-center rounded-lg font-bold text-eu-blue text-[length:var(--fs-15)] ${focusRing}`}>Ποια μένουν ({n(need.left.length)})</summary><ul className="m-0 grid list-none gap-1.5 p-0 text-[length:var(--fs-15)] sm:grid-cols-2 sm:gap-x-6">{need.left.slice(0, 60).map((i) => <li key={i.id} className="break-words text-eu-ink-2">{i.title}{i.model ? <span className="text-eu-ink-3">, {i.model}</span> : null}</li>)}</ul>{need.left.length > 60 && <p className="m-0 mt-2 text-eu-ink-3 text-[length:var(--fs-14)]">και άλλα {n(need.left.length - 60)}</p>}</details>}</div>}
        </Card>}

        {v.ask.length > 0 && <Card className="grid gap-4 border-[#cfdaf0] bg-[#f7f9fe] p-4 sm:p-4">
          <div className="grid gap-1"><h2 className={h2}>{v.ask.length === 1 ? <span className="[overflow-wrap:anywhere]">{v.ask[0].name}: σε ποιο προϊόν πάει;</span> : `${photosText(v.ask.length)} περιμένουν προϊόν`}</h2><p className="m-0 text-eu-ink-2 text-[length:var(--fs-15)]">{v.ask.length === 1 ? "Δεν το καταλάβαμε από το όνομα του αρχείου." : "Δεν το καταλάβαμε από το όνομά τους. Πατήστε όσες είναι του ίδιου προϊόντος και διαλέξτε το από κάτω."}</p></div>
          {folders.length > 0 && v.canUpload && <div className="flex flex-wrap gap-2">{folders.slice(0, 12).map((f) => <button key={f} type="button" onClick={() => setMarked(v.ask.filter((a) => a.folder === f).map((a) => a.id))} className={`${btn("ghost", "sm")} max-w-full border border-[#cfdaf0]`}><span className="truncate">Όλες από «{f.split("/").at(-1)}»</span></button>)}</div>}
          <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-4 xl:grid-cols-5">{v.ask.slice(0, 60).map((a) => { const sel = on.includes(a.id); return (
            <li key={a.id} className="grid content-start gap-1">
              <button type="button" aria-pressed={sel} disabled={!v.canUpload} onClick={() => setMarked(sel ? picked.filter((x) => x !== a.id) : [...picked, a.id])} aria-label={`Επιλογή: ${a.name}`} className={`relative grid aspect-square cursor-pointer place-items-center overflow-hidden rounded-xl border-2 bg-white p-2 ${focusRing} ${sel ? "border-eu-blue" : "border-eu-line hover:border-eu-muted-3"}`}><Thumb id={a.id} alt="" />{sel && <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-eu-blue text-white"><Check className="size-4" aria-hidden /></span>}</button>
              <span className="line-clamp-2 break-all text-eu-ink-3 text-[length:var(--fs-14)]">{a.name}</span>
            </li>); })}</ul>
          {v.ask.length > 60 && <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">Οι υπόλοιπες {n(v.ask.length - 60)} θα φανούν μόλις τακτοποιηθούν αυτές.</p>}
          {v.canUpload && on.length > 0 && <div className="grid gap-3 rounded-xl bg-white p-4">{on.length > 1 && <p className="m-0 font-bold text-eu-ink text-[length:var(--fs-15)]">Διαλέξατε {photosText(on.length)}</p>}<Picker key={on.join()} items={v.items} maybe={maybe} busy={busy} many={on.length > 1} onPick={(to) => act(() => photoPlace(id, on, to), on.length > 1 ? "Μπήκαν στο προϊόν." : "Μπήκε στο προϊόν.", () => setMarked([]))} /><button type="button" disabled={busy} onClick={() => act(() => photoRemove(id, on), on.length > 1 ? "Αφαιρέθηκαν." : "Αφαιρέθηκε.", () => setMarked([]))} className={`${btn("ghost", "sm")} justify-self-start`}><Trash2 className="size-4" aria-hidden />{on.length > 1 ? "Δεν χρειάζονται, αφαίρεση" : "Δεν χρειάζεται, αφαίρεση"}</button></div>}
        </Card>}

        {msg && <p role="status" className={`m-0 font-bold text-[length:var(--fs-15)] ${msg.ok ? "text-eu-green" : "text-[#b3261e]"}`}>{msg.text}</p>}
        {v.groups.length > 0 && <ul className="m-0 grid list-none gap-4 p-0">{v.groups.slice(0, show).map((g) => <Group key={g.key} id={id} g={g} items={v.items} busy={busy} open={v.canUpload} act={act} />)}</ul>}
        {v.groups.length > show && <button type="button" onClick={() => setShow(show + STEP)} className={`${btn("secondary")} justify-self-center`}>Δείτε κι άλλα προϊόντα ({n(v.groups.length - show)})</button>}
        {v.rejected.length > 0 && <Card className="grid gap-3 p-4 sm:p-4"><h2 className={h2}>Δεν μπήκαν στο κατάστημα</h2><p className="m-0 text-eu-ink-2 text-[length:var(--fs-15)]">Στείλτε μας άλλη στη θέση τους, αν έχετε.</p><ul className="m-0 grid list-none gap-3 p-0">{v.rejected.map((p) => <li key={p.id} className="grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-3"><span className="grid size-16 place-items-center overflow-hidden rounded-lg border border-eu-line bg-white p-1"><Thumb id={p.id} alt="" /></span><span className="min-w-0 text-[length:var(--fs-15)]"><b className="break-all text-eu-ink">{p.name}</b><span className="block text-[#8a5a0f]">{p.why}</span></span></li>)}</ul></Card>}
      </div>

      <aside className="grid gap-4 lg:sticky lg:top-6">
        {v.canUpload && all > 0 && <Card className="grid gap-4 p-4 sm:p-4">
          <div className="grid gap-1"><h2 className={h2}>{fresh.length ? "Στείλτε τις στην Euronics" : v.ask.length ? "Στάλθηκαν όσες έχουν προϊόν" : "Όλες έχουν σταλεί"}</h2><p className="m-0 text-eu-ink-2 text-[length:var(--fs-15)]">{fresh.length ? `${photosText(fresh.length)} για ${products(forProducts)}.${v.ask.length ? ` ${v.ask.length === 1 ? "Η μία που δεν έχει προϊόν μένει" : `Οι ${n(v.ask.length)} χωρίς προϊόν μένουν`} εδώ.` : ""}` : v.ask.length ? "Για να σταλούν και οι υπόλοιπες, διαλέξτε σε ποιο προϊόν πάνε." : "Ανεβάστε κι άλλες, αν έχετε."}</p></div>
          {fresh.length > 0 && <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); act(() => photoSubmit(id, note), "Τις στείλατε. Θα σας γράψουμε αν λείπει κάτι.", () => { setNote(""); scrollTo({ top: 0 }); }); }}>
            <label className="grid gap-1.5 font-bold text-eu-ink text-[length:var(--fs-15)]">Μήνυμα (προαιρετικό)<textarea rows={2} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} className={`${inputCls()} py-3`} /></label>
            <button type="submit" disabled={busy || !!up.at} className={`${btn("primary", "lg")} w-full`}>{busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Send className="size-5" aria-hidden />}Υποβολή φωτογραφιών</button>
          </form>}
        </Card>}
        {!v.canUpload && <Callout tone="info" title="Το αίτημα έκλεισε">Για νέες φωτογραφίες, απαντήστε στο τελευταίο μας email.</Callout>}
        {names}
      </aside>
    </div>
  );
}
