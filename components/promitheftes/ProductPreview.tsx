"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, ImageOff, Pencil, Plus } from "lucide-react";
import { btn, Callout, Card, fmtEur, focusRing, Meter } from "@/components/synergaton/ui";
import { inputCls } from "@/components/synergaton/wizard";
import Image from "@/components/ui/Image";
import { fold, parseNumber } from "@/lib/data-import";
import type { PreviewView } from "@/lib/suppliers/trials";
import { CellTag } from "./Findings";

export const euro = (v: string) => { const x = parseNumber(v, "el"); return x ? fmtEur(x) : v; };
/** Φωτογραφία από τον server του προμηθευτή: δεν περνά από εμάς, και δεν του λέμε από ποια σελίδα ανοίγει. */
export function Photo({ src, alt }: { src: string; alt: string }) {
  const [bad, setBad] = useState(false);
  if (bad) return <span className="grid justify-items-center gap-2 p-2 text-center text-eu-ink-3 text-[length:var(--fs-14)]"><ImageOff className="size-7" aria-hidden />Δεν ανοίγει</span>;
  // eslint-disable-next-line @next/next/no-img-element -- εξωτερική διεύθυνση που δεν είναι στις επιτρεπτές του next/image
  return <img src={src} alt={alt} referrerPolicy="no-referrer" loading="lazy" decoding="async" onError={() => setBad(true)} className="max-h-full max-w-full object-contain" />;
}

