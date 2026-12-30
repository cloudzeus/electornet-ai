"use client";

import { useState, useTransition, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, Copy, EyeOff, GripVertical, Lock, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { colsOf, LAYOUTS, REGION_LOOK, zoneKey, type PageMeta, type Region } from "@/lib/cms/custom-pages-core";
import { deletePageAction, unpublishPageAction } from "@/app/admin/(shell)/cms/pages/actions";

const iconBtn = "size-8 shrink-0 grid place-items-center rounded-full text-eu-ink-2 hover:bg-eu-surface disabled:opacity-30";
const field = "w-full rounded-lg border border-eu-line bg-white px-2.5 min-h-9 text-[length:var(--fs-14)] text-eu-ink";
const label = "font-bold text-eu-ink text-[length:var(--fs-13)]";
const hint = "text-eu-muted text-[length:var(--fs-12)]";

/**
 * Η δομή μιας σελίδας του διαχειριστή (αριστερή στήλη του ZonePageEditor): οι ΠΕΡΙΟΧΕΣ από πάνω προς τα κάτω, με όνομα,
 * σειρά (σύρσιμο) και τις στήλες τους — που τις ζωγραφίζει ο editor (`zone`), ίδιες με τις ζώνες των άλλων σελίδων.
 * Το πώς στέκεται μια περιοχή (στήλες, στοίχιση, φόντο) ρυθμίζεται δεξιά, στο RegionSettings.
 */
export function RegionMap({ regions, move, rename, add, zone, sel, onSelect }: {
  regions: Region[]; move: (from: number, to: number) => void; rename: (id: string, name: string) => void; add: () => void;
  zone: (z: string) => ReactNode; sel: string | null; onSelect: (id: string) => void;
}) {
  const [drag, setDrag] = useState<number | null>(null);
  return (
    <div className="grid gap-1.5 min-w-0">
      <ol data-help="pages.regions" className="m-0 p-0 list-none grid gap-1.5">
        {regions.map((r, i) => (
          <li key={r.id} onDragOver={(e) => { if (drag != null) e.preventDefault(); }} onDrop={(e) => { if (drag == null) return; e.preventDefault(); move(drag, i); setDrag(null); }}
            className={`grid gap-1 rounded-xl border p-1 min-w-0 ${sel === r.id ? "border-eu-navy bg-eu-chip/50" : "border-eu-line bg-eu-surface/60"} ${drag === i ? "opacity-40" : ""}`}>
            <div className="flex items-center min-w-0">
              <span draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; setDrag(i); }} onDragEnd={() => setDrag(null)} aria-hidden title="Σύρε για αλλαγή σειράς των περιοχών" className="grid place-items-center w-5 h-8 shrink-0 cursor-grab text-eu-muted hover:text-eu-ink"><GripVertical className="size-4" /></span>
              {r.fixed
                // σταθερό κομμάτι του είδους της σελίδας (π.χ. hero): δεν μετονομάζεται, δεν έχει στήλες· ένα πάτημα ανοίγει τις ρυθμίσεις του
                ? <button type="button" onClick={() => onSelect(r.id)} aria-pressed={sel === r.id} title="Σταθερό κομμάτι της σελίδας: πάτα για τις ρυθμίσεις του" className="flex-1 min-w-0 flex items-center gap-1.5 rounded-lg px-1 min-h-8 text-left font-heading font-bold text-eu-ink text-[length:var(--fs-13)] hover:bg-white"><Lock className="size-3.5 shrink-0 text-eu-muted" aria-hidden /><span className="truncate">{r.name}</span></button>
                : <>
                  <input value={r.name} maxLength={60} aria-label={`Όνομα περιοχής ${i + 1}`} title="Όνομα μόνο για σένα — δεν φαίνεται στο site" onChange={(e) => rename(r.id, e.target.value)}
                    className="flex-1 min-w-0 rounded-lg border border-transparent bg-transparent px-1 min-h-8 font-heading font-bold text-eu-ink text-[length:var(--fs-13)] hover:border-eu-line focus:border-eu-navy focus:bg-white" />
                  <button type="button" onClick={() => onSelect(r.id)} aria-pressed={sel === r.id} aria-label={`Ρυθμίσεις της περιοχής «${r.name}»: στήλες, στοίχιση, φόντο`} title="Στήλες, στοίχιση, φόντο" className={iconBtn}><SlidersHorizontal className="size-4" aria-hidden /></button>
                </>}
            </div>
            {!r.fixed && <div className="grid gap-1">{colsOf(r).map((_, c) => zone(zoneKey(r.id, c)))}</div>}
          </li>
        ))}
      </ol>
      <button type="button" onClick={add} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-eu-ink-3/50 text-eu-ink-2 min-h-9 font-bold text-[length:var(--fs-13)] hover:border-eu-navy hover:text-eu-navy hover:bg-eu-chip/50"><Plus className="size-4" aria-hidden />Νέα περιοχή</button>
    </div>
  );
}

