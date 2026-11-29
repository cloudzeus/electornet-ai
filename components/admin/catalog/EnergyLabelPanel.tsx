"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ExternalLink, Loader2, Search, Zap, Pencil, X, Upload, AlertTriangle } from "lucide-react";
import { matchEprelAction } from "@/app/admin/(shell)/catalog/actions";

export interface EnergyLabelInfo { cls: string; scale: string; labelUrl: string | null; ficheUrl: string | null; source: string | null; registrationNumber: string | null; ceImageUrl: string | null }

const SOURCE_LABEL: Record<string, string> = { eprel: "EPREL", "s1-desc": "περιγραφή ERP", manual: "χειροκίνητη καταχώριση" };
/** Ίδιες κλίμακες/κλάσεις με lib/catalog/energy-manual.ts — μικρός, σταθερός πίνακας, ασφαλές να διπλογραφτεί σε client component. */
const ENERGY_SCALES: Record<string, string[]> = { "A-G": ["A", "B", "C", "D", "E", "F", "G"], "A+++-D": ["A+++", "A++", "A+", "A", "B", "C", "D"] };

/** Ενεργειακή ετικέτα του προϊόντος, «Αναζήτηση στο EPREL» και χειροκίνητη καταχώριση όταν δεν βρίσκεται εκεί. */
export function EnergyLabelPanel({ productId, needed, label, canWrite }: { productId: string; needed: boolean; label: EnergyLabelInfo | null; canWrite: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [suggestManual, setSuggestManual] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const search = () => start(async () => {
    setSuggestManual(false);
    const r = await matchEprelAction(productId);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    if (r.status === "matched") { setMsg({ ok: true, text: `Βρέθηκε στο EPREL (${r.registrationNumber}). Αποθηκεύτηκαν ετικέτα, χαρακτηριστικά και διαστάσεις.` }); router.refresh(); }
    else if (r.status === "ambiguous") setMsg({ ok: false, text: `Βρέθηκαν πολλά πιθανά μοντέλα (${(r.candidates ?? []).slice(0, 4).join(", ")}). Διάλεξε το σωστό από τη σελίδα EPREL.` });
    else { setMsg({ ok: false, text: `Δεν βρέθηκε στο EPREL${r.model ? ` για το μοντέλο ${r.model}` : ""}.` }); setSuggestManual(true); }
  });
  return (
    <section aria-labelledby="energy-h" data-help="product.energy" className="rounded-xl border border-eu-line bg-white p-3 grid gap-2 content-start min-w-0">
      <h3 id="energy-h" className="m-0 inline-flex items-center gap-1.5 font-heading font-bold text-eu-ink text-[length:var(--fs-15)]"><Zap className="size-4 text-eu-blue" aria-hidden /> Ενεργειακή ετικέτα</h3>
      {label ? (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="rounded-md bg-eu-green text-white font-extrabold px-2 py-0.5 text-[length:var(--fs-16)]">{label.cls}</span>
          <span className="text-eu-ink-3 text-[length:var(--fs-12)]">κλίμακα {label.scale} · πηγή: {SOURCE_LABEL[label.source ?? ""] ?? label.source}</span>
          {label.labelUrl && <a href={label.labelUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-eu-blue min-h-11 md:min-h-8 text-[length:var(--fs-13)] hover:underline"><ExternalLink className="size-3.5" aria-hidden /> Ετικέτα</a>}
          {label.ficheUrl && <a href={label.ficheUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-eu-blue min-h-11 md:min-h-8 text-[length:var(--fs-13)] hover:underline"><ExternalLink className="size-3.5" aria-hidden /> Δελτίο</a>}
          {label.ceImageUrl && <a href={label.ceImageUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-eu-blue min-h-11 md:min-h-8 text-[length:var(--fs-13)] hover:underline"><ExternalLink className="size-3.5" aria-hidden /> Φωτο πινακίδας CE</a>}
        </div>
      ) : (
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">{needed ? <><b className="text-eu-red">Λείπει.</b> Η κατηγορία έχει υποχρεωτική ενεργειακή ετικέτα (EU). Χωρίς αυτήν το προϊόν δεν πρέπει να πουλιέται online.</> : "Δεν απαιτείται ενεργειακή ετικέτα για αυτή την κατηγορία."}</p>
      )}
      {canWrite && needed && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={search} disabled={pending} className="inline-flex items-center gap-1.5 rounded-full bg-eu-navy text-white font-bold px-3.5 min-h-11 md:min-h-9 text-[length:var(--fs-13)] hover:bg-eu-blue disabled:opacity-60">
            {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Search className="size-4" aria-hidden />} {label ? "Ξαναψάξε στο EPREL" : "Αναζήτηση στο EPREL"}
          </button>
          <Link href="/admin/eprel" className="font-bold text-eu-blue min-h-11 md:min-h-9 inline-flex items-center hover:underline text-[length:var(--fs-13)]">Χειροκίνητη αναζήτηση</Link>
          <button type="button" onClick={() => { setSuggestManual(false); setManualOpen(true); }} className="inline-flex items-center gap-1.5 rounded-full border-2 border-eu-navy text-eu-navy font-bold px-3.5 min-h-11 md:min-h-9 text-[length:var(--fs-13)] hover:bg-eu-chip">
            <Pencil className="size-4" aria-hidden /> Καταχώριση χωρίς EPREL
          </button>
        </div>
      )}
      {msg && (
        <p role="status" className={`m-0 rounded-lg px-2.5 py-1.5 text-[length:var(--fs-13)] ${msg.ok ? "bg-eu-green/10 text-eu-green font-bold" : "bg-eu-surface text-eu-ink-2"}`}>
          {msg.text}
          {suggestManual && <> Δοκίμασε <button type="button" onClick={() => setManualOpen(true)} className="font-bold text-eu-blue hover:underline cursor-pointer">χειροκίνητη καταχώριση</button> με φωτογραφία της πινακίδας CE.</>}
        </p>
      )}
      {manualOpen && (
        <ManualEnergyDialog productId={productId} label={label} onClose={() => setManualOpen(false)}
          onSaved={(cls, scale) => { setManualOpen(false); setMsg({ ok: true, text: `Αποθηκεύτηκε η κλάση ${cls} (κλίμακα ${scale}) ως χειροκίνητη καταχώριση.` }); router.refresh(); }} />
      )}
    </section>
  );
}

const btn = "inline-flex items-center justify-center gap-1.5 rounded-full font-extrabold text-[length:var(--fs-14)] px-4 min-h-11 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eu-blue";

/** Χειροκίνητη καταχώριση ενεργειακής κλάσης: φωτογραφία πινακίδας CE ως απόδειξη + κλίμακα + κλάση. */
function ManualEnergyDialog({ productId, label, onClose, onSaved }: { productId: string; label: EnergyLabelInfo | null; onClose: () => void; onSaved: (cls: string, scale: string) => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [scale, setScale] = useState(label && ENERGY_SCALES[label.scale] ? label.scale : "A-G");
  const [cls, setCls] = useState<string | null>(label?.source === "manual" ? label.cls : null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { dlg.current?.showModal(); }, []);
  const hasPhoto = !!file || !!label?.ceImageUrl;
  const pick = (f: File | null) => { setFile(f); setPreview(f ? URL.createObjectURL(f) : null); };
  const save = () => {
    if (!cls || !hasPhoto) return;
    setSaving(true); setErr(null);
    const fd = new FormData();
    fd.set("class", cls); fd.set("scale", scale);
    if (file) fd.set("file", file);
    fetch(`/api/admin/catalog/products/${productId}/energy-label`, { method: "POST", body: fd })
      .then(async (res) => { const j = await res.json(); if (!res.ok) throw new Error(j.error ?? "Η αποθήκευση απέτυχε."); onSaved(cls, scale); })
      .catch((e: Error) => { setErr(e.message); setSaving(false); });
  };
  return (
    <dialog ref={dlg} onClose={onClose} aria-labelledby="manual-energy-title"
      className="m-auto w-[min(28rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-2rem)] rounded-xl p-0 backdrop:bg-eu-ink/45 shadow-[var(--shadow-overlay)]">
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-white border-b border-eu-line px-3 py-2">
        <h3 id="manual-energy-title" className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-15)] inline-flex items-center gap-1.5"><Pencil className="size-4 text-eu-blue" aria-hidden /> Χειροκίνητη καταχώριση</h3>
        <button type="button" aria-label="Κλείσιμο" onClick={() => dlg.current?.close()} className="size-11 md:size-8 shrink-0 grid place-items-center rounded-full hover:bg-eu-surface cursor-pointer"><X className="size-4" aria-hidden /></button>
      </div>
      <div className="p-3 grid gap-3 text-[length:var(--fs-14)]">
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">Μόνο όταν το προϊόν δεν βρίσκεται στο EPREL. Χρειάζεται φωτογραφία της πινακίδας CE ή της ετικέτας του κουτιού, ως απόδειξη της κλάσης.</p>

        <fieldset className="m-0 p-0 border-0 grid gap-1">
          <legend className="font-bold text-eu-ink text-[length:var(--fs-13)] mb-1">Κλίμακα</legend>
          <div className="flex gap-1.5">
            {Object.keys(ENERGY_SCALES).map((s) => (
              <button key={s} type="button" aria-pressed={scale === s} onClick={() => { setScale(s); setCls(null); }}
                className={`rounded-full px-3 min-h-11 md:min-h-9 font-bold text-[length:var(--fs-13)] cursor-pointer ${scale === s ? "bg-eu-navy text-white" : "bg-eu-surface text-eu-ink-2 hover:bg-eu-chip"}`}>
                {s.replace("-", " – ")}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="m-0 p-0 border-0 grid gap-1">
          <legend className="font-bold text-eu-ink text-[length:var(--fs-13)] mb-1">Κλάση <span className="text-eu-red" aria-hidden>*</span></legend>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-required="true" aria-label="Ενεργειακή κλάση">
            {ENERGY_SCALES[scale].map((c) => (
              <button key={c} type="button" role="radio" aria-checked={cls === c} onClick={() => setCls(c)}
                className={`rounded-full size-11 md:size-9 grid place-items-center font-extrabold text-[length:var(--fs-13)] cursor-pointer ${cls === c ? "bg-eu-green text-white" : "bg-eu-surface text-eu-ink-2 hover:bg-eu-chip"}`}>
                {c}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-1">
          <label htmlFor="ce-photo" className="font-bold text-eu-ink text-[length:var(--fs-13)]">Φωτογραφία πινακίδας CE {!label?.ceImageUrl && <span className="text-eu-red" aria-hidden>*</span>}</label>
          <div className="flex items-center gap-2">
            {(preview || label?.ceImageUrl) && (
              /* eslint-disable-next-line @next/next/no-img-element -- προεπισκόπηση τοπικού αρχείου ή ήδη ανεβασμένης φωτογραφίας */
              <img src={preview ?? label!.ceImageUrl!} alt="Πινακίδα CE" className="size-14 rounded-lg border border-eu-line object-cover shrink-0" />
            )}
            <button type="button" onClick={() => fileInput.current?.click()} className={`${btn} border-2 border-eu-navy text-eu-navy hover:bg-eu-chip text-[length:var(--fs-13)] min-h-9 px-3`}>
              <Upload className="size-4" aria-hidden /> {file ? "Αλλαγή φωτογραφίας" : label?.ceImageUrl ? "Αντικατάσταση" : "Ανέβασμα"}
            </button>
            <input id="ce-photo" ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pick(e.target.files?.[0] ?? null)} />
          </div>
          <p className="m-0 text-eu-ink-3 text-[length:var(--fs-12)]">JPEG, PNG ή WebP, έως 10 MB.</p>
        </div>

        {err && <p role="alert" className="m-0 rounded-lg bg-eu-red/10 text-eu-red px-3 py-2 font-bold text-[length:var(--fs-13)] inline-flex items-start gap-1.5"><AlertTriangle className="size-4 mt-0.5 shrink-0" aria-hidden />{err}</p>}

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => dlg.current?.close()} className="rounded-full px-4 min-h-11 font-bold text-eu-ink-2 hover:bg-eu-surface cursor-pointer">Ακύρωση</button>
          <button type="button" disabled={!cls || !hasPhoto || saving} onClick={save} className={`${btn} bg-eu-navy text-white hover:bg-eu-blue`}>
            {saving && <Loader2 className="size-4 animate-spin" aria-hidden />} Αποθήκευση
          </button>
        </div>
      </div>
    </dialog>
  );
}
