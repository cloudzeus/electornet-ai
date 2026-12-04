"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowRight, Check, ClipboardPaste, Copy, FolderKanban } from "lucide-react";
import type { BannerDesign } from "@/lib/promo/banner-design";
import { BANNER_PROPS, PROP_GROUPS, diffProps, encodeProps, parseProps, propsOf, type BannerProps, type PropGroup } from "@/lib/promo/banner-props";
import { Modal, btn, btnPrimary } from "./ui";

/** «Αντιγραφή props»: διαλέγεις ομάδες (εμφάνιση / κείμενα / διάταξη) και μπαίνουν στο πρόχειρο ως κείμενο. */
export function CopyProps({ d }: { d: BannerDesign }) {
  const [on, setOn] = useState<Record<PropGroup, boolean>>({ look: true, text: true, layout: true });
  const [msg, setMsg] = useState<string | null>(null);
  const ref = useRef<HTMLDetailsElement>(null);
  const paths = BANNER_PROPS.filter((s) => on[s.group]).map((s) => s.path);
  const copy = async () => {
    try { await navigator.clipboard.writeText(encodeProps(propsOf(d, paths))); setMsg(`Αντιγράφηκαν ${paths.length} props. Άνοιξε ένα banner ή σχέδιο και πάτησε «Επικόλληση props».`); }
    catch { setMsg("Ο browser δεν επέτρεψε την αντιγραφή. Δοκίμασε ξανά."); }
  };
  return (
    <details ref={ref} data-help="bd.copy" className="relative" onToggle={() => setMsg(null)}>
      <summary className={`${btn} list-none [&::-webkit-details-marker]:hidden`}><Copy className="size-4" aria-hidden />Αντιγραφή props</summary>
      <div className="absolute right-0 z-20 mt-2 w-80 grid gap-2 rounded-2xl border border-eu-line bg-white p-3 shadow-[var(--shadow-overlay)]">
        <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Τι να αντιγραφεί</span>
        {PROP_GROUPS.map((g) => (
          <label key={g.key} className="flex items-start gap-2 min-h-10 cursor-pointer text-[length:var(--fs-14)] text-eu-ink-2">
            <input type="checkbox" checked={on[g.key]} onChange={(e) => setOn({ ...on, [g.key]: e.target.checked })} className="mt-0.5 size-5 accent-eu-navy cursor-pointer" />
            <span className="grid"><b>{g.label}</b><span className="text-eu-muted text-[length:var(--fs-13)] leading-snug">{g.help}</span></span>
          </label>
        ))}
        <button type="button" onClick={copy} disabled={!paths.length} className={btnPrimary}><Copy className="size-4" aria-hidden />Αντιγραφή {paths.length} props</button>
        <p role="status" aria-live="polite" className={`m-0 text-[length:var(--fs-13)] leading-snug ${msg ? "text-eu-green font-bold" : "text-eu-muted"}`}>{msg ?? "Τα προϊόντα του banner δεν αντιγράφονται· μένουν σε κάθε ζώνη."}</p>
      </div>
    </details>
  );
}

/**
 * «Επικόλληση props»: βάζεις το κείμενο που αντέγραψες, βλέπεις «τώρα → μετά» για κάθε prop που διαφέρει και διαλέγεις ποια
 * θα περάσουν. Props που ορίζει η καμπάνια (`locked`) μένουν ξετσεκαρισμένα, για να μη φύγει το banner από την εμφάνισή της κατά λάθος.
 */