/** Μία επιλογή από λίγες, όλες ορατές (όχι λίστα που ανοίγει): ο χρήστης βλέπει τι υπάρχει και τι ισχύει τώρα. */
function Seg<K extends keyof typeof REGION_LOOK>({ k, r, set, title, help, cols = "grid-cols-3" }: { k: K; r: Region; set: (p: Partial<Region>) => void; title: string; help: string; cols?: string }) {
  const now = r[k] ?? REGION_LOOK[k][0].v;
  return (
    <div role="radiogroup" aria-label={title} className="grid gap-1">
      <span className={label}>{title}</span>
      <div className={`grid ${cols} gap-1`}>
        {REGION_LOOK[k].map((o) => <button key={o.v} type="button" role="radio" aria-checked={now === o.v} onClick={() => set({ [k]: o.v } as Partial<Region>)} className={`rounded-lg border px-1.5 min-h-9 font-bold text-[length:var(--fs-13)] leading-tight ${now === o.v ? "border-eu-navy bg-eu-navy text-white" : "border-eu-line bg-white text-eu-ink-2 hover:border-eu-navy"}`}>{o.t}</button>)}
      </div>
      <span className={hint}>{help}</span>
    </div>
  );
}
const SWATCH = { none: "bg-white", grey: "bg-eu-surface", blue: "bg-eu-chip", yellow: "bg-eu-yellow/40" } as const;