/** «Περιγραφή είδους» → όνομα: το λέμε μόνο όταν ο τίτλος του δεν το λέει ήδη */
const readAs = (head: string, label: string) => (fold(head).includes(fold(label).split(" ")[0]) ? "" : `. Το διαβάζουμε ως: ${label}`);
const look = (on: boolean) => (on ? "bg-[#fff4c7] ring-2 ring-eu-yellow" : "hover:bg-eu-surface");
/** Κάθε στοιχείο λέει από ποιο κελί ήρθε, και με πάτημα φωτίζεται και στις δύο πλευρές. */
function Src({ cell, children, label, wide, hot, setHot }: { cell: string; children: ReactNode; label: string; wide?: boolean; hot: string | null; setHot: (c: string | null) => void }) {
  if (!cell) return <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-2 py-1.5">{children}<span className="text-eu-ink-3 text-[length:var(--fs-14)]">από το euronics.gr</span></div>;
  return <button type="button" aria-pressed={hot === cell} aria-label={`${label}, από: ${cell}`} onClick={() => setHot(hot === cell ? null : cell)} className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left transition-colors duration-150 ${wide ? "w-full" : "justify-self-start"} ${focusRing} ${look(hot === cell)}`}><span className="min-w-0 break-words">{children}</span><CellTag>{cell}</CellTag></button>;
}

export function ProductPreview({ v, base }: { v: PreviewView; base: string }) {
  const { p } = v, [hot, setHot] = useState<string | null>(null), [pic, setPic] = useState(0);
  const back = `${base}/aitima/${v.requestId}/dokimi/${v.id}`, at = v.list.findIndex((x) => x.row === v.row), to = (i: number) => v.list[i] && `${back}/proion?r=${v.list[i].row}`;
  const photos = p.photos.length ? p.photos : p.shopPhoto ? [{ url: p.shopPhoto, cell: "" }] : [], shown = photos[Math.min(pic, photos.length - 1)], info = p.line.find((x) => x.cell === hot);
  const mark = (cell: string) => look(hot === cell), src = { hot, setHot };
  const none = (text: string) => <p className="m-0 px-2 py-1.5 font-bold text-[#8a5a0f] text-[length:var(--fs-15)]">{text}</p>;

  return (
    <div className="grid gap-6">
      <Card className="flex flex-wrap items-center justify-between gap-3 p-3 sm:px-5">
        <nav aria-label="Άλλο προϊόν" className="flex min-w-0 items-center gap-1">
          {to(at - 1) ? <Link href={to(at - 1)!} aria-label="Προηγούμενο προϊόν" className={btn("ghost", "sm")}><ChevronLeft className="size-5" aria-hidden /></Link> : <span className="size-11" />}
          <p className="m-0 min-w-0 text-[length:var(--fs-15)]"><b className="line-clamp-1 break-all text-eu-ink">{v.list[at]?.title}</b><span className="text-eu-ink-3">{v.feed ? `Προϊόν ${v.row - 1}` : `Γραμμή ${v.row}`}, από {v.total.toLocaleString("el-GR")} προϊόντα</span></p>
          {to(at + 1) ? <Link href={to(at + 1)!} aria-label="Επόμενο προϊόν" className={btn("ghost", "sm")}><ChevronRight className="size-5" aria-hidden /></Link> : <span className="size-11" />}
        </nav>
        {!v.feed && <form method="get" className="flex items-end gap-2"><label className="flex items-center gap-2 text-eu-ink-2 text-[length:var(--fs-15)]">Δείτε τη γραμμή<input name="r" type="number" inputMode="numeric" min={1} defaultValue={v.row} key={v.row} className={`${inputCls()} max-w-28`} /></label><button type="submit" className={btn("ghost", "lg")}>Άνοιγμα</button></form>}
      </Card>
      {v.open > 0 && <Callout tone="warn" title={v.open === 1 ? "Αυτό το προϊόν έχει κάτι που περιμένει απάντηση" : `Αυτό το προϊόν έχει ${v.open} σημεία που περιμένουν απάντηση`} action={<Link href={back} className={btn("ghost", "sm")}><Pencil className="size-4" aria-hidden />Στις διορθώσεις</Link>} />}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <section aria-label="Πώς θα φαίνεται στο κατάστημα" className="grid min-w-0 gap-6 lg:order-2">
          <div className="overflow-hidden rounded-2xl border border-eu-line bg-white">
            <div className="flex items-center justify-between gap-3 bg-eu-navy px-4 py-3 text-white"><Image src="/design/logo-on-blue.svg" alt="euronics" width={96} height={25} className="h-6 w-auto" />{p.category && <span className="min-w-0 truncate text-eu-on-dark text-[length:var(--fs-14)]">{p.category.value}</span>}</div>
            <div className="grid gap-6 p-4 sm:grid-cols-2 sm:p-6">
              <div className="grid content-start gap-3">
                <div className="grid aspect-square place-items-center overflow-hidden rounded-xl border border-eu-line p-3">{shown ? <Photo key={shown.url} src={shown.url} alt={p.name?.value ?? "Φωτογραφία προϊόντος"} /> : <span className="grid justify-items-center gap-2 text-center text-eu-ink-3 text-[length:var(--fs-15)]"><ImageOff className="size-10" aria-hidden />Δεν υπάρχει φωτογραφία</span>}</div>
                {!p.photos.length && p.shopPhoto && <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">Η φωτογραφία που έχουμε ήδη στο euronics.gr.</p>}
                {photos.length > 1 && <ul className="m-0 grid list-none grid-cols-4 gap-2 p-0">{photos.slice(0, 8).map((x, i) => <li key={x.url + i}><button type="button" aria-pressed={i === pic} aria-label={`Φωτογραφία ${i + 1}, από: ${x.cell}`} onClick={() => { setPic(i); setHot(x.cell); }} className={`grid aspect-square w-full cursor-pointer place-items-center overflow-hidden rounded-lg border-2 p-1 ${focusRing} ${i === pic ? "border-eu-blue" : "border-eu-line"}`}><Photo src={x.url} alt="" /></button></li>)}</ul>}
              </div>
              <div className="grid min-w-0 content-start gap-1">
                {p.name ? <Src {...src} cell={p.name.cell} label="Όνομα"><span className="font-heading font-extrabold text-eu-ink text-[length:var(--fs-20)] leading-snug">{p.name.value}</span></Src> : none("Λείπει το όνομα")}
                {p.brand && <Src {...src} cell={p.brand.cell} label="Μάρκα"><span className="text-eu-ink-2 text-[length:var(--fs-15)]">{p.brand.value}</span></Src>}
                {p.model && <Src {...src} cell={p.model.cell} label="Μοντέλο"><span className="text-eu-ink-2 text-[length:var(--fs-15)]">Μοντέλο {p.model.value}</span></Src>}
                {p.price ? <Src {...src} cell={p.price.cell} label="Τιμή"><span className="font-heading font-extrabold tabular-nums text-eu-ink text-[length:var(--fs-30)]">{euro(p.price.value)}</span></Src> : none("Λείπει η λιανική τιμή")}
                <span aria-hidden className="mx-2 my-2 grid min-h-12 place-items-center rounded-full bg-eu-surface-2 font-bold text-eu-muted text-[length:var(--fs-15)]">Προσθήκη στο καλάθι</span>
                {p.barcode ? <Src {...src} cell={p.barcode.cell} label="Barcode"><span className="tabular-nums text-eu-ink-3 text-[length:var(--fs-15)]">Barcode {p.barcode.value}</span></Src> : none("Χωρίς barcode")}
              </div>
              {p.desc && <div className="sm:col-span-2"><Src {...src} cell={p.desc.cell} label="Περιγραφή" wide><span className="line-clamp-6 whitespace-pre-line text-eu-ink-2 text-[length:var(--fs-15)] leading-relaxed">{p.desc.value.replace(/<[^>]+>/g, " ")}</span></Src></div>}
              {p.specs.length > 0 && <div className="sm:col-span-2"><h3 className="m-0 mb-2 px-2 font-heading font-extrabold text-eu-ink text-[length:var(--fs-18)]">Χαρακτηριστικά</h3><ul className="m-0 grid list-none gap-x-6 p-0 md:grid-cols-2">{p.specs.slice(0, 40).map((s) => <li key={s.label} className="border-t border-eu-line"><Src {...src} cell={s.cell} label={s.label} wide><span className="block text-eu-ink-3 text-[length:var(--fs-14)]">{s.label}</span><b className="text-eu-ink text-[length:var(--fs-15)]">{s.value}</b></Src></li>)}</ul></div>}
            </div>
          </div>
          <Card className="grid gap-4 p-4 sm:p-6">
            <div className="grid gap-1"><h2 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-20)]">{p.miss.length ? "Τι θα βοηθούσε να πουλήσει" : "Έχει όσα χρειάζεται"}</h2><p className="m-0 text-eu-ink-2 text-[length:var(--fs-15)]">{p.have} από {p.of} βασικά στοιχεία συμπληρωμένα{p.known ? " στο αρχείο σας. Όσα έχουμε ήδη στο euronics.gr δεν χάνονται" : ""}.</p></div>
            <Meter value={p.have} max={p.of} tone={p.miss.length > 2 ? "warn" : "good"} label={`${p.have} από ${p.of} βασικά στοιχεία`} />
            {p.miss.length > 0 && <ul className="m-0 grid list-none gap-2 p-0">{p.miss.map((m) => <li key={m} className="flex gap-2 text-eu-ink-2 text-[length:var(--fs-15)]"><Plus className="mt-0.5 size-5 shrink-0 text-[#b27a12]" aria-hidden />{m}</li>)}</ul>}
          </Card>
        </section>
        <Card className="overflow-hidden lg:order-1">
          <h2 className="m-0 border-b border-eu-line p-4 font-heading font-extrabold text-eu-ink text-[length:var(--fs-18)]">{v.feed ? "Τα πεδία του στο XML σας" : `Η γραμμή ${v.row} του αρχείου σας`}</h2>
          <ul className="m-0 list-none p-0">{p.line.map((x) => <li key={x.cell} className="border-t border-eu-line first:border-t-0"><button type="button" aria-pressed={hot === x.cell} onClick={() => setHot(hot === x.cell ? null : x.cell)} className={`grid min-h-12 w-full cursor-pointer ${v.feed ? "" : "grid-cols-[3.5rem_minmax(0,1fr)]"} items-start gap-3 px-4 py-2.5 text-left transition-colors duration-150 ${focusRing} ${mark(x.cell)}`}>{!v.feed && <CellTag>{x.cell}</CellTag>}<span className="min-w-0"><span className="block break-words text-eu-ink-3 text-[length:var(--fs-14)]">{x.head || "Χωρίς τίτλο"}{readAs(x.head, x.label)}</span>{x.value ? <span className="line-clamp-3 text-eu-ink [overflow-wrap:anywhere] text-[length:var(--fs-15)]">{x.value}</span> : <span className="font-bold text-[#8a5a0f] text-[length:var(--fs-15)]">κενό</span>}</span></button></li>)}</ul>
        </Card>
      </div>
      {info && <div role="status" className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-xl items-center gap-3 rounded-2xl bg-eu-navy p-3 text-white shadow-[0_8px_24px_rgba(18,42,88,0.25)] lg:hidden">{!v.feed && <CellTag>{info.cell}</CellTag>}<span className="line-clamp-2 min-w-0 flex-1 [overflow-wrap:anywhere] text-[length:var(--fs-15)]">{info.head}: {info.value || "κενό"}</span><button type="button" onClick={() => setHot(null)} className={`min-h-11 cursor-pointer rounded-full px-3 font-bold text-[length:var(--fs-15)] hover:bg-white/10 ${focusRing}`}>Κλείσιμο</button></div>}
    </div>
  );
}