export function PasteProps({ d, onApply, locked = [] }: { d: BannerDesign; onApply: (p: BannerProps) => void; locked?: string[] }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [off, setOff] = useState<Set<string> | null>(null);
  const parsed = useMemo(() => (text.trim() ? parseProps(text) : null), [text]);
  const rows = parsed?.ok ? diffProps(d, parsed.props) : [];
  const same = parsed?.ok ? Object.keys(parsed.props).length - rows.length : 0;
  const skip = off ?? new Set(locked);
  const take = rows.filter((r) => !skip.has(r.path));
  const close = () => { setOpen(false); setText(""); setOff(null); };
  const fromClipboard = async () => { try { setText(await navigator.clipboard.readText()); setOff(null); } catch { /* ο χρήστης επικολλά με Ctrl+V */ } };
  return (
    <>
      <button type="button" data-help="bd.paste" onClick={() => { setOpen(true); void fromClipboard(); }} className={btn}><ClipboardPaste className="size-4" aria-hidden />Επικόλληση props</button>
      <Modal open={open} onClose={close} wide title="Επικόλληση props" lead="Βάλε εδώ ό,τι αντέγραψες με «Αντιγραφή props». Τίποτα δεν αλλάζει πριν πατήσεις «Εφαρμογή»."
        footer={<><button type="button" onClick={close} className={btn}>Άκυρο</button><button type="button" disabled={!take.length} onClick={() => { if (parsed?.ok) onApply(Object.fromEntries(take.map((r) => [r.path, parsed.props[r.path]]))); close(); }} className={btnPrimary}><Check className="size-4" aria-hidden />{take.length ? `Εφαρμογή ${take.length} ${take.length === 1 ? "αλλαγής" : "αλλαγών"}` : "Καμία αλλαγή"}</button></>}>
        <label className="grid gap-1 font-bold text-eu-ink-2 text-[length:var(--fs-14)]">Props
          <textarea value={text} onChange={(e) => { setText(e.target.value); setOff(null); }} rows={parsed?.ok ? 3 : 7} spellCheck={false} placeholder={'{ "euronicsBanner": 1, "props": { … } }'} aria-invalid={parsed?.ok === false} aria-describedby="bd-paste-err" className="w-full rounded-xl border-2 border-eu-line bg-white px-3 py-2 font-mono font-normal text-[length:var(--fs-13)] outline-none focus-visible:border-eu-blue aria-[invalid=true]:border-eu-red" />
        </label>
        <p id="bd-paste-err" role="alert" className={`m-0 text-[length:var(--fs-14)] ${parsed?.ok === false ? "text-eu-red font-bold" : "hidden"}`}>{parsed?.ok === false ? parsed.error : ""}</p>
        {parsed?.ok && (rows.length ? (
          <table className="w-full border-collapse text-[length:var(--fs-14)]">
            <caption className="text-left pb-2 font-bold text-eu-ink">Τι θα αλλάξει <span className="font-normal text-eu-muted">· {same > 0 ? `${same} props είναι ήδη ίδια και δεν φαίνονται` : "όλα τα props διαφέρουν"}</span></caption>
            <thead><tr className="text-left text-eu-muted text-[length:var(--fs-12)]"><th className="w-10 py-1 font-bold"><span className="sr-only">Να περάσει</span></th><th className="py-1 font-bold">Prop</th><th className="py-1 font-bold">Τώρα</th><th className="w-6" /><th className="py-1 font-bold">Μετά</th></tr></thead>
            <tbody>
              {rows.map((r) => { const on = !skip.has(r.path), lock = locked.includes(r.path); return (
                <tr key={r.path} className={`border-t border-eu-line ${on ? "" : "text-eu-muted"}`}>
                  <td className="py-2"><input type="checkbox" aria-label={`Να αλλάξει: ${r.label}`} checked={on} onChange={(e) => { const n = new Set(skip); if (e.target.checked) n.delete(r.path); else n.add(r.path); setOff(n); }} className="size-5 accent-eu-navy cursor-pointer" /></td>
                  <td className="py-2 pr-2 font-bold">{r.label}{lock && <span title="Το ορίζει η εμφάνιση της καμπάνιας. Αν το αλλάξεις εδώ, αυτό το banner δεν θα την ακολουθεί σε αυτό." className="ml-2 inline-flex items-center gap-1 rounded-full bg-eu-chip px-2 py-0.5 font-bold text-eu-navy text-[length:var(--fs-11)]"><FolderKanban className="size-3" aria-hidden />Καμπάνια</span>}</td>
                  <td className="py-2 pr-2 [overflow-wrap:anywhere]">{r.from}</td>
                  <td className="py-2"><ArrowRight className="size-4 text-eu-muted" aria-hidden /></td>
                  <td className={`py-2 [overflow-wrap:anywhere] ${on ? "font-bold text-eu-ink" : "line-through"}`}>{r.to}</td>
                </tr>
              ); })}
            </tbody>
          </table>
        ) : <p role="status" className="m-0 rounded-xl bg-eu-green/10 px-3 py-2.5 font-bold text-eu-green text-[length:var(--fs-14)]">Το banner έχει ήδη όλα αυτά τα props. Δεν υπάρχει κάτι να αλλάξει.</p>)}
      </Modal>
    </>
  );
}