/** Ρυθμίσεις μιας περιοχής: στήλες, πώς στοιχίζονται, αποστάσεις, φόντο, τι γίνεται στο κινητό. Κάθε αλλαγή φαίνεται αμέσως στον καμβά. */
export function RegionSettings({ r, index, total, only, count, set, move, duplicate, remove, onClose }: {
  r: Region; index: number; total: number; /** η μόνη περιοχή της σελίδας που δέχεται components: δεν σβήνεται */ only: boolean; count: number; set: (p: Partial<Region>) => void; move: (to: number) => void; duplicate: () => void; remove: () => void; onClose: () => void;
}) {
  const many = colsOf(r).length > 1;
  return (
    <div data-help="pages.region" className="rounded-xl bg-white border border-eu-line min-w-0">
      <div className="flex items-center gap-1 p-2 border-b border-eu-line">
        <button type="button" onClick={onClose} className="inline-flex items-center gap-1 rounded-full px-2.5 min-h-9 font-bold text-eu-blue text-[length:var(--fs-13)] hover:bg-eu-surface"><ArrowLeft className="size-4" aria-hidden /> Σελίδα</button>
        <span className="ml-auto flex items-center">
          <button type="button" disabled={index === 0} onClick={() => move(index - 1)} aria-label="Η περιοχή πιο πάνω" title="Πιο πάνω" className={iconBtn}><ArrowUp className="size-4" aria-hidden /></button>
          <button type="button" disabled={index === total - 1} onClick={() => move(index + 1)} aria-label="Η περιοχή πιο κάτω" title="Πιο κάτω" className={iconBtn}><ArrowDown className="size-4" aria-hidden /></button>
          <button type="button" disabled={total >= 30} onClick={duplicate} aria-label="Αντίγραφο της περιοχής" title="Αντίγραφο με τα components της" className={iconBtn}><Copy className="size-4" aria-hidden /></button>
          <button type="button" disabled={only} onClick={() => { if (!count || window.confirm(`Διαγραφή της περιοχής «${r.name}» μαζί με ${count === 1 ? "το component της" : `τα ${count} components της`};`)) remove(); }} aria-label="Διαγραφή της περιοχής" title={only ? "Η σελίδα θέλει τουλάχιστον μία περιοχή" : "Διαγραφή περιοχής"} className={`${iconBtn} text-eu-red hover:bg-eu-red/10`}><Trash2 className="size-4" aria-hidden /></button>
        </span>
      </div>
      <div className="p-3 grid gap-4">
        <label className="grid gap-1"><span className={label}>Περιοχή</span>
          <input value={r.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} className={field} />
          <span className={hint}>Όνομα μόνο για σένα, δεν φαίνεται στο site.</span></label>
        <div role="radiogroup" aria-label="Στήλες" className="grid gap-1">
          <span className={label}>Στήλες</span>
          <div className="grid grid-cols-6 gap-1">
            {LAYOUTS.map((l) => (
              <button key={l.key} type="button" role="radio" aria-checked={r.layout === l.key} aria-label={l.label} title={l.label} onClick={() => set({ layout: l.key })}
                className={`flex gap-0.5 h-9 p-1.5 rounded-lg border ${r.layout === l.key ? "border-eu-navy bg-white text-eu-navy" : "border-eu-line bg-white text-eu-ink-3/50 hover:border-eu-ink-3 hover:text-eu-ink-3"}`}>
                {l.cols.map((w, k) => <span key={k} className={`${w > 1 ? "grow-[2]" : "grow"} basis-0 rounded-[2px] bg-current`} />)}
              </button>
            ))}
          </div>
          <span className={hint}>{LAYOUTS.find((l) => l.key === r.layout)?.label}. Με λιγότερες στήλες, ό,τι περισσεύει πάει στην τελευταία.</span>
        </div>
        {many && <Seg k="valign" r={r} set={set} cols="grid-cols-4" title="Κάθετη στοίχιση" help="Πού στέκεται η κοντή στήλη δίπλα στην ψηλή, π.χ. κείμενο στο κέντρο δίπλα σε εικόνα." />}
        {many && <Seg k="gap" r={r} set={set} title="Απόσταση στηλών" help="Το κενό ανάμεσα στις στήλες." />}
        {many && <Seg k="mobile" r={r} set={set} cols="grid-cols-1" title="Στο κινητό" help="Στη στενή οθόνη οι στήλες μπαίνουν η μία κάτω από την άλλη· εδώ διαλέγεις ποια πάει πρώτη. Δες το με το «Κινητό» πάνω από τη σελίδα." />}
        <Seg k="pad" r={r} set={set} title="Αέρας πάνω και κάτω" help="Πόσο απέχει η περιοχή από την προηγούμενη και την επόμενη." />
        <div role="radiogroup" aria-label="Φόντο" className="grid gap-1">
          <span className={label}>Φόντο</span>
          <div className="flex gap-1.5">
            {REGION_LOOK.bg.map((o) => <button key={o.v} type="button" role="radio" aria-checked={(r.bg ?? "none") === o.v} onClick={() => set({ bg: o.v })} className={`flex-1 grid place-items-center rounded-lg border-2 min-h-9 font-bold text-eu-ink text-[length:var(--fs-12)] ${SWATCH[o.v]} ${(r.bg ?? "none") === o.v ? "border-eu-navy" : "border-eu-line hover:border-eu-ink-3"}`}>{o.t}</button>)}
          </div>
          <span className={hint}>Χρώμα πίσω από όλη την περιοχή, για να ξεχωρίζει από τις διπλανές.</span>
        </div>
      </div>
    </div>
  );
}

