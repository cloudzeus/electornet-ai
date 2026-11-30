"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, Scissors, TriangleAlert } from "lucide-react";
import { ProductCutoutDialog } from "./ProductCutout";
import type { CutRow } from "@/lib/promo/cutout-rows";

const FIRST = 12, BATCH = 6;

/**
 * «Φωτογραφίες χωρίς φόντο»: ΟΛΑ τα προϊόντα που μπορεί να δείξει ένα banner ή μια ζώνη με σχέδιο banner (όχι μόνο όσα
 * χωράνε στην προεπισκόπηση), με το αν έχουν φωτογραφία χωρίς φόντο. Πρώτα όσα θέλουν ενέργεια. «Σε όλα» δουλεύει ανά 6·
 * όσα δεν βγουν καθαρά ανοίγουν ένα-ένα, για να δει ο διαχειριστής το αποτέλεσμα και να αποφασίσει.
 * Ποια προϊόντα και με ποιο δικαίωμα γίνεται η αφαίρεση το ορίζει όποιος το χρησιμοποιεί (`load`, `cut`).
 */
export function CutoutList({ load: fetchRows, cut, depKey, onChanged, what = "αυτό το banner" }: { load: () => Promise<{ rows: CutRow[]; capped: boolean }>; /** αφαίρεση φόντου σε έως 6 προϊόντα */ cut: (ids: string[]) => Promise<{ made: number; failed: number }>; /** αλλάζει όταν αλλάξουν τα προϊόντα: ξαναδιαβάζεται η λίστα */ depKey: string; /** φτιάχτηκε ή άλλαξε φωτογραφία: να ξαναδιαβαστεί η προεπισκόπηση */ onChanged?: () => void; /** «αυτό το banner», «αυτή η ζώνη» */ what?: string }) {
  const [rows, setRows] = useState<CutRow[] | null>(null);
  const [capped, setCapped] = useState(false);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [run, setRun] = useState<{ done: number; total: number } | null>(null);
  const [tried, setTried] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = () => fetchRows().then((r) => { setRows(r.rows); setCapped(r.capped); return r.rows; });
  useEffect(() => {
    let on = true;
    const t = setTimeout(() => { void fetchRows().then((r) => { if (on) { setRows(r.rows); setCapped(r.capped); } }).catch(() => { if (on) setRows([]); }); }, 300);
    return () => { on = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- μόνο όταν αλλάξουν τα προϊόντα
  }, [depKey]);

  if (!rows) return <p className="m-0 inline-flex items-center gap-2 text-eu-muted text-[length:var(--fs-13)]"><Loader2 className="size-4 animate-spin" aria-hidden />Φόρτωση προϊόντων…</p>;
  if (!rows.length) return null;

  const missing = rows.filter((r) => r.photo && !r.cutout);
  const ready = rows.length - rows.filter((r) => !r.cutout).length;
  const sorted = [...rows].sort((a, b) => Number(!!a.cutout) - Number(!!b.cutout));
  const shown = all ? sorted : sorted.slice(0, FIRST);

  const cutAll = async () => {
    const ids = missing.map((r) => r.id);
    setMsg(null); setRun({ done: 0, total: ids.length });
    let made = 0;
    try {
      for (let i = 0; i < ids.length; i += BATCH) {
        const r = await cut(ids.slice(i, i + BATCH));
        made += r.made;
        setRun({ done: Math.min(ids.length, i + BATCH), total: ids.length });
      }
      const after = await load();
      const left = after.filter((r) => ids.includes(r.id) && !r.cutout).map((r) => r.id);
      setTried(left);
      setMsg(left.length
        ? { ok: made > 0, text: `Έγινε σε ${made}. Σε ${left.length} δεν βγήκε καθαρό αποτέλεσμα και έμεινε η φωτογραφία του καταλόγου: άνοιξέ τα ένα-ένα παρακάτω, δες το αποτέλεσμα και αποφάσισε.` }
        : { ok: true, text: `Έγινε σε ${made}. Όλα τα προϊόντα έχουν πια φωτογραφία χωρίς φόντο.` });
      if (made) onChanged?.();
    } catch {
      setMsg({ ok: false, text: "Η αφαίρεση φόντου σταμάτησε. Πάτα ξανά για να συνεχίσει από όσα έμειναν." });
      void load().catch(() => {});
    } finally { setRun(null); }
  };

  const cur = open ? rows.find((r) => r.id === open) : null;
  return (
    <section data-help="cutout.list" aria-label="Φωτογραφίες χωρίς φόντο" className="grid gap-2.5 rounded-xl border border-eu-line bg-white p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="m-0 mr-auto font-bold text-eu-ink text-[length:var(--fs-14)]">Φωτογραφίες χωρίς φόντο</h4>
        <span className="inline-flex items-center gap-1 rounded-full bg-eu-green/10 text-eu-green font-bold px-2.5 py-1 text-[length:var(--fs-13)]"><Check className="size-3.5" aria-hidden />{ready} από {rows.length} έτοιμες</span>
        {missing.length > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-eu-amber/15 text-eu-amber font-bold px-2.5 py-1 text-[length:var(--fs-13)]"><TriangleAlert className="size-3.5" aria-hidden />{missing.length} σε λευκό πλαίσιο</span>}
      </div>
      <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">Όλα τα προϊόντα που μπορεί να δείξει {what}, όχι μόνο όσα φαίνονται τώρα στην προεπισκόπηση{capped ? ` (τα πρώτα ${rows.length})` : ""}. Όσα γράφουν «με φόντο» μπαίνουν στο site μέσα σε λευκό πλαίσιο.</p>
      {missing.length > 0 && (
        <button type="button" disabled={!!run} onClick={() => void cutAll()} className="justify-self-start inline-flex items-center gap-2 rounded-full bg-eu-navy text-white font-bold px-4 min-h-11 text-[length:var(--fs-14)] hover:bg-eu-blue disabled:opacity-60">
          {run ? <><Loader2 className="size-4 animate-spin" aria-hidden />Γίνεται… {run.done} από {run.total}</> : <><Scissors className="size-4" aria-hidden />Αφαίρεση φόντου σε όλα ({missing.length})</>}
        </button>
      )}
      {run && <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">Περίπου 2 δευτερόλεπτα ανά προϊόν. Μην κλείσεις τη σελίδα.</p>}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`m-0 rounded-xl px-3 py-2 font-semibold text-[length:var(--fs-13)] ${msg.ok ? "bg-eu-green/10 text-eu-green" : "bg-eu-red/10 text-eu-red"}`}>{msg.text}</p>}
      <ul className="m-0 p-0 list-none grid gap-1.5">
        {shown.map((r) => (
          <li key={r.id} className="min-w-0 flex items-center gap-2 rounded-xl border border-eu-line p-1.5">
            {r.cutout ?? r.photo ? <img src={(r.cutout ?? r.photo)!} alt="" loading="lazy" className={`size-11 shrink-0 rounded-md object-contain ${r.cutout ? "bg-eu-navy" : "bg-white border border-eu-line"}`} /> : <span className="size-11 shrink-0 rounded-md bg-eu-surface" />}
            <span className="min-w-0 flex-1 grid leading-tight">
              <span className="font-bold text-eu-ink text-[length:var(--fs-13)] line-clamp-2 [overflow-wrap:anywhere]">{r.title}</span>
              <span className={`text-[length:var(--fs-12)] font-semibold ${r.cutout ? "text-eu-green" : tried.includes(r.id) ? "text-eu-red" : "text-eu-amber"}`}>{r.cutout ? "Χωρίς φόντο" : !r.photo ? "Δεν έχει φωτογραφία" : tried.includes(r.id) ? "Δεν βγήκε καθαρό — δες το και αποφάσισε" : "Με φόντο (λευκό πλαίσιο)"}</span>
            </span>
            {r.photo && <button type="button" data-help="cutout.one" disabled={!!run} onClick={() => setOpen(r.id)} className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 min-h-11 font-bold text-[length:var(--fs-13)] disabled:opacity-50 ${r.cutout ? "border-eu-line text-eu-ink-2 hover:border-eu-navy" : "border-eu-blue text-eu-blue hover:bg-eu-chip"}`}>{r.cutout ? "Δες ή άλλαξε" : <><Scissors className="size-4" aria-hidden />Αφαίρεση</>}</button>}
          </li>
        ))}
      </ul>
      {sorted.length > FIRST && <button type="button" onClick={() => setAll((x) => !x)} aria-expanded={all} className="justify-self-start rounded-full border border-eu-line px-3 min-h-11 font-bold text-eu-ink-2 text-[length:var(--fs-13)] hover:border-eu-navy">{all ? "Λιγότερα" : `Δείξε και τα υπόλοιπα ${sorted.length - FIRST}`}</button>}
      {cur && <ProductCutoutDialog id={cur.id} title={cur.title} photo={cur.cutout ? null : cur.photo} saved={cur.cutout} onClose={() => setOpen(null)} onDone={() => { setOpen(null); setTried((t) => t.filter((x) => x !== cur.id)); void load().catch(() => {}); onChanged?.(); }} />}
    </section>
  );
}