/** Ρυθμίσεις της σελίδας (δεξιά, όταν δεν έχει επιλεγεί τίποτα): τίτλος, περιγραφή για τη Google, απόσυρση ή διαγραφή. */
export function PageSettings({ slug, path, meta, setMeta, published }: { slug: string; path: string; meta: PageMeta; setMeta: Dispatch<SetStateAction<PageMeta | null>>; published: boolean }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const act = (run: () => Promise<{ ok: boolean; message: string }>, then: () => void) => start(async () => { const r = await run(); if (r.ok) then(); else setMsg(r.message); });
  return (
    <div data-help="pages.settings" className="rounded-xl border border-eu-line bg-white grid gap-3 p-3 min-w-0">
      <h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-15)]">Ρυθμίσεις σελίδας</h3>
      <label className="grid gap-1"><span className={`flex justify-between ${label}`}>Τίτλος σελίδας<span className={`font-normal tabular-nums ${meta.title.length > 60 ? "text-eu-amber" : "text-eu-muted"}`}>{meta.title.length}/60</span></span>
        <input value={meta.title} maxLength={120} onChange={(e) => setMeta({ ...meta, title: e.target.value })} className={field} />
        <span className={hint}>Φαίνεται στην καρτέλα του browser και στη Google. Έως 60 χαρακτήρες φαίνεται ολόκληρος.</span></label>
      <label className="grid gap-1"><span className={`flex justify-between ${label}`}>Περιγραφή για τη Google<span className={`font-normal tabular-nums ${(meta.description ?? "").length > 160 ? "text-eu-amber" : "text-eu-muted"}`}>{(meta.description ?? "").length}/160</span></span>
        <textarea value={meta.description ?? ""} maxLength={300} rows={3} onChange={(e) => setMeta({ ...meta, description: e.target.value || undefined })} className={`${field} py-2`} />
        <span className={hint}>Μία-δύο προτάσεις για το τι θα βρει ο επισκέπτης. Κενό: η Google διαλέγει μόνη της από το κείμενο.</span></label>
      <p className="m-0 text-eu-ink-3 text-[length:var(--fs-12)]">Διεύθυνση: <b className="font-mono text-eu-ink break-all">euronics.gr{path}</b>. Δεν αλλάζει μετά τη δημιουργία, για να μη σπάσουν σύνδεσμοι που έχουν ήδη μοιραστεί.</p>
      {msg && <p role="alert" className="m-0 rounded-lg bg-eu-red/10 text-eu-red font-bold text-[length:var(--fs-13)] px-2.5 py-2">{msg}</p>}
      {published
        ? <button type="button" disabled={busy} onClick={() => { if (window.confirm(`Απόσυρση της σελίδας ${path} από το site; Όποιος την ανοίξει θα δει «Η σελίδα δεν βρέθηκε». Το πρόχειρο μένει και μπορείς να τη δημοσιεύσεις ξανά.`)) act(() => unpublishPageAction(slug), () => window.location.reload()); }} className="justify-self-start inline-flex items-center gap-1.5 rounded-full border border-eu-line px-3 min-h-9 font-bold text-eu-ink-2 text-[length:var(--fs-13)] hover:border-eu-navy disabled:opacity-45"><EyeOff className="size-4" aria-hidden />Απόσυρση από το site</button>
        : <button type="button" disabled={busy} onClick={() => { if (window.confirm(`Οριστική διαγραφή της σελίδας «${meta.title || slug}»; Δεν αναιρείται.`)) act(() => deletePageAction(slug), () => router.push("/admin/cms/pages")); }} className="justify-self-start inline-flex items-center gap-1.5 rounded-full border border-eu-red/40 px-3 min-h-9 font-bold text-eu-red text-[length:var(--fs-13)] hover:bg-eu-red/10 disabled:opacity-45"><Trash2 className="size-4" aria-hidden />Διαγραφή σελίδας</button>}
    </div>
  );
}
